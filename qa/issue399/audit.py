"""Offline XML/hash audit of the retained real keyboard/SaveAs outputs."""
import hashlib,json,pathlib,sys,zipfile,xml.etree.ElementTree as ET
root=pathlib.Path(sys.argv[1] if len(sys.argv)>1 else 'docs/tests/issue399-20261130')
ret=root/'retained';ns={'p':'http://schemas.openxmlformats.org/presentationml/2006/main','a':'http://schemas.openxmlformats.org/drawingml/2006/main'}
sha=lambda b:hashlib.sha256(b).hexdigest()
def title(path):
    with zipfile.ZipFile(path) as z:
        assert z.testzip() is None
        tree=ET.fromstring(z.read('ppt/slides/slide1.xml'))
        shapes=tree.findall('.//p:sp',ns);assert len(shapes)==2
        assert ''.join(shapes[1].itertext())=='Voeg een ondertitel toe'
        assert len(ET.fromstring(z.read('ppt/presentation.xml')).findall('.//p:sldId',ns))==1
        return ''.join(shapes[0].itertext()),shapes[0]
rows=[]
for directory in ('browser','browser2','browser3','browser4','browser-extras'):
    report=json.loads((ret/directory/'report.json').read_bytes())
    assert report['source']=='0c2e1c6c8a9b157a0a6070a33c02af0229d987b9'
    for record in report['records']:
        file=ret/directory/(record['name']+'.pptx');data=file.read_bytes();text,shape=title(file)
        assert len(data)==record['bytes'] and sha(data)==record['sha256'] and text==record['actual']
        assert record['passed']==(text==record['expected'])
        rows.append(dict(directory=directory,name=record['name'],text=text,expected=record['expected'],passed=record['passed'],sha256=sha(data)))
    if directory in ('browser4','browser-extras'):
        assert report['passed'] and report['errors']==[]
        assert report['harnessSha256']==sha((ret/directory/'executed-browser.mjs').read_bytes())
        previous=report['reusedSuccessful'];assert previous['sha256']==sha((ret/'browser3/report.json').read_bytes())
        assert len(previous['records'])==21 and all(r['passed'] for r in previous['records']) and not previous['previousOverallPassed']
final=json.loads((ret/'browser4/report.json').read_bytes());assert len(set(final['browserPids']))==2
assert (ret/'browser4/history-deleted.pptx').read_bytes()==(ret/'browser4/history-redo.pptx').read_bytes()
assert (ret/'browser3/preflight.pptx').read_bytes()==(ret/'browser4/history-undo.pptx').read_bytes()
text,shape=title(ret/'browser-extras/formatted-after.pptx');assert text=='Een mooi '
runs=shape.findall('.//a:r',ns)
assert [''.join(r.itertext()) for r in runs]==['Een ','mooi ']
assert runs[0].find('a:rPr',ns).get('b')=='1' and runs[1].find('a:rPr',ns).get('i')=='1'
original,_=title(ret/'original-391009cb/pptx-baseline.pptx');assert original=='Een mooi woor'
assert not json.loads((ret/'browser3/report.json').read_bytes())['passed']
inventory=[]
for file in sorted(ret.rglob('*')):
    if file.is_file():inventory.append(dict(path=file.relative_to(root).as_posix(),bytes=file.stat().st_size,sha256=sha(file.read_bytes())))
result={'passed':True,'offlineOnly':True,'rawXmlCheckpoints':len(rows),'checkpoints':rows,'originalCharacterDeleteFailurePreserved':original,'formatting':{'boldPrefix':True,'italicSuffix':True},'distinctBrowserPids':final['browserPids'],'fullNativeAppExitProven':False,'files':inventory}
(root/'independent-xml-audit.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
print(json.dumps({'passed':True,'checkpoints':len(rows),'retainedFiles':len(inventory),'auditSha256':sha((root/'independent-xml-audit.json').read_bytes())}))
