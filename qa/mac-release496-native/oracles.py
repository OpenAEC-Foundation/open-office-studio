"""Independent file XML checks, not editor/model readback."""
from pathlib import Path
import io,zipfile,xml.etree.ElementTree as ET
from contract import require,sha

W='{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
A='{http://schemas.openxmlformats.org/drawingml/2006/main}'
P='{http://schemas.openxmlformats.org/presentationml/2006/main}'

def read(raw,kind):
    require(0<len(raw)<=2*1024*1024,'Bounded own synthetic output required')
    require(kind in ('writer','presentation'),'Unsupported oracle')
    member='word/document.xml' if kind=='writer' else 'ppt/slides/slide1.xml'
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        names=z.namelist();require(len(names)==len(set(names)) and names.count(member)==1,'Duplicate/ambiguous OOXML parts')
        info=z.getinfo(member);require(info.file_size<=2*1024*1024,'XML output exceeds own case scope')
        xml=z.read(member);root=ET.fromstring(xml)
    if kind=='writer':text=''.join(n.text or '' for n in root.iter(W+'t'));others=[]
    else:
        shapes=root.findall('.//'+P+'sp');require(len(shapes)==2,'PPTX fixture shape count changed')
        text=''.join(n.text or '' for n in shapes[0].iter(A+'t'))
        others=[''.join(n.text or '' for n in shape.iter(A+'t')) for shape in shapes[1:]]
    return {'text':text,'otherTexts':others,'fileSha256':sha(raw),'xmlSha256':sha(xml),'bytes':len(raw)}

def exact(raw,kind,expected):
    record=read(raw,kind)
    require(record['text']==expected,'Saved XML text differs from exact expected state')
    require(kind=='writer' or record['otherTexts']==['Voeg een ondertitel toe'],'PPTX subtitle changed')
    return record

def writer_endpoint(raw):
    """Independent on-disk fixture shape, not an editor selection acknowledgment."""
    record=exact(raw,'writer','Een mooi woord')
    with zipfile.ZipFile(io.BytesIO(raw)) as z:body=ET.fromstring(z.read('word/document.xml')).find(W+'body')
    require(body is not None and len(body.findall(W+'p'))==len(list(body.iter(W+'p')))==1 and not list(body.iter(W+'tbl')),'Document-end requires exact one-paragraph/no-table fixture')
    require(all(child.tag in (W+'p',W+'sectPr') for child in body),'Document-end fixture has additional body content')
    require(not any(list(body.iter(W+n)) for n in ['tab','br','cr']),'Document-end fixture has additional text controls')
    return {'sourceFixtureSha256':'0ade183fe9fae3e871b0590996afba8338f02e7fa59d2cf1699a0857d688c6dd',
            'fileSha256':record['fileSha256'],'xmlSha256':record['xmlSha256'],'paragraphs':1,'tables':0,'characters':14,'text':'Een mooi woord'}
