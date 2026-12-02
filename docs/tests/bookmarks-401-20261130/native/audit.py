import hashlib,json,sys
from pathlib import Path
from xml.etree import ElementTree as E
import zipfile
root=Path(sys.argv[1] if len(sys.argv)>1 else '.local/windows401-native-46406590323')
files=root/'extracted/.local/windows-bookmarks-401-native'
ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';q=lambda s:f'{{{ns}}}{s}'
report_bytes=(files/'report.json').read_bytes();report=json.loads(report_bytes)
manifest=json.loads((root/'extracted/.github/windows-bookmarks-401-native.json').read_text(encoding='utf8'))
assert manifest['applicationCommit']=='fe4796f778524115e3769fcb88059b0588684d52'
assert manifest['applicationTree']=='51d9867740b7cafc461dd9729d336f4c52001d9b'
assert manifest['packageSha256']=='1894f0376f46a18fa1087206772ebbcc5c7ff92c02d151002eba483d053bfb00'
assert report['identity']==manifest and report['status']=='passed' and report['errors']==[]
assert report['harnessCommit']=='226f024996f3e8704dce2f0e6d28d2b8162aea1e'
assert report['payloadExecutableSha256']==report['installedExecutableSha256']=='ee0d6d1ec44d90566697e6fa33659d7f38f79490e9beaebf36b69100e0c52585'
assert report['fileVersion']=='2026.48.2' and len(report['signatureObservations'])==4
assert all(s['status']=='NotSigned' and s['signerSubject'] is None and s['timestampSubject'] is None for s in report['signatureObservations'])
processes=report['processes'];assert [p['pid'] for p in processes]==[1856,4728,9132]
for i,p in enumerate(processes):
    assert p['exit']['code']==0 and p['exit']['signal'] is None and not p.get('forcedCleanup')
    assert p['appIdentifier']=='org.openaec.office-studio' and p['runtimeStatus']['bron']=='meegeleverd'
    assert any(peer['pid']==p['pid'] for peer in p['cdpProcessChain'])
    if i:assert p['nativeStartedAt']>=processes[i-1]['exit']['at']
assert processes[-1]['exit']['at']<report['bookmark401']['interactionDeadline'] and not report.get('interactionDeadlineAbortedAt')
cleanup=report['cleanup'];assert cleanup['ownedAppsClosed'] and cleanup['policyRestored'] and cleanup['uninstallerExited']
assert cleanup['finishedAt']-cleanup['startedAt']<=60000 and not cleanup['localComputerUseOrRecordingStarted']
assert hashlib.sha256((files/'canonical-package-report.json').read_bytes()).hexdigest()==manifest['reportSha256']
baseline=['CELL target tail','bold','control','','','','','','']
expected_ids={'1':('BodyTarget','body',5,11),'2':('CellTarget','cell:0',5,11),'101':('_TocHidden1','body',0,0),'102':('_TocHidden2','cell:0',0,0),'199':('_GoBack','body',0,0)}
results=[]
for name in ['body-single.docx','body-double.docx','body-number.docx','cell-double.docx','fresh-process-reopened.docx','Bookmark401 native.docx']:
    b=(files/name).read_bytes()
    with zipfile.ZipFile(files/name) as z:d=E.fromstring(z.read('word/document.xml'))
    body=d.find(q('body'));assert body is not None
    assert len(body.findall(q('tbl')))==1 and len(d.findall('.//'+q('tr')))==3
    cells=d.findall('.//'+q('tc'));assert len(cells)==9 and len(d.findall('.//'+q('p')))==10
    assert any(n.get(q('val')) not in ('0','false','off') for n in cells[1].iter(q('b')))
    assert all(child.tag in (q('t'),q('rPr')) for r in d.iter(q('r')) for child in r),'No unexpected inline control'
    starts={};ends=set();texts={}
    def paragraph(p,story):
        text=''
        for n in p.iter():
            if n.tag==q('t'):text+=n.text or ''
            if n.tag==q('bookmarkStart'):
                key=n.get(q('id'));assert key not in starts
                starts[key]=[n.get(q('name')),story,len(text),None]
            if n.tag==q('bookmarkEnd'):
                key=n.get(q('id'));assert key in starts and key not in ends and starts[key][1]==story
                starts[key][3]=len(text);ends.add(key)
        texts[story]=text
    ps=body.findall(q('p'));assert len(ps)==1;paragraph(ps[0],'body')
    for index,cell in enumerate(cells):
        ps=cell.findall(q('p'));assert len(ps)==1;paragraph(ps[0],f'cell:{index}')
    assert len(starts)==len(ends)==5 and set(starts)==set(expected_ids)
    expected=dict(expected_ids);want_cells=list(baseline);want_body='BODY target tail'
    if name.startswith('body-'):want_body='BODY Xtarget tail';expected['1']=('BodyTarget','body',5,12)
    elif name=='cell-double.docx':want_cells[0]='CELL Xtarget tail';expected['2']=('CellTarget','cell:0',5,12)
    elif name=='fresh-process-reopened.docx':want_body='BZODY Rtarget tail';expected['1']=('BodyTarget','body',6,13)
    else:want_body='BZODY target tail';expected['1']=('BodyTarget','body',6,12)
    assert texts['body']==want_body and [texts[f'cell:{i}'] for i in range(9)]==want_cells
    assert {key:tuple(value) for key,value in starts.items()}==expected,'Every exact named range must survive'
    results.append({'name':name,'sha256':hashlib.sha256(b).hexdigest(),'body':want_body,'firstCell':want_cells[0],'allFiveRangesExact':True,'inlineControlsAbsent':True,'tableCellsBoldPreserved':True})
routes=report['bookmark401']['routes'];assert len(routes)==4 and all(r['passed'] and r['actualOffset']==r['expectedOffset']==5 and r['undoRedoExact'] for r in routes)
for r in routes[:3]:assert next(x['sha256'] for x in results if x['name']==f"body-{r['route']}.docx")==r['savedSha256']
assert next(x['sha256'] for x in results if x['name']=='fresh-process-reopened.docx')==report['bookmark401']['afterReopenInsertion']['sha256']
assert next(x['sha256'] for x in results if x['name']=='Bookmark401 native.docx')==report['bookmark401']['final']['sha256']
audit={'passed':True,'method':'Independent Python stdlib ZIP/XML audit of the original six artifact DOCX members; no additional UI execution','applicationCommit':manifest['applicationCommit'],'applicationTree':manifest['applicationTree'],'version':manifest['version'],'nativeRun':46406590323,'nativeJob':141806429994,'attempt':1,'qaHead':report['harnessCommit'],'rawReportSha256':hashlib.sha256(report_bytes).hexdigest(),'installedEqualsPayloadSha256':report['installedExecutableSha256'],'unsignedStatusesObserved':4,'normalPids':[p['pid'] for p in processes],'processOwnershipAndFreshLifetimes':True,'cleanup':cleanup,'files':results,'limits':['Bounded Windows bookmark #401 on unsigned C2 Suite; not a signed release or whole-Writer acceptance.','Uninstaller exit recorded; no independent residual-install-file inventory.','No new Linux/macOS native bookmark acceptance claimed.']}
(root/'independent-audit.json').write_text(json.dumps(audit,indent=2)+'\n',encoding='utf8')
print(json.dumps(audit,indent=2))
