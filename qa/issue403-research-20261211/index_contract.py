"""Fail-closed decoded-wire serializer contract. No asset extraction, normalization or authority."""
import base64,hashlib,json,os,pathlib,re,subprocess,tomllib,tarfile,io
from driver_provenance import command_receipt
MODE='PINNED_SERIALIZER_CSP_NOOP_V1'
CI='qa/issue403-ci-20261211'
MINI=CI+'/index-qualifier'
TOKENS=[b'__TAURI_SCRIPT_NONCE__',b'__TAURI_STYLE_NONCE__']
SOURCE_PATHS=['src-tauri/tauri.conf.json','src-tauri/tauri.linux.conf.json','src-tauri/Cargo.toml','src-tauri/Cargo.lock','src-tauri/src/main.rs','qa/issue403-research-20261211/overlay.proposed.json',MINI+'/Cargo.toml',MINI+'/Cargo.lock',MINI+'/src/main.rs',CI+'/serializer-sources.json']
PKG_KEYS=['sourceCommit','sourceTree','version','identity','traceFlag','debSha256','elfSha256']
sha=lambda b:hashlib.sha256(b).hexdigest()

def read(path,maximum=8*1024*1024):
    p=pathlib.Path(path);assert p.is_file() and not p.is_symlink()
    with p.open('rb') as f:
        a=os.fstat(f.fileno());assert a.st_size<=maximum;data=f.read(maximum+1);b=os.fstat(f.fileno())
    c=p.stat();assert len(data)<=maximum and (a.st_dev,a.st_ino,a.st_size,a.st_mtime_ns)==(b.st_dev,b.st_ino,b.st_size,b.st_mtime_ns)==(c.st_dev,c.st_ino,c.st_size,c.st_mtime_ns)
    return data

def domain(raw,literal):
    assert 0<len(raw)<=65536;raw.decode('utf-8',errors='strict')
    assert not any(token in raw for token in TOKENS),'Unknown whole-HTML nonce replacement'
    assert re.fullmatch(r'/assets/[A-Za-z0-9_.-]+\.js',literal)
    text=raw.decode();assert len(re.findall(r'<script\b',text,re.I))==1 and not re.search(r'<style\b|\bnonce\s*=|http-equiv\s*=',text,re.I),'Unsupported CSP/runtime HTML mutation domain'
    found=re.findall(r'<script\b[^>]*\btype="module"[^>]*\bsrc="([^"]+)"',text,re.I);assert found==[literal],'Unknown module shape/literal'
    return raw

def supported_config(base,linux,overlay,cargo,mini,lock,mini_lock,main):
    assert isinstance(base['app']['security']['csp'],str) and base['app']['security']['csp']
    security=base['app']['security'];assert security.get('pattern',{'use':'brownfield'})=={'use':'brownfield'} and security.get('dangerousDisableAssetCspModification',False) is False
    assert set(linux)<= {'bundle'} and 'security' not in overlay.get('app',{}),'Unknown effective target/QA CSP override'
    assert cargo['dependencies']['tauri'].get('features',[])==[] and 'isolation' not in cargo.get('features',{})
    assert mini['dependencies']['dom_query']=={'version':'=0.28.0','default-features':False}
    pins={'tauri':'2.12.4','tauri-codegen':'2.7.3','tauri-utils':'2.10.2','dom_query':'0.28.0','html5ever':'0.39.0'}
    for name,version in pins.items():assert [p['version'] for p in lock['package'] if p['name']==name]==[version]
    known={(p['name'],p['version'],p.get('source')):p.get('checksum') for p in lock['package']}
    for p in mini_lock['package']:
        if p.get('source'):assert known.get((p['name'],p['version'],p['source']))==p.get('checksum') and p.get('checksum')
        else:assert p['name']=='native-index-qualifier' and p['version']=='0.0.0'
    assert not re.search(r'register_(?:asynchronous_)?uri_scheme_protocol|on_web_resource_request|\.assets\(',main),'Custom native asset handler unsupported'

def validate_providers(root,lock):
    root=pathlib.Path(root);pins=json.loads(read(root/CI/'serializer-sources.json'));assert pins['schema']=='PINNED_SERIALIZER_SOURCES_V1' and pins['registryDir']=='index.crates.io-1949cf8c6b5b557f'
    assert {p['name'] for p in pins['packages']}=={'tauri','tauri-codegen','tauri-utils','dom_query','html5ever'} and len(pins['packages'])==5
    home=pathlib.Path(os.environ.get('CARGO_HOME',str(pathlib.Path.home()/'.cargo')));known={(p['name'],p['version']):p.get('checksum') for p in lock['package']}
    mini=tomllib.loads(read(root/MINI/'Cargo.lock').decode());required={}
    for item in [*mini['package'],*pins['packages']]:
        if item.get('source') or item.get('name') in {p['name'] for p in pins['packages']}:
            key=item['name'],item['version'];assert known.get(key)==item.get('checksum') and item.get('checksum');required[key]=item['checksum']
    assert required,'Empty provider graph'
    rows=[];total=0;count=0
    for (name,version),checksum in sorted(required.items()):
        package=name+'-'+version;archive=read(home/'registry/cache'/pins['registryDir']/(package+'.crate'),32*1024*1024);assert sha(archive)==checksum,'Wrong provider archive'
        source=home/'registry/src'/pins['registryDir']/package;assert source.is_dir() and not source.is_symlink();expected={}
        with tarfile.open(fileobj=io.BytesIO(archive),mode='r:gz') as tar:
            seen=set()
            for member in tar:
                path=pathlib.PurePosixPath(member.name);assert not path.is_absolute() and '..' not in path.parts and '\\' not in member.name and path.parts[0]==package
                relative=pathlib.PurePosixPath(*path.parts[1:]);name_in=relative.as_posix();assert name_in not in seen;seen.add(name_in)
                if member.isdir():continue
                assert member.isfile() and member.size<=8*1024*1024,'Unsupported provider archive entry'
                count+=1;total+=member.size;assert count<=30000 and total<=128*1024*1024,'Bounded provider graph'
                data=tar.extractfile(member).read();target=source.joinpath(*relative.parts)
                for parent in [target.parent,*target.parent.parents]:
                    if parent==source.parent:break
                    assert not parent.is_symlink(),'Provider parent symlink'
                assert read(target,8*1024*1024)==data,'Changed provider file '+package+'/'+name_in;expected[name_in]=sha(data)
        actual=set();walked=0
        for path in source.rglob('*'):
            walked+=1;assert walked<=10000,'Bounded provider tree'
            assert not path.is_symlink(),'Provider extra symlink'
            if path.is_file():actual.add(path.relative_to(source).as_posix())
        extras=actual-set(expected);assert extras<={'.cargo-ok','.cargo-checksum.json'},'Unlisted provider files'
        if '.cargo-ok' in extras:assert json.loads(read(source/'.cargo-ok',128))=={'v':1},'Unknown Cargo extraction marker'
        if '.cargo-checksum.json' in extras:
            value=json.loads(read(source/'.cargo-checksum.json',4*1024*1024));assert value['package']==checksum and value['files']==expected,'Wrong Cargo file checksums'
        assert set(expected)<=actual,'Missing provider source'
        rows.append(dict(package=package,archiveSHA256=checksum,files=len(expected),treeSHA256=sha(json.dumps(expected,sort_keys=True).encode())))
    # No missing-target fallback: even uncompiled target providers must exist or this source-only lane is NOT_READY.
    return dict(schema='ALL_LOCK_PLUS_CHAIN_ARCHIVES_V1',packages=rows,totalPackages=len(rows),files=count,bytes=total,treeSHA256=sha(json.dumps(rows,sort_keys=True).encode()))

def source_snapshot(root):
    root=pathlib.Path(root)
    for directory in [root/'.cargo',root/'src-tauri/.cargo',pathlib.Path(os.environ.get('CARGO_HOME',str(pathlib.Path.home()/'.cargo')))]:
        assert not any((directory/name).exists() for name in ['config','config.toml']),'Unqualified Cargo configuration'
    git=lambda *a:subprocess.check_output(['git',*a],cwd=root)
    paths=[str(pathlib.PurePosixPath(p)) for p in SOURCE_PATHS];paths=[p.replace('qa/issue403-ci-20261211/../issue403-research-20261211','qa/issue403-research-20261211') for p in paths]
    data={}
    for p in paths:
        raw=read(root/p);canonical=git('show','HEAD:'+p);assert raw==canonical,'Noncanonical serializer source '+p;data[p]=raw
    assert not (root/'src-tauri/tauri.conf.json5').exists() and not (root/'src-tauri/Tauri.toml').exists() and not (root/'src-tauri/tauri.linux.conf.json5').exists()
    base=json.loads(data[paths[0]]);linux=json.loads(data[paths[1]]);overlay=json.loads(data[paths[5]])
    providers=validate_providers(root,tomllib.loads(data[paths[3]].decode()))
    supported_config(base,linux,overlay,tomllib.loads(data[paths[2]].decode()),tomllib.loads(data[paths[6]].decode()),tomllib.loads(data[paths[3]].decode()),tomllib.loads(data[paths[7]].decode()),data[paths[4]].decode())
    return dict(providers=providers,sourceCommit=git('rev-parse','HEAD').decode().strip(),sourceTree=git('rev-parse','HEAD^{tree}').decode().strip(),files={p:sha(raw) for p,raw in data.items()},target='x86_64-unknown-linux-gnu',pattern='brownfield',dev=False,compression='NOT_EXTRACTED_DECODED_WIRE_ONLY')

def compiler_features(raw,root):
    selected={};versions={'tauri':'2.12.4','tauri-codegen':'2.7.3'};target=(pathlib.Path(root)/'src-tauri/target/release').resolve()
    for line in raw.splitlines():
        if not line.startswith(b'{'):continue
        value=json.loads(line)
        if value.get('reason')!='compiler-artifact':continue
        name=value.get('target',{}).get('name','').replace('_','-')
        if name not in versions or 'lib' not in value.get('target',{}).get('kind',[]):continue
        assert name not in selected,'Ambiguous feature artifact'
        assert re.fullmatch(r'registry\+https://github.com/rust-lang/crates.io-index#'+re.escape(name)+'@'+re.escape(versions[name]),value['package_id'])
        assert value['profile']['debug_assertions'] is False
        files=value['filenames'];assert files and all(pathlib.Path(f).resolve().is_relative_to(target) for f in files)
        selected[name]=dict(features=sorted(value['features']),artifacts={pathlib.Path(f).relative_to(root).as_posix():sha(read(f,256*1024*1024)) for f in files})
    assert set(selected)==set(versions),'Missing actual same-build compiler feature evidence'
    assert 'custom-protocol' in selected['tauri']['features'],'Dev/noncustom protocol unsupported'
    assert not any('isolation' in p['features'] for p in selected.values()),'Isolation outside supported branch'
    assert ('compression' in selected['tauri']['features'])==('compression' in selected['tauri-codegen']['features']),'Unknown/mismatched asset compression features'
    return dict(packages=selected,compilerOutputSHA256=sha(raw),compression=('compression' in selected['tauri']['features']))

def basic_bytes(base):
    assert set(base)=={'moduleLiteral','indexSha256','indexBase64','moduleSha256'}
    built=base64.b64decode(base['indexBase64'],validate=True);assert sha(built)==base['indexSha256'];domain(built,base['moduleLiteral']);assert re.fullmatch('[a-f0-9]{64}',base['moduleSha256'])
    return built

def derive(root,base,nonce):
    root=pathlib.Path(root);out=root/'.local/issue403-ci';work=out/'index-contract';snapshot=source_snapshot(root);built=basic_bytes(base)
    assert re.fullmatch('[a-f0-9]{32}',nonce);assert read(root/'dist/index.html',65536)==built
    assert sha(read(root/'dist'/base['moduleLiteral'].lstrip('/')))==base['moduleSha256']
    features=compiler_features(read(out/'commands/suite-deb-build.stdout',32*1024*1024),root)
    output=read(work/'embedded-index.html',65536);domain(output,base['moduleLiteral'])
    tool=out/'index-qualifier-target/debug/native-index-qualifier';binary=read(tool,256*1024*1024);assert len(binary)>=64 and binary[:6]==b'\x7fELF\x02\x01' and int.from_bytes(binary[18:20],'little')==62
    manifest=root/MINI/'Cargo.toml';target=out/'index-qualifier-target'
    commands={'index-helper-build':['cargo','build','--offline','--locked','--manifest-path',str(manifest),'--target-dir',str(target)],'index-helper-derive':[str(tool),str(root/'dist/index.html'),str(work/'embedded-index.html'),base['moduleLiteral']]}
    witnesses={}
    for label,argv in commands.items():
        paths={kind:out/'commands'/(label+ext) for kind,ext in [('receipt','.json'),('stdout','.stdout'),('stderr','.stderr')]};parts={k:read(p,32*1024*1024) for k,p in paths.items()};command_receipt(parts['receipt'],argv,parts['stdout'],parts['stderr'])
        if label=='index-helper-derive':
            report=re.fullmatch(rb'INDEX_CONTRACT_V1 ([0-9a-f]+) ([0-9a-f]+)\r?\n',parts['stdout']);assert report,'Missing exact serializer output transcript'
            assert bytes.fromhex(report[1].decode())==built and bytes.fromhex(report[2].decode())==output,'Altered input/output relative to owned serializer'
        witnesses[label]={k:sha(v) for k,v in parts.items()}
    return dict(mode=MODE,compression='NOT_EXTRACTED_DECODED_WIRE_ONLY',source=snapshot,nonce=nonce,features=features,toolSHA256=sha(binary),commands=witnesses,built=base,embedded=dict(base64=base64.b64encode(output).decode(),sha256=sha(output),bytes=len(output)))

def structure(value):
    assert set(value)=={'mode','compression','source','nonce','features','toolSHA256','commands','built','embedded'}
    assert value['mode']==MODE and value['compression']=='NOT_EXTRACTED_DECODED_WIRE_ONLY'
    assert re.fullmatch('[a-f0-9]{32}',value['nonce']) and re.fullmatch('[a-f0-9]{64}',value['toolSHA256'])
    source=value['source'];assert set(source)=={'sourceCommit','sourceTree','files','target','pattern','dev','compression','providers'}
    assert source['providers']['schema']=='ALL_LOCK_PLUS_CHAIN_ARCHIVES_V1' and source['providers']['totalPackages']>0 and re.fullmatch('[a-f0-9]{64}',source['providers']['treeSHA256'])
    assert source['target']=='x86_64-unknown-linux-gnu' and source['pattern']=='brownfield' and source['dev'] is False and source['compression']==value['compression']
    assert set(source['files'])==set(SOURCE_PATHS) and all(re.fullmatch('[a-f0-9]{64}',h) for h in source['files'].values())
    for key in ['sourceCommit','sourceTree']:assert re.fullmatch('[a-f0-9]{40}',source[key])
    features=value['features'];assert set(features)=={'packages','compilerOutputSHA256','compression'} and type(features['compression']) is bool and re.fullmatch('[a-f0-9]{64}',features['compilerOutputSHA256'])
    assert set(features['packages'])=={'tauri','tauri-codegen'}
    for name,p in features['packages'].items():
        assert set(p)=={'features','artifacts'} and len(p['features'])==len(set(p['features'])) and p['artifacts']
        assert all(path.startswith('src-tauri/target/release/') and '..' not in path and re.fullmatch('[a-f0-9]{64}',h) for path,h in p['artifacts'].items())
        assert ('compression' in p['features'])==features['compression'] and 'isolation' not in p['features']
    assert 'custom-protocol' in features['packages']['tauri']['features']
    assert set(value['commands'])=={'index-helper-build','index-helper-derive'}
    for p in value['commands'].values():assert set(p)=={'receipt','stdout','stderr'} and all(re.fullmatch('[a-f0-9]{64}',h) for h in p.values())
    assert set(value['embedded'])=={'base64','sha256','bytes'}

def bind(base,derivation,package):
    structure(derivation);basic_bytes(base);assert derivation['mode']==MODE and derivation['compression']=='NOT_EXTRACTED_DECODED_WIRE_ONLY' and derivation['built']==base
    assert derivation['source']['sourceCommit']==package['sourceCommit'] and derivation['source']['sourceTree']==package['sourceTree']
    assert package['version']=='2026.50.1' and package['identity']=='org.openaec.office-studio.qa403' and package['traceFlag']=='1'
    for key in ['debSha256','elfSha256']:assert re.fullmatch('[a-f0-9]{64}',package[key])
    raw=base64.b64decode(derivation['embedded']['base64'],validate=True);assert sha(raw)==derivation['embedded']['sha256'] and len(raw)==derivation['embedded']['bytes'];domain(raw,base['moduleLiteral'])
    return dict(**base,schema='NATIVE_INDEX_PINNED_SERIALIZER_V1',embeddedIndex=derivation['embedded'],derivation=derivation,packageBinding={k:package[k] for k in PKG_KEYS})

def validate_package(contract,package,root,nonce):
    assert contract['derivation']['nonce']==nonce,'Stale allocation nonce'
    base={k:contract[k] for k in ['moduleLiteral','indexSha256','indexBase64','moduleSha256']}
    assert contract==bind(base,derive(root,base,nonce),package),'Stale/wrong serializer/source/package contract'

def wire_bytes(contract):
    assert contract['schema']=='NATIVE_INDEX_PINNED_SERIALIZER_V1' and contract['derivation']['mode']==MODE and contract['derivation']['compression']=='NOT_EXTRACTED_DECODED_WIRE_ONLY'
    base={k:contract[k] for k in ['moduleLiteral','indexSha256','indexBase64','moduleSha256']}
    assert contract==bind(base,contract['derivation'],contract['packageBinding']),'Inconsistent bound index contract'
    raw=base64.b64decode(contract['embeddedIndex']['base64'],validate=True);assert sha(raw)==contract['embeddedIndex']['sha256'] and len(raw)==contract['embeddedIndex']['bytes'];domain(raw,contract['moduleLiteral']);return raw
