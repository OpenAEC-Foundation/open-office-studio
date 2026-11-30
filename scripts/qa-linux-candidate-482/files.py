"""Synthetic UTF-8 fixtures and independent saved XML; no editor/converter API."""
import argparse, hashlib, json, posixpath, re, zipfile, shutil
from pathlib import Path
from xml.etree import ElementTree as E
from xml.sax.saxutils import escape

W='{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
A='{http://schemas.openxmlformats.org/drawingml/2006/main}'
P='{http://schemas.openxmlformats.org/presentationml/2006/main}'
CASES=[
 ('word','Een mooi woord',[],'Een mooi '),
 ('spaces','Een mooi woord  ',[],'Een mooi '),
 ('punctuation','woord!!!',[],'woord'),
 ('dutch','één café',[],'één '),
 ('combining','cafe\u0301',[],''),
 ('emoji','Hoi 👩‍👩‍👧‍👦',[],'Hoi '),
 ('middle','Een mooi woord',['LEFT','LEFT'],'Een mooi rd'),
 ('start','Een mooi woord',['HOME'],'Een mooi woord'),
 ('selection','Een mooi woord',['SHIFT_LEFT','SHIFT_LEFT'],'Een mooi woo'),
]

def sha(b):return hashlib.sha256(b).hexdigest()
def content(path,baseline=None):
 with zipfile.ZipFile(path) as z:
  assert len(z.namelist())==len(set(z.namelist()))<10000
  assert z.testzip() is None
  assert '[Content_Types].xml' in z.namelist() and '_rels/.rels' in z.namelist()
  for name in z.namelist():
   if name.endswith(('.xml','.rels')):E.fromstring(z.read(name))
  if path.suffix=='.docx':
   root=E.fromstring(z.read('word/document.xml'))
   paras=[''.join(t.text or '' for t in p.iter(W+'t')) for p in root.find(W+'body').iter(W+'p')]
   return dict(kind='writer',text=''.join(paras),paragraphs=paras,structuralZipXmlValidated=True)
  root=E.fromstring(z.read('ppt/slides/slide1.xml'))
  shapes=list(root.iter(P+'sp'))
  title=[s for s in shapes if s.find('.//'+P+'cNvPr') is not None and s.find('.//'+P+'cNvPr').get('id')=='2' and s.find('.//'+P+'cNvPr').get('name')=='Title 1']
  assert len(title)==1,'Exact source title id2/nameTitle1 must exist once'
  shape=title[0]
  identity=lambda e:dict(kind=e.tag.split('}')[-1],id=e.get('id'),name=e.get('name'))
  paragraph_text=lambda e:[''.join(t.text or '' for t in p.iter(A+'t')) for p in e.iter(A+'p')]
  drawing_ids=[identity(e) for e in root.iter(P+'cNvPr')]
  drawing_tags={P+n for n in ('sp','pic','graphicFrame','grpSp','cxnSp','contentPart')}
  def order(container):
   result=[]
   for e in container:
    if e.tag in (P+'nvGrpSpPr',P+'grpSpPr'):continue
    result.append(dict(kind=e.tag.split('}')[-1],identity=identity(e.find('.//'+P+'cNvPr')) if e.find('.//'+P+'cNvPr') is not None else None))
    if e.tag==P+'grpSp':result.extend(order(e))
   return result
  drawing_order=order(root.find('.//'+P+'spTree'))
  controls=[dict(identity=identity(e.find('.//'+P+'cNvPr')) if e.find('.//'+P+'cNvPr') is not None else None,kind=e.tag.split('}')[-1],paragraphs=paragraph_text(e)) for e in root.iter() if e.tag in drawing_tags and e is not shape]
  paragraphs=paragraph_text(shape);assert len(paragraphs)==1,'Source-bound title paragraph count'
  if baseline is not None:
   original=content(baseline)
   assert drawing_ids==original['drawingIdentities'],'Drawing identities/count/order changed'
   assert drawing_order==original['drawingOrder'],'Drawing kinds/count/order changed'
   assert controls==original['otherDrawingParagraphs'],'Non-target drawing text/paragraphs changed'
  xfrm=shape.find('./'+P+'spPr/'+A+'xfrm')
  if xfrm is None:
   rels=E.fromstring(z.read('ppt/slides/_rels/slide1.xml.rels'))
   target=next(r.get('Target') for r in rels if r.get('Type').endswith('/slideLayout'))
   layout=E.fromstring(z.read(posixpath.normpath('ppt/slides/'+target)))
   ph=shape.find('.//'+P+'ph');assert ph is not None
   matching=[s for s in layout.iter(P+'sp') if s.find('.//'+P+'ph') is not None and s.find('.//'+P+'ph').get('type')==ph.get('type')]
   assert len(matching)==1;xfrm=matching[0].find('./'+P+'spPr/'+A+'xfrm')
  assert xfrm is not None
  off=xfrm.find(A+'off');ext=xfrm.find(A+'ext');size=E.fromstring(z.read('ppt/presentation.xml')).find(P+'sldSz')
  point=dict(x=(int(off.get('x'))+.4*int(ext.get('cx')))/int(size.get('cx')),y=(int(off.get('y'))+.5*int(ext.get('cy')))/int(size.get('cy')))
  return dict(kind='presentation',text=''.join(paragraphs),shapeId='2',shapeName='Title 1',titleParagraphs=paragraphs,drawingIdentities=drawing_ids,drawingOrder=drawing_order,otherDrawingParagraphs=controls,titleHitpoint=point,structuralZipXmlValidated=True)

def make(kind,text,target,table=False):
 base=Path('docs/tests/ctrl-backspace-20261130')
 source=base/('ctrl-backspace-baseline.docx' if kind=='writer' else 'pptx-baseline.pptx')
 with zipfile.ZipFile(source) as z:parts={n:z.read(n) for n in z.namelist()}
 if kind=='writer':
  xml=parts['word/document.xml'].decode()
  paragraph='<w:p><w:r><w:t xml:space="preserve">'+escape(text)+'</w:t></w:r></w:p>'
  if table:paragraph='<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="8000"/></w:tblGrid><w:tr><w:tc><w:tcPr/>'+paragraph+'</w:tc></w:tr></w:tbl><w:p/>'
  updated,n=re.subn(r'(<w:body>)[\s\S]*?(<w:sectPr)',lambda m:m[1]+paragraph+m[2],xml,count=1)
  assert n==1;parts['word/document.xml']=updated.encode()
 else:
  xml=parts['ppt/slides/slide1.xml'].decode()
  match=re.search(r'<p:sp(?:\s[^>]*)?>[\s\S]*?</p:sp>',xml);assert match
  shape=match[0]
  shape,n=re.subn(r'(<p:txBody>)([\s\S]*?<a:lstStyle\s*/>)[\s\S]*?(</p:txBody>)',lambda m:m[1]+m[2]+'<a:p><a:r><a:t>'+escape(text)+'</a:t></a:r></a:p>'+m[3],shape,count=1)
  assert n==1,'Known first title shape text body required'
  parts['ppt/slides/slide1.xml']=(xml[:match.start()]+shape+xml[match.end():]).encode()
 with zipfile.ZipFile(target,'w',zipfile.ZIP_DEFLATED) as z:
  for name,data in parts.items():z.writestr(name,data)
 assert content(target)['text']==text

def prepare(out):
 out.mkdir(parents=True,exist_ok=False);matrix=[]
 for kind,ext in [('writer','docx'),('presentation','pptx')]:
  for name,text,keys,expected in CASES:
   path=out/f'{kind}-{name}.{ext}';make(kind,text,path)
   matrix.append(dict(kind=kind,name=name,input=str(path.resolve()),text=text,keys=keys,expected=expected,sha256=sha(path.read_bytes())))
  for name in ('preflight','history','repeat','rapid','ordinary'):
   text='een twee drie' if name=='repeat' else 'Een mooi woord'
   path=out/f'{kind}-{name}.{ext}';make(kind,text,path)
   matrix.append(dict(kind=kind,name=name,input=str(path.resolve()),text=text,sha256=sha(path.read_bytes())))
 # Use the unchanged original table input, never a saved mismatch output.
 original=Path(__file__).with_name('fixtures')/'table398-original.docx'
 assert sha(original.read_bytes())=='c32de032ca5ba726e9092a6d5fe52342fea9af6136cbbab20c5c023c1fdaf690'
 path=out/'writer-table.docx';shutil.copyfile(original,path);assert content(path)['text']=='Een mooi woord'
 matrix.append(dict(kind='writer',name='table',input=str(path.resolve()),text='Een mooi woord',keys=[],expected='Een mooi ',sha256=sha(path.read_bytes())))
 (out/'matrix.json').write_text(json.dumps(matrix,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
 return matrix

if __name__=='__main__':
 p=argparse.ArgumentParser();sub=p.add_subparsers(dest='cmd',required=True)
 a=sub.add_parser('prepare');a.add_argument('out',type=Path)
 a=sub.add_parser('inspect');a.add_argument('file',type=Path);a.add_argument('--expected');a.add_argument('--report',type=Path);a.add_argument('--xml-out',type=Path);a.add_argument('--baseline',type=Path)
 a=p.parse_args()
 if a.cmd=='prepare':print(json.dumps(dict(cases=len(prepare(a.out)))))
 else:
  value=content(a.file,a.baseline);value.update(file=str(a.file),bytes=a.file.stat().st_size,sha256=sha(a.file.read_bytes()))
  if a.xml_out:
   with zipfile.ZipFile(a.file) as z:a.xml_out.write_bytes(z.read('word/document.xml' if a.file.suffix=='.docx' else 'ppt/slides/slide1.xml'))
  if a.expected is not None:value['expected']=a.expected;value['passed']=value['text']==a.expected
  if a.report:a.report.write_text(json.dumps(value,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
  print(json.dumps(value,ensure_ascii=False))
  if a.expected is not None:assert value['passed'],value
