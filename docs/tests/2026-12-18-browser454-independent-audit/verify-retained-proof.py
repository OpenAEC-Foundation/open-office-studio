import hashlib,io,json,stat,subprocess,sys,zipfile,zlib
from pathlib import Path,PurePosixPath
from xml.etree import ElementTree as ET
SOURCE='5ceb85f2fd47604a039a185e25b055bbbde6c130'
TREE='16fcefa341cc114e857bb61e312410190cf200dc'
CACHE=Path('C:/Users/alper/Desktop/Documents/ChatGPT/code slaafjes/.local/integration-20261218/browser454')
OUT=Path('docs/tests/2026-12-18-browser454-independent-audit')
OUT.mkdir(parents=True,exist_ok=True)
def sha(b):return hashlib.sha256(b).hexdigest()
def load(p):return json.loads(p.read_bytes().decode('utf-8-sig'))
def gb(p):return subprocess.check_output(['git','show',SOURCE+':'+p])
def rawref(p):
 b=p.read_bytes();return {'path':str(p),'bytes':len(b),'sha256':sha(b)}
run=load(CACHE/'run.json');jobs=load(CACHE/'jobs.json')['jobs'];arts=load(CACHE/'artifacts.json')['artifacts']
assert run['id']==50256014944 and run['run_attempt']==1 and run['head_sha']==SOURCE and run['conclusion']=='success'
assert run['path']=='.github/workflows/office-tab-focus.yml'
checks=[];sourceForms={};inventory={}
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
for aid,platform in [(17209182188,'Windows'),(17208712781,'macOS'),(17208487826,'Linux')]:
 ar=next(x for x in arts if x['id']==aid);root=CACHE/str(aid);raw=(root/'original-proof.zip').read_bytes()
 assert len(raw)==ar['size_in_bytes'] and 'sha256:'+sha(raw)==ar['digest']
 assert ar['workflow_run']['id']==run['id'] and ar['workflow_run']['head_sha']==SOURCE
 j=next(j for j in jobs if j['name']=={'Linux':'browser (ubuntu-22.04)','Windows':'browser (windows-latest)','macOS':'browser (macos-latest)'}[platform])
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
  assert receipt['source']==SOURCE and receipt['tree']==TREE and receipt['route']==route
  assert receipt['lockSha256'] in [sha(gb('pnpm-lock.yaml')),sha(gb('pnpm-lock.yaml').replace(b'\n',b'\r\n'))]
  assert receipt['builder'] in [sha(gb('scripts/writer-proefbuild.mjs')),sha(gb('scripts/writer-proefbuild.mjs').replace(b'\n',b'\r\n'))]
  tab=load(u/('tab-focus' if tag=='normal' else 'tab-focus-hosted')/'report.json')
  assert tab['codepoint']==SOURCE and tab['dirty'] is False and tab['route']==route and tab['errors']==[]
  assert len(tab['cases'])==10 and all(c['passed'] is True for c in tab['cases'])
  assert tab['cases'][0]['name']=='Writer safely refuses nested controls and can still save the next document'
  source_hashes(tab)
  summary=load(u/('writer-combination-'+tag)/'summary.json')
  assert summary['source']==SOURCE and summary['tree']==TREE and summary['route']==route and summary['passed'] is True and summary['browserOnly'] is True
  assert summary['buildReceiptSha256']==sha(receiptPath.read_bytes())
  assert {x['issue'] for x in summary['issues']}=={356,361,362,363}
  sub=[]
  for x in summary['issues']:
   assert x['passed'] and x['exitCode']==0 and x['signal'] is None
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
    assert d['originalUnchanged'] and d['readingOrder'] and d['tableContent'] and d['reopenedDocx']
    assert d['originalSha256']==sha(epubSource) and d['embeddedImageSha256']==expectedImageSha
    with zipfile.ZipFile(folder/'saved.docx') as doc:
     assert doc.testzip() is None
     xml=doc.read('word/document.xml');text=''.join(ET.fromstring(xml).itertext())
     for token in ['EPUB356 EDIT','EPUB EERSTE HOOFDSTUK','EPUB TWEEDE HOOFDSTUK','Hout','42']:assert token in text
     assert text.index('EPUB EERSTE')<text.index('EPUB TWEEDE')
     assert any(sha(doc.read(n))==d['embeddedImageSha256'] for n in doc.namelist() if n.startswith('word/media/'))
     info['independentSavedDocxXMLImage']='PASS'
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
report={'status':'PASS_OFFLINE_BOUNDED_STANDARD_BROWSER_EVIDENCE_THREE_OS_TWO_ROUTES','source':SOURCE,'tree':TREE,'run':50256014944,'attempt':1,'platforms':checks,'metadata':[rawref(CACHE/x) for x in ['run.json','jobs.json','artifacts.json','intake-results.json']],'sourceHashCheckoutForms':{k:sorted(v) for k,v in sourceForms.items()},'findings':[],'scope':'10 tab/refusal/history cases perroute x2routes x3OS;4 Writer combination issues perroute, exact report/build/source joins;6 retained EPUB DOCX independently parsed.','refusal400Qualification':'Frozen script constructs28 nested controls, checks actionable refusal and absence of Nested.docx tab, then ordinary Writer edit/Ctrl-or-MetaSave/SaveAs, saved DOCX marker assertion, reupload and text readback. The DOCX download is transient, not retained in tab-focus artifact; therefore this audit qualifies the executed script/report, not an independent saved400XML payload.','cleanupQualification':'Subreport receipts checked where present. Tab script awaits browser/server closes after writing report; whole job SUCCESS supports normal completion. No universal OS descendant/capture closure claim.','limits':['No native app/installer/signature/physical HID acceptance.','No NVDA/VoiceOver or actual recovery-dialog screen-reader test for24.','No whole-app performance/latency/RSS/large-document benchmark for74.','No new #400 nested-engine backport, original deep40-level fixture or native preview acceptance. Standard synthetic28-level controls lack the distinct-ID corpus qualification of the separate engine test.','Production dist actualasset bodies absent; buildreceipt inventory/source/lock/builder joins checked, not a complete rehash of served frontend assets.','Harness uses existing private Office test probe/SDK reads and some focus/selection helpers; not strict setter-free UI-only input acceptance.','Supplemental media/poster/truncation/PDF are retained report claims only. No original screenshots re-reviewed; no full document/render/PDF fidelity claim.','No GET/download/CI/browser/host/build/GUI/product edit/main/publication by this reviewer. Root remains sole coordinator.']}
report['sourceScriptPins']={p:{'bytes':len(gb(p)),'sha256':sha(gb(p))} for p in ['.github/workflows/office-tab-focus.yml','scripts/test-office-tab-undo.mjs','scripts/writer-combinatie-proef.mjs','scripts/proef-epub356-hosted.mjs','scripts/writer-proefbuild.mjs']}
report['limits'].append('Linux Frappe/Y-app/room/calendar workflow steps have successful job receipts, but no corresponding raw functional reports in these retained artifacts were independently audited here.')
(OUT/'review.json').write_text(json.dumps(report,indent=2,ensure_ascii=True)+'\n',encoding='utf-8',newline='\n')
print(json.dumps({'status':report['status'],'reviewSha256':sha((OUT/'review.json').read_bytes()),'platforms':len(checks),'routes':6,'tabCases':60,'writerIssueReports':24,'savedDocxXMLImageChecks':6}))
