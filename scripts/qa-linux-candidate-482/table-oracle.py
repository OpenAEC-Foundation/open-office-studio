"""Independent bounded DOCX cell position oracle; main-body text/structure only."""
import argparse,hashlib,json,zipfile
from pathlib import Path
from xml.etree import ElementTree as E
W='{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
FIXTURE_SHA='c32de032ca5ba726e9092a6d5fe52342fea9af6136cbbab20c5c023c1fdaf690'
def snapshot(path):
 with zipfile.ZipFile(path)as z:
  assert len(z.namelist())==len(set(z.namelist()))<10000 and z.testzip()is None
  assert '[Content_Types].xml'in z.namelist()and '_rels/.rels'in z.namelist()
  for name in z.namelist():
   if name.endswith(('.xml','.rels')):E.fromstring(z.read(name))
  body=E.fromstring(z.read('word/document.xml')).find(W+'body');assert body is not None
  tables=list(body.iter(W+'tbl'));assert len(tables)==1,'Exact one source table'
  assert len(body.findall(W+'tbl'))==1,'Table must remain in main body'
  rows=tables[0].findall(W+'tr');assert len(rows)==1
  cells=rows[0].findall(W+'tc');assert len(cells)==1
  paras=cells[0].findall(W+'p');assert len(paras)==1,'Exact first-cell paragraph'
  text=lambda p:''.join(t.text or ''for t in p.iter(W+'t'))
  return {'targetText':text(paras[0]),'outsideParagraphs':[text(p)for p in body.findall(W+'p')],
   'bodyBlocks':[e.tag for e in body],'tableBlocks':[e.tag for e in tables[0]],'rowBlocks':[e.tag for e in rows[0]],'cellBlocks':[e.tag for e in cells[0]],
   'paragraphCount':len(list(body.iter(W+'p'))),'tableCount':len(tables),'rowCount':len(list(body.iter(W+'tr'))),'cellCount':len(list(body.iter(W+'tc')))}
def check(fixture,saved,phase):
 assert phase in ('marker','restored')
 assert hashlib.sha256(fixture.read_bytes()).hexdigest()==FIXTURE_SHA,'Pinned original QA fixture bytes'
 before=snapshot(fixture);after=snapshot(saved);assert before['targetText']=='Een mooi woord'and before['outsideParagraphs']==['']
 expected='Een mooi woordQ'if phase=='marker'else'Een mooi woord'
 assert after['targetText']==expected,'Marker/restoration not at exact first-cell offset14'
 assert {k:v for k,v in before.items()if k!='targetText'}=={k:v for k,v in after.items()if k!='targetText'},'Other main-body/table text or structure changed'
 return dict(qualified=True,phase=phase,table=1,row=1,cell=1,offset=14,actual=after['targetText'],sha256=hashlib.sha256(saved.read_bytes()).hexdigest(),fixtureSha256=FIXTURE_SHA,structuralZipXmlValidated=True,scope='exact main-body cell/offset/text and structure; no full-format/render proof')
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('fixture',type=Path);p.add_argument('saved',type=Path);p.add_argument('--phase',choices=('marker','restored'),required=True);a=p.parse_args();print(json.dumps(check(a.fixture,a.saved,a.phase)))
