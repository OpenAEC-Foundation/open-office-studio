"""Read-only Cargo-install provenance + supported CLI contract. No subprocess/app execution."""
import hashlib,json,pathlib,re,tomllib
KEY='tauri-driver 2.1.0 (registry+https://github.com/rust-lang/crates.io-index)'

def sha(raw):return hashlib.sha256(raw).hexdigest()

def decode(raw):
    def pairs(xs):
        value={}
        for k,v in xs:
            assert k not in value,'Duplicate provenance key';value[k]=v
        return value
    return json.loads(raw,object_pairs_hook=pairs)

def read_file(path,maximum):
    path=pathlib.Path(path);assert path.is_file() and not path.is_symlink()
    with path.open('rb') as f:
        import os
        before=os.fstat(f.fileno());assert 0<=before.st_size<=maximum
        raw=f.read(maximum+1);after=os.fstat(f.fileno())
    assert len(raw)<=maximum and (before.st_dev,before.st_ino,before.st_size,before.st_mtime_ns)==(after.st_dev,after.st_ino,after.st_size,after.st_mtime_ns)
    current=path.stat();assert (current.st_dev,current.st_ino,current.st_size,current.st_mtime_ns)==(after.st_dev,after.st_ino,after.st_size,after.st_mtime_ns) and not path.is_symlink()
    return raw

def command_receipt(raw,argv,stdout,stderr):
    value=decode(raw);assert value['argv']==argv,'Wrong owned install/help command'
    for key in ['normal','acknowledged','ownershipQualified','ownedRootExitObserved','leaseClosed']:assert value.get(key) is True,'Incomplete owned command '+key
    assert type(value.get('exitCode')) is int and type(value.get('actualReturnCode')) is int and value['exitCode']==value['actualReturnCode']==0
    assert value.get('remaining')==value.get('postCommandScopeSurvivors')==[]
    assert value['stdoutSha256']==sha(stdout) and value['stderrSha256']==sha(stderr),'Changed command logs'
    return value

def help_contract(code,stdout,stderr):
    assert type(code) is int and code==0,'Supported --help failed'
    assert isinstance(stdout,bytes) and isinstance(stderr,bytes) and len(stdout)+len(stderr)<=32768
    text=(stdout+b'\n'+stderr).decode('utf-8',errors='strict')
    assert 'Error:' not in text and '--version' not in text
    for token in ['USAGE: tauri-driver [FLAGS] [OPTIONS]','-h, --help','--port NUMBER','--native-port NUMBER','--native-host HOST','--native-driver PATH']:assert token in text,'Missing supported CLI token '+token
    return dict(exitCode=0,stdoutSHA256=sha(stdout),stderrSHA256=sha(stderr))

def validate_install(parts,binary_path,install_root,expected_binary_sha,expected_rustc):
    assert re.fullmatch('[a-f0-9]{64}',expected_binary_sha or '') and isinstance(expected_rustc,str) and expected_rustc.startswith('rustc ')
    crates=decode(parts['crates2']);legacy=tomllib.loads(parts['crates1'].decode())
    assert set(crates)=={'installs'} and set(crates['installs'])=={KEY},'Wrong installed crate/version/registry'
    entry=crates['installs'][KEY]
    expected=dict(version_req='=2.1.0',bins=['tauri-driver'],features=[],all_features=False,no_default_features=False,profile='release',target='x86_64-unknown-linux-gnu')
    assert set(entry)==set(expected)|{'rustc'}
    for k,v in expected.items():assert type(entry[k]) is type(v) and entry[k]==v,'Unexpected Cargo install '+k
    assert entry['rustc'].splitlines()[0]==expected_rustc,'Wrong fresh compiler provenance'
    assert legacy=={'v1':{KEY:['tauri-driver']}},'Disagreeing Cargo metadata'
    binary=parts['binary'];assert len(binary)>=64 and binary[:6]==b'\x7fELF\x02\x01' and int.from_bytes(binary[18:20],'little')==62
    assert sha(binary)==expected_binary_sha,'Wrong actual installed driver binary'
    argv=['cargo','install','tauri-driver','--version','2.1.0','--locked','--root',str(install_root)]
    command_receipt(parts['installReceipt'],argv,parts['installStdout'],parts['installStderr'])
    assert b'Installed package `tauri-driver v2.1.0` (executable `tauri-driver`)' in re.sub(rb'\x1b\[[0-9;]*m',b'',parts['installStderr']),'Missing exact installed-package log witness' # Raw log hash remains unchanged; only standard Cargo SGR is ignored for this token.
    return dict(schema='TAURI_DRIVER_CARGO_PROVENANCE_V1',crate='tauri-driver',version='2.1.0',registry='https://github.com/rust-lang/crates.io-index',target=entry['target'],profile=entry['profile'],compiler=expected_rustc,binaryPath=str(binary_path),binarySHA256=sha(binary),binaryBytes=len(binary),witnesses={k:dict(bytes=len(v),sha256=sha(v)) for k,v in parts.items() if k!='binary' and not k.startswith('help')},qualification='Owned Cargo install receipt and matching metadata/binary; not an independent reproducible build')

def validate_provenance(parts,binary_path,install_root,expected_binary_sha,expected_rustc,fresh_help=None):
    value=validate_install(parts,binary_path,install_root,expected_binary_sha,expected_rustc)
    command_receipt(parts['helpReceipt'],[str(binary_path),'--help'],parts['helpStdout'],parts['helpStderr'])
    help_value=help_contract(0,parts['helpStdout'],parts['helpStderr'])
    if fresh_help is not None:assert help_contract(*fresh_help)==help_value,'Changed supported driver help'
    value['witnesses']={k:dict(bytes=len(v),sha256=sha(v)) for k,v in parts.items() if k!='binary'}
    value['supportedHelp']=help_value
    return value

def qualify_driver(output,binary_path,expected_binary_sha,expected_rustc,fresh_help=None):
    output=pathlib.Path(output).resolve(strict=True);install_root=output/'tools';binary_path=pathlib.Path(binary_path)
    assert binary_path.is_absolute() and binary_path==install_root/'bin/tauri-driver' and binary_path.resolve(strict=True)==binary_path,'Not the private installed driver'
    files=dict(crates2=install_root/'.crates2.json',crates1=install_root/'.crates.toml',binary=binary_path,installReceipt=output/'commands/tauri-driver.json',installStdout=output/'commands/tauri-driver.stdout',installStderr=output/'commands/tauri-driver.stderr',helpReceipt=output/'commands/tauri-driver-help.json',helpStdout=output/'commands/tauri-driver-help.stdout',helpStderr=output/'commands/tauri-driver-help.stderr')
    parts={name:read_file(path,32*1024*1024 if name=='binary' else 2*1024*1024) for name,path in files.items()}
    return validate_provenance(parts,binary_path,install_root,expected_binary_sha,expected_rustc,fresh_help)
