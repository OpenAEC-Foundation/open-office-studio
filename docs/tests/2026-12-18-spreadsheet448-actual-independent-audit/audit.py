"""Read retained CI proof and original XLSX only. No browser/SDK/network execution."""
from pathlib import Path,PurePosixPath,PureWindowsPath
from io import BytesIO
from decimal import Decimal
from importlib.util import module_from_spec,spec_from_file_location
from xml.etree import ElementTree as E
import base64,datetime,hashlib,json,re,stat,subprocess,zipfile,zlib
D=Path(__file__).resolve().parent;P=D/'proof';R=D/'reference'
APP='747f0bc7244a5d56bdaceaa6374f2b4d4df74eea';TREE='c7bc319ecce3e49001aeb7e8eecec6d4cc6b39fb';QA='6dedc77d68fae0c930520f77dec2168073ed4d99';QTREE='8e1f2bf05eccce1b0a9b4897df5daea448fbf076';MANIFEST='4297ca08261ca3c3e04daf1d4ea141c6fa80e007307f5c5e5ce0e740822ca3ef'
sha=lambda b:hashlib.sha256(b).hexdigest()
load=lambda p:json.loads(p.read_bytes())
def blob(commit,p):return subprocess.check_output(['git','show',commit+':'+p],cwd=D,timeout=10)
def module(name,p):
 spec=spec_from_file_location(name,p);m=module_from_spec(spec);spec.loader.exec_module(m);return m
def find(files,suffix):
 found=[n for n in files if n.endswith(suffix)];assert len(found)==1,(suffix,found);return found[0]
def sup(r,files,name,deadline,passed=True):
 assert r['deadlineEpochMs']==deadline and r['ownedRootExitObserved']and not r['timedOut']and r['signal']is None and r['finishedEpochMs']<deadline
 assert r['status']==('PASS'if passed else'FAIL')and r['exitCode']==(0 if passed else 1)
 for suffix,key in [('.stdout','stdoutSha256'),('.stderr','stderrSha256')]:assert sha(files[name+suffix])==r[key]
def utc_ms(s):return datetime.datetime.fromisoformat(s.replace('Z','+00:00')).timestamp()*1000
def audit_one(id,platform,expected_sha,size,count,expected_success,oracle,q4,fixtures,product):
 A=P/id;raw=(A/'original-proof.zip').read_bytes();assert len(raw)==size and sha(raw)==expected_sha
 artifact,job,run=load(A/'artifact.json'),load(A/'job.json'),load(A/'run.json')
 assert artifact['id']==int(id)and artifact['size_in_bytes']==size and artifact['digest']=='sha256:'+expected_sha
 expected_jobs={'Linux':(155013777900,'ubuntu-22.04'),'Windows':(155013777582,'windows-latest'),'macOS':(155013777795,'macos-latest')}
 assert job['id']==expected_jobs[platform][0]and job['name']==f"feature-private ({expected_jobs[platform][1]}, spreadsheet448)"
 assert artifact['name']==f'feature-private-20261218-{platform}-spreadsheet448'
 assert run['event']=='workflow_dispatch'and run['path']=='.github/workflows/office-tab-focus.yml'and run['head_branch']=='codex/feature447448-independent-20261218'
 assert run['actor']['login']==run['triggering_actor']['login']=='jungle-diff'
 assert artifact['workflow_run']['id']==job['run_id']==run['id']==50259328069 and artifact['workflow_run']['head_sha']==job['head_sha']==run['head_sha']==QA
 assert job['run_attempt']==run['run_attempt']==1 and job['conclusion']==('success'if expected_success else'failure')and job['status']=='completed'
 assert job['started_at']<=artifact['created_at']<=job['completed_at']
 members=load(A/'members.json');expected={r['path']:r for r in members};assert len(expected)==len(members)==count
 files={}
 with zipfile.ZipFile(A/'original-proof.zip')as z:
  assert z.testzip()is None and len(z.infolist())==count and len(set(z.namelist()))==count and set(z.namelist())==set(expected)
  for i in z.infolist():
   p=PurePosixPath(i.filename);assert not p.is_absolute()and '..'not in p.parts and '\\'not in i.filename and not stat.S_ISLNK(i.external_attr>>16)
   b=z.read(i);r=expected[i.filename];assert len(b)==r['bytes']and sha(b)==r['sha256']and format(zlib.crc32(b)&0xffffffff,'08x')==r['crc32'];files[i.filename]=b
 request=files['_temp/feature-round-root-request.json'];assert request==(P/'request-spreadsheet448.json').read_bytes();req=json.loads(request);plan=json.loads(files['_temp/feature-round-allocation.json'])
 assert plan['request']==req and plan['requestSha256']==sha(request)and plan['run']=='50259328069'and plan['caseKind']=='spreadsheet448'and plan['attempt']==1
 assert [plan['workEndMs']-plan['firstStepAtMs'],plan['cleanupEndMs']-plan['workEndMs'],plan['uploadEndMs']-plan['cleanupEndMs']]==[35*60000,5*60000,3*60000]
 assert utc_ms(req['issuedAtUTC'])<=plan['firstStepAtMs']<=utc_ms(req['startNotAfterUTC'])and plan['uploadEndMs']<=plan['absoluteEndMs']==utc_ms(req['stopAtUTC'])
 assert req['appSource']==APP and req['appTree']==TREE and req['qaSource']==QA and req['qaTree']==QTREE and req['manifestSha256']==MANIFEST
 initial=json.loads(files[find(files,'initial-source-binding.json')]);source=json.loads(files[find(files,'feature-round/source-binding.json')]);assert initial==source
 assert source['appSource']==APP and source['appTree']==TREE and source['qaSource']==QA and source['qaTree']==QTREE and not source['productChangedByQA']and source['manifestSha256']==MANIFEST
 assert {r['file']:r['object']for r in source['fullAppInputs']}==product
 prefix=find(files,'parent-checks-supervisor.json');pre=json.loads(files[prefix]);sup(pre,files,prefix,plan['workEndMs'])
 tap=files[prefix+'.stdout'].decode();assert re.search(r'^# tests 28\r?$',tap,re.M)and re.search(r'^# pass 28\r?$',tap,re.M)and re.search(r'^# fail 0\r?$',tap,re.M)
 commands=[]
 for name,b in files.items():
  if name.endswith('-supervisor.json')and '/feature-round-parent/'in name and '/entry-fixture-'not in name:
   r=json.loads(b);sup(r,files,name,plan['workEndMs'],passed=expected_success if name.endswith('/round-supervisor.json')else True);commands.append({'kind':r.get('kind','round'),'status':r['status'],'exitCode':r['exitCode'],'deadlineEpochMs':r['deadlineEpochMs'],'finishedEpochMs':r['finishedEpochMs']})
 parent=json.loads(files[find(files,'feature-round/report.json')]);assert parent['status']==('PASS_BOUNDED_FEATURE447448'if expected_success else'FAIL_OR_INCOMPLETE')and parent['caseKind']=='spreadsheet448'and parent['requestSha256']==sha(request)
 assert parent['firstStepAtMs']==plan['firstStepAtMs']and parent['workEndMs']==plan['workEndMs']and parent['finishedAtMs']<plan['workEndMs']
 routes=[];alloutputs=[]
 for tag,route in [('root','/'),('hosted','/office/')]:
  names=[n for n in files if n.endswith(f'feature-round/{tag}/report.json')]
  if not names:
   assert not expected_success and tag=='hosted';routes.append({'route':route,'status':'NOTRUN_AFTER_ROOT_FAILURE','outputs':0});continue
  leaf=json.loads(files[names[0]]);cpath=find(files,f'feature-round/{tag}/spreadsheet448/report.json');consumer=json.loads(files[cpath]);passed=expected_success
  assert leaf['status']==('PASS'if passed else'FAIL')and leaf['nativeAcceptance']=='NOT_RUN'and consumer['status']==('PASS_BOUNDED_BROWSER_448'if passed else'FAIL_OR_NOT_COMPLETED')
  for r in [leaf,consumer]:assert r['source']==APP and r['tree']==TREE and r['route']==route
  assert leaf['qaSource']==QA and leaf['qaTree']==QTREE and leaf['caseKind']=='spreadsheet448'and leaf['requestSha256']==sha(request)
  assert leaf['finalPostVerified']and leaf['finishedAtMs']<leaf['routeEndMs']<=plan['workEndMs']
  assert leaf['cleanup']=={'contexts':True,'browser':True,'server':True}and all(x['closed']for x in leaf['resources'].values())
  assert consumer['resourcesClosed']and consumer['cleanupErrors']==[]and consumer['egress']==consumer['webSockets']==[]and leaf['denied']==leaf['serverDenied']==[]
  buildraw=files[find(files,'feature-round-dist'+(''if tag=='root'else'-hosted')+'.build.json')];build=json.loads(buildraw);assert sha(buildraw)==leaf['receiptSha256']and leaf['productionReceipt']==build and build['source']==APP and build['tree']==TREE and build['route']==route
  route_sup_path=find(files,f'feature-round/{tag}-supervisor.json');route_sup=json.loads(files[route_sup_path]);sup(route_sup,files,route_sup_path,leaf['routeEndMs'],passed)
  parent_route=parent['routes'][0 if tag=='root'else 1];assert parent_route['route']==route and parent_route['supervisor']==route_sup
  child_request=json.loads(files[find(files,f'feature-round/{tag}-child-request.json')]);assert child_request['route']==route and child_request['routeEndMs']==leaf['routeEndMs']and child_request['receiptSha256']==sha(buildraw)and child_request['authoritySha256']==sha(request)and child_request['caseKind']=='spreadsheet448'and child_request['parentPid']==route_sup['supervisorPid']
  if passed:
   case_clock=leaf['cases'][0]['clocks'];assert case_clock['cleanupUntil']-case_clock['workUntil']==20000 and case_clock['workUntil']<=utc_ms(req['inputStopAtUTC'])and utc_ms(consumer['finishedAtUTC'])<=case_clock['cleanupUntil']<leaf['routeEndMs']
  else:assert leaf['cases']==[]
  for served in leaf['served']:assert build['files'][served['key']]==served['sha256']
  assert any(r['sha256']==consumer['productHashes']['vendor/rekenbladengine/xlsx_wasm_bg.wasm']['sha256']for r in leaf['served'])
  for file,pin in consumer['productHashes'].items():
   b=blob(APP,file);assert len(b)==pin['bytes']and sha(b)==pin['sha256']
  assert consumer['preflight']and all(c['fresh']and c['closed']for c in consumer['contexts'])
  missing_traces=[c['ordinal']for c in consumer['contexts']if 'trace'not in c]
  assert missing_traces==([]if passed else[7]),'Unexpected trace gap; failed Mac new arm explicitly remains unqualified'
  assert all(c['trace']['guardIntact']and not c['trace']['calls']for c in consumer['contexts']if 'trace'in c)
  assert [c['ordinal']for c in consumer['contexts']]==list(range(1,len(consumer['contexts'])+1))
  cases=consumer['cases'];assert len(cases)==3 and cases[0]['pass']and cases[1]['pass']and cases[2]['pass']==passed
  key='meta'if platform=='macOS'else'ctrl';other='ctrl'if key=='meta'else'meta'
  for case in cases[:3 if passed else 2]:
   assert len(case['enters'])==1
   e=case['enters'][0];assert e['trusted']and e['focused']and e['formula']and e[key]and not e[other]and not e['alt']and not e['shift']and e['input']=='1.234'
  assert consumer['commands']['fill']==('Meta+Enter'if platform=='macOS'else'Control+Enter')
  for output in consumer['outputs']:
   name=PureWindowsPath(output['file']).name;matches=[n for n in files if n.endswith(f'feature-round/{tag}/spreadsheet448/'+name)];assert len(matches)==1;b=files[matches[0]];assert len(b)==output['bytes']and sha(b)==output['sha256']
   m=re.fullmatch(r'(en-US|nl-NL)-([0-9]+)-(preflight|baseline|final|locale-only)\.xlsx',name);assert m;region,ordinal,label=m.groups();stage='baseline'if label=='locale-only'else label
   with zipfile.ZipFile(BytesIO(b))as z:assert z.testzip()is None and len(z.namelist())==len(set(z.namelist()))
   actual=oracle.inspect(b,fixtures[region],q4,region,stage);assert actual['pass']and actual==output['oracle'],name
   cells=actual['actual'];v={a:Decimal(cells[a]['value'])for a in ['A1','A2','B1','C1','C2','L1']}
   assert v['C1']==v['A1']+v['B1']and v['C2']==v['A1']+v['A2']and v['L1']==v['A1']+v['A2']
   if stage=='final':assert v['A1']==v['A2']==(Decimal('1.234')if region=='en-US'else Decimal(1234))
   if label=='locale-only':assert cells==q4.snapshot(fixtures['en-US'])
   alloutputs.append({'route':route,'file':name,'region':region,'stage':stage,'sha256':sha(b),'xmlOracle':'PASS','decimalCacheArithmetic':'PASS','rawStyleBytesAndIndices':'PASS','formulaStructure':'PASS','locale':'PASS'})
  assert len(consumer['outputs'])==(15 if passed else 10)
  contexts=consumer['contexts'];assert len(contexts)==(9 if passed else 7)
  for case_index,context_index in [(0,2),(1,4)]+([(2,7)]if passed else[]):assert cases[case_index]['enters']==contexts[context_index]['trace']['enters']
  # The initial preflight and original two locale arms reopen exactly the retained saved bytes.
  for context_index,output_index in [(1,0),(3,4),(5,8)]:assert contexts[context_index]['inputSha256']==consumer['outputs'][output_index]['sha256']
  if passed:
   new=cases[2];assert new['changes']==[{'trusted':True,'focused':True,'intended':True,'value':'nl-NL'}]and new['reopen']=={'previousOrdinal':7,'ordinal':8,'inputSha256':new['localeOnly']['sha256'],'closedBeforeReopen':True}
   assert contexts[7]['inputSha256']==new['localeOnly']['sha256']==consumer['outputs'][10]['sha256']and contexts[8]['inputSha256']==new['redo']['sha256']==consumer['outputs'][13]['sha256']
   assert leaf['cases'][0]['result']==consumer
  else:
   assert 'Timeout 8000ms exceeded'in consumer['error']and 'Workbook locale'in consumer['error']and 'locator.inputValue'in consumer['error']and 'Format Cells'in consumer['error'];assert 'localeOnly'not in cases[2]and 'reopen'not in cases[2]
  routes.append({'route':route,'status':leaf['status'],'consumerStatus':consumer['status'],'savedXLSX':len(consumer['outputs']),'freshClosedContexts':len(contexts),'preflight':'PASS','originalLocaleCases':'PASS','newLocaleOnlyArm':'PASS'if passed else'FAIL_BEFORE_LOCALE_ONLY_SAVE','recordedEarlyEnter':cases[0]['enters'][0],'reportedCleanup':'all contexts/browser/server closed','missingTraceOrdinals':missing_traces,'error':leaf.get('error')})
 return {'artifact':int(id),'platform':platform,'sha256':expected_sha,'bytes':size,'memberCount':count,'job':job['id'],'jobConclusion':job['conclusion'],'qaEventHead':run['head_sha'],'appSource':APP,'appTree':TREE,'requestSha256':sha(request),'originalClock':{k:plan[k]for k in ['firstStepAtMs','workEndMs','cleanupEndMs','uploadEndMs','absoluteEndMs']},'actualMandatoryPreflight':'28/28 PASS','ownedCommandReceipts':commands,'parentStatus':parent['status'],'routes':routes,'outputs':alloutputs,'frontendQualification':'Recorded source/build/served-hash joins checked; no frontend asset re-fetch/rebuild by reviewer','nativeAcceptance':'NOT_RUN'}
def main():
 for row in load(R/'index.json'):
  b=(R/row['retained']).read_bytes();assert sha(b)==row['sha256']and b==blob(row['source'],row['path'])
 oracle=module('oracle448_offline',R/'oracle.py');q4=oracle.load_q4(R/'q4-oracle.py');fixtures={x:(R/'fixtures'/f'{x}.xlsx').read_bytes()for x in ['en-US','nl-NL']}
 raw=subprocess.check_output(['git','ls-tree','--full-tree','-r','-z',APP],cwd=D,timeout=10);product={row.split(b'\t',1)[1].decode():row.split(b'\t',1)[0].decode()for row in raw.split(b'\0')if row}
 spec=[('17210281207','Linux','4ac7445fc0e4a1b7f7403a6bf9e4c094f1661f12a70bbcc20090323fbc86f200',731516,93,True),('17210428020','Windows','9d1c47704f2927b39e20587695548e1ba530df2c3aacf42afe967d502dac7c3a',730081,93,True),('17210021958','macOS','2ea5046337f17318016127fcd4c162552fe5f7d5b05d82d89d1154417d340112',604319,67,False)]
 finalrun=load(P/'parent-final-run.json');finaljobs=load(P/'parent-final-jobs.json')['jobs'];features=[j for j in finaljobs if j['name'].startswith('feature-private (')]
 assert finalrun['id']==50259328069 and finalrun['head_sha']==QA and finalrun['run_attempt']==1 and finalrun['status']=='completed'and finalrun['conclusion']=='failure'
 assert len(features)==6 and sum(j['conclusion']=='success'for j in features)==5 and [j['id']for j in features if j['conclusion']=='failure']==[155013777795]
 assert sha((P/'source-manifest.json').read_bytes())==MANIFEST and (P/'source-manifest.json').read_bytes()==blob(QA,'qa/feature-round-20261218/manifest.json')
 assert (P/'bindings.json').read_bytes()==blob(QA,'qa/feature-round-20261218/bindings.json')and sha((P/'peer-review.json').read_bytes())=='333ee8d769c5a794f0184727e52eafd3c87150b8130374496352e6509c817352'
 results=[audit_one(*s,oracle,q4,fixtures,product)for s in spec];out={'schema':'actual448-offline-audit-v1','run':50259328069,'qa':QA,'app':APP,'results':results,'savedXLSXChecked':sum(len(r['outputs'])for r in results),'noReviewerBrowserSDKHostNetwork':True,'wholeRunConclusion':'failure','featureJobConclusions':[{k:j[k]for k in ['id','name','conclusion']}for j in features]};(D/'offline-result.json').write_text(json.dumps(out,indent=2)+'\n',encoding='utf-8',newline='\n');print(json.dumps({'platforms':[(r['platform'],r['parentStatus'],len(r['outputs']))for r in results],'savedXLSXChecked':out['savedXLSXChecked'],'allActualByteOracles':'PASS','overall3OSAcceptance':False}))
if __name__=='__main__':main()
