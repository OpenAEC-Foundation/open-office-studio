"""Independent immutable provider counterexample and pure controls only; no compile/host/GET."""
import hashlib, importlib, io, json, os, pathlib, shutil, subprocess, sys, tempfile, types, unittest
from unittest.mock import patch
PIN='0717a495ca98bcd939176a10e25b810bceb7f896'
REPO=pathlib.Path('C:/Users/alper/.codex/worktrees/qa403-index-contract-20261211/open-office-studio')
OUT=pathlib.Path(__file__).resolve().parent
def raw(path):return subprocess.check_output(['git','show',PIN+':'+path],cwd=REPO)
def sha(b):return hashlib.sha256(b).hexdigest()
sys.path[:0]=[str(REPO/'qa/issue403-research-20261211'),str(REPO/'qa/issue403-ci-20261211')]
source=raw('qa/issue403-research-20261211/index_contract.py')
c=types.ModuleType('index_contract');c.__file__=str(REPO/'qa/issue403-research-20261211/index_contract.py');sys.modules['index_contract']=c;exec(compile(source,c.__file__,'exec'),c.__dict__)
manifest=json.loads(raw('qa/issue403-ci-20261211/manifest.json'))
for row in manifest['inputs']:
    b=raw(row['path']);assert len(b)==row['bytes'] and sha(b)==row['sha256']
pins=json.loads(raw('qa/issue403-ci-20261211/serializer-sources.json'));real=pathlib.Path('C:/Users/alper/.cargo')
with tempfile.TemporaryDirectory(prefix='qa403-provider-review-') as name:
    home=pathlib.Path(name)
    for p in pins['packages']:
        crate=p['name']+'-'+p['version'];a=pathlib.Path('registry/cache')/pins['registryDir']/(crate+'.crate');(home/a).parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(real/a,home/a)
        for f in p['files']:
            path=pathlib.Path('registry/src')/pins['registryDir']/crate/f;(home/path).parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(real/path,home/path)
    unlisted=home/'registry/src'/pins['registryDir']/'dom_query-0.28.0/src/lib.rs';changed=b'compile_error!("changed unqualified crate root");\n';unlisted.write_bytes(changed)
    before=os.environ.get('CARGO_HOME');os.environ['CARGO_HOME']=str(home)
    try:c.validate_providers(REPO,c.tomllib.loads(raw('src-tauri/Cargo.lock').decode()))
    finally:
        if before is None:os.environ.pop('CARGO_HOME',None)
        else:os.environ['CARGO_HOME']=before
    counterexample=dict(actualFunction='validate_providers',result='ACCEPTED',unchangedLockedArchives=5,selectedProviderFilesUnchanged=True,unlistedFile='dom_query-0.28.0/src/lib.rs',unlistedBytes=changed.decode(),unlistedSha256=sha(changed),sharedCacheMutation=False,actualCompilation=False)
suite=unittest.TestSuite()
for name,path in [('test_index_contract','qa/issue403-research-20261211/test_index_contract.py'),('test_consumer','qa/issue403-research-20261211/test_consumer.py'),('test_ci','qa/issue403-ci-20261211/test_ci.py')]:
    # Author is actively correcting its worktree. Never mix live changed test fixtures with frozen code.
    module=types.ModuleType(name);module.__file__=str(REPO/path);sys.modules[name]=module
    exec(compile(raw(path),module.__file__,'exec'),module.__dict__)
    suite.addTests(unittest.defaultTestLoader.loadTestsFromModule(module))
log=io.StringIO();result=unittest.TextTestRunner(stream=log,verbosity=2).run(suite)
(OUT/'independent-pure-tests.txt').write_bytes(log.getvalue().encode())
assert result.wasSuccessful(),log.getvalue()
receipt=dict(status='CHANGES_REQUIRED',sourceCommit=PIN,sourceTree=subprocess.check_output(['git','rev-parse',PIN+'^{tree}'],cwd=REPO).decode().strip(),implementationSourceSHA256=sha(source),allCanonicalManifestInputsVerified=len(manifest['inputs']),counterexample=counterexample,independentPureMethods=result.testsRun,otherSourceReview='No other material source blocker found in config/CSP-noop/whole-token/raw+derived transcript/built+wire/module/package/nonce/current-source joins, original clock reserves, default-off scope and strict lifecycle/trace/error gates. Actual CLI JSON feature transport/current Linux configuration/providers/package/native work remain untested runtime prerequisites.',requiredCorrection='Qualify complete actual cached source trees against locked archives for the whole helper dependency graph and relevant Tauri chain, before compilation and at consumer re-read. Missing provider failclosed unless concrete compiled-graph evidence proves irrelevant. Fresh runtime source proof must not borrow historical1743file audit.',limits=['No compile/app/driver/host/GET/ELF/signals performed by this review. Pure tests use mocks/fake files.','Actual current provider function counterexample uses private temporary CARGO_HOME only; original shared archives/source remain unchanged.','0717 is evidence-only child of d58 for live helper/control code. No independent implementation by reviewer.','All4historical allocations, strict live guard failures and nonces remain; no actual extraction/runtime/native/403causePASS.'])
receipt['proof']={'independent-pure-tests.txt':{'bytes':(OUT/'independent-pure-tests.txt').stat().st_size,'sha256':sha((OUT/'independent-pure-tests.txt').read_bytes())},'offline_review.py':{'bytes':pathlib.Path(__file__).stat().st_size,'sha256':sha(pathlib.Path(__file__).read_bytes())}}
(OUT/'receipt.json').write_bytes((json.dumps(receipt,indent=2)+'\n').encode());print('receiptSHA',sha((OUT/'receipt.json').read_bytes()),'pure',result.testsRun)
