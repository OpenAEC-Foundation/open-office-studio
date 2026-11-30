"""Offline hook regressions. Synthetic COFF is not an actual LIB/link result."""
import hashlib
import json
import os
import struct
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

import export_contract as contract
import descriptor_debug_proposal as debug
import windows_import

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]


def member(name, body):
    header = (name.ljust(16)+'0'.ljust(12)+'0'.ljust(6)+'0'.ljust(6)
              +'100644'.ljust(8)+str(len(body)).ljust(10)+'`\n').encode('ascii')
    return header+body+(b'\n' if len(body) & 1 else b'')


def named_model(descriptors, table, first_name_type=1):
    """Real descriptor bytes + synthetic named imports/indices, never saved as LIB."""
    roles = list(debug.ROLES)
    objects = list(descriptors)
    names = [(role, index) for index, role in enumerate(roles)]
    for index, entry in enumerate(table['exports']):
        payload = (entry['name']+'\0revenge.dll\0').encode('ascii')
        kind = 0 if entry['kind'] == 'code' else 1
        name_type = first_name_type if index == 0 else 1
        objects.append(struct.pack('<HHHHIIHH', 0, 0xffff, 0, 0x8664, 0,
                                   len(payload), 0, kind | name_type << 2)+payload)
        names.extend([(entry['name'], index+3), ('__imp_'+entry['name'], index+3)])
    strings = b''.join(name.encode('ascii')+b'\0' for name, _ in names)
    count, total = len(names), len(objects)

    def indices(offsets):
        first = struct.pack('>I', count)+b''.join(struct.pack('>I', offsets[i]) for _, i in names)+strings
        second = (struct.pack('<I', total)+struct.pack('<'+'I'*total, *offsets)
                  +struct.pack('<I', count)+b''.join(struct.pack('<H', i+1) for _, i in names)+strings)
        return first, second

    first, second = indices([0]*total)
    pos = 8+len(member('/', first))+len(member('/', second))
    offsets = []
    for body in objects:
        offsets.append(pos)
        pos += len(member('revenge.dll/', body))
    first, second = indices(offsets)
    return (b'!<arch>\n'+member('/', first)+member('/', second)
            +b''.join(member('revenge.dll/', body) for body in objects))


class DescriptorHook(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        path = REPO/'docs/tests/issue381-20261130/windows-import-coff-failure-9f0aaf30/retained-local-coff-failure.zip'
        assert hashlib.sha256(path.read_bytes()).hexdigest() == '36ec99162ccbf3cad06ff2115fc5609bf18f74b7189cfe49b0a0008f9790968e'
        with zipfile.ZipFile(path) as archive:
            cls.old = archive.read('derived/revenge.lib')
        assert hashlib.sha256(cls.old).hexdigest() == debug.DISCLOSURE['sourceWitnessLibrarySha256']
        cls.table = json.loads((HERE/'revenge-export-contract.json').read_bytes())
        cls.descriptors = []
        for entry in debug.describe_descriptors(cls.old):
            offset = entry['memberOffset']
            size = int(cls.old[offset+48:offset+58])
            cls.descriptors.append(cls.old[offset+60:offset+60+size])
        cls.model = named_model(cls.descriptors, cls.table)

    def test_synthetic_named_model_passes_only_explicit_exact_profile(self):
        result = contract.validate_archive(self.model, self.table, descriptor_metadata=dict(debug.DISCLOSURE))
        self.assertEqual(result['imports'], 190)
        self.assertTrue(result['namedImportsOnly'])
        self.assertFalse(result['implementationRebuilt'])
        self.assertEqual(result['descriptorMetadata']['descriptorCount'], 3)
        with self.assertRaisesRegex(ValueError, 'Unexpected implementation section'):
            contract.validate_archive(self.model, self.table)

    def test_real_old_quoted_ordinal_library_still_fails_after_metadata(self):
        debug.check_proposed_envelope(debug.describe_descriptors(self.old))
        with self.assertRaisesRegex(ValueError, 'Missing/extra import name'):
            contract.validate_archive(self.old, self.table, descriptor_metadata=dict(debug.DISCLOSURE))

    def test_synthetic_correct_names_but_ordinal_binding_still_fails(self):
        model = named_model(self.descriptors, self.table, first_name_type=0)
        with self.assertRaisesRegex(ValueError, 'complete named export'):
            contract.validate_archive(model, self.table, descriptor_metadata=dict(debug.DISCLOSURE))

    def test_exact_profile_and_original_pe_count_required(self):
        for key in debug.DISCLOSURE:
            bad = dict(debug.DISCLOSURE)
            bad[key] = 'unqualified'
            with self.subTest(key=key), self.assertRaisesRegex(ValueError, 'Exact frozen'):
                contract.validate_archive(self.model, self.table, descriptor_metadata=bad)
        with self.assertRaisesRegex(ValueError, 'Exact frozen'):
            debug.validate_disclosure(dict(debug.DISCLOSURE, debugBytesEach=65.0))
        for table in [dict(self.table, sha256='0'*64), dict(self.table, exports=self.table['exports'][:-1])]:
            with self.assertRaisesRegex(ValueError, 'original PE/count'):
                contract.validate_archive(self.model, table, descriptor_metadata=dict(debug.DISCLOSURE))

    def test_changed_debug_byte_relocation_or_public_section_rejected(self):
        for change in ['byte', 'relocation', 'public']:
            objects = list(self.descriptors)
            body = bytearray(objects[0])
            raw = struct.unpack_from('<I', body, 20+20)[0]
            if change == 'byte':
                body[raw] ^= 1
            elif change == 'relocation':
                # Real idata relocation records, now incorrectly assigned to debug.
                pointer = struct.unpack_from('<I', body, 60+24)[0]
                count = struct.unpack_from('<H', body, 60+32)[0]
                self.assertGreater(count, 0)
                struct.pack_into('<I', body, 20+24, pointer)
                struct.pack_into('<H', body, 20+32, count)
            else:
                ptr, count = struct.unpack_from('<II', body, 8)
                public = next(ptr+18*n for n in range(count)
                              if body[ptr+18*n+16] == 2 and struct.unpack_from('<h', body, ptr+18*n+12)[0] > 0)
                struct.pack_into('<h', body, public+12, 1)
            objects[0] = bytes(body)
            model = named_model(objects, self.table)
            with self.subTest(change=change), self.assertRaises(ValueError):
                contract.validate_archive(model, self.table, descriptor_metadata=dict(debug.DISCLOSURE))

    def test_missing_or_wrong_request_disclosure_fails_before_tool_or_output(self):
        for disclosure in [None, {}, dict(debug.DISCLOSURE, libToolSha256='0'*64),
                           dict(debug.DISCLOSURE, linkToolSha256='0'*64),
                           dict(debug.DISCLOSURE, unexpected=True)]:
            # Unit-test request only; all processes/output creation are forbidden.
            request = {'enabled': True, 'mode': 'derive-import-library-only', 'allocationReference': 'UNIT-TEST-ONLY',
                       'nonce': '381-unit-test-not-an-allocation', 'startEpoch': 1000,
                       'criticalQueueReviewedAtEpoch': 1000, 'toolDeadlineEpoch': 1120,
                       'finalDeadlineEpoch': 1300, 'frozenSourceCommit': '0'*40,
                       'sourceSha256': dict.fromkeys(windows_import.FILES, '0'*64), 'descriptorMetadata': disclosure}
            with tempfile.TemporaryDirectory() as directory:
                path = Path(directory)/'request.json'
                path.write_text(json.dumps(request))
                with patch.object(sys, 'argv', ['windows_import.py', str(path)]), \
                        patch.dict(os.environ, OOS_381_INPUT_NONCE=request['nonce']), \
                        patch.object(windows_import.platform, 'system', return_value='Windows'), \
                        patch.object(windows_import.platform, 'machine', return_value='AMD64'), \
                        patch.object(windows_import.time, 'time', return_value=1000), \
                        patch.object(windows_import.subprocess, 'check_output', side_effect=AssertionError('process')), \
                        patch.object(windows_import.subprocess, 'run', side_effect=AssertionError('tool')), \
                        patch.object(Path, 'mkdir', side_effect=AssertionError('output')):
                    with self.assertRaisesRegex(ValueError, 'Exact frozen'):
                        windows_import.main()

    def test_disclosure_sources_are_frozen_and_stock_request_stays_disabled(self):
        self.assertEqual(len(windows_import.FILES), 11)
        self.assertTrue({'descriptor_debug_proposal.py', 'descriptor-debug.disabled.json',
                         'descriptor-hook-review.md'} <= set(windows_import.FILES))
        self.assertEqual(debug.DISCLOSURE['libToolSha256'], windows_import.LIB_SHA)
        self.assertEqual(debug.DISCLOSURE['linkToolSha256'], windows_import.LINK_SHA)
        self.assertEqual(debug.DISCLOSURE['originalDllSha256'], windows_import.DLL_SHA)
        request = json.loads((HERE/'windows-import.disabled.json').read_bytes())
        self.assertFalse(request['enabled'])
        self.assertIsNone(request['descriptorMetadata'])
        policy = json.loads((HERE/'descriptor-debug.disabled.json').read_bytes())
        self.assertFalse(policy['enabled'])
        self.assertEqual(policy['profile'], debug.DISCLOSURE['profile'])
        for key, field in {'pinnedLibSha256': 'libToolSha256', 'pinnedLinkSha256': 'linkToolSha256'}.items():
            self.assertEqual(policy[key], debug.DISCLOSURE[field])


if __name__ == '__main__':
    unittest.main()
