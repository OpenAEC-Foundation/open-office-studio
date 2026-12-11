"""Actual bounded index-contract functions; synthetic producer models, never native PASS."""
import base64,copy,hashlib,json,pathlib,tempfile,unittest,tomllib
from unittest.mock import patch
import index_contract as c
from test_driver_provenance import receipt
H=lambda b:hashlib.sha256(b).hexdigest()
def fixture_contract(index=None,module=b'// fixture only'):
    index=index or b'<html><head><script type="module" src="/assets/frozen.js"></script></head><body></body></html>'
    base=dict(moduleLiteral='/assets/frozen.js',indexSha256=H(index),indexBase64=base64.b64encode(index).decode(),moduleSha256=H(module))
    package=dict(sourceCommit='a'*40,sourceTree='b'*40,version='2026.50.1',identity='org.openaec.office-studio.qa403',traceFlag='1',debSha256='c'*64,elfSha256='d'*64)
    source=dict(providers=dict(schema='ALL_LOCK_PLUS_CHAIN_ARCHIVES_V1',totalPackages=54,treeSHA256='e'*64),sourceCommit=package['sourceCommit'],sourceTree=package['sourceTree'],files={p:'e'*64 for p in c.SOURCE_PATHS},target='x86_64-unknown-linux-gnu',pattern='brownfield',dev=False,compression='NOT_EXTRACTED_DECODED_WIRE_ONLY')
    features=dict(packages={'tauri':{'features':['compression','custom-protocol'],'artifacts':{'src-tauri/target/release/deps/tauri.rlib':'f'*64}},'tauri-codegen':{'features':['compression'],'artifacts':{'src-tauri/target/release/deps/tauri_codegen.rlib':'f'*64}}},compression=True,compilerOutputSHA256='f'*64)
    derived=dict(mode=c.MODE,compression='NOT_EXTRACTED_DECODED_WIRE_ONLY',source=source,nonce='0'*32,features=features,toolSHA256='f'*64,commands={n:{k:'f'*64 for k in ['receipt','stdout','stderr']} for n in ['index-helper-build','index-helper-derive']},built=base,embedded=dict(base64=base64.b64encode(index).decode(),sha256=H(index),bytes=len(index)))
    return c.bind(base,derived,package),package,module
class Contract(unittest.TestCase):
    def test_actual_constructor_and_wire_keep_original_and_exact_derived_separate(self):
        contract,package,module=fixture_contract();self.assertEqual(c.wire_bytes(contract),base64.b64decode(contract['indexBase64']));self.assertEqual(contract['packageBinding']['elfSha256'],package['elfSha256'])
    def test_missing_unknown_or_changed_producer_fields_cannot_make_a_wire_contract(self):
        original,package,_=fixture_contract()
        for field in list(original['derivation']):
            value=copy.deepcopy(original);value['derivation'].pop(field)
            with self.subTest(field=field),self.assertRaises((AssertionError,KeyError)):c.wire_bytes(value)
        for field,value in [('mode','GENERIC_NORMALIZE'),('compression','brotli')]:
            changed=copy.deepcopy(original);changed['derivation'][field]=value
            with self.assertRaises(AssertionError):c.wire_bytes(changed)
    def test_wrong_source_elf_original_derived_or_module_bindings_stop(self):
        original,package,_=fixture_contract()
        for kind in ['source','elf','built','embedded','module']:
            value=copy.deepcopy(original)
            if kind=='source':value['derivation']['source']['sourceTree']='0'*40
            elif kind=='elf':value['packageBinding']['elfSha256']='invalid'
            elif kind=='built':value['indexSha256']='0'*64
            elif kind=='embedded':value['embeddedIndex']['base64']=base64.b64encode(b'changed').decode()
            else:value['moduleLiteral']='/assets/foreign.js'
            with self.subTest(kind=kind),self.assertRaises(AssertionError):c.wire_bytes(value)
    def test_whole_html_tokens_nonce_style_http_inline_and_invalid_utf8_refuse(self):
        base=b'<html><script type="module" src="/assets/frozen.js"></script><body></body></html>'
        for value in [base+b'__TAURI_SCRIPT_NONCE__',base.replace(b'<body>',b'<body><!--__TAURI_STYLE_NONCE__-->'),base.replace(b'<body>',b'<body nonce="x">'),base.replace(b'<body>',b'<style>x</style><body>'),base.replace(b'/assets/frozen.js',b'https://example.invalid/x.js'),base+b'\xff',base+b' '*65536]:
            with self.assertRaises(AssertionError if b'\xff' not in value else UnicodeDecodeError):c.domain(value,'/assets/frozen.js')
    def test_actual_config_rejects_unknown_linux_override_isolation_and_lock_change(self):
        root=pathlib.Path(__file__).resolve().parents[2];load=lambda p:json.loads((root/p).read_bytes());toml=lambda p:tomllib.loads((root/p).read_text());args=[load('src-tauri/tauri.conf.json'),load('src-tauri/tauri.linux.conf.json'),load('qa/issue403-research-20261211/overlay.proposed.json'),toml('src-tauri/Cargo.toml'),toml(c.MINI+'/Cargo.toml'),toml('src-tauri/Cargo.lock'),toml(c.MINI+'/Cargo.lock'),(root/'src-tauri/src/main.rs').read_text()]
        c.supported_config(*args)
        for kind in ['linux','csp','isolation','lock','handler']:
            value=copy.deepcopy(args)
            if kind=='linux':value[1]['app']={'security':{}}
            elif kind=='csp':value[0]['app']['security']['csp']=None
            elif kind=='isolation':value[3]['dependencies']['tauri']['features']=['isolation']
            elif kind=='lock':next(p for p in value[5]['package'] if p['name']=='dom_query')['version']='0.29.0'
            else:value[7]+='\n on_web_resource_request'
            with self.assertRaises(AssertionError):c.supported_config(*value)
    def artifacts(self,root):
        rows=[]
        for name,version,features in [('tauri','2.12.4',['compression','custom-protocol']),('tauri-codegen','2.7.3',['compression'])]:
            file=root/'src-tauri/target/release/deps'/(name+'.rlib');file.parent.mkdir(parents=True,exist_ok=True);file.write_bytes(b'compiler model')
            rows.append(dict(reason='compiler-artifact',package_id='registry+https://github.com/rust-lang/crates.io-index#'+name+'@'+version,target={'name':name.replace('-','_'),'kind':['lib']},profile={'debug_assertions':False},features=features,filenames=[str(file)]))
        return rows
    def test_actual_compiler_collector_refuses_missing_duplicate_dev_and_compression_mismatch(self):
        with tempfile.TemporaryDirectory() as name:
            root=pathlib.Path(name);rows=self.artifacts(root);raw=lambda v:b'\n'.join(json.dumps(x).encode() for x in v);self.assertTrue(c.compiler_features(raw(rows),root)['compression'])
            for kind in ['missing','duplicate','dev','compression','custom']:
                value=copy.deepcopy(rows)
                if kind=='missing':value.pop()
                elif kind=='duplicate':value.append(value[0])
                elif kind=='dev':value[0]['profile']['debug_assertions']=True
                elif kind=='compression':value[1]['features']=[]
                else:value[0]['features']=['compression']
                with self.assertRaises(AssertionError):c.compiler_features(raw(value),root)
    def test_actual_derivation_reader_joins_temp_outputs_receipts_and_package_and_refuses_mutations(self):
        template,package,module=fixture_contract();base=template['derivation']['built'];source=template['derivation']['source']
        with tempfile.TemporaryDirectory() as name:
            root=pathlib.Path(name);out=root/'.local/issue403-ci';work=out/'index-contract';work.mkdir(parents=True);(out/'commands').mkdir();(root/'dist/assets').mkdir(parents=True)
            (root/'dist/index.html').write_bytes(base64.b64decode(base['indexBase64']));(root/'dist/assets/frozen.js').write_bytes(module);(work/'embedded-index.html').write_bytes(base64.b64decode(base['indexBase64']))
            binary=bytearray(64);binary[:6]=b'\x7fELF\x02\x01';binary[18:20]=(62).to_bytes(2,'little');tool=out/'index-qualifier-target/debug/native-index-qualifier';tool.parent.mkdir(parents=True);tool.write_bytes(binary)
            rows=self.artifacts(root);(out/'commands/suite-deb-build.stdout').write_bytes(b'\n'.join(json.dumps(x).encode() for x in rows))
            commands={'index-helper-build':['cargo','build','--offline','--locked','--manifest-path',str(root/c.MINI/'Cargo.toml'),'--target-dir',str(out/'index-qualifier-target')],'index-helper-derive':[str(tool),str(root/'dist/index.html'),str(work/'embedded-index.html'),base['moduleLiteral']]}
            for label,argv in commands.items():
                stdout=(b'INDEX_CONTRACT_V1 '+base64.b64decode(base['indexBase64']).hex().encode()+b' '+base64.b64decode(base['indexBase64']).hex().encode()+b'\n') if label=='index-helper-derive' else b''
                (out/('commands/'+label+'.stdout')).write_bytes(stdout);(out/('commands/'+label+'.stderr')).write_bytes(b'');(out/('commands/'+label+'.json')).write_bytes(receipt(argv,stdout,b''))
            with patch.object(c,'source_snapshot',return_value=source):
                derived=c.derive(root,base,'0'*32);contract=c.bind(base,derived,package);c.validate_package(contract,package,root,'0'*32)
                for path,changed in [(work/'embedded-index.html',b'changed'),(root/'dist/index.html',b'changed'),(root/'dist/assets/frozen.js',b'changed'),(out/'commands/index-helper-derive.json',b'{}')]:
                    original=path.read_bytes();path.write_bytes(changed)
                    with self.assertRaises((AssertionError,KeyError)):c.validate_package(contract,package,root,'0'*32)
                    path.write_bytes(original)
                with self.assertRaises(AssertionError):c.validate_package(contract,package,root,'1'*32)
    def test_actual_runtime_package_rederivation_refuses_missing_stale_or_altered_records(self):
        contract,package,_=fixture_contract()
        with patch.object(c,'derive',return_value=contract['derivation']):
            c.validate_package(contract,package,'not-used','0'*32)
            with self.assertRaises(AssertionError):c.validate_package(contract,{**package,'elfSha256':'e'*64},'not-used','0'*32)
            with self.assertRaises(AssertionError):c.validate_package(contract,package,'not-used','1'*32)
        stale=copy.deepcopy(contract['derivation']);stale['source']['sourceTree']='1'*40
        with patch.object(c,'derive',return_value=stale),self.assertRaises(AssertionError):c.validate_package(contract,package,'not-used','0'*32)
        with patch.object(c,'derive',side_effect=FileNotFoundError('missing current output')),self.assertRaises(FileNotFoundError):c.validate_package(contract,package,'not-used','0'*32)
if __name__=='__main__':unittest.main()
