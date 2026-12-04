from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as E
from PIL import Image,ImageChops
import json,hashlib,base64,sys,struct,gzip
r=Path.cwd();p=Path(sys.argv[1]).resolve()if len(sys.argv)>1 else Path(__file__).resolve().parent;b=p.parent
def read(f):
 if not f.exists()and f.name=='rapport.json':f=f.with_name('rapport.json.gz')
 return json.loads(gzip.decompress(f.read_bytes())if f.suffix=='.gz'else f.read_text())
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
fixture=r/'docs/tests/writer-rust-plakbatch/bron-128-tabellen.docx';m=read(b/'native-workerbinding/bronbundel.json');exe=b/'native-workerbinding/open-office-studio-workerbinding'
ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'};ref=Image.open(b/'invoerprofiel-u/native-4-U/selectie-gereed.png').convert('RGB');crop=(300,184,1430,979)
def raw(q):
 v=q if 'base64'in q else pool[q['bronpool']];assert v['bytes']==q['bytes']and v['sha256']==q['sha256'];data=base64.b64decode(v['base64'],validate=True);assert len(data)==q['bytes']and hashlib.sha256(data).hexdigest()==q['sha256'];return data
def slim(x):
 if isinstance(x,dict):return{k:slim(v)for k,v in x.items()if k!='base64'}
 if isinstance(x,list):return[slim(v)for v in x]
 return x
out=[]
with ZipFile(fixture)as orig:
 xml=E.fromstring(orig.read('word/document.xml'));txt=lambda el:''.join(t.text or ''for t in el.findall('.//w:t',ns));tables=lambda el:[E.tostring(t)for t in el.findall('.//w:tbl',ns)]
 for name in ['selectie-model-live']:
  d=p/name;a=read(d/'rapport.json');assert a['geslaagd']and not any(a['fouten'].values())and a['proefmarker_verwijderd']
  pool=a['fontset_worker']['bytePool']
  for key,val in pool.items():assert key==val['sha256'];raw(val)
  assert a['programma_sha256']==a['startprogramma_sha256']==sha(exe)and a['script_sha256']==sha(p/'proef.py')and a['probe_sha256']==sha(p/'probe-actueel.js')and all(a['wachtrij_herstel'].values())
  for role in ['main','editors','kern','worker']:assert a[role+'_runtime']['sha256']==m[role]['sha256']and a[role+'_runtime']['bytes']==m[role]['bytes']
  for name2,h in a['model_hashes'].items():assert sha(r/'native/onderzoek/writer-layoutcyclus'/name2)==h
  assert a['worker_script']['sha256']==m['worker']['sha256']and a['debugger_ijk']==3 and not a['onverwachte_worker_pauzes']and not a['worker_snapshots']['errors']
  assert len(a['breakpoints'])==8
  for q in a['breakpoints']:
   loc=q['antwoord']['actualLocation'];assert loc['scriptId']==a['worker_script']['meta']['scriptId']and all(loc[k]==v for k,v in q['doel'].items())
  assert all(a['fontbron_herstel'].values())
  wi=a['worker_snapshots']['wasmInput'];fp=a['worker_snapshots']['frameProbe'];explicit=False
  assert wi['ownerSame']and wi['opnameVoorNativeCall']and wi['utf8Afgeleid']and wi['managedMethodRestored']
  assert raw(wi['bytes'])==wi['input'].encode('utf-8')
  original=(b/'native-workerbinding/dist'/m['worker']['pad']).read_text();assert wi['originalFunctionSource']in original
  assert fp['expliciet']is explicit and fp['nativeResetCalls']==int(explicit)and fp['frameBuilderRestored']and fp['resetMethodRestored']
  assert fp['rawBefore']['reset']==fp['rawAfter']['reset']==1 and fp['rawBefore']['layout']==fp['rawAfter']['layout']==1
  assert fp['rawBefore']['frameBasis']==0 and fp['rawAfter']['frameBasis']==int(explicit)
  assert fp['frameBefore']and fp['frameOldAfter']is(not explicit)and fp['frameNewAfter']and fp['layoutBefore']and fp['layoutAfter']and fp['inputBefore']and fp['inputAfter']and fp['retainedLayoutExact']
  header=bytes(fp['packet']['header']);assert header[:4]==b'FDV1'
  version,hlen,total,flags=struct.unpack_from('<HHII',header,4);docEpoch,layoutEpoch,frameEpoch,baseEpoch=struct.unpack_from('<QQQQ',header,16)
  assert version==1 and hlen==80 and total==fp['packet']['bytes']and flags in [0,1]
  if explicit:assert flags==1 and baseEpoch==0 and fp['resetOriginalFunctionSource']in original
  else:assert flags==0 and baseEpoch==fp['packet']['expectedFrameEpoch']
  fp['header_gelezen']={'volledig':flags==1,'docEpoch':docEpoch,'layoutEpoch':layoutEpoch,'frameEpoch':frameEpoch,'baseEpoch':baseEpoch,'bytes':total}

  fs=a['fontset_worker'];recs=fs['records'];contexts=fs['contexts']
  helper=r/'native/onderzoek/writer-layoutcyclus/font-generaties.mjs'
  assert fs['factorySha']==a['fontset_installatie']['fontFactorySha']==sha(helper)
  assert helper.read_text().replace('export function ','function ') in (p/'font-init.js').read_text()
  assert fs['initState']['bekend'] is False and fs['initState']['certified'] is False
  assert fs['hersteld'] and not fs['errors'] and len(contexts)==2
  assert contexts[0]['mode']=='mist-laatste' and not contexts[0]['actueel'] and not contexts[0]['after']['bekend']
  assert contexts[1]['mode']=='herstel' and contexts[1]['actueel'] and contexts[1]['after']['bekend']
  assert contexts[0]['pointer']==contexts[1]['pointer']>0 and contexts[0]['id']!=contexts[1]['id']
  assert fs['leaseBeforeStop'] and not fs['leaseAfterStop'] and fs['stopState']['gestopt'] and not fs['stopState']['bekend']
  assert len(recs)==sum(c['fonts']+1 for c in contexts)
  for index,keys in enumerate([('fontset_host','fontset_sync'),('fontset_host_herstel','fontset_sync_herstel')]):
   hs=a[keys[0]];sync=a[keys[1]];ctx=contexts[index];calls=[q for q in recs if q['requestId']==ctx['id']]
   assert ctx['id']==sync['request']['id']==sync['response']['id'] and sync['response']['ok'] and sync['response']['pendingSame'] and sync['hersteld']
   assert sync['request']['revision']==hs['afterRevision']==ctx['revision'] and sync['request']['base'] is None and sync['response']['frameBytes']==sync['decodedFrameBytes']>0
   assert hs['fonts']==hs['afterFonts'] and hs['beforeBase'] is None and hs['afterBase'] is None and hs['afterRevision']==hs['beforeRevision']+1+len(hs['fonts'])
   assert all(hs[k] for k in ['bronExact','vectorExact','versieExact','selectieExact'])
   assert ctx['before']['reeks'] and not ctx['before']['bekend'] and not ctx['after']['reeks']
   assert len(calls)==len(hs['fonts'])+1 and calls[0]['name']=='clearFonts' and calls[0]['args']==[]
   assert all(q['sameOwner'] and q['klaar'] and q['bronExact'] and q['vectorExact'] and q['sameRequest'] and q['modelBegin'] and q['pointer']==ctx['pointer'] and q['originalFunctionSource'] in original for q in calls)
   assert [q['result'] for q in calls[1:]]==hs['results']
   for nr,q in enumerate(calls):
    mist=index==0 and nr==len(calls)-1
    assert q['gemist'] is mist and (q['modelEnd'] is None if mist else q['modelEnd'] is True)
   for font,q in zip(hs['fonts'],calls[1:]):
    if font['soort']=='bytes':assert q['name']=='registerFont' and raw(font)==raw(q['args'][0])
    else:assert q['name']=='registerSubstituteFont' and q['args']==[font['substituteOf'],font['family']]
  assert a['fontset_host']['afterRevision']==a['fontset_host_herstel']['beforeRevision']
  for q in [fs['begin'],fs['end']]:raw(q['state']);raw(q['vector'])
  assert a['fontset_debugger_ijk']==3 and len(a['fontset_breakpoints'])==2
  for q in a['fontset_breakpoints']:
   loc=q['antwoord']['actualLocation'];assert loc['scriptId']==a['worker_script']['meta']['scriptId'] and all(loc[k]==v for k,v in q['doel'].items())
  hq=a['fontquery_host'];wq=fs['query'];assert hq['request']['id']==hq['response']['id']==wq['id'] and wq['id']!=contexts[1]['id']
  assert hq['hersteld'] and hq['response']['ok'] and hq['response']['pendingSame'] and hq['result']==hq['response']['requirementsJson']==wq['requirementsJson']
  assert hq['request']['layoutInput']==wq['layoutInput'] and wq['bindSetId']==contexts[1]['id']
  assert wq['leaseBefore'] and wq['leaseAfter'] and wq['sameRequest'] and wq['bronExact'] and wq['vectorExact'] and wq['versionBefore']==wq['versionAfter']
  assert len(wq['calls'])==1
  call=wq['calls'][0];assert call['sameOwner'] and call['pointer']==contexts[1]['pointer'] and call['lease'] and call['result']==hq['result'] and call['originalFunctionSource']in original
  assert len(a['fontquery_breakpoints'])==2
  for q in a['fontquery_breakpoints']:
   loc=q['antwoord']['actualLocation'];assert loc['scriptId']==a['worker_script']['meta']['scriptId'] and all(loc[k]==v for k,v in q['doel'].items())
  assert a['extra_invoer_gezien'] and a['extra_invoer_verwijderd'] and a['undo_eigen_invoer'] and a['redo_eigen_invoer']
  a['raw_undo_host']=a['raw_geschiedenis_host']['undo'];a['raw_redo_host']=a['raw_geschiedenis_host']['redo']
  histories=fs['rawHistories'];mut=fs['mutaties'];assert len(histories)==4 and fs['oudeLeasesOngeldig'] and mut
  helper=r/'native/onderzoek/writer-layoutcyclus/raw-generaties.mjs';assert fs['rawLayout']['factorySha']==sha(helper)
  assert helper.read_text().replace('export function ','function ') in (p/'layout-init.js').read_text()
  for nr,key in enumerate(['raw_layout_host','raw_layout_herstel_host','raw_undo_host','raw_redo_host']):
   t=histories[nr];h=a[key]
   assert t['scope']==nr+1 and t['id']==h['request']['id']==h['response']['id'] and h['response']['ok'] and h['response']['pendingSame'] and h['hersteld']
   assert t['revision']==t['base']==h['request']['revision']==h['request']['base'] and t['fonts']==h['request']['fonts']==0
   assert t['fontBefore'] and t['fontAfter'] and t['rawLeaseActueel'] and not t['priorLeaseActueel'] and not t['oldLeaseInNewObserver']
   assert t['rawBefore']['reset']==t['rawBefore']['layout']==0 and t['rawAfter']['reset']==t['rawAfter']['layout']==1
   assert len(t['loads'])==len(t['layouts'])==1
   for q in t['loads']+t['layouts']:
    assert q['requestId']==t['id'] and q['sameOwner'] and q['pointer']==contexts[1]['pointer'] and q['fontBefore'] and q['fontAfter'] and q['afgerond'] and q['originalFunctionSource']in original
   assert t['loads'][0]['managed']=='load' and t['loads'][0]['stateBytes']==h['request']['stateBytes']
   raw(t['sourceAfterLoad']['state']);raw(t['sourceAfterLoad']['vector'])
   calls=[q for q in mut if q['scope']==nr+1];assert calls and calls[0]['rawLeaseBefore'] and t['leaseAfterInvalidation'] is False
   for q in calls:
    assert q['sameOwner'] and q['pointer']==t['pointer'] and q['requestId']>t['id'] and isinstance(q['requestType'],str) and q['afgerond'] and q['fontBefore'] and q['fontAfter'] and q['originalFunctionSource']in original
    assert not q['rawLeaseAtCall'] and not q['rawLeaseAfter']
    for st in [q['before'],q['after']]:raw(st['state']);raw(st['vector'])
   assert any(raw(q['before']['state'])!=raw(q['after']['state']) for q in calls)
   assert raw(calls[0]['before']['state'])==raw(t['sourceAfterLoad']['state'])
  first=[q for q in mut if q['scope']==1];second=[q for q in mut if q['scope']==4]
  assert first[0]['managed']=='apply_delete' and first[0]['requestType']=='applyDelete'
  for nr in range(3):
   groep=[q for q in mut if q['scope']==nr+1];assert raw(groep[-1]['after']['state'])==raw(histories[nr+1]['sourceAfterLoad']['state'])
  assert raw(second[-1]['after']['state'])==raw(fs['end']['state']) and not fs['rawLayout']['rawLeaseBeforeStop'] and not fs['rawLayout']['rawLeaseAfterStop']
  bp=a['mutator_breakpoint'];goal=bp['doel']['entry'];loc=bp['antwoord']['actualLocation']
  assert loc['scriptId']==a['worker_script']['meta']['scriptId'] and loc['lineNumber']==goal['lineNumber'] and goal['columnNumber']<=loc['columnNumber']<=goal['columnNumber']+bp['doel']['venster_utf16_kolommen']
  a['raw_undo_breakpoints']=a['raw_geschiedenis_breakpoints']['undo'];a['raw_redo_breakpoints']=a['raw_geschiedenis_breakpoints']['redo']
  for key in ['raw_layout_breakpoints','raw_herstel_breakpoints','raw_undo_breakpoints','raw_redo_breakpoints']:
   assert len(a[key])==2
   for q in a[key]:
    loc=q['antwoord']['actualLocation'];assert loc['scriptId']==a['worker_script']['meta']['scriptId'] and all(loc[k]==v for k,v in q['doel'].items())
  assert a['eigen_structuur_hersteld']and a['normale_invoer_observer']
  h=a['normale_invoer_host'];st=a['selectie_stimulus'];assert h['hersteld']and h['sameOwner']and st['bronExact']and st['na']==a['vervangselectie']
  assert st['bron']in (b/'native-workerbinding/dist'/m['main']['pad']).read_text()
  bs=json.loads(h['beforeSelection']);as_=json.loads(h['afterSelection']);assert bs==st['na']and bs['head']['paraId']==bs['anchor']['paraId']==as_['head']['paraId']and bs['head']['offset']==bs['anchor']['offset']+1 and as_['head']['offset']==bs['head']['offset']and as_['anchor']==as_['head']
  main=(b/'native-workerbinding/dist'/m['main']['pad']).read_text();i=main.index('invalidate(t,n){');j=main.index('async syncUpdate(',i);invalidate=main[i:j]
  assert 'type:"applyUpdate"'in invalidate and 'this.worker.postMessage(a,[r.buffer])'in invalidate and '__officeLeasePost'not in invalidate and 'pending.set'not in invalidate
  assert len(h['messages'])==1
  msg=h['messages'][0];assert msg['type']=='applyUpdate'and msg['sameWorker']and msg['sameOwner']and msg['klaar']and msg['transferIncludesUpdate']and msg['originalArgumentCount']==2 and msg['updateBytesAfter']==0 and not msg['pendingBefore']and not msg['pendingAfter']
  m2=[q for q in mut if q['scope']==2][0];assert m2['requestId']==msg['id']and m2['requestType']=='applyUpdate'and m2['managed']=='apply_update_with_inference'and m2['updateSameObject']
  assert raw(msg['update'])==raw(m2['requestUpdate'])==raw(m2['nativeUpdate'])
  assert json.loads(msg['selection'])is None and m2['requestSelection']is None and json.loads(msg['hostSelection'])==bs
  assert all(v in main for v in h['selectionMethods'].values())
  timings=[h['beforeTiming'],msg['hostTimingAtSend'],msg['hostTimingAfterSend'],h['afterTiming']]
  for tm in timings:
   assert tm['getter']==tm['getterAfter'] and tm['versionBefore']==tm['versionAfter'] and tm['vectorBefore']==tm['vectorAfter']
   assert all(isinstance(v,int)and 0<=v<=255 for v in tm['vectorBefore'])
   for field in ['getter','native']:assert json.loads(tm[field])is None or isinstance(json.loads(tm[field]),dict)
   if tm['cursor']:
    assert isinstance(tm['cursor']['story'],str);raw(tm['cursor']['anchor']);raw(tm['cursor']['head'])
  assert m2['selectionGetterSource']in original
  for field in ['nativeSelectionBefore','nativeSelectionAfter']:assert json.loads(m2[field])is None or isinstance(json.loads(m2[field]),dict)
  for tm in timings[:3]:assert json.loads(tm['getter'])==json.loads(tm['native'])==bs
  assert json.loads(timings[3]['getter'])==json.loads(timings[3]['native'])==as_
  assert timings[1]['versionBefore']==timings[2]['versionBefore']==timings[3]['versionBefore']and timings[1]['vectorBefore']==timings[2]['vectorBefore']==timings[3]['vectorBefore']
  assert timings[0]['versionBefore']!=timings[1]['versionBefore']and timings[0]['vectorBefore']!=timings[1]['vectorBefore']
  assert json.loads(m2['nativeSelectionBefore'])==json.loads(m2['nativeSelectionAfter'])==bs and bs!=as_
  later=[q for q in mut if q['scope']==2 and q['managed']=='load'];assert len(later)==1 and json.loads(later[0]['nativeSelectionBefore'])==json.loads(later[0]['nativeSelectionAfter'])==bs
  herstel=next(q for q in mut if q['scope']==3 and q['managed']=='apply_update_with_inference');assert json.loads(herstel['nativeSelectionBefore'])==as_ and later[0]['requestId']<herstel['requestId']
  setters=fs['selectieSetters'];assert setters
  for q in setters:
   assert q['managed']=='set_selection'and q['sameOwner']and q['pointer']==contexts[1]['pointer']and q['afgerond']and q['originalFunctionSource']in original
   assert len(q['args'])==5 and q['resultType']=='undefined'and q['result']is None
   for field in ['state','vector']:assert raw(q['before'][field])==raw(q['after'][field])
   assert q['rawBefore']['reset']==q['rawAfter']['reset']and q['rawBefore']['layout']==q['rawAfter']['layout']
   assert q['rawLeaseBefore']==q['rawLeaseAfter']
  target=[q for q in setters if q['requestId']==later[0]['requestId']];assert len(target)==1
  q=target[0];assert q['requestType']=='sync'and not q['sameLayoutRequest']and q['scope']==2 and not q['workerAuthoritative']
  snap=json.loads(q['snapshotSelection']);assert snap==as_ and q['requestSelection']=='null'
  assert q['args']==[snap['anchor']['story'],snap['anchor']['paraId'],snap['anchor']['offset'],snap['head']['paraId'],snap['head']['offset']]
  assert json.loads(q['nativeBefore'])==bs and json.loads(q['nativeAfter'])==as_ and not q['rawLeaseBefore']and not q['rawLeaseAfter']and q['rawBefore']['certified']is False
  assert raw(q['before']['state'])==raw(later[0]['after']['state'])and raw(q['before']['vector'])==raw(later[0]['after']['vector'])
  laterTarget=[q for q in setters if q['requestId']==a['raw_undo_host']['request']['id']];assert len(laterTarget)==1
  q=laterTarget[0];assert q['requestType']=='sync'and q['sameLayoutRequest']and q['scope']==3 and not q['workerAuthoritative']and q['loadsDone']==q['layoutsDone']==1
  assert json.loads(q['snapshotSelection'])==json.loads(a['raw_undo_host']['request']['selection'])==as_ and json.loads(q['nativeBefore'])==json.loads(q['nativeAfter'])==as_
  assert q['rawLeaseBefore']and q['rawLeaseAfter']
  assert '!e.workerAuthoritative&&e.selection&&N.setSelection(e.selection.anchor,e.selection.head)'in original
  bereikTarget=[q for q in setters if q['requestId']==a['raw_layout_herstel_host']['request']['id']];assert len(bereikTarget)==1
  q=bereikTarget[0];assert q['requestType']=='sync'and q['sameLayoutRequest']and q['scope']==2 and json.loads(q['snapshotSelection'])==json.loads(a['raw_layout_herstel_host']['request']['selection'])==bs
  assert json.loads(q['nativeBefore'])==as_ and json.loads(q['nativeAfter'])==bs and q['rawLeaseBefore']and q['rawLeaseAfter']
  sg=fs['selectiegeneraties'];selHelper=r/'native/onderzoek/writer-layoutcyclus/selectie-generaties.mjs'
  assert a['selectiemodel_installatie']and sg['factorySha']==sha(selHelper)and selHelper.read_text().replace('export function ','function ')in(p/'selectie-init.js').read_text()
  assert not sg['init']['bekend']and sg['init']['selectie']is None and sg['init']['generatie']==0 and sg['init']['certified']is False
  assert sg['leaseBeforeStop']and not sg['leaseAfterStop']and sg['alleLeasesOngeldig']and sg['uitgegeven']==7
  assert sg['beforeStop']['bekend']and not sg['beforeStop']['vergrendeld']and sg['beforeStop']['selectie']==as_
  assert sg['afterStop']['gestopt']and not sg['afterStop']['bekend']and sg['afterStop']['selectie']is None and sg['afterStop']['certified']is False
  assert sg['afterStop']['generatie']==sg['beforeStop']['generatie']+1
  for q in setters:
   sm=q['selectiemodel'];assert not sm['leaseAtCall']and not sm['atCall']['bekend']and sm['atCall']['certified']is False
   if q['requestId']is None:
    assert not sm['bound']and not sm['begin']and not sm['end']and not sm['leaseAfter']and not sm['after']['bekend']
   else:
    assert sm['bound']and sm['begin']and sm['end']and sm['leaseAfter']and sm['after']['bekend']and sm['after']['selectie']==json.loads(q['nativeAfter'])and not sm['after']['vergrendeld']
  for q in mut:
   sm=q['selectiemodel'];assert sm['bound']and sm['begin']and sm['end']and not sm['leaseAtCall']and not sm['leaseAfter']and not sm['after']['bekend']and not sm['after']['vergrendeld']
  for nr,t in enumerate(histories):
   sm=t['loads'][0]['selectiemodel'];assert not sm['leaseAtCall']and not sm['leaseAfter']and not sm['after']['bekend']
   if nr==0:assert not sm['bound']and not sm['begin']and not sm['end']
   else:assert sm['bound']and sm['begin']and sm['end']
  assert m2['selectiemodel']['leaseBefore']and target[0]['selectiemodel']['leaseAfter']
  assert laterTarget[0]['selectiemodel']['leaseBefore']is False and laterTarget[0]['selectiemodel']['leaseAfter']
  host=a['host_snapshots'];worker=a['worker_snapshots'];assert len(host['shots'])==len(worker['shots'])==1
  hf=host['shots'][0];wf=worker['shots'][0];hl=host['layout'];wl=worker['layout'];assert hl and wl
  assert hf['id']==wf['id']and hl['id']==wl['id']and hl['id']!=hf['id']
  assert hf['forwarded']and hf['pendingSame']and hf['reply']['ok']and hf['reply']['requirementsJson']==wf['requirementsJson']
  assert hl['forwarded']and hl['pendingSame']and hl['reply']['ok']and hl['reply']['hasFrame']and hl['modelStart']
  serial=hf['fontPost']['nummer'];assert hf['fontPost']['status']['fase']=='font-wacht'
  for key,phase in [('fontBefore','font-klaar'),('fontAfterStart','layout-wacht')]:
   z=hl[key];assert z['nummer']==serial and z['status']['fase']==phase and z['status']['actief']and z['certified']is False
  for key in ['fontAfter','fontAtExport']:
   z=hl[key];assert z['nummer']==serial and z['status']['fase']=='afgesloten'and z['status']['reden']=='native-raw-reset'and not z['status']['actief']and z['certified']is False
  control=a['raw_model_intrekking'];assert control['genuineReceivedEvent']and control['notice']and all(control[k]for k in ['bronExact','vectorExact','versieExact','selectieExact'])
  assert control['tokenBefore']['status']['actief']and control['tokenAfter']['status']['reden']=='native-raw-reset'and not control['tokenAfter']['status']['actief']
  g=a['raw_generaties'];assert not g['errors']and g['factorySha']==sha(r/'native/onderzoek/writer-layoutcyclus/raw-generaties.mjs')
  z=g['metingen'];names=['font','resetBegin','resetEnd','layoutBegin','layoutEnd'];assert set(z)==set(names)
  assert len({z[k]['raw']['eigenaar']for k in names})==1
  assert[z[k]['raw']['reset']for k in names]==[0,1,1,1,1]and[z[k]['raw']['layout']for k in names]==[0,0,0,1,1]
  assert z['font']['actueel']and not any(z[k]['fontActueel']for k in names[1:])and z['resetEnd']['afgerond']and z['layoutEnd']['layoutActueel']
  assert all(z[k]['raw']['certified']is False for k in names)
  assert g['facade']=={'font':'w=>r.layout_font_requirements_json(w)','load':'w=>{re.clear(),f=null,r.load(w)}','layout':'w=>r.layout_document_with_regions_retained_json(R(w))'}
  assert hf['layoutInput']==wf['layoutInput']and wf['cacheHit']is False and wf['ownerSame']and wf['nativeMethodRestored']and len(wf['nativeCalls'])==1
  assert wl['descriptorsExact']and len(wl['calls'])==1
  state=raw(hf['host']['state']);vector=raw(hf['host']['vector'])
  for q in [wf['before'],hl['host'],wl['before']]:assert raw(q['state'])==state and raw(q['vector'])==vector
  allstates=[hf['beforeSend'],wf['after'],wf['nativeCalls'][0],hl['beforeSend'],wl['after'],wl['calls'][0]['before'],wl['calls'][0]['after'],fp['sourceBefore'],fp['sourceAfter']]
  for q in allstates:
   assert q['state']['bytes']==len(state)and q['state']['sha256']==hashlib.sha256(state).hexdigest()
   assert q['vector']['bytes']==len(vector)and q['vector']['sha256']==hashlib.sha256(vector).hexdigest();raw(q['vector'])
  assert sha(d/'Ontwerpnotitie.docx')==sha(fixture)and len(a['invoer'])==1110 and a['undo_groepen']>0
  sel=a['selectie']['waarde'];assert sel['anchor']['paraId']==sel['head']['paraId']and abs(sel['anchor']['offset']-sel['head']['offset'])==8
  with ZipFile(d/'bewaard.docx')as z:
   doc=E.fromstring(z.read('word/document.xml'));assert txt(doc)==txt(xml)+a['invoer']and tables(doc)==tables(xml)and len(tables(doc))==128;assert all(orig.read(t)==z.read(t)for t in ['word/styles.xml','word/settings.xml'])
  assert len(a['zichtbare_grepen'])==27
  im=Image.open(d/'selectie-gereed.png').convert('RGB');diff=ImageChops.difference(im,ref).crop(crop);count=sum(any(x)for x in diff.getdata());assert count==0
  out.append({'ronde':name,'font_naar_layout_bronbinding_groen':True,'selectie_herstelinterval':{'na_load':later[0]['requestId'],'voor_undo':herstel['requestId']},'herstel_setters':slim(target),'latere_bevestiging_setters':slim(laterTarget),'bereik_setters':slim(bereikTarget),'font_id':hf['id'],'sync_id':hl['id'],'zelfde_modeltoken_nummer':serial,'host_font':slim(hf),'worker_font':slim(wf),'host_sync':slim(hl),'worker_layout':slim(wl),'model_hashes':a['model_hashes'],'fontset':{'selectie_stimulus':a['selectie_stimulus'],'normale_invoer_host':a['normale_invoer_host'],'eigen_structuur_hersteld':a['eigen_structuur_hersteld'],'installatie':a['fontset_installatie'],'raw_geschiedenis_host':a['raw_geschiedenis_host'],'raw_geschiedenis_breakpoints':a['raw_geschiedenis_breakpoints'],'raw_layout_host':a['raw_layout_host'],'raw_layout_herstel_host':a['raw_layout_herstel_host'],'mutator_breakpoint':a['mutator_breakpoint'],'raw_layout_breakpoints':a['raw_layout_breakpoints'],'raw_herstel_breakpoints':a['raw_herstel_breakpoints'],'query_host':hq,'query_breakpoints':a['fontquery_breakpoints'],'gemiste_reeks':{'host':slim(a['fontset_host']),'sync':a['fontset_sync']},'sync':sync,'breakpoints':a['fontset_breakpoints'],'host':slim(hs),'worker':slim(fs)},'wasm_managed_argument':slim(wi),'framebasis':slim(fp),'raw_generaties':g,'model_intrekking':control,'grenzen_hersteld':a['fontbron_herstel'],'bron_document_UndoRedo_selectie_groen':True,'zichtbare_grepen':27,'pixels_versus_opstartreferentie':count,'pixelbbox':diff.getbbox()})
result={'native_selectiegeneratie_live_groen':True,'selectionCursor_pad_voltooid':False,'host_invalidate_bytes_apart_geobserveerd':True,'host_worker_selectie_equivalentie_bewezen':False,'selectieverschil_na_inference_aangetoond':True,'gelijke_documentgeneratie_bij_send_en_hosteind':True,'daadwerkelijke_herstelsetter_geobserveerd':True,'selectiehelper_live_gebonden':True,'volledige_gui_acceptatie':False,'ronden':out,'grens':'Vier verse scopes rond fysieke delete, expliciete oorspronkelijke selectiemethode met een bereik van één teken, normale fysieke invoer en Undo/Redo. Normale vervanging loopt via applyUpdate. Werkelijke host-Worker.postMessage doorsturend geobserveerd: dezelfde worker/eigenaar/id/type, oorspronkelijke transferlijst en detached updatebuffer. Alle updatebytes exact aan oorspronkelijke workerrequest en native managed argument. Bericht draagt geen selectie. Hostgetter en encode/resolve tonen vóór en rond verzending69/70, na hostoperatie70/70; documentversie/vector bij verzending en hosteindpunt gelijk. Managed workerselectie vóór/na inference én volgende losse load blijft69/70. Selectieverschil tussen afgebakende fasen aangetoond, geen gelijktijdigheid uit verschillende procesklokken of algemene host/worker-selectie-equivalentie bewezen. Werkelijke managed set_selection in normale sync28 herstelt69/70 naar70/70 op snapshotselectie; source/vector exact ongewijzigd en oude raw-lease blijft ongeldig. Privé volledige sync30 bevestigt daarna70/70 met nieuwe beperkte raw-lease. Geen algemene setter-/mutatordekking. Geen pending-/replybewijs voor dit pad zonder pending; descriptor exact hersteld. Directe applyInput weigert een bereik; selectiecursorpad blijft ongetoetst. Iedere volledige syncreeks levert beperkt een lease; de daaropvolgende echte mutator trekt die vóór de call in. Oude scopes blijven ongeldig. Geen herleving van oud token, geen generieke mutatordekking of framecertificaat. Eén eigen observereindmelding bij verder ongewijzigde native registratie bewust gemist: helper onbekend; tweede echte volledige verversing herstelt. Geen echte native registratiefout geïnjecteerd. Nieuwe helper live aan dezelfde managed eigenaar en oorspronkelijk workerrequest gekoppeld op twee exacte oorspronkelijke producerpunten; actueel na volledige reeks, ongeldig na stop. APIobserverlease, geen native Rust-fontcounter of glyph/framecertificaat. Expliciete eigen volledige hostfontverversing na startup, daarna gewone SDK-sync bij verwijderen van de eigen proefmarker. Geen dekking van de oorspronkelijke startupregistratie of alle fontpaden. Uitgevoerde fontfacade-aanroepen, originele argumentbytes en resultaten vastgelegd; geen positief framecertificaat. Managed Wasm-argument vóór call na R(w), met afgeleide UTF8 en behoud van origineel resultaat/descriptor. Geen rechtstreeks bewijs van lineaire geheugenbytes vóór Rustread. In deze ronde geen expliciete framebasis-reset of delta/reset-tegenproef; geen framecommit-/omgeving-/pixelcertificering en SDK/guards ongewijzigd.'}
(p/'controle.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n');print([{k:v for k,v in x.items()if k in ['ronde','font_id','sync_id','zelfde_modeltoken_nummer','font_naar_layout_bronbinding_groen','pixels_versus_opstartreferentie','pixelbbox']}for x in out])
