"""Independent stdlib audit of retained real browser downloads; no UI execution."""
import hashlib,json,sys,zipfile
from pathlib import Path
from xml.etree import ElementTree as E

root=Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parent
sha=lambda b:hashlib.sha256(b).hexdigest()
read=lambda name:json.loads((root/name).read_bytes())
report,supervisor,request,review=map(read,['report.json','supervisor.json','request.json','root-review.json'])
source='fe4796f778524115e3769fcb88059b0588684d52';tree='51d9867740b7cafc461dd9729d336f4c52001d9b'
qa='06ae040fb6e788b915da936900c2394c21675782'
assert report['status']=='passed' and report['source']==source and report['tree']==tree and report['qaSource']==qa
assert report['productionOutput'] is True and report['nativeAcceptance'] is False and report['route']=='/office/'
assert sha((root/'request.json').read_bytes())==report['requestSha256']==supervisor['requestSha256']=='a84f9c0c513e68a9e7504b3c57385972d9ab23c58127790c3d451f2ff87439db'
assert request['source']==source and request['tree']==tree and request['qaSource']==qa and request['hostPlatform']=='win32'
assert request['executionApproved'] is True and request['reviewApproved'] is True
assert review['source']==qa and review['verdict']=='PASS_ROOT_SOURCE_AND_ACTUAL_INPUT_REVIEW'
assert review['runtimeFiles']==request['qaFileSha256']
assert sha((root/'root-review.json').read_bytes())==request['reviewReceiptSha256']
qualified=report['separatelyQualifiedBuild']
assert qualified['verified'] is True and qualified['originalOverallConclusion']=='failure' and qualified['priorPrintXmlAuditPending'] is True
assert qualified['allInventoriesAndReceiptEnvelopeUnchanged'] is True
assert qualified['producerReviewReceiptSha256']==sha((root/'build-output-qualification.json').read_bytes())=='34f2d67d3e9a27d0d8aca54cc8ed3a0c61d82f0bb458ebc504f3dd3e0e8e52dc'
assert report['origin']==request['origin'] and report['origin']['runId']==46416788828 and report['origin']['jobId']==141841428600 and report['origin']['attempt']==1
assert report['apiBinding']['run']['conclusion']=='failure' and report['apiBinding']['job']['conclusion']=='failure'
assert report['archive']['completeArchiveVerified'] is True and report['archive']['outputFiles']==report['bundle']['files']==792
assert report['archive']['sha256']==request['origin']['archiveSha256']=='f58d73f6ee009a946d4f21c57bbcde888ad2a5ce879af6b0e68b420fe2507989'
assert report['archive']['bytes']==115046597
assert sha((root/'original-suite-receipt.json').read_bytes())==report['bundle']['receiptSha256']=='453e0703ba0b7d0b259bad2299fb25214582bb04c9b0f553fbc6f4be334ca684'
assert sha((root/'original-office-envelope.json').read_bytes())==report['bundle']['envelopeSha256']=='65bc7351cd9d6149d898ef4312b5313f9a238fa8f227f7d4bf2aabe8d2556a4a'
assert not report['externalHTTP'] and not report['webSockets'] and not report['pageErrors']
assert supervisor['status']=='PASS' and supervisor['exitCode']==0 and supervisor['signal'] is None and supervisor['error'] is None and supervisor['timedOut'] is False
assert supervisor['ownedRootExitObserved'] is True and not supervisor.get('kill') and not supervisor.get('cleanupUnconfirmed')
assert request['startedAtMs']<=supervisor['startedEpochMs']<report['finishedAtMs']<=supervisor['finishedEpochMs']<request['deadlineMs']==supervisor['deadlineEpochMs']
assert request['deadlineMs']-request['startedAtMs']==600000
assert report['cleanup']==dict(browserClosed=True,serverClosed=True,desktopRecordingStarted=False)
for suffix in ['stdout','stderr']:assert sha((root/('supervisor.json.'+suffix)).read_bytes())==supervisor[suffix+'Sha256']
assert (root/'supervisor.json.stderr').read_bytes()==b''
assert len(report['cases'])==4
assert [(c['route'],c['target']) for c in report['cases']]==[('single','BodyTarget'),('double','BodyTarget'),('number','BodyTarget'),('double','CellTarget')]

ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';q=lambda s:'{'+ns+'}'+s
base_cells=['CELL target tail','bold','control','','','','','','']
ids={'1':('BodyTarget','body',5,11),'2':('CellTarget','cell:0',5,11),'101':('_TocHidden1','body',0,0),'102':('_TocHidden2','cell:0',0,0),'199':('_GoBack','body',0,0)}
results=[]
for case in report['cases']:
    assert case['passed'] and case['undoRedo'] and case['freshContext'] and case['allFiveRangesAndControlsExact']
    route,target=case['route'],case['target'];assert (route,target) in [('single','BodyTarget'),('double','BodyTarget'),('number','BodyTarget'),('double','CellTarget')]
    for state,insert in [('undo',''),('saved','X'),('reopened','RX')]:
        name=f'{route}-{target}-{state}.docx';raw=(root/name).read_bytes()
        if state!='undo':assert sha(raw)==case['savedSha256' if state=='saved' else 'reopenedSha256']
        with zipfile.ZipFile(root/name) as z:
            assert z.testzip() is None
            doc=E.fromstring(z.read('word/document.xml'))
        body=doc.find(q('body'));assert body is not None
        assert len(body.findall(q('tbl')))==1 and len(doc.findall('.//'+q('tr')))==3 and len(doc.findall('.//'+q('p')))==10
        cells=doc.findall('.//'+q('tc'));assert len(cells)==9
        assert any(n.get(q('val')) not in ('0','false','off') for n in cells[1].iter(q('b')))
        assert all(child.tag in (q('t'),q('rPr')) for run in doc.iter(q('r')) for child in run),'Unexpected tab/br/control'
        starts={};ends=set();texts={}
        def paragraph(p,story):
            text=''
            for node in p.iter():
                if node.tag==q('t'):text+=node.text or ''
                if node.tag==q('bookmarkStart'):
                    key=node.get(q('id'));assert key not in starts
                    starts[key]=[node.get(q('name')),story,len(text),None]
                if node.tag==q('bookmarkEnd'):
                    key=node.get(q('id'));assert key in starts and key not in ends and starts[key][1]==story
                    starts[key][3]=len(text);ends.add(key)
            texts[story]=text
        ps=body.findall(q('p'));assert len(ps)==1;paragraph(ps[0],'body')
        for index,cell in enumerate(cells):
            ps=cell.findall(q('p'));assert len(ps)==1;paragraph(ps[0],f'cell:{index}')
        assert len(starts)==len(ends)==5 and set(starts)==set(ids)
        expected=dict(ids);want_body='BODY target tail';want_cells=list(base_cells)
        if target=='BodyTarget':want_body='BODY '+insert+'target tail';expected['1']=('BodyTarget','body',5,11+len(insert))
        else:want_cells[0]='CELL '+insert+'target tail';expected['2']=('CellTarget','cell:0',5,11+len(insert))
        assert texts['body']==want_body and [texts[f'cell:{i}'] for i in range(9)]==want_cells
        assert {key:tuple(value) for key,value in starts.items()}==expected
        results.append(dict(name=name,sha256=sha(raw),body=want_body,firstCell=want_cells[0],allFiveRangesExact=True,inlineControlsAbsent=True,tableCellsBoldPreserved=True))

audit=dict(passed=True,method='Independent Python stdlib ZIP/CRC/XML of all twelve original browser DOCX downloads, plus raw request/report/supervisor/root review binding; no new UI execution',source=source,tree=tree,version='2026.48.2',qaSource=qa,rawReportSha256=sha((root/'report.json').read_bytes()),requestSha256=report['requestSha256'],producer=report['origin'],browserVersion=report['browserVersion'],routes=4,freshContexts=4,files=results,cleanup=report['cleanup'],supervisorExitCode=0,limits=['Bounded C2 production /office/ bookmark acceptance; not all Writer/browser/platform functionality.','Original producer overall FAIL and prior print XML audit pending remain preserved; no #27 acceptance.','Only existing Windows C2 native PASS is reused; no new Linux/macOS native claim.','Browser save uses the supported download route and new isolated context import, not native filesystem save or a fresh browser process.','No desktop Computer Use/recording session was started.'])
(root/'independent-audit.json').write_bytes((json.dumps(audit,indent=2)+'\n').encode())
print(json.dumps(dict(passed=True,files=len(results),routes=4,rawReportSha256=audit['rawReportSha256'],cleanup=audit['cleanup'])))
