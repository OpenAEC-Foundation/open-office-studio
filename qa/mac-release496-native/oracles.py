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
