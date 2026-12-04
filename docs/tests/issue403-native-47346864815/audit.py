"""Offline byte/OOXML/trace replay only. Never starts an app, SDK, browser or download."""
import copy,hashlib,importlib.util,json,pathlib,subprocess,sys,zipfile
from xml.etree import ElementTree as ET
HERE=pathlib.Path(__file__).resolve().parent;ROOT=HERE.parents[2];RAW=HERE/'raw'
H='ea2bca92f0e700a4a6306c99e941a7004dc38729';S='b1b1d85c6f428fdbdf25763aea6f4bfe56ac174e'
sha=lambda b:hashlib.sha256(b).hexdigest()
load=lambda p:json.loads(p.read_bytes())
inv=load(HERE/'inventory.json');whole=(HERE/'original-proof.zip').read_bytes()
assert len(whole)==15685121 and sha(whole)=='459a7ac3487f4a2e1d21584b7865ed65e8e6e461972f14ee8ef52d0116b2d8e1'
with zipfile.ZipFile(HERE/'original-proof.zip') as archive:
    assert archive.testzip() is None and len(archive.infolist())==86 and set(archive.namelist())=={f['path'] for f in inv['files']}
    for f in inv['files']:
        data=(RAW/f['path']).read_bytes();assert len(data)==f['bytes'] and sha(data)==f['sha256'] and archive.read(f['path'])==data
state=load(RAW/'state.json');request=load(RAW/'request.json');native=load(RAW/'native/native-report.json');clock=state['clock']
assert request['harness']=={'source':H,'manifestSha256':'e8101d418db76ebecf1782eefca7d9f1cb8bcf36cfa7d9866a13bcd7215d7900'}
assert request['research']=={'source':S,'tree':'154ec0309b53f7c032788bf7d34ab6bf6b0440c5'}
assert state['passed'] and state['workPassed'] and state['scopeClosed'] and state.get('error') is None
assert native['passed'] and native['verdict']=='NOT_REPRODUCED' and native['errors']==[] and native['ownProcessesClosed'] and native['sourceUnchanged']
assert [a['name'] for a in native['arms']]==['ordinary','history']
for stage in state['stages']:assert stage['exit']==0 and stage['startedAtMs']<=stage['endedAtMs']<=stage['deadline']
assert state['cleanupCompletedAtMs']<=clock['cleanup']
assert clock=={'startedAtMs':request['startedAtMs'],'prep':request['startedAtMs']+420000,'work':request['startedAtMs']+1320000,'cleanup':request['startedAtMs']+1620000,'upload':request['startedAtMs']+1800000}
assert state['package']['sha256']=='d1b95823ccecf02e54cef46a2ed14cccd50a906a45c58d2a36c286008a8638c3' and state['package']['ELFSha256']=='5678d06ccbab32ae5b7baaba753cf26630f381d36e69d57a69d68c549a678bae'
QA=ROOT/'qa/issue403-package-consumer'
for name in ['native.py','frontend.py']:
    assert (QA/name).read_bytes()==subprocess.check_output(['git','show',H+':qa/issue403-package-consumer/'+name],cwd=ROOT)
sys.path.insert(0,str(QA));spec=importlib.util.spec_from_file_location('offline403trace',QA/'native.py');oracle=importlib.util.module_from_spec(spec);spec.loader.exec_module(oracle)
from frontend import validate as validate_frontend
fixture=subprocess.check_output(['git','show',S+':tests/fixtures/presentatie-403.pptx'],cwd=ROOT);assert sha(fixture)==oracle.SOURCE
def pack(path):
    with zipfile.ZipFile(path) as z:
        assert z.testzip() is None and len(z.namelist())==len(set(z.namelist()))
        assert all(not n.startswith('/') and '..' not in pathlib.PurePosixPath(n).parts for n in z.namelist())
        return {n:z.read(n) for n in z.namelist()}
def tree(e):return (e.tag,tuple(sorted(e.attrib.items())),e.text,e.tail,tuple(tree(c) for c in e))
audits=[];expected_module=load(QA/'producer-frontend.json')['assets/index-CYeeBMap.js']
for arm in native['arms']:
    folder=RAW/'native'/arm['name'];packs={p.stem:pack(p) for p in folder.glob('*.pptx')}
    assert (folder/'original.pptx').read_bytes()==fixture and packs['original']==packs['before']
    assert set(packs['before'])==set(packs['deleted']) and [n for n in packs['before'] if packs['before'][n]!=packs['deleted'][n]]==['ppt/slides/slide1.xml']
    baseline=ET.fromstring(packs['before']['ppt/slides/slide1.xml']);deleted=ET.fromstring(packs['deleted']['ppt/slides/slide1.xml']);expected=copy.deepcopy(baseline)
    title=expected.findall('.//{http://schemas.openxmlformats.org/presentationml/2006/main}sp')[0];texts=title.findall('.//{http://schemas.openxmlformats.org/drawingml/2006/main}t');assert len(texts)==1 and texts[0].text=='Een mooi woord';texts[0].text='Een mooi '
    assert tree(deleted)==tree(expected),'only the exact title text may change, all attributes/other runs remain'
    for checkpoint in arm['checkpoints']:
        path=folder/(checkpoint['label']+'.pptx');assert sha(path.read_bytes())==checkpoint['sha256'];expected_text='Een mooi woord' if checkpoint['label'] in ['before','undo'] else 'Een mooi '
        observed=oracle.validate_document(path,folder/'original.pptx',checkpoint['sha256'],expected_text);assert json.loads(json.dumps(observed))==checkpoint['independentXML']
    assert sha((folder/'fresh-reopen.pptx').read_bytes())==oracle.AFTER and (folder/'fresh-reopen.pptx').read_bytes()==(folder/'deleted.pptx').read_bytes()
    if arm['history']:
        assert (folder/'undo.pptx').read_bytes()==(folder/'before.pptx').read_bytes() and (folder/'redo.pptx').read_bytes()==(folder/'deleted.pptx').read_bytes()
    trace=load(folder/'edited-trace.json');coverage=oracle.verify_trace(trace,4 if arm['history'] else 2);assert coverage==arm['traceCoverage']==arm['sealedCoverage'] and not oracle.qualified_error(trace)
    assert trace['lossReason'] is None and trace['stopped'] is False and trace['lost']==0
    rows=trace['rows'];assert all(a['at']<=b['at'] for a,b in zip(rows,rows[1:]))
    for checkpoint,join in zip(arm['checkpoints'],coverage['joins']):
        write=next(r for r in rows if r['seq']==join['nativeWrite']);assert write['stage']=='native.write.enter' and write['fields']['bytes']==(folder/(checkpoint['label']+'.pptx')).stat().st_size
    reopened=load(folder/'reopened-trace.json');assert reopened['enabled'] and reopened['complete'] and reopened['lost']==0 and len(reopened['rows'])==1 and reopened['rows'][0]['stage']=='editor.ready'
    for label in ['edited','reopened']:
        metadata=load(folder/(label+'-frontend.json'));index=(folder/(label+'-actual-index.html')).read_bytes();module=(folder/(label+'-actual-module.js')).read_bytes();validate_frontend(metadata,index,module,expected_module)
        assert metadata['indexSha256']==sha(index) and metadata['moduleSha256']==sha(module) and metadata['moduleBytes']==len(module)
        assert [r['status'] for r in metadata['responses']]==[200,200] and all(not r['redirected'] for r in metadata['responses'])
    audits.append({'arm':arm['name'],'originalSha256':sha(fixture),'beforeSha256':oracle.BEFORE,'deletedFreshRedoSha256':oracle.AFTER,'uncompressedOriginalBeforeIdentical':True,'onlyChangedMember':'ppt/slides/slide1.xml','XMLOnlyExactTitleTextChanged':True,'saveInvocations':coverage['saveEntries'],'traceRows':len(rows),'zeroLoss':True,'invocationDerivedLifetimeJoins':coverage['joins'],'freshPID':arm['freshPID']})
assert len(native['processes'])==len(native['normalExit'])==4 and len({p['pid'] for p in native['processes']})==4
for process,exit in zip(native['processes'],native['normalExit']):
    assert process==exit['identity'] and exit['actualWait']['pid']==process['pid'] and exit['actualWait']['exitCode']==0 and exit['actualWait']['normalExit'] and exit['actualWait']['forwardedSignals']==[]
cleanup=load(RAW/'scope-cleanup.json');assert cleanup['closed'] and cleanup['initial']==cleanup['remaining']==[]
assert next(s for s in state['stages'] if s['name']=='remove-own-package')['exit']==0
result={'schema':'issue403-native-author-content-audit-v1','run':47346864815,'attempt':1,'job':145088766086,'jobStatus':'SUCCESS root-reported; embedded producer API files are not current-job metadata','artifact':15847223520,'zipBytes':len(whole),'zipSha256':sha(whole),'members':86,'CRCAndAllHashes':'PASS','harness':request['harness'],'research':request['research'],'package':state['package'],'verdict':'NOT_REPRODUCED','arms':audits,'nativeReportSha256':sha((RAW/'native/native-report.json').read_bytes()),'actualIndexGETSha256':'217021abf9dcebbd90e84031fa95c67fe2dcb668bf1f35cf8305d8cf83dc8230','actualModuleGETSha256':expected_module,'fourNormalChildExit0NewPIDs':True,'scopeClosed':True,'ownPackageRemoveExit0':True,'allStagesWithinOriginalClock':True,'cleanupCompletedAtMs':state['cleanupCompletedAtMs'],'originalFailuresPreserved':True,'actualProductFix':False,'underlying403Cause':'OPEN','independentReviewerStatus':'separate root-assigned reviewer; this is author offline content audit','limits':['Only this instrumented private B1/Linux package and two fixed arms; no broader current-main/ordinary-release/other-platform acceptance.','No trap reproduced; runtime fullstack error branch not exercised; no causal explanation or productfix.','Trace exported before quit; no post-disposal completeness claim. Reopened trace proves ready only.','Instrumentation/resource reads may change timing; success does not explain earlier sporadic failure.','PNG review recorded separately; visible text is not general font/layout acceptance.','Package removal/scope receipts are retained; no independent residual whole-filesystem inventory.'],'offlineAuditCreatedNoAppSDKBrowserHostDownloadOrCapture':True}
(HERE/'author-audit.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8',newline='\n');print(json.dumps({'verdict':result['verdict'],'PPTX':10,'qualifiedSaves':6,'normalExit0':4,'CRCFiles':86,'auditSha256':sha((HERE/'author-audit.json').read_bytes())}))
