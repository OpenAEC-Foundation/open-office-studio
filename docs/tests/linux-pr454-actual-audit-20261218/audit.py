import sys,json,hashlib,zipfile,io,re,xml.etree.ElementTree as ET,subprocess,posixpath,urllib.parse
from pathlib import Path
ROOT=Path(sys.argv[1]);OUT=Path(__file__).resolve().parent
H=lambda b:hashlib.sha256(b).hexdigest()
SOURCE='5ceb85f2fd47604a039a185e25b055bbbde6c130';TREE='16fcefa341cc114e857bb61e312410190cf200dc';RUN=50255902048;JOB=155002258849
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
data,native_zip=archive(17209268231,1216417,'a10b0c4692f00ff73a3be13c9af4080fa6b89daa5f96ed962c4d94ac5e1a3c14',34)
report_data,report_zip=archive(17210052529,694,'8e3ead5e715eba3620a06211d2799823b9356f42de51f591042ae8ad96365143',1)
run=load(ROOT/'run.json');job=load(ROOT/'17209268231/job.json');assert run['id']==RUN and run['head_sha']==SOURCE and run['run_attempt']==1 and run['event']=='workflow_dispatch';assert run['actor']['login']==run['triggering_actor']['login']=='jungle-diff';assert job['id']==JOB and job['conclusion']=='success' and job['head_sha']==SOURCE
r=json.loads(data['native-linux-basis/report.json']);batch=json.loads(data['native-editorbatch/resultaat.json']);package=json.loads(next(iter(report_data.values())))
assert r['sourceCommit']==r['harnessCommit']==SOURCE and r['sourceTree']==TREE and r['status']=='passed' and batch['geslaagd'] is True
assert package['platform']=='linux' and package['versie']=='2026.51.1'
assert r['package']['sha256']==package['pakketten'][0]['sha256']=='b18a791d1f168f3e9eeaed248c307f753f43636ef80179bc8ee344766fca7b13'
assert r['packagedExecutableSha256']==r['executableSha256']==batch['programmaSha256']=='e54b42736a802a60ae154381eca675a235b9c8e3fc1f23c337caaf9b76d9f699'
source_files=['scripts/proef-native-linux-basis.mjs','scripts/proef-native-editorbatch.py','scripts/proef-office-mcp.py','.github/workflows/desktop.yml','public/mcp-tools.json','public/templates/nieuw.docx','package.json','pnpm-lock.yaml']
pins=[]
for p in source_files:
 b=subprocess.check_output(['git','show',SOURCE+':'+p]);pins.append({'path':p,'bytes':len(b),'sha256':H(b)})
assert pins[0]['sha256']==r['harnessSha256'];assert pins[5]['sha256']==r['originalTemplateSha256']
assert json.loads(subprocess.check_output(['git','show',SOURCE+':package.json']))['version']=='2026.51.1'
rawdoc=data['native-linux-basis/Native Linux roundtrip.docx'];assert H(rawdoc)==r['savedSha256']=='172ca81a1ce5a5f4e0057ce9501b4290084b02a5cdcd55abd0ae3926fb96fa84'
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
log=(ROOT/'linux-job-155002258849.log').read_bytes();assert len(log)==723219 and H(log)=='677f2df86d7c4c566e6ddb1d66bcb1113d9791af11a0c0c87e24ed4f2d8201b3'
text=log.decode('utf-8',errors='strict');assert 'HEAD is now at 5ceb85f' in text and SOURCE in text
assert 'PASS native stdio manifest, actual Writer edit, search and undo' in text
clean=re.sub(r'\x1b\[[0-?]*[ -/]*[@-~]','',text);assert re.search(r'4803\s+passed\s*\|\s*5\s+skipped',clean)
steps={s['name']:s for s in job['steps']}
for name in ['Native Linux Writer edit, save and full application reopen','Check native Presentation title saves and Writer first paint','Verify the installed Office MCP server','Preserve actual native Linux roundtrip proof']:
 assert steps[name]['conclusion']=='success'
assert batch['xlsx']=={'laatsteCel':'H20','rasterHeropend':True} and len(batch['pptx'])==3
assert all(batch[k][n] is True for k in ['docx','odt'] for n in ['open-eerste','heropen-eerste'])
viewed=['native-linux-basis/saved.png','native-linux-basis/reopened-find.png',*[f'native-editorbatch/dia-{i}-heropen.png' for i in range(3)],'native-editorbatch/dia-herstel-heropen.png','native-editorbatch/dia-herstel-sneltoets-heropen.png',*[f'native-editorbatch/writer-{kind}-{phase}.png' for kind in ['docx','odt'] for phase in ['open','heropen']]]
images=[]
for name,b in data.items():
 if not name.endswith('.png'):continue
 matches=next((v for v in viewed if data[v]==b),None);assert name in viewed or matches
 images.append({'path':name,'sha256':H(b),'directlyViewed':name in viewed,'byteEqualToViewed':matches})
result={'status':'PASS_BOUNDED_INSTALLED_LINUX_WITH_ARTIFACT_AND_LIFECYCLE_LIMITS','application':SOURCE,'tree':TREE,'version':'2026.51.1','run':{'id':RUN,'event':run['event'],'cachedStatus':run['status'],'cachedConclusion':run['conclusion'],'job':JOB,'jobStatus':job['status'],'jobConclusion':job['conclusion'],'started':job['started_at'],'completed':job['completed_at']},'archives':[native_zip,report_zip],'sourcePins':pins,'writer':{'savedBytes':len(rawdoc),'sha256':H(rawdoc),'parts':len(parts),'xmlParts':len(xml),'paragraphs':paras,'independentXML':'PASS','nativeReport':r,'pixelObservation':'Saved marker and original text visible; reopened Find pane shows exactly one result. Viewed original PNGs.'},'packageReport':package,'batchRecorded':batch,'batchEvidenceLimits':['PPTX title-three-rounds including one Undo/Redo recorded plus5 viewed saved-reopen PNGs; no actual saved PPTX files retained for independent XML','Two save-error/retry cases are injected API failures; no natural save-trigger cause/fix claim','Section/theme recorded, no retained output PPTX','Writer DOCX/ODT bodymarkers and lint visible; first/final hashes retained; readable-body timing is not whole-UI-ready or performance benchmark','Spreadsheet H20 and A1-save/freshopen checks recorded, but no Raster.xlsx or independent A2/input/lifecycle receipts retained; no old747A2 PASS borrowed'],'mcp':{'step':'success','logLine':'PASS native stdio manifest, actual Writer edit, search and undo','source':pins[2],'manifest':pins[4],'transcriptRetained':False,'scope':'Recorded installed native stdio initialize/tools-list versus manifest/live insert/read/search/Undo. Independent protocol-response or persisted output audit unavailable.'},'images':images,'jobLog':{'bytes':len(log),'sha256':H(log),'recordedSuite':'4803 passed /5 skipped; contextual recorded result only'},'lifecycleLimits':['Writer base: DELETE session then process-absence assertions and distinct-PID source assertion; raw PIDs, wait0/noSignal receipts absent','Batch: UI-JS close clicks with /proc disappearance, DELETE unwind and WebKit driver terminate; no actual normal process-exit-code ledger','MCP source attempts wait5s then terminate on timeout; no final explicit exit-code cleanup receipt retained','ownedApplicationClosed=true retained for Writer base only; no all-system-resource or physical/native-all-controls claim'],'acceptanceLimits':['Linux x64 Xvfb/software-graphics DEB subset; AppImage static package checks only','Build/package hashes are retained witness claims; no local Office/ELF bytes downloaded or independently rehashed','No native frontend all-asset receipt or current root/hosted browser acceptance implied','No #24 NVDA, #400 app recovery, #74 whole-app-load acceptance; no earlier-source result borrowed','No natural save-failure cause/fix claim; recorded injected controls remain distinct','No new execution/download/GUI/CI/input/main/release by auditor']}
(OUT/'audit.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8',newline='\n');print(json.dumps({'status':result['status'],'docx':result['writer']['paragraphs'],'parts':len(parts),'sourcePins':len(pins),'images':len(images),'mcpRecorded':True},indent=2))
