"""Independent immutable provider closure. Pure/temp-cache controls; no build/GET/app/host."""
import hashlib,io,json,os,pathlib,subprocess,sys,types,unittest
PIN='669aea0bb8ee5501d6c771b9b21fb94ab1870201';PARENT='0717a495ca98bcd939176a10e25b810bceb7f896'
REPO=pathlib.Path('C:/Users/alper/.codex/worktrees/qa403-index-contract-20261211/open-office-studio')
OUT=pathlib.Path(__file__).resolve().parent
def raw(path,pin=PIN):return subprocess.check_output(['git','show',pin+':'+path],cwd=REPO)
def sha(b):return hashlib.sha256(b).hexdigest()
sys.path[:0]=[str(REPO/'qa/issue403-research-20261211'),str(REPO/'qa/issue403-ci-20261211')]
def frozen(name,path):
    m=types.ModuleType(name);m.__file__=str(REPO/path);sys.modules[name]=m;exec(compile(raw(path),m.__file__,'exec'),m.__dict__);return m
c=frozen('index_contract','qa/issue403-research-20261211/index_contract.py')
manifest_raw=raw('qa/issue403-ci-20261211/manifest.json');assert sha(manifest_raw)=='17955a24a86b48d3a97f80cce5ab36aa0585f8c72889e17aa160cd721b206f3c'
manifest=json.loads(manifest_raw);assert len(manifest['inputs'])==104
for row in manifest['inputs']:
    b=raw(row['path']);assert len(b)==row['bytes'] and sha(b)==row['sha256']
closure_raw=raw('qa/issue403-ci-20261211/provider-closure.json');assert sha(closure_raw)=='1ec91fb6b32eaba2d675bad0b0eba8e3027cd30dae632c91f7d224eff85297a7'
closure=json.loads(closure_raw)
for path,digest in closure['protectedBindings'].items():assert sha(raw(path))==digest and raw(path)==raw(path,PARENT)
suite=unittest.TestSuite();modules={}
for name,path in [('test_index_contract','qa/issue403-research-20261211/test_index_contract.py'),('test_consumer','qa/issue403-research-20261211/test_consumer.py'),('test_ci','qa/issue403-ci-20261211/test_ci.py'),('test_provider_closure','qa/issue403-research-20261211/test_provider_closure.py')]:
    m=frozen(name,path);modules[name]=m;suite.addTests(unittest.defaultTestLoader.loadTestsFromModule(m))
log=io.StringIO();result=unittest.TextTestRunner(stream=log,verbosity=2).run(suite)
(OUT/'independent-pure-tests.txt').write_bytes(log.getvalue().encode());assert result.wasSuccessful(),log.getvalue()
# Independently rerun our exact former unlisted-root counterexample on a complete five-crate model.
providers=modules['test_provider_closure'];cls=providers.WholeProviders;cls.setUpClass();mutants=[]
try:
    with providers.cargo_home(cls.home):positive=c.validate_providers(cls.root,cls.lock)
    assert positive['totalPackages']==5
    for package in ['dom_query','tauri','tauri-codegen','tauri-utils']:
        case=cls('test_actual_whole_graph_union_positive_uses_every_archive_file');path=case.source(package);before=path.read_bytes();path.write_bytes(b'compile_error!("changed unqualified crate root");\n')
        try:
            try:
                with providers.cargo_home(cls.home):c.validate_providers(cls.root,cls.lock)
            except AssertionError as error:
                assert 'Changed provider file' in str(error);mutants.append(dict(package=package,unlistedFile='src/lib.rs',outcome='REJECT',error=str(error)))
            else:raise AssertionError('Prior unlisted-root counterexample still accepted')
        finally:path.write_bytes(before)
    mini_path=cls.root/c.MINI/'Cargo.lock';mini_path.write_bytes(raw(c.MINI+'/Cargo.lock'))
    mini=c.tomllib.loads(raw(c.MINI+'/Cargo.lock').decode());required={(p['name'],p['version']) for p in mini['package'] if p.get('source')}|{(p['name'],p['version']) for p in cls.pins['packages']}
    assert len(required)==54
    try:
        with providers.cargo_home(cls.home):c.validate_providers(cls.root,cls.lock)
    except AssertionError as error:incomplete=dict(outcome='NOT_READY',required=54,available=5,error=str(error),fallback=False)
    else:raise AssertionError('Incomplete provider graph accepted')
finally:cls.doClassCleanups()
receipt=dict(status='SOURCEPASS_WITH_RUNTIME_LIMITS',sourceCommit=PIN,sourceTree=subprocess.check_output(['git','rev-parse',PIN+'^{tree}'],cwd=REPO).decode().strip(),findingParent=PARENT,previousChangesRequiredPreserved=True,providerClosureReceiptSHA256=sha(closure_raw),canonicalManifestSHA256=sha(manifest_raw),canonicalManifestInputsVerified=104,independentPureMethods=result.testsRun,ownFormerCounterexampleClosed=mutants,positiveCompleteFiveArchiveModel=dict(packages=positive['totalPackages'],files=positive['files'],treeSHA256=positive['treeSHA256']),full54IncompleteCache=incomplete,providerSemantics={'required':'Exact mini-lock registry union all five locked chain packages,54unique','sourceBytes':'Every archive regular file compared to actual cache file; full archive checksum, safe paths, regular-only entries, parent/leaf symlink rejection, bounded files/bytes/walk, exact extra-file policy','cacheMarkers':'Only .cargo-ok v1 and matching .cargo-checksum.json can be additional cache files','missing':'Any archive/tree/file, including uncompiled Redox, fails before app/helper build or consumer re-read; no target skip','liveCalls':'Controller source_snapshot before app build and before helper; derive at package and fingerprint/native policy intake re-reads providers and compares same source-bound proof','controllerChange':'Only exact source_gate allowlist addition for new provider test; no authority/time/native/observer alteration'},protectedBindingsVerified=closure['protectedBindings'],runtimeGaps=['Complete54-provider cache on actual fresh Linux remains NOT_RUN; five-crate positive model is not a54livequalification.','Actual Tauri CLI JSON transport and same-build compiler features/config/source/package/installed-runningELF are unqualified for this candidate.','No emitted asset extraction, actual embedded/Brotli-map/ELF extraction claim. Pinned serializer CSP-noop derivation only; original input bytes remain independent.','Native module fetch, frontend init, four-PID lifecycle/storage/trace and403cause/fix acceptance remain NOT_RUN.','All4old allocations/failed guards/nonces retained, no fresh host/CI/main/release authority.'],reviewerOperations=dict(compile=False,GET=False,host=False,app=False,driver=False,ELFExecution=False,signals=False,sharedCargoCacheMutation=False,gitReads=True,tempCacheModel=True),proof={})
for p in OUT.iterdir():
    if p.is_file() and p.name!='receipt.json':receipt['proof'][p.name]=dict(bytes=p.stat().st_size,sha256=sha(p.read_bytes()))
(OUT/'receipt.json').write_bytes((json.dumps(receipt,indent=2)+'\n').encode());print('receiptSHA',sha((OUT/'receipt.json').read_bytes()),'pure',result.testsRun)
