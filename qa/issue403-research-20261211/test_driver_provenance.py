"""Pure real-validator controls. Synthetic byte fixtures; no driver/ELF/process execution."""
import copy,hashlib,json,pathlib,tempfile,unittest
from driver_provenance import KEY,decode,help_contract,qualify_driver,validate_provenance,read_file
sha=lambda b:hashlib.sha256(b).hexdigest()
RUST='rustc 1.100.1 (20ddd0171 2026-11-25)'
HELP=b'USAGE: tauri-driver [FLAGS] [OPTIONS]\nFLAGS:\n-h, --help\nOPTIONS:\n--port NUMBER\n--native-port NUMBER\n--native-host HOST\n--native-driver PATH\n'
def receipt(argv,out,err):return json.dumps(dict(argv=argv,normal=True,acknowledged=True,ownershipQualified=True,ownedRootExitObserved=True,leaseClosed=True,exitCode=0,actualReturnCode=0,remaining=[],postCommandScopeSurvivors=[],stdoutSha256=sha(out),stderrSha256=sha(err))).encode()
def fixture(output):
    root=output/'tools';binary=root/'bin/tauri-driver';elf=bytearray(64);elf[:6]=b'\x7fELF\x02\x01';elf[18:20]=(62).to_bytes(2,'little')
    entry=dict(version_req='=2.1.0',bins=['tauri-driver'],features=[],all_features=False,no_default_features=False,profile='release',target='x86_64-unknown-linux-gnu',rustc=RUST+'\nbinary: rustc\n')
    out=b'';err=b'Installed package `tauri-driver v2.1.0` (executable `tauri-driver`)\n'
    parts=dict(crates2=json.dumps({'installs':{KEY:entry}}).encode(),crates1=('[v1]\n'+json.dumps(KEY)+' = ["tauri-driver"]\n').encode(),binary=bytes(elf),installStdout=out,installStderr=err,helpStdout=HELP,helpStderr=b'')
    parts['installReceipt']=receipt(['cargo','install','tauri-driver','--version','2.1.0','--locked','--root',str(root)],out,err)
    parts['helpReceipt']=receipt([str(binary),'--help'],HELP,b'')
    return parts,binary,root
class Provenance(unittest.TestCase):
    def setUp(self):self.output=pathlib.Path('/model/own-output');self.parts,self.binary,self.root=fixture(self.output);self.digest=sha(self.parts['binary'])
    def qualify(self,parts=None,fresh=None):return validate_provenance(parts or self.parts,self.binary,self.root,self.digest,RUST,fresh)
    def test_actual_provenance_positive_binds_registry_version_features_compiler_binary_and_help(self):
        value=self.qualify();self.assertEqual(value['version'],'2.1.0');self.assertEqual(value['binarySHA256'],self.digest);self.assertEqual(value['supportedHelp']['exitCode'],0)
        colored={**self.parts,'installStderr':b'\x1b[1m\x1b[92mInstalled\x1b[0m package `tauri-driver v2.1.0` (executable `tauri-driver`)\n'}
        command=decode(colored['installReceipt']);command['stderrSha256']=sha(colored['installStderr']);colored['installReceipt']=json.dumps(command).encode();self.qualify(colored)
    def test_actual_metadata_rejects_wrong_version_registry_features_target_compiler(self):
        for key,bad in [('version_req','=2.0.0'),('bins',['other']),('features',['other']),('all_features',True),('no_default_features',True),('profile','debug'),('target','aarch64-unknown-linux-gnu'),('rustc','rustc other')]:
            value=decode(self.parts['crates2']);value['installs'][KEY][key]=bad;parts={**self.parts,'crates2':json.dumps(value).encode()}
            with self.subTest(key=key),self.assertRaises(AssertionError):self.qualify(parts)
        for key in [KEY.replace('2.1.0','2.0.0'),KEY.replace('crates.io-index','foreign-index')]:
            value=decode(self.parts['crates2']);parts={**self.parts,'crates2':json.dumps({'installs':{key:value['installs'][KEY]}}).encode()}
            with self.assertRaises(AssertionError):self.qualify(parts)
    def test_actual_metadata_rejects_disagreement_or_duplicate_forged_records(self):
        for raw in [b'[v1]\n',self.parts['crates1'].replace(b'2.1.0',b'2.0.0')]:
            with self.assertRaises(AssertionError):self.qualify({**self.parts,'crates1':raw})
        with self.assertRaises(AssertionError):decode(b'{"installs":{},"installs":{}}')
    def test_actual_driver_binary_hash_and_machine_gate_reject_changed_bytes(self):
        for raw in [self.parts['binary']+b'changed',b'not an ELF',bytes(64)]:
            with self.assertRaises(AssertionError):self.qualify({**self.parts,'binary':raw})
    def test_actual_install_receipt_refuses_wrong_argv_unclosed_lease_and_changed_logs(self):
        for key,bad in [('argv',['cargo','install','tauri-driver']),('normal',False),('acknowledged',False),('ownershipQualified',False),('ownedRootExitObserved',False),('leaseClosed',False),('exitCode',1),('actualReturnCode',1),('remaining',[{}]),('postCommandScopeSurvivors',[{}]),('stderrSha256','a'*64)]:
            record=decode(self.parts['installReceipt']);record[key]=bad
            with self.subTest(key=key),self.assertRaises(AssertionError):self.qualify({**self.parts,'installReceipt':json.dumps(record).encode()})
        with self.assertRaises(AssertionError):self.qualify({**self.parts,'installStderr':b'forged success'})
    def test_actual_supported_help_requires_success_and_rejects_old_version_failure(self):
        for args in [(1,b'',b'Error: unused arguments left: ["--version"]\n'+HELP),(0,b'unknown',b''),(0,HELP,b'Error: failed')]:
            with self.assertRaises(AssertionError):help_contract(*args)
        record=decode(self.parts['helpReceipt']);record['argv'][-1]='--version'
        with self.assertRaises(AssertionError):self.qualify({**self.parts,'helpReceipt':json.dumps(record).encode()})
    def test_actual_fresh_native_help_deepmatches_qualified_supported_output(self):
        self.qualify(fresh=(0,HELP,b''))
        for fresh in [(1,HELP,b''),(0,HELP+b'changed\n',b''),(0,HELP,b'changed\n')]:
            with self.assertRaises(AssertionError):self.qualify(fresh=fresh)
    def test_actual_reader_rechecks_real_temp_metadata_and_binary_without_execution(self):
        with tempfile.TemporaryDirectory(prefix='issue403-driver-provenance-') as name:
            output=pathlib.Path(name);parts,binary,root=fixture(output);(root/'bin').mkdir(parents=True);(output/'commands').mkdir()
            names=dict(crates2=root/'.crates2.json',crates1=root/'.crates.toml',binary=binary,installReceipt=output/'commands/tauri-driver.json',installStdout=output/'commands/tauri-driver.stdout',installStderr=output/'commands/tauri-driver.stderr',helpReceipt=output/'commands/tauri-driver-help.json',helpStdout=output/'commands/tauri-driver-help.stdout',helpStderr=output/'commands/tauri-driver-help.stderr')
            for key,path in names.items():path.write_bytes(parts[key])
            expected=sha(parts['binary']);value=qualify_driver(output,binary,expected,RUST,(0,HELP,b''));self.assertEqual(value['binarySHA256'],expected)
            names['crates2'].write_bytes(parts['crates2'].replace(b'=2.1.0',b'=2.0.0'))
            with self.assertRaises(AssertionError):qualify_driver(output,binary,expected,RUST)
            names['crates2'].write_bytes(parts['crates2']);binary.write_bytes(parts['binary']+b'changed')
            with self.assertRaises(AssertionError):qualify_driver(output,binary,expected,RUST)
    def test_actual_reader_limits_do_not_accept_oversized_metadata(self):
        with tempfile.TemporaryDirectory(prefix='issue403-driver-bound-') as name:
            path=pathlib.Path(name)/'model';path.write_bytes(b'1234')
            self.assertEqual(read_file(path,4),b'1234')
            with self.assertRaises(AssertionError):read_file(path,3)
if __name__=='__main__':unittest.main()
