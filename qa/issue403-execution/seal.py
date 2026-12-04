"""Seal read-only executable inputs; no launch/dispatch/build behavior."""
import ast,hashlib,json,pathlib,subprocess
ROOT=pathlib.Path(__file__).resolve().parents[2];HERE=ROOT/'qa/issue403-execution'
sha=lambda b:hashlib.sha256(b).hexdigest()
files={str(p.relative_to(ROOT)).replace('\\','/'):sha(p.read_bytes()) for p in sorted(HERE.iterdir()) if p.is_file() and p.name!='manifest.json'}
files['.github/workflows/office-tab-focus.yml']=sha((ROOT/'.github/workflows/office-tab-focus.yml').read_bytes())
files['.gitattributes']=sha((ROOT/'.gitattributes').read_bytes())
assert files['.github/workflows/office-tab-focus.yml']==files['qa/issue403-execution/workflow.yml']
assert sha((HERE/'typecheck.json').read_bytes())=='2e03be0b95fc9c86862fa5c502ad68e3dbdae40e3281257bd2d1b1f397913222'
assert sha((HERE/'observer-review.json').read_bytes())=='cdebfc0999c3287a5e911a2d19c385a9be817ab2d8dcfc6ef36820db2bdf26ba'
for p in HERE.glob('*.py'):ast.parse(p.read_text(),filename=str(p))
request=json.loads((HERE/'request.disabled.json').read_bytes());assert not any(request[k] for k in ['executionApproved','reviewApproved','allocationApproved']);assert request['nonce'] is None and request['harness']['source'] is None
manifest={'schema':'issue403-executable-manifest-v1','research':request['research'],'observer':'325b9fb0fedfc091da7cf6578f5cac2ea9ed5de7','fixtureSha256':'d3177101ccf40e13a9a6ecbd8a3bf1a1b9e059b9fd4481d444e748933f435723','files':files,'launcherGitMode':'100755','executed':False}
(HERE/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf-8',newline='\n');print(json.dumps({'manifestSha256':sha((HERE/'manifest.json').read_bytes()),'files':len(files),'nativeOrBuildStarted':False}))
