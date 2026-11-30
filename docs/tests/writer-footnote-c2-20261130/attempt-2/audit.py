"""Independent stdlib ZIP/XML inspection of existing downloaded files only."""
import hashlib,json,posixpath,sys,zipfile
from pathlib import Path
from xml.etree import ElementTree as E
root=Path(sys.argv[1]);w='http://schemas.openxmlformats.org/wordprocessingml/2006/main';q=lambda n:'{'+w+'}'+n
report=json.loads((root/'report.json').read_bytes());assert report['status']=='passed'
assert report['source']=='fe4796f778524115e3769fcb88059b0588684d52' and report['scope']=='writer-footnote-insert-only'
assert 'Earlier changes can no longer be reverted with Undo.' in report['reloadWarning']
assert len(report['focusWitnesses'])>=9
for witness in report['focusWitnesses']:
    assert witness==dict(tagName='TEXTAREA',testId='yrs-input',label='Document input',story='body',editorClass=True,readOnly=False,disabled=False,inDialog=False)
expect={'preflight-saved.docx':('FN_BODY_C2',False),'preflight-reopened.docx':('FN_BODY_C2',False),'footnote-inserted.docx':('FN_BODY_C2',True),'body-undo.docx':('FN_BODY_C2',True),'body-redo.docx':('XFN_BODY_C2',True),'fresh-context-reopened.docx':('RXFN_BODY_C2',True)}
assert set(f['name'] for f in report['files'])==set(expect) and len(report['files'])==6
results=[]
for f in report['files']:
    file=root/f['name'];sha=hashlib.sha256(file.read_bytes()).hexdigest();assert sha==f['sha256'];bodytext,hasnote=expect[f['name']]
    with zipfile.ZipFile(file) as z:
        assert z.testzip() is None
        doc=E.fromstring(z.read('word/document.xml'));body=doc.find(q('body'));assert body is not None
        paragraphs=body.findall(q('p'));assert len(paragraphs)==1 and not body.findall('.//'+q('tbl'))
        assert ''.join(n.text or '' for n in body.iter(q('t')))==bodytext
        refs=list(body.iter(q('footnoteReference')));assert len(refs)==int(hasnote) and not list(body.iter(q('endnoteReference')))
        for run in body.iter(q('r')):
            assert all(n.tag in (q('rPr'),q('t'),q('footnoteReference')) for n in run)
            if run.find(q('footnoteReference')) is None:
                assert not any(n.get(q('val')) in ('FootnoteReference','EndnoteReference') for n in run.iter(q('rStyle')))
                assert not any(n.get(q('val'))=='superscript' for n in run.iter(q('vertAlign')))
        rels=E.fromstring(z.read('word/_rels/document.xml.rels'));footrels=[r for r in rels if r.get('Type')=='http://schemas.openxmlformats.org/officeDocument/2006/relationships/footnotes']
        if not hasnote:assert not footrels and 'word/footnotes.xml' not in z.namelist()
        else:
            assert refs[0].get(q('id'))=='1' and len(footrels)==1
            assert footrels[0].get('TargetMode')!='External' and posixpath.normpath(posixpath.join('word',footrels[0].get('Target')))=='word/footnotes.xml'
            ct=E.fromstring(z.read('[Content_Types].xml'));over=[n for n in ct if n.get('PartName')=='/word/footnotes.xml'];assert len(over)==1 and over[0].get('ContentType')=='application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml'
            foot=E.fromstring(z.read('word/footnotes.xml'));notes=foot.findall(q('footnote'));assert sorted(n.get(q('id')) for n in notes)==['-1','0','1']
            note=next(n for n in notes if n.get(q('id'))=='1');assert ''.join(n.text or '' for n in note.iter(q('t')))==' FN_NOTE_C2'
            assert len(note.findall(q('p')))==1 and note.find('.//'+q('pStyle')).get(q('val'))=='FootnoteText'
            assert len(list(note.iter(q('footnoteRef'))))==1
            for run in note.iter(q('r')):assert all(n.tag in (q('rPr'),q('t'),q('footnoteRef')) for n in run)
            for parent,marker in [(body,'footnoteReference'),(note,'footnoteRef')]:
                marker_runs=[run for run in parent.iter(q('r')) if run.find(q(marker)) is not None];assert len(marker_runs)==1
                run=marker_runs[0];assert not list(run.iter(q('t'))),'No ordinary text in either styled marker run';assert run.find('.//'+q('rStyle')).get(q('val'))=='FootnoteReference' and run.find('.//'+q('vertAlign')).get(q('val'))=='superscript'
            offset=0;refpos=None
            for run in paragraphs[0].findall(q('r')):
                for child in run:
                    if child.tag==q('t'):offset+=len(child.text or '')
                    elif child.tag==q('footnoteReference'):refpos=offset
            assert refpos==len(bodytext)
            styles=E.fromstring(z.read('word/styles.xml'))
            for sid,kind in [('FootnoteText','paragraph'),('FootnoteReference','character')]:
                chosen=[n for n in styles.findall(q('style')) if n.get(q('styleId'))==sid];assert len(chosen)==1 and chosen[0].get(q('type'))==kind
        results.append(dict(name=f['name'],sha256=sha,body=bodytext,noteId='1' if hasnote else None,exactJoinStylesAndReferencePosition=True))
assert report['preflight']['saveAndFreshContextReopen'] and report['footnote']['ordinaryEditUndoRedo'] and report['footnote']['freshContextReopen']
assert report['ownContextsClosed'] and not report['contextCloseErrors'] and report['cleanup']['browserClosed'] and report['cleanup']['serverClosed']
assert not report['externalHTTP'] and not report['webSockets'] and not report['pageErrors']
audit=dict(passed=True,method='Independent Python stdlib ZIP/CRC/XML of six actual existing browser DOCX downloads; no application execution',source=report['source'],tree=report['tree'],qaSource=report['qaSource'],rawReportSha256=hashlib.sha256((root/'report.json').read_bytes()).hexdigest(),files=results,insertionHistoryResetExplicit=True,focusWitnesses=len(report['focusWitnesses']),cleanup=report['cleanup'],limits=['One C2 new-footnote body case only; no endnotes/PDF/numbering or native acceptance.','History checks cover ordinary text after deliberate insertion reload; no insertion-Undo claim.','Browser save/download and new-context import only, not a new browser process.','Original screenshots show the body reference and reload warning; bottom-of-page note area is outside the captured viewport.'])
(root/'independent-audit.json').write_bytes((json.dumps(audit,indent=2)+'\n').encode());print(json.dumps({'passed':True,'files':len(results),'rawReportSha256':audit['rawReportSha256']}))
