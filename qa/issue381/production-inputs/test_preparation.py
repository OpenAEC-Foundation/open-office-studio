"""Portable preparation tests. No LIB/compiler/action/cache transfer/OS witness."""
import copy
import hashlib
import json
import struct
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

import export_contract as contract
import descriptor_debug_proposal as debug_proposal
import mac_restore
import windows_import

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]


class WindowsContract(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.expected = json.loads((HERE/'revenge-export-contract.json').read_bytes())
        archive = REPO/'docs/tests/issue381-20261130/windows-local-metadata-f0a53d04/retained-local-evidence.zip'
        assert hashlib.sha256(archive.read_bytes()).hexdigest() == 'bece60b3545925a8e912c4825079762882a19a51dd7857a1d32f2f8512ac95c5'
        with zipfile.ZipFile(archive) as source:
            members = [n for n in source.namelist() if n.endswith('/revenge.dll')]
            assert len(members) == 1
            cls.dll = source.read(members[0])

    def test_actual_original_pe_table(self):
        table = contract.exports(self.dll)
        contract.validate_table(table,self.expected)
        self.assertEqual(len(table['exports']),190)
        self.assertEqual(sum(x['kind']=='data' for x in table['exports']),7)
        self.assertEqual([x['ordinal'] for x in table['exports']],list(range(1,191)))

    def test_named_only_definition_preserves_provenance_in_memory_only(self):
        original=copy.deepcopy(self.expected)
        definition = contract.definition(self.expected)
        self.assertEqual(sum(line.endswith(' DATA') for line in definition.splitlines()),7)
        self.assertNotIn('NONAME',definition)
        lines=definition.splitlines()[2:]
        self.assertEqual(len(lines),190)
        for line,entry in zip(lines,self.expected['exports']):
            fields=line.split()
            self.assertEqual(fields,[entry['name']]+(['DATA'] if entry['kind']=='data' else []))
            self.assertNotIn('"',line)
            self.assertFalse(any(field.startswith('@') for field in fields))
        self.assertEqual(self.expected,original)  # All original ordinals/RVAs unchanged.

    def test_machine_and_truncation_in_actual_pe(self):
        pe = struct.unpack_from('<I',self.dll,0x3c)[0]
        wrong = bytearray(self.dll); struct.pack_into('<H',wrong,pe+4,0x14c)
        for data in [wrong,self.dll[:100]]:
            with self.assertRaises((ValueError,struct.error)):
                contract.exports(data)

    def test_name_ordinal_kind_and_source_changes_rejected(self):
        for key,value in [('name','unknown'),('ordinal',65535),('kind','data')]:
            bad = copy.deepcopy(self.expected);bad['exports'][0][key]=value
            with self.subTest(key=key),self.assertRaises(ValueError):
                contract.validate_table(bad,self.expected)
        bad=copy.deepcopy(self.expected);bad['sha256']='0'*64
        with self.assertRaises(ValueError):contract.validate_table(bad,self.expected)

    def test_unsafe_or_duplicate_def_symbols_rejected(self):
        for value in ['bad\nEXPORTS','x=alias','x" @1 NONAME','x;comment']:
            bad=copy.deepcopy(self.expected);bad['exports'][0]['name']=value
            with self.assertRaises(ValueError):contract.definition(bad)
        bad=copy.deepcopy(self.expected);bad['exports'][1]['ordinal']=bad['exports'][0]['ordinal']
        with self.assertRaises(ValueError):contract.definition(bad)

    def test_import_record_policy_not_an_actual_lib_output(self):
        # Explicit metadata model; no generated library or ABI/consumer-link claim.
        records=[{'name':x['name'],'dll':'revenge.dll','machine':0x8664,'kind':x['kind'],
                  'nameType':1,'hint':0} for x in self.expected['exports']]
        contract.validate_import_records(records,self.expected)
        for key,value in [('dll','other.dll'),('machine',0x14c),('kind','data'),('nameType',0),('name','unknown')]:
            bad=copy.deepcopy(records);bad[0][key]=value
            with self.subTest(key=key),self.assertRaises(ValueError):
                contract.validate_import_records(bad,self.expected)
        with self.assertRaises(ValueError):contract.validate_import_records(records[:-1],self.expected)

    def test_invalid_archive_cannot_be_a_library_pass(self):
        for data in [b'',b'not a library',b'!<arch>\n',b'!<arch>\n'+b' '*60]:
            with self.assertRaises((ValueError,struct.error)):
                contract.validate_archive(data,self.expected)

    def test_linker_index_mapping_with_explicit_coff_metadata_model(self):
        # Format model only: not Microsoft output and not a linkable ABI fixture.
        one=copy.deepcopy(self.expected);one['exports']=one['exports'][:1]
        symbol=one['exports'][0]['name'];scaffold=['__IMPORT_DESCRIPTOR_revenge','__NULL_IMPORT_DESCRIPTOR','\x7frevenge_NULL_THUNK_DATA']
        def member(name,body):
            header=(name.ljust(16)+'0'.ljust(12)+'0'.ljust(6)+'0'.ljust(6)+'100644'.ljust(8)+str(len(body)).ljust(10)+'`\n').encode()
            return header+body+(b'\n' if len(body)&1 else b'')
        def descriptor(name):
            section=struct.pack('<8sIIIIIIHHI',b'.idata$2',0,0,0,0,0,0,0,0,0x40000040)
            entry=struct.pack('<II',0,4)+struct.pack('<IhHBB',0,1,0,2,0)
            names=name.encode()+b'\0'
            return struct.pack('<HHIIIHH',0x8664,1,0,60,1,0,0)+section+entry+struct.pack('<I',4+len(names))+names
        payload=(symbol+'\0revenge.dll\0').encode()
        objects=[descriptor(n) for n in scaffold]+[struct.pack('<HHHHIIHH',0,0xffff,0,0x8664,0,len(payload),0,4)+payload]
        names=scaffold+['__imp_'+symbol,symbol];strings=b''.join(n.encode()+b'\0' for n in names)
        first=struct.pack('>I',5)+b'\0'*20+strings
        second=struct.pack('<I',4)+b'\0'*16+struct.pack('<I',5)+struct.pack('<5H',1,2,3,4,4)+strings
        pos=8+len(member('/',first))+len(member('/',second));offsets=[]
        for body in objects:offsets.append(pos);pos+=len(member('revenge.dll/',body))
        first=struct.pack('>I5I',5,*offsets,offsets[-1])+strings
        second=struct.pack('<I4II5H',4,*offsets,5,1,2,3,4,4)+strings
        archive=b'!<arch>\n'+member('/',first)+member('/',second)+b''.join(member('revenge.dll/',o) for o in objects)
        self.assertEqual(contract.validate_archive(archive,one)['imports'],1)
        wrong=bytearray(archive)
        # First global index now points __imp_symbol at a descriptor, not its import object.
        struct.pack_into('>I',wrong,8+60+4+3*4,offsets[0])
        with self.assertRaisesRegex(ValueError,'symbol/member mapping'):
            contract.validate_archive(wrong,one)


class WindowsEnvironment(unittest.TestCase):
    def test_actual_windows_uppercase_key_shape_and_inherited_options(self):
        source={'SYSTEMROOT':r'C:\Windows','PATH':'old-path','CL':'bad','_CL_':'bad',
                'LINK':'bad','_LINK_':'bad','LIB':'bad','INCLUDE':'bad','VS_UNICODE_OUTPUT':'bad',
                'OOS_381_INPUT_NONCE':'test-nonce'}
        original=dict(source)
        with patch.object(Path,'is_dir',return_value=True):
            result=windows_import.tool_environment(source,r'C:\PinnedMSVC\bin')
        self.assertEqual(result['PATH'],r'C:\PinnedMSVC\bin;C:\Windows\System32')
        self.assertEqual(result['OOS_381_INPUT_NONCE'],'test-nonce')
        self.assertFalse({'CL','_CL_','LINK','_LINK_','LIB','INCLUDE','VS_UNICODE_OUTPUT'} & result.keys())
        self.assertEqual(source,original)

    def test_mixed_case_input_has_same_policy_and_preserves_values(self):
        with patch.object(Path,'is_dir',return_value=True):
            result=windows_import.tool_environment({'SystemRoot':r'C:\Windows','Path':'old',
                                                   'lInK':'bad','Example':'VaLuE'},r'C:\Tools')
        self.assertEqual(result['SYSTEMROOT'],r'C:\Windows')
        self.assertEqual(result['EXAMPLE'],'VaLuE')
        self.assertNotIn('LINK',result)
        self.assertEqual(result['PATH'],r'C:\Tools;C:\Windows\System32')

    def test_missing_relative_empty_or_ambiguous_root_stops(self):
        for values in [{},{'SYSTEMROOT':''},{'SYSTEMROOT':'relative'},
                       {'SYSTEMROOT':r'C:\Windows','SystemRoot':r'D:\Other'}]:
            with self.subTest(values=values),self.assertRaises(ValueError):
                windows_import.tool_environment(values,r'C:\Tools')

    def test_nonexistent_system_directory_rejected(self):
        with patch.object(Path,'is_dir',return_value=False),self.assertRaises(ValueError):
            windows_import.tool_environment({'SYSTEMROOT':r'C:\Missing'},r'C:\Tools')


class DebugProposal(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        archive=REPO/'docs/tests/issue381-20261130/windows-import-coff-failure-9f0aaf30/retained-local-coff-failure.zip'
        assert hashlib.sha256(archive.read_bytes()).hexdigest()=='36ec99162ccbf3cad06ff2115fc5609bf18f74b7189cfe49b0a0008f9790968e'
        with zipfile.ZipFile(archive) as z:
            cls.library=z.read('derived/revenge.lib')
        assert hashlib.sha256(cls.library).hexdigest()=='cb5e37d7e95b696a3fd65e2873071425d036b0c29a430fd47ceaefe9a1530f7c'
        cls.descriptors=debug_proposal.describe_descriptors(cls.library)

    def test_actual_metadata_proposal_does_not_admit_old_library(self):
        result=debug_proposal.check_proposed_envelope(self.descriptors)
        self.assertFalse(result['activeValidatorChanged'])
        self.assertEqual(result['status'],'PROPOSED_METADATA_ENVELOPE_ONLY_NOT_LIBRARY_ADMISSION')
        expected=json.loads((HERE/'revenge-export-contract.json').read_bytes())
        with self.assertRaisesRegex(ValueError,'Unexpected implementation section'):
            contract.validate_archive(self.library,expected)
        policy=json.loads((HERE/'descriptor-debug.disabled.json').read_bytes())
        self.assertFalse(policy['enabled'])

    def test_wrong_debug_bytes_flags_relocs_lines_or_count_fail(self):
        for key,value in [('bytes',66),('flags',0x62100040),('sha256','0'*64),
                          ('relocationPointer',4),('relocations',1),('linePointer',4),('lines',1)]:
            data=copy.deepcopy(self.descriptors)
            debug=next(s for s in data[0]['sections'] if s['name']=='.debug$S');debug[key]=value
            with self.subTest(key=key),self.assertRaises(ValueError):
                debug_proposal.check_proposed_envelope(data)
        with self.assertRaises(ValueError):debug_proposal.check_proposed_envelope(self.descriptors[:2])

    def test_symbol_relocation_and_raw_overlap_edges_fail(self):
        for kind in ['external','static','undefined-debug','extra-public','relocation','overlap']:
            data=copy.deepcopy(self.descriptors);debug=data[0]['sections'][0]
            if kind=='external':
                next(s for s in data[0]['symbols'] if s['storageClass']==2 and s['section']>0)['section']=debug['index']
            elif kind=='static':
                next(s for s in data[0]['symbols'] if s['storageClass']==3)['section']=debug['index']
            elif kind=='undefined-debug':
                data[0]['symbols'].append({'name':'.debug$S','section':0,'storageClass':104})
            elif kind=='extra-public':
                data[0]['symbols'].append({'name':'unknown','section':0,'storageClass':2})
            elif kind=='relocation':data[0]['sections'][1]['referencedSections']=[debug['index']]
            else:
                data[0]['sections'][1].update(rawStart=debug['rawStart']+1,rawEnd=debug['rawEnd'])
            with self.subTest(kind=kind),self.assertRaises(ValueError):
                debug_proposal.check_proposed_envelope(data)


class MacPolicy(unittest.TestCase):
    def test_phase_deadlines_share_pre_restore_epoch(self):
        request={'startEpoch':1000,'restoreDeadlineEpoch':1300,'metadataDeadlineEpoch':1600,'finalDeadlineEpoch':1900}
        for phase,limit in [('prepare',1060),('lookup',1090),('verify',1300),('metadata',1360),('finish',1900)]:
            mac_restore.validate_clock(request,phase,limit)
            with self.assertRaises(ValueError):mac_restore.validate_clock(request,phase,limit+1)
        reset=dict(request,startEpoch=1300)
        with self.assertRaises(ValueError):mac_restore.validate_clock(reset,'metadata',1360)

    def test_cache_containment_hash_extra_and_links(self):
        # Ordinary unit-test bytes, explicitly not a real DMG or restore result.
        with tempfile.TemporaryDirectory() as name:
            cache=Path(name).resolve();sample=cache/'unit.bin';sample.write_bytes(b'unit-test-only')
            expected=hashlib.sha256(sample.read_bytes()).hexdigest()
            self.assertEqual(len(mac_restore.inspect_cache(cache,'unit.bin',expected)),1)
            with self.assertRaises(ValueError):mac_restore.inspect_cache(cache,'unit.bin','0'*64)
            (cache/'unexpected').write_bytes(b'x')
            with self.assertRaises(ValueError):mac_restore.inspect_cache(cache,'unit.bin',expected)
            (cache/'unexpected').unlink()
            with patch.object(Path,'is_symlink',return_value=True),self.assertRaises(ValueError):
                mac_restore.inspect_cache(cache,'unit.bin',expected)

    def test_requests_disabled_before_subprocess_or_output(self):
        for module,args in [(windows_import,['windows_import.py',str(HERE/'windows-import.disabled.json')]),
                            (mac_restore,['mac_restore.py','prepare',str(HERE/'mac-restore.disabled.json')])]:
            with patch.object(sys,'argv',args),patch.object(module.subprocess,'check_output',side_effect=AssertionError('process')), \
                    patch.object(module.subprocess,'run',side_effect=AssertionError('tool')), \
                    patch.object(Path,'mkdir',side_effect=AssertionError('output')):
                with self.assertRaisesRegex(ValueError,'DISABLED'):module.main()

    def test_unregistered_workflow_has_no_save_fallback_or_live_job(self):
        text=(HERE/'mac-restore.workflow.yml').read_text()
        self.assertFalse((REPO/'.github/workflows/mac-restore.workflow.yml').exists())
        self.assertFalse((REPO/mac_restore.REGISTERED_WORKFLOW).exists())
        self.assertIn('if: ${{ false }}',text)
        self.assertIn('actions/cache/restore@'+mac_restore.RESTORE_ACTION,text)
        self.assertIn("fail-on-cache-miss: 'true'",text)
        self.assertNotIn('\n          restore-keys:',text)
        self.assertNotIn('actions/cache/save',text)
        self.assertIn('steps.prepare.outputs.proof_path',text)


if __name__ == '__main__':
    unittest.main()
