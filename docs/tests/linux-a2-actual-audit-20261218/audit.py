import sys,json,hashlib,zipfile,io,xml.etree.ElementTree as ET,posixpath,urllib.parse,subprocess,datetime,shutil
from pathlib import Path
ROOT=Path(sys.argv[1]); OUT=Path(__file__).resolve().parent
H=lambda b:hashlib.sha256(b).hexdigest()
raw=(ROOT/'original-proof.zip').read_bytes();assert len(raw)==1119860 and H(raw)=='f1336864d5ec5f027787d1e254eff871d5132d1fa998ee6ae049e8cdb4f41a77'
expected={x['path']:x for x in json.loads((ROOT/'members.json').read_bytes())}
with zipfile.ZipFile(io.BytesIO(raw)) as z:
 assert len(z.infolist())==len(expected)==41
 assert len(set(z.namelist()))==41
 data={}
 for i in z.infolist():
  assert not i.filename.startswith(('/','\\')) and '..' not in i.filename.replace('\\','/').split('/') and '\\' not in i.filename
  assert (i.external_attr>>16)&0o170000 !=0o120000
  b=z.read(i);e=expected[i.filename];assert len(b)==e['bytes'] and H(b)==e['sha256'] and f'{i.CRC:08x}'==e['crc32'];data[i.filename]=b
 assert sum(map(len,data.values()))==4606756
prefix='open-office-studio/open-office-studio/.local/control/.local/a2-proof/'
get=lambda name:json.loads(data[prefix+name]);load=lambda name:json.loads((ROOT/name).read_bytes())
request=load('request.json');plan=json.loads(data['_temp/a2-first-plan.json']);binding=load('binding.json');run=load('run.json');job=next(x for x in load('jobs.json')['jobs'] if x['id']==155011196374)
qa='cc20f5496c7ce261b10f0e56624df833043eceac';app='747f0bc7244a5d56bdaceaa6374f2b4d4df74eea'
assert run['id']==50258558705 and run['head_sha']==qa and run['run_attempt']==1 and run['event']=='workflow_dispatch' and run['conclusion']=='success'
assert run['actor']['login']==run['triggering_actor']['login']=='jungle-diff';assert job['conclusion']=='success'
assert plan['request']==request and H((ROOT/'request.json').read_bytes())==plan['requestSha256']
assert request['qaSource']==qa and request['qaTree']=='3e3c46e661a40b328ce0627b0579a2ff18f4112d'
assert binding['nonce']==request['nonce']==plan['request']['nonce'];assert plan['runId']==str(run['id']) and plan['attempt']==1
assert [plan['workEnd']-plan['first'],plan['cleanupEnd']-plan['workEnd'],plan['uploadEnd']-plan['cleanupEnd']]==[1920,180,180]
utc=lambda s:datetime.datetime.fromisoformat(s.replace('Z','+00:00')).timestamp()
assert utc(request['issuedAt'])<=plan['first']<=utc(request['startNotAfter'])<=utc(request['issuedAt'])+300
assert plan['uploadEnd']<=utc(request['stopAt'])
manifest=(ROOT/'source-manifest.json').read_bytes();assert H(manifest)==request['manifestSha256']
sourcechecks=[]
for row in json.loads(manifest):
 b=subprocess.check_output(['git','show',qa+':'+row['path']]);assert len(b)==row['bytes'] and H(b)==row['sha256'];sourcechecks.append(row)
package=get('package.json');native=get('trace/native.json');r=get('trace/raster-receipts/receipt.json')
assert package['app']==native['app']==app and native['status']=='PASS_BOUNDED_RASTER' and native['originalError'] is None
module=data[prefix+'trace/public-module.js'];assert len(module)==3420667 and H(module)=='0c7665c0ede05dd2360dd203e92ca0ce9688116f5df67d7130947d769e82fadc'
browser=json.loads(subprocess.check_output(['git','show',qa+':qa/linux-a2-20261218/browser-receipt.json']))
assert browser['source']==app and browser['tree']=='c7bc319ecce3e49001aeb7e8eecec6d4cc6b39fb' and browser['files']['assets/index-DtLK2d1H.js']==H(module)
assert len(native['moduleIdentity'])==2
for x in native['moduleIdentity']:
 assert x['sha256']==H(module) and x['bytes']==len(module) and x['actualProcess']['actualFdElfSha256']==package['payloadInstalledElfSha256']==native['elfSha256']
assert native['moduleIdentity'][0]['actualProcess']['pid']!=native['moduleIdentity'][1]['actualProcess']['pid']
phases={}
for name in ['phase-setup.json','phase-package.json','phase-trace.json','raster.json','apt.json','extract.json','install.json','whole-parent-download.json']:
 x=get(name);assert x['token']==request['nonce'] and x['status']=='PASS' and x['exitCode']==0 and x['rootExit']==0 and not x['unknownSessionMembers'] and not x['cleanup']['remaining'];assert plan['first']<=x['started']<=x['finished']<plan['workEnd'];phases[name]=x
assert package['archive']['workflow_run']['head_sha']==app and package['archive']['workflow_run']['id']==49522769341
assert package['debSha256']=='36a5c5a2c1e542b9c44edeae90714123502f6d212661cda302a29efba7fa64d1' and native['elfSha256']=='70b04fafd9e5ce638c8d601e546c46d4bf5a8b1b8888ef19e09084b2ea75f685'
assert package['originalProducerConclusion']=='failure' and load('producer.json')['conclusion']=='failure'
enter=[x for x in r['events'] if x['key']=='Enter'];assert len(enter)==2 and enter[0]['type']=='keydown' and enter[0]['trusted'] and enter[0]['focused'] and enter[0]['testid']=='xlsx-formula-input' and enter[0]['value']=='Rasterproef'
assert enter[1]['type']=='keyup' and enter[1]['trusted'] and enter[1]['tag']=='SPAN'
assert r['last']['nameBox']['value']=='A2' and r['last']['activeTag']=='SPAN' and r['last']['documentFocus']
assert r['diagnosticComplete'] is False and len(r['diagnosticErrors'])==2
NS={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
def workbook(raw):
 with zipfile.ZipFile(io.BytesIO(raw)) as z:
  names=z.namelist();assert len(names)==len(set(names));parts={n:z.read(n) for n in names};roots={n:ET.fromstring(b) for n,b in parts.items() if n.endswith(('.xml','.rels'))}
  rels=0
  for n,x in roots.items():
   if not n.endswith('.rels'):continue
   assert x.tag=='{http://schemas.openxmlformats.org/package/2006/relationships}Relationships'
   owner='' if n=='_rels/.rels' else n.replace('/_rels/','/').removesuffix('.rels')
   for e in x:
    rels+=1
    if e.get('TargetMode')=='External':continue
    target=urllib.parse.unquote(e.get('Target').split('#')[0]);p=posixpath.normpath(target.lstrip('/') if target.startswith('/') else posixpath.join(posixpath.dirname(owner),target));assert p in parts,(n,p)
  sst=[''.join(t.text or '' for t in s.iter('{'+NS['s']+'}t')) for s in roots.get('xl/sharedStrings.xml',[])]
  sh=roots['xl/worksheets/sheet1.xml'];cells={}
  for c in sh.findall('.//s:c',NS):
   v=c.find('s:v',NS);text=v.text if v is not None else None
   if c.get('t')=='s':text=sst[int(text)]
   elif c.get('t')=='inlineStr':text=''.join(t.text or '' for t in c.iter('{'+NS['s']+'}t'))
   cells[c.get('r')]={'value':text,'formula':c.findtext('s:f',None,NS),'type':c.get('t'),'style':c.get('s')}
  return {'bytes':len(raw),'sha256':H(raw),'parts':len(parts),'xmlParts':len(roots),'relationships':rels,'sheet1Cells':len(cells),'A1':cells.get('A1'),'views':[e.attrib for e in sh.findall('.//s:selection',NS)],'sheetNames':[e.get('name') for e in roots['xl/workbook.xml'].findall('.//s:sheet',NS)],'customProps':'docProps/custom.xml' in parts},parts
saved,parts=workbook(data[prefix+'trace/Raster.xlsx']);assert saved['A1']['value']=='Rasterproef' and saved['customProps']
original,_=workbook(data[prefix+'trace/raster-receipts/original.xlsx']);assert r['copies'][0]['sha256']==original['sha256']
result={'status':'PASS_BOUNDED_RASTER_WITH_EXPLICIT_DIAGNOSTIC_AND_LIFECYCLE_LIMITS','qa':qa,'application':app,'run':run['id'],'job':job['id'],'wholeProof':{'artifactIdRootProvided':17210120355,'bytes':len(raw),'sha256':H(raw),'memberCount':41,'uncompressedBytes':sum(map(len,data.values())),'allCRCAndSHA':'PASS'},'sourceManifest':{'sha256':H(manifest),'canonicalFiles':len(sourcechecks)},'authority':{'requestSha256':plan['requestSha256'],'nonce':request['nonce'],'first':plan['first'],'workEnd':plan['workEnd'],'cleanupEnd':plan['cleanupEnd'],'uploadEnd':plan['uploadEnd'],'runCreated':run['created_at'],'jobStarted':job['started_at'],'jobCompleted':job['completed_at']},'package':package,'publicModule':{'bytes':len(module),'sha256':H(module),'identities':native['moduleIdentity'],'interpretation':'Actual native public main-module bytes match a retained BROWSER build receipt target; not a complete native frontend receipt or all-assets witness. Installed/deb/ELF hashes are retained producer execution claims; no local ELF/DEB bytes retained/rehash.'},'enter':enter,'afterEnter':{'nameBox':r['last']['nameBox']['value'],'activeTag':r['last']['activeTag'],'documentFocus':r['last']['documentFocus'],'selected':r['last']['selected'],'scope':'Observed A2 namebox and Enter delivery; no independent committed-selected-cell receipt'},'savedWorkbook':saved,'originalWorkbook':original,'reopen':{'recordedResult':native['result'],'distinctActualPids':[x['actualProcess']['pid'] for x in native['moduleIdentity']],'scope':'New process opened saved Raster.xlsx; original harness checks restored bounded-raster toggle only, not A1 content or selection; no independently retained second memory cell/whole DOM snapshot'},'diagnostics':{'complete':r['diagnosticComplete'],'errors':r['diagnosticErrors'],'domClippedObservations':True,'strictSelectedA2':'NOT_PROVEN'},'lifecycle':{'normalUiCloseSourcePathCompleted':r['normalUiCloseSourcePathCompleted'],'ownedAfterContextCleanup':r['ownedAfterContextCleanup'],'sessionCleared':r['sessionCleared'],'waitStatus':r['waitStatus'],'noSignalReceipt':r['noSignalReceipt'],'driverCleanupObserved':r['driverCleanupObserved'],'driverExit':native['driverExit'],'scope':'Observed process/session disappearance and bounded owned phase cleanup. No actual wait0/noSignal/normal-native-quit acceptance.'},'ownedPhases':phases,'limits':['Original failed producer and earlier A2 failures preserved, no cause or fix inferred','No full application/native-platform acceptance; existing driver uses DOM focus/select and DOM click for some controls, W3C keys for typed Enter, not strict physical pointer/HID acceptance','No new download, host, GUI, input, patch or #403 work','Official proof artifact id is root-provided; cached artifact.json is original Office producer artifact metadata, not this small proof artifact metadata']}
(OUT/'audit.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8',newline='\n')
print(json.dumps({'status':result['status'],'saved':saved,'original':original,'sourceFiles':len(sourcechecks)},indent=2))
