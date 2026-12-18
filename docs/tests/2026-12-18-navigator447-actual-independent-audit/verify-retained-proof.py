import copy,hashlib,io,json,re,stat,subprocess,sys,zipfile
from pathlib import Path,PurePosixPath
from functools import lru_cache
from xml.etree import ElementTree as E
QA='6dedc77d68fae0c930520f77dec2168073ed4d99';APP='747f0bc7244a5d56bdaceaa6374f2b4d4df74eea';TREE='c7bc319ecce3e49001aeb7e8eecec6d4cc6b39fb'
CACHE=Path('C:/Users/alper/Desktop/Documents/ChatGPT/code slaafjes/.local/integration-20261218/feature447448-allocation1')
OUT=Path('docs/tests/2026-12-18-navigator447-actual-independent-audit');OUT.mkdir(parents=True,exist_ok=True)
def sha(b):return hashlib.sha256(b).hexdigest()
fallback={}
def read(p):return p.read_bytes() if p.is_file() else fallback[str(p)]
def load(p):return json.loads(read(p).decode('utf-8-sig'))
@lru_cache(maxsize=None)
def gb(ref,p):return subprocess.check_output(['git','show',ref+':'+p])
def utc(s):
 from datetime import datetime
 return datetime.fromisoformat(s.replace('Z','+00:00')).timestamp()*1000
def ref(p):b=p.read_bytes();return {'path':str(p),'bytes':len(b),'sha256':sha(b)}
requestBytes=(CACHE/'request-navigator447.json').read_bytes();request=load(CACHE/'request-navigator447.json');requestSha=sha(requestBytes)
assert request['qaSource']==QA and request['appSource']==APP and request['appTree']==TREE and request['caseKind']=='navigator447'
assert sha(gb(QA,'qa/feature-round-20261218/manifest.json'))==request['manifestSha256']
for x in json.loads(gb(QA,'qa/feature-round-20261218/manifest.json'))['inputs']:assert len(gb(QA,x['path']))==x['bytes'] and sha(gb(QA,x['path']))==x['sha256']
fixture=json.loads(gb(QA,'qa/navigator447-20261215/ui-fixture.json'))
expected={'paragraphs':fixture['paragraphs'],'headings':[{'index':i,'text':s,'level':0} for i,s in zip(fixture['headingIndices'],fixture['headings'])]}
edited=copy.deepcopy(expected);edited['paragraphs'][fixture['headingIndices'][1]]='Q'+edited['paragraphs'][fixture['headingIndices'][1]];edited['headings'][1]['text']='Q'+edited['headings'][1]['text']
W='{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
def parseDocx(raw):
 with zipfile.ZipFile(io.BytesIO(raw)) as z:
  assert z.testzip() is None and len(z.namelist())==len(set(z.namelist()))
  main=E.fromstring(z.read('word/document.xml'));body=main.find(W+'body');assert body is not None
  assert all(x.tag in [W+'p',W+'sectPr'] for x in body)
  styles={}
  for st in E.fromstring(z.read('word/styles.xml')).findall(W+'style'):
   lev=st.find(W+'pPr/'+W+'outlineLvl');base=st.find(W+'basedOn')
   styles[st.get(W+'styleId')]=(lev.get(W+'val') if lev is not None else None,base.get(W+'val') if base is not None else None)
  paragraphs=[];headings=[]
  for p in body.findall(W+'p'):
   for bad in ['delText','drawing','instrText','fldSimple','object','pict','tab','br','cr']:assert p.find('.//'+W+bad) is None,bad
   text=''.join(t.text or '' for t in p.iter(W+'t'));pr=p.find(W+'pPr');lev=pr.find(W+'outlineLvl') if pr is not None else None
   level=lev.get(W+'val') if lev is not None else None;style=pr.find(W+'pStyle') if pr is not None else None;style=style.get(W+'val') if style is not None else None;seen=set()
   while level is None and style:
    assert style not in seen and len(seen)<64;seen.add(style)
    if style not in styles:break
    level,style=styles[style]
   if level is not None and int(level)<9:headings.append({'index':len(paragraphs),'text':text,'level':int(level)})
   paragraphs.append(text)
  return {'paragraphs':paragraphs,'headings':headings}
def supervisor(p,deadline=None):
 d=load(p);assert d['status']=='PASS' and d['exitCode']==0 and d['signal'] is None and d['ownedRootExitObserved'] is True and d['timedOut'] is False
 assert not d.get('cleanupUnconfirmed',False) and d['startedEpochMs']<d['finishedEpochMs']<d['deadlineEpochMs']
 if deadline is not None:assert d['deadlineEpochMs']==deadline
 for suffix in ['stdout','stderr']:
  q=p.with_name(p.name+'.'+suffix);assert sha(read(q))==d[suffix+'Sha256']
 return d
results=[];indices={}
for arg in sys.argv[1:] or ['17210166403']:
 root=CACHE/'artifacts'/arg;art=load(root/'artifact.json');job=load(root/'job.json');run=load(root/'run.json');raw=(root/'original-proof.zip').read_bytes()
 assert art['id']==int(arg) and len(raw)==art['size_in_bytes'] and 'sha256:'+sha(raw)==art['digest']
 assert art['workflow_run']['id']==50259328069 and art['workflow_run']['head_sha']==QA
 assert run['id']==50259328069 and run['head_sha']==QA and run['run_attempt']==1
 assert job['run_id']==run['id'] and job['head_sha']==QA and job['run_attempt']==1 and job['conclusion']=='success' and 'navigator447' in job['name']
 with zipfile.ZipFile(root/'original-proof.zip') as z:
  assert z.testzip() is None and len(z.namelist())==len(set(z.namelist()))
  inv={};missingUnpacked=[]
  for i in z.infolist():
   p=PurePosixPath(i.filename);assert not p.is_absolute() and '..' not in p.parts and '\\' not in i.filename and ':' not in i.filename and not stat.S_ISLNK(i.external_attr>>16)
   if i.is_dir():continue
   b=z.read(i);extracted=root/'unpacked'/i.filename
   if extracted.is_file():assert extracted.read_bytes()==b
   else:missingUnpacked.append(i.filename);fallback[str(extracted)]=b
   inv[i.filename]={'bytes':len(b),'sha256':sha(b),'crc32':f'{i.CRC:08x}'}
  supplied=load(root/'members.json')
  assert len(supplied)==len(inv)
  for i in supplied:assert all(inv[i['path']][k]==i[k] for k in ['bytes','sha256','crc32'])
 indices[arg]=inv;u=root/'unpacked';appRoot=next(u.glob('**/app/.local/feature-round'));parent=next(u.glob('**/control/.local/feature-round-parent'))
 plan=load(u/'_temp/feature-round-allocation.json');assert (u/'_temp/feature-round-root-request.json').read_bytes()==requestBytes
 assert plan['request']==request and plan['requestSha256']==requestSha and plan['caseKind']=='navigator447'
 assert utc(request['issuedAtUTC'])<=plan['firstStepAtMs']<=utc(request['startNotAfterUTC'])
 assert [plan['workEndMs']-plan['firstStepAtMs'],plan['cleanupEndMs']-plan['workEndMs'],plan['uploadEndMs']-plan['cleanupEndMs']]==[2100000,300000,180000]
 assert plan['uploadEndMs']<=utc(request['stopAtUTC']) and plan['workEndMs']<=utc(request['inputStopAtUTC'])
 outer=supervisor(parent/'round-supervisor.json',plan['workEndMs']);pre=supervisor(parent/'parent-checks-supervisor.json',plan['workEndMs'])
 phaseSupervisors=[]
 phasePaths=[root/'unpacked'/name for name in inv if name.endswith('-supervisor.json') and name.rsplit('/',1)[0].endswith('feature-round-parent')]
 assert len(phasePaths)==8
 for p in sorted(phasePaths):
  phase=supervisor(p,plan['workEndMs']);phaseSupervisors.append({'file':p.name,'started':phase['startedEpochMs'],'finished':phase['finishedEpochMs'],'normalExit':True})
 tap=(parent/'parent-checks-supervisor.json.stdout').read_text();assert re.search(r'^# pass 28$',tap,re.M) and re.search(r'^# fail 0$',tap,re.M) and re.search(r'^# skipped 0$',tap,re.M)
 src=load(appRoot/'source-binding.json');assert src['appSource']==APP and src['appTree']==TREE and src['qaSource']==QA and src['qaTree']==request['qaTree'] and src['manifestSha256']==request['manifestSha256'] and src['productChangedByQA'] is False
 actualTree={x['file']:x['object'] for x in src['fullAppInputs']};canonical={}
 for line in subprocess.check_output(['git','ls-tree','-r',APP]).decode().splitlines():
  value,path=line.split('\t',1);canonical[path]=value
 assert actualTree==canonical
 main=load(appRoot/'report.json');assert main['status']=='PASS_BOUNDED_FEATURE447448' and main['caseKind']=='navigator447' and main['source']==APP and main['qaSource']==QA and main['requestSha256']==requestSha
 assert main['firstStepAtMs']==plan['firstStepAtMs'] and main['workEndMs']==plan['workEndMs'] and main['finishedAtMs']<plan['workEndMs']
 item={'artifactId':int(arg),'artifactName':art['name'],'job':job['id'],'bytes':len(raw),'sha256':sha(raw),'members':len(inv),'unpackedPresentBytesVerified':len(inv)-len(missingUnpacked),'missingUnpackedMembersAuditedDirectlyFromWholeZIP':missingUnpacked,'preflightPassed':28,'sourceInputs':len(actualTree),'firstStepAtMs':plan['firstStepAtMs'],'workEndMs':plan['workEndMs'],'outerNormalExit':True,'ownedPhaseSupervisors':phaseSupervisors,'routes':[]}
 for tag,route in [('root','/'),('hosted','/office/')]:
  rp=appRoot/tag;d=load(rp/'report.json');leaf=load(rp/'navigator447/report.json');cr=load(appRoot/(tag+'-child-request.json'));clock=d['cases'][0]['clocks'];receiptFile=next(appRoot.parent.glob('feature-round-dist'+('' if tag=='root' else '-hosted')+'.build.json'))
  receipt=load(receiptFile);assert receipt['source']==APP and receipt['tree']==TREE and receipt['route']==route
  assert d['status']=='PASS' and d['source']==APP and d['tree']==TREE and d['qaSource']==QA and d['requestSha256']==requestSha and d['route']==route
  assert d['qaTree']==request['qaTree'] and cr['caseKind']=='navigator447' and cr['authoritySha256']==requestSha and pre['finishedEpochMs']<d['startedAtMs']
  assert d['cleanup']=={'contexts':True,'browser':True,'server':True} and d['denied']==[] and d['serverDenied']==[] and d['finalPostVerified'] is True
  assert d['productionReceipt']==receipt and d['receiptSha256']==sha(receiptFile.read_bytes())==cr['receiptSha256']
  for served in d['served']:assert receipt['files'][served['key']]==served['sha256']
  assert d['startedAtMs']<d['finishedAtMs']<d['routeEndMs']<plan['workEndMs']
  assert clock['cleanupUntil']-clock['workUntil']==20000 and clock['cleanupUntil']<d['routeEndMs']
  supervisor(appRoot/(tag+'-supervisor.json'),d['routeEndMs'])
  assert leaf['status']=='PASS_BOUNDED_BROWSER_CASE' and leaf['cleanup'] is True and leaf['errors']==[] and leaf['webSocketAttempts']==[] and all(x['allowed'] for x in leaf['networkAttempts'])
  assert len(leaf['contexts'])==2 and all(x['created'] and x['closed'] and not x['pending'] for x in leaf['contexts'])
  q=leaf['qualification'];assert q['closed'] and q['exitCode']==0 and q['signal'] is None and q['workUntil']==clock['workUntil']
  assert q['workerSha256']==sha(gb(QA,'qa/navigator447-20261215/qualification-worker.mjs'))
  qdir=rp/'navigator447';jobBytes=(qdir/'qualification-job.json').read_bytes();qualificationJob=load(qdir/'qualification-job.json')
  assert sha(jobBytes)==q['jobSha256'] and qualificationJob['workUntil']==clock['workUntil']
  assert sha((qdir/'qualified-worker.mjs').read_bytes())==q['workerSha256']==qualificationJob['workerSha256']
  assert sha((qdir/'qualified-validator.mjs').read_bytes())==q['helperSha256']==qualificationJob['helperSha256']
  assert q['canonicalHelperSha256']==sha(gb(APP,'scripts/writer-proefbuild.mjs'))
  qualified=json.loads(q['stdout']);assert qualified['build']==receipt and qualified['helperSha256']==q['helperSha256'] and qualified['workerSha256']==q['workerSha256']
  import base64
  assert base64.b64decode(qualified['rawReceiptBase64'],validate=True)==receiptFile.read_bytes()
  assert leaf['build']=={'source':APP,'tree':TREE,'route':route,'receiptSha256':sha(receiptFile.read_bytes())}
  assert (rp/'navigator447/build-receipt.json').read_bytes()==receiptFile.read_bytes()
  phases=leaf['phases'];names=[x['name'] for x in phases];assert len(phases)==28
  for milestone,cur,labels in [('clean-before-edit','NAV447 BRAVO',fixture['headings']),('heading-edited','QNAV447 BRAVO',[fixture['headings'][0],'QNAV447 BRAVO',fixture['headings'][2]]),('undo','NAV447 BRAVO',fixture['headings']),('redo','QNAV447 BRAVO',[fixture['headings'][0],'QNAV447 BRAVO',fixture['headings'][2]]),('document-start','NAV447 ALPHA',[fixture['headings'][0],'QNAV447 BRAVO',fixture['headings'][2]]),('document-end','NAV447 CHARLIE',[fixture['headings'][0],'QNAV447 BRAVO',fixture['headings'][2]])]:
   p=next(x for x in phases if x['name']==milestone);assert p['current']==[cur] and p['labels']==labels
  assert next(x for x in phases if x['name']=='clean-before-edit')['activeTabs'][0]['dirty'] is False
  assert next(x for x in phases if x['name']=='heading-edited')['activeTabs'][0]['dirty'] is True
  keys=[x for x in phases if x['name']=='before-key'];assert len(keys)==7 and [x['key'] for x in keys[:3]]==['Q','ControlOrMeta+z','ControlOrMeta+y']
  assert sum(x['key']=='Q' for x in keys)==1
  for p in keys:
   f=p['focus'];assert p['inputFocused'] is True and f['contract']=='SINGLE_WRITER_BODY_PORTAL_FILENAME_V2'
   for k in ['filenameVisible','filenameSpan','actualActiveInput','bodyPortal','textarea','writable','visible']:assert f[k] is True
   for k in ['inputCount','writerCount','navigatorCount','activeTabCount','filenameCount']:assert f[k]==1
   assert f['expectedDocument']==f['activeDocument'] and f['testId']=='yrs-input' and f['story']=='body' and p['modal'] is False
   assert plan['firstStepAtMs']<=p['time']<clock['workUntil']
  docs=[]
  for name in ['source.docx','saved.docx','reopened-saved.docx']:
   p=rp/'navigator447'/name;b=p.read_bytes();assert parseDocx(b)==(expected if name=='source.docx' else edited)
   if name=='source.docx':assert sha(b)==fixture['sha256']
   else:
    ph=next(x for x in phases if x['name']=='saved:'+name);assert ph['sha256']==sha(b) and ph['exact'] is True
   docs.append({'name':name,'bytes':len(b),'sha256':sha(b),'independentXML':'PASS_27_PARAGRAPHS_3_HEADINGS'})
  item['routes'].append({'route':route,'phases':28,'beforeKeyFocusIdentityChecks':7,'cleanup':d['cleanup'],'qualificationWorkerNormalExit':True,'exactLoadedHelperAndWorkerSnapshots':'PASS','servedAssetHashesJoined':len(d['served']),'docx':docs,'reportSha256':sha((rp/'navigator447/report.json').read_bytes())})
 results.append(item)
(OUT/'member-inventory.json').write_text(json.dumps(indices,indent=2)+'\n',encoding='utf-8')
report={'status':'PASS_BOUNDED_ACTUAL_NAVIGATOR_BROWSER_AVAILABLE_PLATFORMS','run':50259328069,'attempt':1,'QA':QA,'APP':APP,'APPtree':TREE,'requestSha256':requestSha,'request':request,'platforms':results,'findings':[],'scope':'One Writer document, three plain headings, keyboard entry/UndoRedo/document start/end, current Navigator label, one exact Q title prefix, save/fresh context/reopen/save, both routes.','limits':['No viewport-wheel/scroll-driven current-heading acceptance; keyboard/navigation contract only.','No native app/package/physical HID/full document fidelity or universal descendant/capture closure claim.','Actual dist bodies absent: served hashes join source-bound receipt inventory, not independent full asset-body rehash.','Older failed runs remain failed and source-only reviews are not relabelled as actual passes.','No host/browser/GUI/SDK/WASM/build/download/CI/main action by reviewer.']}
(OUT/'review.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'status':report['status'],'platforms':len(results),'routes':len(results)*2,'DOCX':len(results)*6,'reviewSHA':sha((OUT/'review.json').read_bytes())}))
