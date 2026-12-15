import pathlib,subprocess,json,hashlib
r=pathlib.Path.cwd();q=r/'.local/layout443-parent-8ba';g=lambda *a:subprocess.check_output(['git',*a],cwd=r);sha=lambda b:hashlib.sha256(b).hexdigest();old='d0caa2eaa518a7c6d95cdb6a350e06cda7f3007f';new='8ba83dba7b31de47ac32391791af81046b96477f';folder='qa/presentation-layout-round-20261215/';changed=g('diff','--name-only',old,new).decode().splitlines();expected={folder+n for n in ['contract.checks.mjs','controls.tap','results.json','manifest.json']};assert set(changed)==expected
manifest=g('show',new+':'+folder+'manifest.json');assert sha(manifest)=='c9d6a9579f371d20cda71b797dc91028a4695926643a0b95b319213d785e3eb6'
for row in json.loads(manifest)['inputs']:
 b=g('show',new+':'+row['path']);assert len(b)==row['bytes'] and sha(b)==row['sha256']
for p in ['.github/workflows/office-tab-focus.yml',folder+'authority.mjs']:
 assert g('show','HEAD:'+p)==g('show',new+':'+p)
 raw=(r/p).read_bytes();canonical=g('show',new+':'+p);assert raw==canonical.replace(b'\n',b'\r\n') and raw!=canonical,'Fresh physical CRLF expected for '+p
baseOld=json.loads(g('show',old+':'+folder+'manifest.json'))['inputs'];preserved=[]
for row in baseOld:
 if row['path']==folder+'contract.checks.mjs':continue
 assert g('show',old+':'+row['path'])==g('show',new+':'+row['path']);preserved.append(row['path'])
results=json.loads(g('show',new+':'+folder+'results.json'));assert sha(g('show',new+':'+folder+'controls.tap'))==results['controlsSha256']
target=r/(folder+'contract.checks.mjs');original=target.read_bytes();newTest=g('show',new+':'+folder+'contract.checks.mjs')
try:
 target.write_bytes(newTest)
 test=subprocess.run(['node','--test','--test-name-pattern','Workflow normal job and authority',str(target)],cwd=r,stdout=subprocess.PIPE,stderr=subprocess.STDOUT);(q/'targeted.txt').write_bytes(test.stdout);assert test.returncode==0,test.stdout[-2000:]
finally:target.write_bytes(original)
assert not g('status','--porcelain').strip()
receipt=dict(status='PASS_SOURCE_TEST_CLOSURE_ONLY',source=new,tree=g('rev-parse',new+'^{tree}').decode().strip(),oldReview='28683f70f56dd8376d61dc8358c0e7c16f8a15a1',changed=[dict(path=p,bytes=len(g('show',new+':'+p)),sha256=sha(g('show',new+':'+p))) for p in changed],manifestSHA256=sha(manifest),manifestInputs=24,preservedManifestInputs=preserved,targeted=dict(command=['node','--test','--test-name-pattern','Workflow normal job and authority',folder+'contract.checks.mjs'],exit=test.returncode,output='targeted.txt',sha256=sha(test.stdout),exactNewTestSHA256=sha(newTest),assembly='New test copied verbatim from8ba into own review checkout; all imported runtime/workflow/authority inputs byte-identical to8ba; own HEAD canonical workflow/authority identical; original test bytes restored afterward.',actualPhysicalCRLF=['.github/workflows/office-tab-focus.yml',folder+'authority.mjs']),runtimeWorkflowConsumerUnchanged=True,consumerSHA256=sha(g('show',new+':qa/presentation-layout-history-20261215/case.mjs')),clean=True,build=False,browser=False,CI=False,host=False,main=False)
(q/'closure.json').write_text(json.dumps(receipt,indent=2)+'\n',encoding='utf-8');print(json.dumps({k:receipt[k] for k in ['status','source','tree','manifestSHA256','consumerSHA256']}));print(test.stdout[-500:].decode().encode('ascii','backslashreplace').decode())
