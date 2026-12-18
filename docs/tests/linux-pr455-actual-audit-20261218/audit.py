import sys,json,hashlib,zipfile,io,re,xml.etree.ElementTree as ET,subprocess,posixpath,urllib.parse
from pathlib import Path
ROOT=Path(sys.argv[1]);OUT=Path(__file__).resolve().parent
H=lambda b:hashlib.sha256(b).hexdigest()
SOURCE='d6a62af3178713b9f14b39aa796d7ba6758e222d';TREE='d91e43dff35b04a0759bb191b3f0677f30c88a24';RUN=50278434894;JOB=155078247767
load=lambda p:json.loads(p.read_bytes())
def archive(artifact,expected_bytes,expected_sha,count):
 d=ROOT/str(artifact);raw=(d/'original-proof.zip').read_bytes();assert len(raw)==expected_bytes and H(raw)==expected_sha
 expected={r['path']:r for r in load(d/'members.json')};data={}
 with zipfile.ZipFile(io.BytesIO(raw)) as z:
  assert len(z.infolist())==count==len(set(z.namelist()))==len(expected)
  for info in z.infolist():
   assert not info.filename.startswith(('/','\\')) and '..' not in info.filename.replace('\\','/').split('/') and '\\' not in info.filename
   assert (info.external_attr>>16)&0o170000 != 0o120000
   b=z.read(info);r=expected[info.filename];assert len(b)==r['bytes'] and H(b)==r['sha256'] and f'{info.CRC:08x}'==r['crc32'];data[info.filename]=b
 a=load(d/'artifact.json');assert a['id']==artifact and a['size_in_bytes']==expected_bytes and a['digest']=='sha256:'+expected_sha
 assert a['workflow_run']['id']==RUN and a['workflow_run']['head_sha']==SOURCE
 return data,{'artifact':artifact,'bytes':len(raw),'sha256':H(raw),'members':count,'crcSizeSHA':'PASS','metadataSource':a['workflow_run']}
data,native_zip=archive(17219548790,1214084,'ca18db5c5d5df77ebff380ca939e296f6a8f4a7c30fc3ddee164b3b47ec08ccd',30)
report_data,report_zip=archive(17220113539,694,'5351dcb5960a300cd440f7cb7776ac5c112accbbe548a247e8ea548502ab570b',1)
run=load(ROOT/'run.json');job=load(ROOT/'17219548790/job.json');assert run['id']==RUN and run['head_sha']==SOURCE and run['run_attempt']==1 and run['event']=='pull_request';assert run['actor']['login']==run['triggering_actor']['login']=='jungle-diff';assert job['id']==JOB and job['conclusion']=='success' and job['head_sha']==SOURCE
r=json.loads(data['native-linux-basis/report.json']);batch=json.loads(data['native-editorbatch/resultaat.json']);package=json.loads(next(iter(report_data.values())))
assert r['sourceCommit']==r['harnessCommit']==SOURCE and r['sourceTree']==TREE and r['status']=='passed' and batch['geslaagd'] is True
assert package['platform']=='linux' and package['versie']=='2026.51.1'
assert r['package']['sha256']==package['pakketten'][0]['sha256']=='94f1469f9269dc4e2fc5c8a7aa29f03e689d228f6c25052be2bf5afc7e2f01a3'
assert r['packagedExecutableSha256']==r['executableSha256']==batch['programmaSha256']=='69d5e629d31416a6893dedf861cb19a0797b59cce499a5c566d3cf9ae0f233cd'
source_files=['scripts/proef-native-linux-basis.mjs','scripts/proef-native-editorbatch.py','scripts/proef-office-mcp.py','.github/workflows/desktop.yml','public/mcp-tools.json','public/templates/nieuw.docx','package.json','pnpm-lock.yaml']
pins=[]
for p in source_files:
 b=subprocess.check_output(['git','show',SOURCE+':'+p]);pins.append({'path':p,'bytes':len(b),'sha256':H(b)})
assert pins[0]['sha256']==r['harnessSha256'];assert pins[5]['sha256']==r['originalTemplateSha256']
assert json.loads(subprocess.check_output(['git','show',SOURCE+':package.json']))['version']=='2026.51.1'
rawdoc=data['native-linux-basis/Native Linux roundtrip.docx'];assert H(rawdoc)==r['savedSha256']=='5c6fd30ebf1986be9d7f25af5f9b722592e19eb7f74ac903dc8530c168d4f697'
with zipfile.ZipFile(io.BytesIO(rawdoc)) as z:
 assert len(z.namelist())==len(set(z.namelist()));parts={n:z.read(n) for n in z.namelist()};xml={n:ET.fromstring(b) for n,b in parts.items() if n.endswith(('.xml','.rels'))}
 for n,x in xml.items():
  if not n.endswith('.rels'):continue
  assert x.tag=='{http://schemas.openxmlformats.org/package/2006/relationships}Relationships';owner='' if n=='_rels/.rels' else n.replace('/_rels/','/').removesuffix('.rels')
  for e in x:
   if e.get('TargetMode')=='External':continue
   target=urllib.parse.unquote(e.get('Target').split('#')[0]);p=posixpath.normpath(target.lstrip('/') if target.startswith('/') else posixpath.join(posixpath.dirname(owner),target));assert p in parts,(n,p)
 ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'};paras=[''.join(t.text or '' for t in p.findall('.//w:t',ns)) for p in xml['word/document.xml'].findall('.//w:body/w:p',ns)]
 assert paras==['NATIVE_LINUX_SAVED_MARKER Synthetic native Linux document.'];assert paras[0].count('NATIVE_LINUX_SAVED_MARKER')==1
log=(ROOT/'linux-job-155078247767-raw.log').read_bytes();assert len(log)==723798 and H(log)=='f21baebae3e3d51d5a005355577c9786aa0c482ca1030ba86afe39ddc1ac215b'
text=log.decode('utf-8',errors='strict');assert 'HEAD is now at d6a62af' in text and SOURCE in text
assert 'PASS native stdio manifest, actual Writer edit, search and undo' in text
clean=re.sub(r'\x1b\[[0-?]*[ -/]*[@-~]','',text);assert re.search(r'4806\s+passed\s*\|\s*5\s+skipped',clean)
steps={s['name']:s for s in job['steps']}
for name in ['Native Linux Writer edit, save and full application reopen','Check native Presentation title saves and Writer first paint','Verify the installed Office MCP server','Preserve actual native Linux roundtrip proof']:
 assert steps[name]['conclusion']=='success'
assert batch['xlsx']=={'laatsteCel':'H20','rasterHeropend':True} and len(batch['pptx'])==3
assert all(batch[k][n] is True for k in ['docx','odt'] for n in ['open-eerste','heropen-eerste'])
viewed=['native-linux-basis/saved.png','native-linux-basis/reopened-find.png',*[f'native-editorbatch/dia-{i}-heropen.png' for i in range(3)],'native-editorbatch/dia-herstel-heropen.png','native-editorbatch/dia-herstel-sneltoets-heropen.png','native-editorbatch/writer-docx-heropen-eerste.png','native-editorbatch/writer-docx-open-eerste.png','native-editorbatch/writer-odt-heropen-eerste.png']
images=[]
for name,b in data.items():
 if not name.endswith('.png'):continue
 matches=next((v for v in viewed if data[v]==b),None);assert name in viewed or matches
 images.append({'path':name,'sha256':H(b),'directlyViewed':name in viewed,'byteEqualToViewed':matches})
# Additional offline OPC and provenance checks; no package/ELF execution or GET.
from datetime import datetime
assert job['run_id']==RUN and job['run_attempt']==1
assert run['path']=='.github/workflows/desktop.yml'
pr=next(p for p in run['pull_requests'] if p['number']==455)
assert pr['head']['sha']==SOURCE and pr['base']['sha']=='75cf4eaf6612afc769c03cad7110a9a363c304ca'
assert ('git checkout --progress --force '+SOURCE) in text and 'HEAD is now at d6a62af' in text
artifact_windows=[]
for artifact_id in [17219548790,17220113539]:
 a=load(ROOT/str(artifact_id)/'artifact.json')
 assert datetime.fromisoformat(job['started_at'].replace('Z','+00:00'))<=datetime.fromisoformat(a['created_at'].replace('Z','+00:00'))<=datetime.fromisoformat(job['completed_at'].replace('Z','+00:00'))
 artifact_windows.append({'id':artifact_id,'created':a['created_at'],'withinOwnJobWindow':True})
for n,b in parts.items():
 assert not n.startswith(('/', '\\')) and '..' not in n.split('/') and '\\' not in n
 if n in xml:assert b'<!DOCTYPE' not in b.upper() and b'<!ENTITY' not in b.upper()
ct=xml['[Content_Types].xml'];assert ct.tag=='{http://schemas.openxmlformats.org/package/2006/content-types}Types'
defaults={};overrides={}
for e in ct:
 if e.tag.endswith('}Default'):
  assert e.attrib['Extension'] not in defaults;defaults[e.attrib['Extension']]=e.attrib['ContentType']
 else:
  assert e.tag.endswith('}Override');n=e.attrib['PartName'];assert n.startswith('/') and n[1:] in parts and n not in overrides;overrides[n]=e.attrib['ContentType']
for n in parts:
 if n!='[Content_Types].xml':assert '/'+n in overrides or n.rsplit('.',1)[-1] in defaults,n
for n,x in xml.items():
 if n.endswith('.rels'):
  ids=[e.attrib['Id'] for e in x];assert len(ids)==len(set(ids))
rootrels=xml['_rels/.rels'];main=[e.attrib['Target'] for e in rootrels if e.attrib['Type'].endswith('/officeDocument')];assert main==['word/document.xml']
reused=[]
for path in source_files[:6]:
 old=subprocess.check_output(['git','show','5ceb85f2fd47604a039a185e25b055bbbde6c130:'+path]);current=subprocess.check_output(['git','show',SOURCE+':'+path]);assert old==current;reused.append({'path':path,'byteEqualTo454':True,'sha256':H(current)})
prior=load(ROOT/'linux-job-155078247767.log.download.json');assert prior['exit']==1 and 'terminal escape sequences' in prior['stderr'] and (ROOT/'linux-job-155078247767.log').stat().st_size==0
assert load(ROOT/'linux-job-155078247767-raw.log.json')['priorEmptyCliOutputRejectionPreserved'] is True
result={'status':'PASS_BOUNDED_INSTALLED_LINUX_WITH_ARTIFACT_AND_LIFECYCLE_LIMITS','application':SOURCE,'tree':TREE,'version':'2026.51.1','run':{'id':RUN,'event':run['event'],'cachedStatus':run['status'],'cachedConclusion':run['conclusion'],'job':JOB,'jobStatus':job['status'],'jobConclusion':job['conclusion'],'started':job['started_at'],'completed':job['completed_at']},'archives':[native_zip,report_zip],'sourcePins':pins,'writer':{'savedBytes':len(rawdoc),'sha256':H(rawdoc),'parts':len(parts),'xmlParts':len(xml),'paragraphs':paras,'independentXML':'PASS','nativeReport':r,'pixelObservation':'Saved marker and original text visible; reopened Find pane shows exactly one result. Viewed original PNGs.'},'packageReport':package,'batchRecorded':batch,'batchEvidenceLimits':['PPTX title-three-rounds including one Undo/Redo recorded plus5 viewed saved-reopen PNGs; no actual saved PPTX files retained for independent XML','Two save-error/retry cases are injected API failures; no natural save-trigger cause/fix claim','Section/theme recorded, no retained output PPTX','Writer DOCX/ODT bodymarkers and lint visible; first/final hashes retained; readable-body timing is not whole-UI-ready or performance benchmark','Spreadsheet H20 and A1-save/freshopen checks recorded, but no Raster.xlsx or independent A2/input/lifecycle receipts retained; no old747A2 PASS borrowed'],'mcp':{'step':'success','logLine':'PASS native stdio manifest, actual Writer edit, search and undo','source':pins[2],'manifest':pins[4],'transcriptRetained':False,'scope':'Recorded installed native stdio initialize/tools-list versus manifest/live insert/read/search/Undo. Independent protocol-response or persisted output audit unavailable.'},'images':images,'jobLog':{'bytes':len(log),'sha256':H(log),'recordedSuite':'4806 passed /5 skipped; contextual recorded result only'},'lifecycleLimits':['Writer base: DELETE session then process-absence assertions and distinct-PID source assertion; raw PIDs, wait0/noSignal receipts absent','Batch: UI-JS close clicks with /proc disappearance, DELETE unwind and WebKit driver terminate; no actual normal process-exit-code ledger','MCP source attempts wait5s then terminate on timeout; no final explicit exit-code cleanup receipt retained','ownedApplicationClosed=true retained for Writer base only; no all-system-resource or physical/native-all-controls claim'],'acceptanceLimits':['Linux x64 Xvfb/software-graphics DEB subset; AppImage static package checks only','Build/package hashes are retained witness claims; no local Office/ELF bytes downloaded or independently rehashed','No native frontend all-asset receipt or current root/hosted browser acceptance implied','No #24 NVDA, #400 app recovery, #74 whole-app-load acceptance; no earlier-source result borrowed','No natural save-failure cause/fix claim; recorded injected controls remain distinct','No new execution/download/GUI/CI/input/main/release by auditor']}
result['additionalProvenance']={'event':'pull_request','actualCheckout':SOURCE,'implicitMergeShaClaimed':False,'pr':455,'artifactOwnJobWindows':artifact_windows,'reusedSourceMethodsOnly':reused,'OPC':'PASS all17names/CRC/XML/contenttypes/relationships and exact retained paragraph','rawLogAcquisition':'First CLI GET rejected ANSI with0B preserved; separate explicit allow-escape-sequences acquisition produced723798B. Not claimed one log GET.','newFeatureLimits':['No new91 CSV UI/persistence test','No103 live-account/real-network acceptance','No394 real relay or native collaboration acceptance'],'visualLimits':'Ten unique original PNGs directly viewed; remaining5 are byte-identical aliases. Writer body readability includes loading styles/toolbars, not wholeUI-ready/performance proof.'}
(OUT/'audit.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8',newline='\n');print(json.dumps({'status':result['status'],'docx':result['writer']['paragraphs'],'parts':len(parts),'sourcePins':len(pins),'images':len(images),'mcpRecorded':True},indent=2))
