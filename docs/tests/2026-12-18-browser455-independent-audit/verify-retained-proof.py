import hashlib,io,json,posixpath,re,stat,subprocess,sys,zipfile,zlib
from functools import cache
from datetime import datetime
from pathlib import Path,PurePosixPath
from xml.etree import ElementTree as ET
SOURCE='d6a62af3178713b9f14b39aa796d7ba6758e222d'
TREE='d91e43dff35b04a0759bb191b3f0677f30c88a24'
CACHE=Path('C:/Users/alper/Desktop/Documents/ChatGPT/code slaafjes/.local/integration-20261218/browser455')
OUT=Path('docs/tests/2026-12-18-browser455-independent-audit')
OUT.mkdir(parents=True,exist_ok=True)
def sha(b):return hashlib.sha256(b).hexdigest()
def load(p):return json.loads(p.read_bytes().decode('utf-8-sig'))
@cache
def gb(p):return subprocess.check_output(['git','show',SOURCE+':'+p])
def rawref(p):
 b=p.read_bytes();return {'path':str(p),'bytes':len(b),'sha256':sha(b)}
run=load(CACHE/'run.json');jobs=load(CACHE/'jobs.json')['jobs'];arts=load(CACHE/'artifacts.json')['artifacts']
assert run['id']==50276894523 and run['run_attempt']==1 and run['head_sha']==SOURCE and run['conclusion']=='success'
assert run['path']=='.github/workflows/office-tab-focus.yml'
checks=[];sourceForms={};inventory={}
expectedTabCases=[json.loads(x) for x in re.findall(r'await run\(\s*("(?:[^"\\]|\\.)*")',gb('scripts/test-office-tab-undo.mjs').decode())]
assert len(expectedTabCases)==10
epubSource=gb('docs/tests/epub356/leesvolgorde.epub')
with zipfile.ZipFile(io.BytesIO(epubSource)) as epub:
 expectedImageSha=sha(epub.read('Boek/media/beeld een.png'))
def source_hashes(d):
 for key in ['sourceHashes','sourceFiles']:
  for path,h in d.get(key,{}).items():
   if isinstance(h,dict):h=h['sha256']
   raw=gb(path);forms={'Git-LF':sha(raw),'uniform-CRLF':sha(raw.replace(b'\r\n',b'\n').replace(b'\n',b'\r\n'))}
   matching=[name for name,value in forms.items() if h==value]
   assert matching,(path,h)
   sourceForms.setdefault(path,set()).update(matching)
for aid,platform in [(17218611745,'Windows'),(17216294961,'macOS'),(17217469239,'Linux')]:
 ar=next(x for x in arts if x['id']==aid);root=CACHE/str(aid);raw=(root/'original-proof.zip').read_bytes()
 assert len(raw)==ar['size_in_bytes'] and 'sha256:'+sha(raw)==ar['digest']
 assert load(root/'artifact.json')==ar
 verified=load(root/'verified.json');assert verified['artifact']==aid and verified['bytes']==len(raw) and verified['sha256']==sha(raw)
 assert ar['workflow_run']['id']==run['id'] and ar['workflow_run']['head_sha']==SOURCE
 j=next(j for j in jobs if j['name']=={'Linux':'browser (ubuntu-22.04)','Windows':'browser (windows-latest)','macOS':'browser (macos-latest)'}[platform])
 storedJob=load(root/'job.json');assert all(storedJob[k]==j[k] for k in ['id','run_id','run_attempt','head_sha','conclusion','started_at','completed_at'])
 assert verified['job']==j['id'] and verified['jobConclusion']=='success'
 assert j['conclusion']=='success' and j['head_sha']==SOURCE and j['run_attempt']==1 and j['run_id']==run['id']
 assert j['started_at']<=ar['created_at'] and ar['created_at']<=j['completed_at']
 with zipfile.ZipFile(root/'original-proof.zip') as z:
  assert z.testzip() is None
  names=z.namelist();assert len(names)==len(set(names))
  parts={}
  for info in z.infolist():
   p=PurePosixPath(info.filename)
   assert not p.is_absolute() and '..' not in p.parts and '\\' not in info.filename and ':' not in info.filename
   assert not stat.S_ISLNK(info.external_attr>>16)
   if info.is_dir():continue
   b=z.read(info);assert (root/'unpacked'/info.filename).read_bytes()==b
   parts[info.filename]={'bytes':len(b),'sha256':sha(b),'crc32':f'{info.CRC:08x}'}
  retained=load(root/'members.json');assert len(retained)==len(parts)
  for row in retained:assert {k:row[k] for k in ['bytes','sha256','crc32']}==parts[row['path']]
 inventory[platform]={'artifactId':aid,'zipBytes':len(raw),'zipSha256':sha(raw),'members':parts}
 u=root/'unpacked'
 platformCheck={'platform':platform,'jobId':j['id'],'artifactId':aid,'zipSHA256':sha(raw),'members':len(parts),'routes':[]}
 for route,tag,out in [('/','normal','dist-focus'),('/office/','hosted','dist-focus-hosted')]:
  receiptPath=u/(out+'.build.json');receipt=load(receiptPath)
  assert receipt['schemaVersion']==1 and receipt['outDir']=='.local/'+out and receipt['base']==('/' if route=='/' else './')
  assert receipt['source']==SOURCE and receipt['tree']==TREE and receipt['route']==route
  instant=lambda s:datetime.fromisoformat(s.replace('Z','+00:00'))
  assert instant(j['started_at'])<=instant(receipt['createdAt'])<=instant(ar['created_at'])
  assert receipt['files']['index.html'] and all(re.fullmatch('[0-9a-f]{64}',v) for v in receipt['files'].values())
  assert receipt['lockSha256'] in [sha(gb('pnpm-lock.yaml')),sha(gb('pnpm-lock.yaml').replace(b'\n',b'\r\n'))]
  assert receipt['builder'] in [sha(gb('scripts/writer-proefbuild.mjs')),sha(gb('scripts/writer-proefbuild.mjs').replace(b'\n',b'\r\n'))]
  tab=load(u/('tab-focus' if tag=='normal' else 'tab-focus-hosted')/'report.json')
  assert tab['codepoint']==SOURCE and tab['dirty'] is False and tab['route']==route and tab['errors']==[]
  assert len(tab['cases'])==10 and all(c['passed'] is True for c in tab['cases'])
  assert [c['name'] for c in tab['cases']]==expectedTabCases
  assert tab['platform']=={'Windows':'win32','Linux':'linux','macOS':'darwin'}[platform]
  assert tab['cases'][0]['name']=='Writer safely refuses nested controls and can still save the next document'
  source_hashes(tab)
  summary=load(u/('writer-combination-'+tag)/'summary.json')
  assert summary['source']==SOURCE and summary['tree']==TREE and summary['route']==route and summary['passed'] is True and summary['browserOnly'] is True
  assert summary['buildReceiptSha256']==sha(receiptPath.read_bytes())
  assert {x['issue'] for x in summary['issues']}=={356,361,362,363}
  sub=[]
  for x in summary['issues']:
   assert x['passed'] and x['exitCode']==0 and x['signal'] is None
   assert Path(x['output']).name==f"writer-combination-{tag}-{x['issue']}"
   folder=u/Path(x['output']).name;p=folder/'report.json';assert sha(p.read_bytes())==x['reportSha256']
   d=load(p);assert d['status']=='passed' and d.get('errors',[])==[]
   assert d.get('source',d.get('applicationCommit'))==SOURCE
   if 'route' in d:assert d['route']==route
   for k in ['tree','sourceTree','applicationTree']:
    if k in d:assert d[k]==TREE
   if isinstance(d.get('buildReceipt'),dict):assert d['buildReceipt']==receipt
   source_hashes(d)
   info={'issue':x['issue'],'report':str(p.relative_to(u)),'reportSha256':x['reportSha256'],'status':d['status']}
   if x['issue']==361:assert d['acceptance'] is True and d['cleanupErrors']==[];info['recordedChecks']=len(d['checks'])
   if x['issue']==362:assert d['acceptance'] is True and all(v['status']=='fulfilled' for v in d['cleanup']);info.update(recordedGeometryRows=len(d['cases']),recordedGroupButtonRows=len(d['groupButtonCases']))
   if x['issue']==363:
    assert d['captureFailures']==[] and d['buildVerifiedAfter'] is True
    assert d['cleanup']['serverClosed'] is True and d['cleanup']['browserClosed'] is True
    assert d['buildReceiptFile']['sha256']==sha(receiptPath.read_bytes())
    for language in d['results']:
     assert language['errors']==[]
     image=folder/language['screenshot']['name'];assert sha(image.read_bytes())==language['screenshot']['sha256']
    info['recordedLanguages']=len(d['results'])
   if x['issue']==356:
    assert d['cleanupPassed'] is True and d['externalRequests']==[] and d['nativeBridge'] is False
    assert d['originalUnchanged'] and d['readingOrder'] and d['tableContent'] and d['reopenedDocx']
    assert d['originalSha256']==sha(epubSource) and d['embeddedImageSha256']==expectedImageSha
    with zipfile.ZipFile(folder/'saved.docx') as doc:
     assert doc.testzip() is None
     xml=doc.read('word/document.xml');body=ET.fromstring(xml);text=''.join(body.itertext())
     for token in ['EPUB356 EDIT','EPUB EERSTE HOOFDSTUK','EPUB TWEEDE HOOFDSTUK','Hout','42']:assert token in text
     assert text.index('EPUB EERSTE')<text.index('EPUB TWEEDE')
     ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main','a':'http://schemas.openxmlformats.org/drawingml/2006/main'}
     tables=body.findall('.//w:tbl',ns);assert len(tables)==1
     cells=[[''.join(c.itertext()) for c in row.findall('w:tc',ns)] for row in tables[0].findall('w:tr',ns)]
     assert cells==[['Materiaal','Aantal'],['Hout','42']]
     rels={r.attrib['Id']:r for r in ET.fromstring(doc.read('word/_rels/document.xml.rels'))}
     blips=body.findall('.//a:blip',ns);assert len(blips)==1
     rid=blips[0].attrib['{http://schemas.openxmlformats.org/officeDocument/2006/relationships}embed']
     rel=rels[rid];assert rel.attrib.get('TargetMode')!='External' and rel.attrib['Type'].endswith('/image')
     target=posixpath.normpath(posixpath.join('word',rel.attrib['Target'])).lstrip('/')
     assert target.startswith('word/media/') and sha(doc.read(target))==d['embeddedImageSha256']
     info.update(independentSavedDocxXMLImage='PASS',independentTableCells=cells,independentImageTarget=target)
   sub.append(info)
  platformCheck['routes'].append({'route':route,'buildReceiptSha256':sha(receiptPath.read_bytes()),'buildAssetInventoryEntries':len(receipt['files']),'tabCases':10,'tabCaseNames':[c['name'] for c in tab['cases']],'writerIssues':sub})
 extras=[]
 for f in ['presentatie-media-pauze/report.json','presentatie-poster-capture/report.json','presentation-truncation-fixed/report.json']:
  if not (u/f).exists():
   assert platform!='Linux'
   continue
  d=load(u/f);assert d['errors']==[] and d.get('pass',d.get('passed')) is True
  extras.append({'path':f,'sha256':sha((u/f).read_bytes()),'qualification':'Retained passed report only; no new visual/media/layout oracle replay or image review.'})
 if (u/'writer-pdf-interne-links/report.json').exists():
  pdf=load(u/'writer-pdf-interne-links/report.json');assert pdf['errors']==[]
  extras.append({'path':'writer-pdf-interne-links/report.json','sha256':sha((u/'writer-pdf-interne-links/report.json').read_bytes()),'qualification':'Retained no-error link-test report; no full PDF/layout/content audit.'})
 platformCheck['supplementalRecordedClaims']=extras;checks.append(platformCheck)
(OUT/'member-inventory.json').write_text(json.dumps(inventory,indent=2)+'\n',encoding='utf-8',newline='\n')
report={'status':'PASS_OFFLINE_BOUNDED_STANDARD_BROWSER_EVIDENCE_THREE_OS_TWO_ROUTES','source':SOURCE,'tree':TREE,'run':50276894523,'attempt':1,'platforms':checks,'metadata':[rawref(CACHE/x) for x in ['run.json','jobs.json','artifacts.json']],'sourceHashCheckoutForms':{k:sorted(v) for k,v in sourceForms.items()},'findings':[],'scope':'10 tab/refusal/history cases perroute x2routes x3OS;4 Writer combination issues perroute, exact report/build/source joins;6 retained EPUB DOCX independently parsed.','refusal400Qualification':'Frozen script constructs28 nested controls, checks actionable refusal and absence of Nested.docx tab, then ordinary Writer edit/Ctrl-or-MetaSave/SaveAs, saved DOCX marker assertion, reupload and text readback. The DOCX download is transient, not retained in tab-focus artifact; therefore this audit qualifies the executed script/report, not an independent saved400XML payload.','cleanupQualification':'Subreport receipts checked where present. Tab script awaits browser/server closes after writing report; whole job SUCCESS supports normal completion. No universal OS descendant/capture closure claim.','limits':['No native app/installer/signature/physical HID acceptance.','No NVDA/VoiceOver or actual recovery-dialog screen-reader test for24.','No whole-app performance/latency/RSS/large-document benchmark for74; no native/live account or calendar acceptance for91/103 and no production relay acceptance for394.','No new #400 nested-engine backport, original deep40-level fixture or native preview acceptance. Standard synthetic28-level controls lack the distinct-ID corpus qualification of the separate engine test.','Production dist actualasset bodies absent; buildreceipt inventory/source/lock/builder joins checked, not a complete rehash of served frontend assets.','Harness uses existing private Office test probe/SDK reads and some focus/selection helpers; not strict setter-free UI-only input acceptance.','Supplemental media/poster/truncation/PDF are retained report claims only. No original screenshots re-reviewed; no full document/render/PDF fidelity claim.','No artifact GET/download/CI/browser/host/build/GUI/product edit/main/publication by this reviewer. Root remains sole coordinator.']}
report['sourceScriptPins']={p:{'bytes':len(gb(p)),'sha256':sha(gb(p))} for p in ['.github/workflows/office-tab-focus.yml','scripts/test-office-tab-undo.mjs','scripts/writer-combinatie-proef.mjs','scripts/proef-epub356-hosted.mjs','scripts/writer-proefbuild.mjs']}
priorSource='5ceb85f2fd47604a039a185e25b055bbbde6c130'
for path in report['sourceScriptPins']:
 assert subprocess.check_output(['git','show',priorSource+':'+path])==gb(path)
report['methodReuse']={'priorAuditCommit':'deee6a13184339e239b7ec01debc40efaa9fbf51','priorAppSource':priorSource,'listedHarnessSourcesByteIdentical':True,'actual455ArchivesAllReaudited':True,'priorFunctionalPassNotBorrowed':True}
report['readerSetupCorrection']={'classification':'audit-reader assertion, not product failure','originalAssertion':'receipt.base == route','actualSource':'scripts/writer-proefbuild.mjs:159','qualifiedExpectedBase':{'/':'/','/office/':'./'},'originalPayloadsChanged':False}
report['limits'].append('Linux Frappe/Y-app/room/calendar workflow steps have successful job receipts, but no corresponding raw functional reports in these retained artifacts were independently audited here.')
pngReview=load(OUT/'original-png-review.json')
for row in pngReview['images']:
 assert inventory[row['platform']]['artifactId']==row['artifactId']
 assert inventory[row['platform']]['members'][row['member']]['sha256']==row['sha256']
 assert sha((CACHE/str(row['artifactId'])/'unpacked'/row['member']).read_bytes())==row['sha256']
report['originalPngReview']=pngReview
report['limits']=[x.replace('No original screenshots re-reviewed; no full document/render/PDF fidelity claim.','Three original normal-route EPUB reopened screenshots reviewed for visible marker/chapters/table/image only; no full document/render/PDF fidelity claim.') for x in report['limits']]
(OUT/'review.json').write_text(json.dumps(report,indent=2,ensure_ascii=True)+'\n',encoding='utf-8',newline='\n')
print(json.dumps({'status':report['status'],'reviewSha256':sha((OUT/'review.json').read_bytes()),'platforms':len(checks),'routes':6,'tabCases':60,'writerIssueReports':24,'savedDocxXMLImageChecks':6}))
