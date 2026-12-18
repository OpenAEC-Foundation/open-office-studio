import base64,copy,hashlib,importlib.util,io,json,re,shutil,stat,subprocess,sys,zipfile
from functools import lru_cache
from pathlib import Path,PurePosixPath
QA='b1e3d12f6a0bd6784e17fa8de848f34ea346a781';LEAF='c6e18772afb2b562958d830f0b35d887b4df84ce';APP='747f0bc7244a5d56bdaceaa6374f2b4d4df74eea';TREE='c7bc319ecce3e49001aeb7e8eecec6d4cc6b39fb';PREFIX='qa/spreadsheet448-20261215/'
CACHE=Path('C:/Users/alper/Desktop/Documents/ChatGPT/code slaafjes/.local/integration-20261218/feature448-mac-diagnostic-allocation1');ROOT=CACHE/'artifacts/17211871986'
OUT=Path('docs/tests/2026-12-18-mac448-diagnostic-actual-audit');OUT.mkdir(parents=True,exist_ok=True)
if '--retained' in sys.argv:
 ROOT=OUT/'raw';CACHE=OUT/'root-metadata'
 OUT=Path('.local/mac448-audit/replay');OUT.mkdir(parents=True,exist_ok=True)
def sha(b):return hashlib.sha256(b).hexdigest()
def load(p):return json.loads(p.read_bytes().decode('utf-8-sig'))
@lru_cache(maxsize=None)
def gb(ref,p):return subprocess.check_output(['git','show',ref+':'+p])
raw=(ROOT/'original-proof.zip').read_bytes();art=load(ROOT/'artifact.json');job=load(ROOT/'job.json');run=load(ROOT/'run.json')
assert len(raw)==610650==art['size_in_bytes'] and sha(raw)=='7da1c9d80fe8c0320753aee1d7a4856385d6d081d53b20f0798c02f1b170dd89' and art['digest']=='sha256:'+sha(raw)
assert art['workflow_run']['id']==run['id']==job['run_id']==50264074143 and art['workflow_run']['head_sha']==run['head_sha']==job['head_sha']==QA
assert job['id']==155029617219 and job['conclusion']=='failure' and job['run_attempt']==1
with zipfile.ZipFile(io.BytesIO(raw)) as z:
 assert z.testzip() is None and len(z.namelist())==len(set(z.namelist()))==67
 parts={}
 for i in z.infolist():
  p=PurePosixPath(i.filename);assert not p.is_absolute() and '..' not in p.parts and '\\' not in i.filename and ':' not in i.filename and not stat.S_ISLNK(i.external_attr>>16)
  if not i.is_dir():parts[i.filename]=z.read(i)
 members={x['path']:x for x in load(ROOT/'members.json')};assert set(parts)==set(members)
 for n,b in parts.items():assert sha(b)==members[n]['sha256'] and len(b)==members[n]['bytes']
def path(suffix):
 names=[p for p in parts if p.endswith(suffix)];assert len(names)==1,(suffix,names);return names[0]
def data(suffix):return parts[path(suffix)]
def j(suffix):return json.loads(data(suffix))
requestBytes=(CACHE/'request-spreadsheet448.json').read_bytes();request=load(CACHE/'request-spreadsheet448.json');requestSha=sha(requestBytes)
assert request['qaSource']==QA and request['appSource']==APP and request['appTree']==TREE and request['caseKind']=='spreadsheet448'
assert data('/_temp/feature-round-root-request.json')==requestBytes if any(n.endswith('/_temp/feature-round-root-request.json') for n in parts) else parts['_temp/feature-round-root-request.json']==requestBytes
plan=json.loads(parts['_temp/feature-round-allocation.json']);assert plan['request']==request and plan['requestSha256']==requestSha
assert [plan['workEndMs']-plan['firstStepAtMs'],plan['cleanupEndMs']-plan['workEndMs'],plan['uploadEndMs']-plan['cleanupEndMs']]==[2100000,300000,180000]
manifest=gb(QA,'qa/feature-round-20261218/manifest.json');assert sha(manifest)==request['manifestSha256']
for x in json.loads(manifest)['inputs']:assert sha(gb(QA,x['path']))==x['sha256'] and len(gb(QA,x['path']))==x['bytes']
assert sha(gb(QA,PREFIX+'consumer.mjs'))==request['consumer448Sha256']=='fa946b488c4c3b816c1fdb2035f1f40e5dd5adfaf1b3ca9696a89ee1d9f235ca'
for x,h in json.loads(gb(QA,PREFIX+'files.json')).items():assert gb(QA,PREFIX+x)==gb(LEAF,PREFIX+x) and sha(gb(QA,PREFIX+x))==h
src=j('/feature-round/source-binding.json');assert src['appSource']==APP and src['appTree']==TREE and src['qaSource']==QA and src['qaTree']==request['qaTree'] and src['productChangedByQA'] is False
canonical={}
for row in subprocess.check_output(['git','ls-tree','-r',APP]).decode().splitlines():
 v,p=row.split('\t',1);canonical[p]=v
assert {x['file']:x['object'] for x in src['fullAppInputs']}==canonical
parent=j('/root/report.json');leaf=j('/root/spreadsheet448/report.json');whole=j('/feature-round/report.json')
assert parent['status']=='FAIL' and leaf['status']=='FAIL_OR_NOT_COMPLETED' and whole['status']=='FAIL_OR_INCOMPLETE'
assert len(whole['routes'])==1 and not any('/hosted/spreadsheet448/' in n for n in parts)
assert leaf['source']==APP and leaf['tree']==TREE and leaf['route']=='/' and 'locator.inputValue: Timeout 8000ms exceeded.' in leaf['error']
assert parent['error']['message'] in leaf['error'] or leaf['error'].startswith(parent['error']['message'].split('\n')[0])
assert parent['cleanup']=={'contexts':True,'browser':True,'server':True} and parent['finalPostVerified'] is True and parent['denied']==[] and parent['serverDenied']==[]
assert leaf['resourcesClosed'] is True and leaf['cleanupErrors']==[] and leaf['egress']==[] and leaf['webSockets']==[]
assert len(leaf['contexts'])==7 and all(x['closed'] is True for x in leaf['contexts'])
assert len(leaf['outputs'])==10 and leaf['preflight'] is True and leaf['cases'][0]['pass'] and leaf['cases'][1]['pass'] and not leaf['cases'][2]['pass']
supervisors=[]
for p,b in parts.items():
 if p.endswith('-supervisor.json') and (p.rsplit('/',1)[0].endswith('feature-round-parent') or p.endswith('/feature-round/root-supervisor.json')):
  s=json.loads(b);assert s['ownedRootExitObserved'] is True and s['signal'] is None and s['timedOut'] is False and s['finishedEpochMs']<s['deadlineEpochMs']
  for typ in ['stdout','stderr']:assert sha(parts[p+'.'+typ])==s[typ+'Sha256']
  supervisors.append({k:s[k] for k in ['kind','status','exitCode','deadlineEpochMs','finishedEpochMs'] if k in s})
tap=data('/feature-round-parent/parent-checks-supervisor.json.stdout').decode();assert re.search(r'^# pass 29$',tap,re.M) and re.search(r'^# fail 0$',tap,re.M) and re.search(r'^# skipped 0$',tap,re.M)
assert whole['finishedAtMs']<plan['workEndMs'] and parent['finishedAtMs']<parent['routeEndMs']<plan['workEndMs']
# Reuse the canonical, already-reviewed independent stdlib XML oracle, not the retained boolean.
helper=Path('.local/mac448-audit/oracle');helper.mkdir(parents=True,exist_ok=True)
for n in ['oracle.py','source-pins.json']:(helper/n).write_bytes(gb(QA,PREFIX+n))
q4=helper/'q4-oracle.py';q4.write_bytes(gb('f311b7e5daefca656895304732749cd45d55a25e','qa/paste-special-20261210/oracle.py'))
spec=importlib.util.spec_from_file_location('audit448oracle',helper/'oracle.py');oracle=importlib.util.module_from_spec(spec);spec.loader.exec_module(oracle);base=oracle.load_q4(q4)
saved=[]
for row in leaf['outputs']:
 b=data('/root/spreadsheet448/'+Path(row['file']).name);assert len(b)==row['bytes'] and sha(b)==row['sha256'];region=row['oracle']['region'];stage=row['oracle']['stage']
 result=oracle.inspect(b,gb(QA,PREFIX+'fixtures/'+region+'.xlsx'),base,region,stage);assert result['pass'] and result==row['oracle']
 saved.append({'file':Path(row['file']).name,'bytes':len(b),'sha256':sha(b),'region':region,'stage':stage,'independentXML':'PASS'})
ctx=leaf['contexts'][6];assert ctx['name']=='QA448-locale-only.xlsx' and len(ctx['localeDiagnostics'])==2
after,failure=ctx['localeDiagnostics'];assert after['phase']=='after-three-keys' and failure['phase']=='failure' and after['status']==failure['status']=='RECORDED'
a=after['observation'];f=failure['observation'];assert len(a['rows'])==44 and len(f['rows'])==52 and f['rows'][:44]==a['rows']
for o in [a,f]:
 assert o['errors']==[] and o['dropped']==0 and o['pending']==0
 assert o['current']['dialogCount']==0 and o['current']['selectCount']==0 and o['current']['dialogConnected'] is False
 assert o['current']['select']=={'tag':'SELECT','connected':False,'focused':False,'value':'en-US'}
assert f['dom']['dialogs']==[] and f['q4']['calls']==[]
rows=f['rows'];captures=[(i,x) for i,x in enumerate(rows) if x['phase']=='capture'];down=[(i,x) for i,x in captures if x['type']=='keydown']
assert [x['key'] for i,x in down]==['ArrowUp','ArrowUp','Enter']
for i,x in down:assert x['trusted'] is True and x['target']['tag']=='SELECT' and x['target']['focused'] is True and x['target']['connected'] is True and x['target']['value']=='en-US'
assert not any(x.get('type') in ['input','change'] for x in rows)
submit=next((i,x) for i,x in captures if x['type']=='submit');removal=next((i,x) for i,x in enumerate(rows) if x['phase']=='dialog-removal')
assert submit[1]['trusted'] and submit[1]['target']['tag']=='FORM' and down[-1][1]['state']['at']<submit[1]['state']['at']<removal[1]['state']['at']<a['current']['at']<f['current']['at']
assert all(x['eventPhase']==1 and x['dispatchEnded'] is False for x in rows if x['phase']=='after-capture-microtask' and x.get('type') in ['keydown','submit'])
timeline=[{'row':i,'atMs':x['state']['at'],'phase':x['phase'],'type':x.get('type'),'key':x.get('key'),'trusted':x.get('trusted'),'eventPhase':x.get('eventPhase'),'dispatchEnded':x.get('dispatchEnded'),'defaultPreventedAtThisObservation':x.get('defaultPrevented'),'target':x.get('target'),'state':x['state']} for i,x in enumerate(rows)]
(OUT/'event-timeline.json').write_text(json.dumps(timeline,indent=2)+'\n',encoding='utf-8')
report={'status':'FAIL_ACTUAL_CASE__DIAGNOSTIC_EVIDENCE_INDEPENDENTLY_QUALIFIED','run':50264074143,'attempt':1,'job':job['id'],'artifact':art['id'],'ZIP':{'bytes':len(raw),'sha256':sha(raw),'members':len(parts),'CRC':'PASS'},'QA':QA,'APP':APP,'APPtree':TREE,'requestSha256':requestSha,'consumerSha256':request['consumer448Sha256'],'route':'/','hostedRoute':'NOTRUN_AFTER_TERMINAL_ROOT_FAILURE','sourceManifestInputs':len(json.loads(manifest)['inputs']),'preflight':{'pass':29,'fail':0,'skip':0},'firstError':leaf['error'],'diagnostics':{'contextOrdinal':7,'contextName':ctx['name'],'afterRows':44,'failureRows':52,'exactPrefixPreserved':True,'errors':[],'dropped':0,'pending':0,'keyDowns':[{'key':x['key'],'atMs':x['state']['at'],'targetValue':x['target']['value'],'trusted':x['trusted'],'focused':x['target']['focused']} for i,x in down],'submitAtMs':submit[1]['state']['at'],'removalAtMs':removal[1]['state']['at'],'afterReadAtMs':a['current']['at'],'failureReadAtMs':f['current']['at'],'inputOrChangeRows':0,'microtaskBoundary':'Key/submit microtasks still have eventPhase1 and dispatchEndedfalse. Observed defaultPreventedfalse is NOT a final uncancelled/default-action conclusion.','DOMBoundary':'OuterHTML has10 options and no selected attributes; do not infer firstoptionnlNL as currentvalue. Actual live/disconnectedSELECT.value observations remainenUS. Native popup highlight is not observed.','failureDOMRetained':True,'q4Calls':[]},'savedXLSX':saved,'resources':{'contexts':7,'allClosed':True,'consumerResourcesClosed':True,'parentCleanup':parent['cleanup'],'networkEgress':[],'webSockets':[],'supervisors':supervisors},'clock':{'firstStepAtMs':plan['firstStepAtMs'],'workEndMs':plan['workEndMs'],'cleanupEndMs':plan['cleanupEndMs'],'uploadEndMs':plan['uploadEndMs'],'caseClocks':parent['cases'] if False else 'Case failed before result was appended; original work/cleanup budget remains in parentsource, both supervisors exited normally before deadlines.','parentFinishedAtMs':whole['finishedAtMs']},'conclusions':['Trusted keyboard delivery to the intended focusedSELECT is observed for2ArrowUp+Enter; no DOM input/change or nlNL value is observed within the uncapped buffer.','FORMsubmit and dialogue removal follow Enter, with enUS still observed. This sequence is established; browser-native selection/defaultaction/handler cause is not.','Original two locale arms and preflight10XLSX outputs independently pass XML. No locale-only XLSX or subsequent CtrlEnter/freshreopen arm was reached.','No product cause/fix, no harmless-driver classification, no functional PASS for this failed case; previous Macfailure remains separate.'],'limits':['No native app/menu highlight/physicalHID or final defaultPrevented outcome proof.','No new host/GUI/SDK/WASM/build/networkGET/CI/input/product edit/main/issue action by reviewer.','Event times are performance.now within context7, not independently joined to epoch inputtimestamps.','Raw firsterror, metadata, complete proof and prior failures are preserved.']}
(OUT/'review.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'status':report['status'],'reviewSha256':sha((OUT/'review.json').read_bytes()),'savedXLSX':len(saved),'buffers':[44,52]}))
