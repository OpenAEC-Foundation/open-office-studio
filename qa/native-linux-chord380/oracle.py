"""Independent XLSX preservation/cell oracle; no Office SDK/model calls."""
import argparse,hashlib,json,zipfile
from pathlib import Path
from xml.etree import ElementTree as E
S='{http://schemas.openxmlformats.org/spreadsheetml/2006/main}';A='{http://schemas.openxmlformats.org/drawingml/2006/main}';D='{http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing}';R='{http://schemas.openxmlformats.org/officeDocument/2006/relationships}'
SOURCE_SHA='7b3410fa3b5cb0897bf6a4caf61390e65199aa5e9f5c1f95f3025c49932c1196'
def sha(b):return hashlib.sha256(b).hexdigest()
def parts(path):
 with zipfile.ZipFile(path)as z:
  names=z.namelist();assert len(names)==len(set(names))<10000 and z.testzip()is None
  assert sum(e.file_size for e in z.infolist())<50*1024**2
  p={n:z.read(n)for n in names}
  for n,b in p.items():
   if n.endswith(('.xml','.rels')):E.fromstring(b)
  assert '[Content_Types].xml'in p and '_rels/.rels'in p;return p
def object_parts(p):return {n:sha(b)for n,b in p.items()if n.startswith(('xl/drawings/','xl/ctrlProps/','xl/media/','xl/comments'))or n.startswith('xl/worksheets/_rels/')}
def object_links(p):
 def signature(e):return [e.tag,sorted(e.attrib.items()),(e.text or '').strip(),[signature(c)for c in e]]
 names={'drawing','legacyDrawing','legacyDrawingHF','drawingHF','controls','oleObjects'}
 return [[signature(e)for e in E.fromstring(p[f'xl/worksheets/sheet{i}.xml'])if e.tag.split('}')[-1]in names]for i in range(1,4)]
def cells(p):
 strings=[''.join(t.text or ''for t in item.iter(S+'t'))for item in E.fromstring(p['xl/sharedStrings.xml'])]if'xl/sharedStrings.xml'in p else[]
 wb=E.fromstring(p['xl/workbook.xml']);sheets=wb.find(S+'sheets');assert [s.get('name')for s in sheets]==['Sheet1','Sheet2','Sheet3']
 rel={r.get('Id'):r.get('Target').lstrip('/')for r in E.fromstring(p['xl/_rels/workbook.xml.rels'])};result=[]
 for i,sheet in enumerate(sheets,1):
  assert rel[sheet.get(R+'id')]in(f'worksheets/sheet{i}.xml',f'xl/worksheets/sheet{i}.xml');rows={}
  for c in E.fromstring(p[f'xl/worksheets/sheet{i}.xml']).iter(S+'c'):
   value=c.findtext(S+'v');formula=c.findtext(S+'f');kind=c.get('t','n')
   if kind=='s':value=strings[int(value)]if value is not None else None
   elif kind=='inlineStr':value=''.join(t.text or ''for t in c.iter(S+'t'))
   if value not in(None,'')or formula is not None:rows[c.get('r')]={'value':value,'formula':formula,'kind':kind,'style':c.get('s','0')}
  result.append(rows)
 return result
def check(source,output,stage):
 assert sha(source.read_bytes())==SOURCE_SHA;original=parts(source);p=parts(output);baseline=cells(original);actual=cells(p)
 assert object_parts(p)==object_parts(original),'Every original drawing/control/comment/media/worksheet relationship part unchanged, no extra replacement object'
 assert object_links(p)==object_links(original),'Original worksheet drawing/control references remain connected'
 assert sha(p['xl/styles.xml'])==sha(original['xl/styles.xml']),'Whole original styles.xml unchanged'
 assert actual[1:]==baseline[1:],'Other source sheets unchanged'
 assert {k:v for k,v in actual[0].items()if k not in('H1','I1')}==baseline[0],'All original nonempty source value/type/formula/styleID cells unchanged'
 assert baseline[0]['C13']['value']=='Note attached'and set(baseline[0])=={'C13'}
 geom=E.fromstring(p['xl/drawings/drawing1.xml']);chords=[e for e in geom.iter(A+'prstGeom')if e.get('prst')=='chord'];assert len(chords)==1
 assert {g.get('name'):g.get('fmla')for g in chords[0].find(A+'avLst')}=={'adj1':'val 7798761','adj2':'val 347606'}
 h=actual[0].get('H1',{});i=actual[0].get('I1',{})
 if stage=='source':assert not h and not i
 elif stage=='preflight':assert h.get('value')=='QA380_PREFLIGHT'and h.get('formula')is None and not i
 elif stage=='undo':assert not h and i.get('formula')=='40+2'and float(i['value'])==42
 elif stage in('edited','reopened'):assert h.get('value')=='QA_CHORD_380'and h.get('formula')is None and i.get('formula')=='40+2'and float(i['value'])==42
 else:raise AssertionError('Unknown independently qualified stage')
 return {'stage':stage,'sha256':sha(output.read_bytes()),'structuralZipXmlValidated':True,'objectsUnchanged':True,'objectLinksUnchanged':True,'stylesUnchanged':True,'allOriginalCellsUnchanged':True,'sheets':actual,'objectParts':object_parts(p),'sourceSha256':SOURCE_SHA,'limits':'Converted XLSX/source chord and scoped edits only; no converter/full-layout/control/GIF/print claim'}
if __name__=='__main__':
 a=argparse.ArgumentParser();a.add_argument('source',type=Path);a.add_argument('output',type=Path);a.add_argument('stage',choices=['source','preflight','undo','edited','reopened']);n=a.parse_args();print(json.dumps(check(n.source,n.output,n.stage),ensure_ascii=False))
