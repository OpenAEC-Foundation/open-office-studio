"""Pure input sealer; no build/download/native/dispatch behavior."""
import ast,hashlib,json,pathlib,subprocess
ROOT=pathlib.Path(__file__).resolve().parents[2];HERE=pathlib.Path(__file__).resolve().parent
sha=lambda b:hashlib.sha256(b).hexdigest()
files={p.relative_to(ROOT).as_posix():sha(p.read_bytes()) for p in sorted(HERE.iterdir()) if p.is_file() and p.name!='manifest.json'}
for p in sorted((ROOT/'qa/issue403-keyring-trust').rglob('*')):
    if p.is_file():files[p.relative_to(ROOT).as_posix()]=sha(p.read_bytes())
for path in ['.gitattributes','.github/workflows/office-tab-focus.yml','qa/issue403-execution/cleanup_scope.py','qa/issue403-execution/typecheck.json']:files[path]=sha((ROOT/path).read_bytes())
assert files['.github/workflows/office-tab-focus.yml']==files['qa/issue403-package-consumer/workflow.yml']
assert (HERE/'launcher.py').read_bytes()==subprocess.check_output(['git','show','9f78f61be2fcbf9a10efb2aca5945052b05a277a:qa/issue403-execution/launcher.py'])
assert files['qa/issue403-execution/typecheck.json']=='2e03be0b95fc9c86862fa5c502ad68e3dbdae40e3281257bd2d1b1f397913222'
request=json.loads((HERE/'request.disabled.json').read_bytes());assert not any(request[k] for k in ['executionApproved','reviewApproved','allocationApproved']);assert all(request[k] is None for k in ['nonce','issuedAtMs','startedAtMs','startNotAfterMs','workflowRef','package']);assert all(v is None for v in request['harness'].values())
for p in HERE.glob('*.py'):ast.parse(p.read_text(),filename=str(p))
result={'schema':'issue403-existing-deb-consumer-manifest-v1','producer':request['producer'],'research':request['research'],'clockMinutes':{'prep':7,'work':22,'cleanup':27,'upload':30},'files':files,'launcherGitMode':'100755','executionApproved':False};(HERE/'manifest.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8',newline='\n');print(json.dumps({'manifestSha256':sha((HERE/'manifest.json').read_bytes()),'runtimeInputs':len(files),'executionApproved':False}))
