"""Independent retained-pair/source audit and one isolated offline pure-Rust reproduction."""
import base64, hashlib, io, json, os, pathlib, re, subprocess, tarfile, time, tomllib
REPO=pathlib.Path('C:/Users/alper/.codex/worktrees/issue403-ci-20261211/open-office-studio')
PIN='cfb06ed7a9b396aff093dfe5b23accbdebd6bbd1';PARENT='85991f1f317bf6ac81898f4ca6a82f0af9594bdd'
BASE='qa/issue403-ci-20261211/';DIR=BASE+'native-index-boundary/'
OUT=pathlib.Path(__file__).resolve().parent
LOCAL=OUT.parents[2]/'.local/issue403-index-derivation-cfb06ed7'
CACHE=pathlib.Path('C:/Users/alper/.cargo/registry/cache/index.crates.io-1949cf8c6b5b557f')
SRC=pathlib.Path('C:/Users/alper/.cargo/registry/src/index.crates.io-1949cf8c6b5b557f')
def sha(b):return hashlib.sha256(b).hexdigest()
def git(*args):return subprocess.check_output(['git',*args],cwd=REPO)
def raw(p):return git('show',PIN+':'+p)
def load(p):return json.loads(raw(p))
assert git('rev-parse',PIN+'^{tree}').decode().strip()=='41f1ea903d620602c224408100285bfcd5697a3c'
topraw=raw(BASE+'native-index-boundary.json');assert sha(topraw)=='273bb0b575ad31d7365cb19afdc04b82d7e6a199866631cde7e860a40e41aa27'
top=json.loads(topraw);proposal=load(DIR+'disabled-proposal.json')
assert sha(raw(DIR+'disabled-proposal.json'))=='e9c3238ec935d3cb2994ce083c77ca6e1e44174b008d80d693faf7b866183f08'
assert all(proposal[k] is False for k in ['executionApproved','ready','allowNative','allowDispatch','frontendRuntimeFilesChanged'])
assert proposal['currentNativeCase']=='NOTRUN' and not top['frontendPolicyChanged'] and not top['executionApproved']
for path,entry in top['evidenceFiles'].items():
    b=raw(BASE+path);assert len(b)==entry['bytes'] and sha(b)==entry['sha256']
assert len(top['evidenceFiles'])==53
changed=git('diff','--name-only',PARENT,PIN).decode().splitlines()
assert all(x in [BASE+'README.md',BASE+'manifest.json',BASE+'results.json',BASE+'native-index-boundary.json'] or x.startswith(DIR) for x in changed)
unchanged=['controller.py','fingerprint.py','driver-preflight.py','driver_ownership.py','driver_readiness.py','processes.py','authority.py','native-entry.py']
live=[BASE+x for x in unchanged]+['.github/workflows/desktop.yml','qa/issue403-research-20261211/native.py','qa/issue403-research-20261211/frontend.py','qa/issue403-research-20261211/policy.py','qa/issue403-research-20261211/driver_provenance.py','src-tauri/tauri.conf.json','qa/issue403-research-20261211/overlay.proposed.json']
live_hashes={}
for path in live:
    b=raw(path);assert b==git('show',PARENT+':'+path);live_hashes[path]=sha(b)
manifest=load(BASE+'manifest.json')
for row in manifest['inputs']:
    b=raw(row['path']);assert len(b)==row['bytes'] and sha(b)==row['sha256']
original=raw(DIR+'built-index.html');served=raw(DIR+'served-index.html');serialized=raw(DIR+'rust-qualifier/serialized-index.html')
allocation=pathlib.Path('C:/Users/alper/Desktop/Documents/ChatGPT/code slaafjes/.local/integration-20261211/issue403-allocation4/unpacked/open-office-studio/open-office-studio/.local/issue403-ci')
ledger=json.loads((allocation/'package-ledger.json').read_bytes())
assert original==base64.b64decode(ledger['frontend']['indexBase64'])
assert served==(allocation/'fingerprint/readonly-actual-index.html').read_bytes()==serialized
assert len(original)==436 and len(served)==439 and sha(served)=='4423372b7453564e0bea0ff8405710a12e2f7ae6d70dfb357704f03d2d96d13a'
app=tomllib.loads(raw('src-tauri/Cargo.lock').decode())['package']
lock=tomllib.loads(raw(DIR+'rust-qualifier/Cargo.lock').decode())['package']
app_rows={(p['name'],p['version']):p for p in app}
registry=[p for p in lock if 'source' in p];assert len(registry)==51
for p in registry:
    a=app_rows[p['name'],p['version']];assert p['source']==a['source'] and p['checksum']==a['checksum']
integrity=load(DIR+'rust-qualifier/source-integrity.json');author_rows={p['crate']:p for p in integrity['packages']}
compiled=set(re.findall(r'^\s*Compiling (\S+) v(\S+)',raw(DIR+'rust-qualifier/build.stderr').decode(),re.M));compiled.discard(('native-index-qualifier','0.0.0'))
assert len(compiled)==44
archives=[];files=0;total_bytes=0;missing=[]
for p in registry:
    name=p['name']+'-'+p['version'];path=CACHE/(name+'.crate')
    if not path.exists():assert name=='redox_syscall-0.5.18' and (p['name'],p['version']) not in compiled;missing.append(name);continue
    b=path.read_bytes();assert sha(b)==p['checksum'];count=0
    with tarfile.open(fileobj=io.BytesIO(b),mode='r:gz') as t:
        for item in t:
            if not item.isfile():continue
            data=t.extractfile(item).read();cached=SRC/item.name
            assert cached.read_bytes()==data,item.name
            count+=1;files+=1;total_bytes+=len(data)
    assert count==author_rows[name]['fileCount'] and author_rows[name]['compiled']==((p['name'],p['version']) in compiled)
    archives.append(dict(crate=name,sha256=sha(b),files=count,compiled=(p['name'],p['version']) in compiled))
assert len(archives)==50 and files==1743 and total_bytes==17069056
chain=[]
for entry in top['tauriSourceCacheQualified']:
    crate=entry['crate'];package=next(p for p in app if p['name']+'-'+p['version']==crate)
    b=(CACHE/(crate+'.crate')).read_bytes();assert sha(b)==package['checksum']==entry['lockedChecksum']
    with tarfile.open(fileobj=io.BytesIO(b),mode='r:gz') as t:
        for f in entry['selectedFiles']:
            data=t.extractfile(crate+'/'+f['path']).read();assert data==(SRC/crate/f['path']).read_bytes()
            assert len(data)==f['bytes'] and sha(data)==f['sha256']
    chain.append(dict(crate=crate,archiveSHA256=sha(b),selectedFiles=entry['selectedFiles']))
for k in ['RUSTFLAGS','CARGO_ENCODED_RUSTFLAGS','RUSTC_WRAPPER','RUSTC_WORKSPACE_WRAPPER']:assert not os.environ.get(k),k
assert not LOCAL.exists(),'One fresh isolated reproduction only'
LOCAL.mkdir(parents=True)
for path in ['Cargo.toml','Cargo.lock','src/main.rs']:
    target=LOCAL/path;target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(raw(DIR+'rust-qualifier/'+path))
TOOL=pathlib.Path('C:/Users/alper/.rustup/toolchains/stable-x86_64-pc-windows-msvc/bin')
versions={name:subprocess.check_output([str(TOOL/(name+'.exe')),'--version']).decode().strip() for name in ['rustc','cargo']}
assert versions['rustc']=='rustc 1.99.1 (58cf8f9c3 2026-10-13)' and versions['cargo']=='cargo 1.99.1 (5f94df478 2026-08-27)'
batch=LOCAL/'build.cmd'
batch.write_text('@echo off\ncall "C:\\Program Files (x86)\\Microsoft Visual Studio\\2022\\BuildTools\\VC\\Auxiliary\\Build\\vcvars64.bat" >nul\nif errorlevel 1 exit /b %errorlevel%\n"'+str(TOOL/'cargo.exe')+'" build --offline --locked --manifest-path "'+str(LOCAL/'Cargo.toml')+'" --target-dir "'+str(LOCAL/'target')+'"\n',encoding='utf-8')
env=dict(os.environ);env['PATH']=str(TOOL)+os.pathsep+env.get('PATH','');env['CARGO_NET_OFFLINE']='true'
started=time.monotonic();build=subprocess.run(['cmd.exe','/d','/c',str(batch)],cwd=LOCAL,env=env,capture_output=True,timeout=120)
(OUT/'independent-build.stdout').write_bytes(build.stdout);(OUT/'independent-build.stderr').write_bytes(build.stderr)
assert build.returncode==0,build.stderr.decode(errors='replace')
exe=LOCAL/'target/debug/native-index-qualifier.exe';exe_sha=sha(exe.read_bytes())
def run(name,data):
    inp=LOCAL/(name+'.input');output=LOCAL/(name+'.html');inp.write_bytes(data)
    value=subprocess.run([str(exe),str(inp),str(output)],cwd=LOCAL,capture_output=True,timeout=10)
    row=dict(name=name,inputBytes=len(data),inputSHA256=sha(data),exitCode=value.returncode,outputCreated=output.exists(),stdoutSHA256=sha(value.stdout),stderrSHA256=sha(value.stderr))
    if output.exists():row.update(outputBytes=output.stat().st_size,outputSHA256=sha(output.read_bytes()),wholeBytesEqualRetained=output.read_bytes()==served)
    return row
reproduced=run('original',original);assert reproduced['exitCode']==0 and reproduced['wholeBytesEqualRetained']
mutants=[]
for author in load(DIR+'rust-qualifier/paired-mutants.json')['inputAndWireMutationControls']:
    data=raw(DIR+'rust-qualifier/mutants/'+author['name']+'.input');assert sha(data)==author['inputSHA256'] and len(data)==author['inputBytes']
    row=run(author['name'],data);assert row['exitCode']==author['toolExitCode'] and row['outputCreated']==author['outputCreated']
    if row['outputCreated']:assert row['outputSHA256']==author['outputSHA256']
    assert row['inputSHA256']!=sha(original);mutants.append(row)
wire=[]
for at in [0,len(served)//2,len(served)-1]:
    altered=bytearray(served);altered[at]^=1;assert bytes(altered)!=served and sha(altered)!=sha(served);wire.append(dict(byteOffset=at,rejectedByExactWholeBytes=True,sha256=sha(altered)))
proof=dict(status='DERIVATION_PASS_WITH_RUNTIME_LIMITS',sourceCommit=PIN,sourceTree='41f1ea903d620602c224408100285bfcd5697a3c',topSHA256=sha(topraw),evidenceFileCount=53,allCanonicalGitEvidenceHashesVerified=True,liveSourceByteIdenticalToParent=live_hashes,manifestEntriesVerified=len(manifest['inputs']),pair=dict(originalBytes=len(original),originalSHA256=sha(original),derivedBytes=len(served),derivedSHA256=sha(served),allocation4RetainedPairExact=True),appLockRegistrySubset=51,archiveVerification=dict(available=50,files=files,totalBytes=total_bytes,compiledFromAuthorLog=44,missingUncompiledOnly=missing,archives=archives),sourceChain=chain,independentPureRust=dict(versions=versions,buildReturnCode=build.returncode,elapsedThroughReproductionSeconds=time.monotonic()-started,offline=True,isolatedPath=str(LOCAL),executableSHA256=exe_sha,original=reproduced,inputMutants=mutants,wireMutants=wire),disabledProposal=proposal,runtimeContractPass=False,limits=['Only this original436B/observed439B pair has an exact derivation. No general HTML normalization or CSP-shape policy accepted.','No explicit nonce mutant or general nonce rejection is implemented/tested by the small qualifier; it rejects the specified selected script/style cases only. Original input hash remains independently mandatory.','Windows Rust1.99.1 pure research differs from actual Linux Rust1.100.1; no fresh Linux build or native equivalence claimed.','Post-build embedded asset extraction/map/feature/OUT_DIR/compression/ELF wiring remains OPEN. Native module fetch and loaded-module bytehash were not reached in allocation4.','Live frontend byteguard and all authority/native/clock/lease/app bytes unchanged. No Office/WASM/driver/app/host/GET/signals performed.','All4historic allocation failures/nonces remain unchanged. No new host authority, runtimecontractPASS, editorinit/functional/403cause/fix acceptance.'])
(OUT/'receipt.json').write_bytes((json.dumps(proof,indent=2)+'\n').encode());print('receiptSHA',sha((OUT/'receipt.json').read_bytes()))
