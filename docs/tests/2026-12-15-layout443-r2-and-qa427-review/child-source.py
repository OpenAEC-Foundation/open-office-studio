import pathlib,subprocess,json,hashlib
r=pathlib.Path.cwd();g=lambda *a:subprocess.check_output(['git',*a],cwd=r);sha=lambda b:hashlib.sha256(b).hexdigest();new='4272681c10a206030bfe8ef1abec5b807591efc1';old='11273533c38736b58830eb611ad85859009b409e';assert g('rev-parse','HEAD').decode().strip()==new
changed=g('diff','--name-only',old,new).decode().splitlines();assert len(changed)==12 and all(p.startswith(('qa/presentation-layout-','.github/workflows/office-tab-focus.yml')) for p in changed)
manifest=g('show',new+':qa/presentation-layout-round-20261215/manifest.json');assert sha(manifest)=='6655581ac7e874e01f6ee8c3aa6dcb282ef95caea9136b43c3ba67ca6c872546'
inputs=json.loads(manifest)['inputs'];assert len(inputs)==25
for row in inputs:
 b=g('show',new+':'+row['path']);assert sha(b)==row['sha256'] and len(b)==row['bytes'];raw=(r/row['path']).read_bytes();assert raw==b or raw==b.replace(b'\n',b'\r\n')
oldcase='b9f531e0f66a81c50e61e7159e282d256e5e5ba3d9ed88bb18c9a5f238ed8fa5';newcase='72986e0726eff8fe92058d25d29077c9e4c71fbef69f1e0e8b10a5a540745c06';assert sha(g('show',new+':qa/presentation-layout-history-20261215/case.mjs'))==newcase
for p in ['.github/workflows/office-tab-focus.yml','qa/presentation-layout-round-20261215/authority.mjs']:
 b=g('show',new+':'+p).replace(newcase.encode(),oldcase.encode()).replace(b'T13:40:00Z',b'T14:00:00Z').replace(b'T13:50:00Z',b'T14:10:00Z');assert b==g('show',old+':'+p),p
reused=['run.mjs','source.mjs','command.mjs','network.mjs','own-command.mjs','plan.mjs','checkpoint.mjs','qualify.mjs','runtime-tools.mjs','make-workflow.py','make-manifest.mjs']
for name in reused:assert g('show',old+':qa/presentation-layout-round-20261215/'+name)==g('show',new+':qa/presentation-layout-round-20261215/'+name)
for name in ['fixture.mjs','README.md']:assert g('show',old+':qa/presentation-layout-history-20261215/'+name)==g('show',new+':qa/presentation-layout-history-20261215/'+name)
case=g('show',new+':qa/presentation-layout-history-20261215/case.mjs').decode();before=g('show',old+':qa/presentation-layout-history-20261215/case.mjs').decode()
# All existing oracle and input guard functions above the new helper are exact, apart from the stricter cap.
assert case[:case.index('/** Source-qualified filename')].replace('T13:40:00Z','T14:00:00Z')==before[:before.index('export async function runPresentationLayoutHistory')]
assert 'const input = async action => { timeout(1); const result = await action(); timeout(1); return result; };' in case
assert 'await input(() => dialog.getByRole("button", { name: "Save", exact: true }).click());' in case
base='e482327ef97da7eded8a8ae98698a02f729b9abe';ancestry={}
for label,source in [('APP','b214cc9fb7554954a385b8e69cdcb694eea51b2a'),('QA',new)]:
 nearest=g('rev-list','--max-count=8',source).decode().splitlines();assert base in nearest;distance=int(g('rev-list','--count',base+'..'+source));ancestry[label]=dict(source=source,distance=distance,nearest8=nearest)
assert ancestry['APP']['distance']==4 and ancestry['QA']['distance']==7 and ancestry['QA']['nearest8'][-1]==base
assert not json.loads(g('show',new+':qa/presentation-layout-round-20261215/request.disabled.json'))['executionApproved'];assert not g('status','--porcelain').strip()
report=dict(status='PASS_SOURCE_R2_SAVE_FIELD_CLOSURE_ONLY',QA=new,tree=g('rev-parse',new+'^{tree}').decode().strip(),APP='b214cc9fb7554954a385b8e69cdcb694eea51b2a',APPtree='fa11de220d3207aaaaea4d999ade62932101f1d6',changed=[dict(path=p,sha256=sha(g('show',new+':'+p)),bytes=len(g('show',new+':'+p))) for p in changed],manifestSHA256=sha(manifest),manifestInputs=len(inputs),consumerSHA256=newcase,ancestry=ancestry,workflowOnlyPinAndEarlierCaps=True,authorityOnlyPinAndEarlierCaps=True,reusedParent=reused,scope='One fixed source-qualified SaveAs filename selector with passive ownership/label/extension/state probes, actual one fill and post-fill focus/value guards. Existing input guard remains before/after each input; passive failure diagnostics use remaining original budget.',runtime=False,notProven=['Actual new browser filename matching/fill/save success','Any layout/history/save/fresh-reopen acceptance','Checkout runner timing'],limits=['QA BASE is exactly eighth nearest commit; any added QA commit requires new source qualification/depth decision.','No execution authority; root alone may allocate fresh request.'])
(r/'.local/layout443-r2/child-source.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8');print(json.dumps(dict(status=report['status'],manifest=sha(manifest),changes=len(changed),ancestry={k:v['distance'] for k,v in ancestry.items()})))
