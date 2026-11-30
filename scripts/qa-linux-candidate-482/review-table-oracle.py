"""Mutate the actual QA fixture in disposable files; no native product execution."""
from pathlib import Path
import tempfile,zipfile
from xml.etree import ElementTree as E
from importlib.util import spec_from_file_location,module_from_spec
spec=spec_from_file_location('oracle',Path(__file__).with_name('table-oracle.py'));o=module_from_spec(spec);spec.loader.exec_module(o)
fixture=Path(__file__).with_name('fixtures')/'table398-original.docx'
with zipfile.ZipFile(fixture)as z:parts={n:z.read(n)for n in z.namelist()}
with tempfile.TemporaryDirectory()as d:
 def changed(name,mutate):
  root=E.fromstring(parts['word/document.xml']);mutate(root);out=Path(d)/(name+'.docx')
  with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED)as z:
   for n,b in parts.items():z.writestr(n,E.tostring(root,encoding='utf-8')if n=='word/document.xml'else b)
  return out
 def target(root):return root.find('.//'+o.W+'tc').find('.//'+o.W+'t')
 marker=changed('marker',lambda r:setattr(target(r),'text','Een mooi woordQ'));assert o.check(fixture,marker,'marker')['qualified'];assert o.check(fixture,fixture,'restored')['qualified']
 def outside(r):
  p=r.find(o.W+'body').find(o.W+'p');run=E.SubElement(p,o.W+'r');E.SubElement(run,o.W+'t').text='Q'
 def extra_cell(r):
  row=r.find('.//'+o.W+'tr');cell=E.SubElement(row,o.W+'tc');E.SubElement(cell,o.W+'p')
 def also_outside(r):
  target(r).text='Een mooi woordQ';outside(r)
 mutations={'wrongOffset':lambda r:setattr(target(r),'text','QEen mooi woord'),'missingQ':lambda r:None,'extraQ':lambda r:setattr(target(r),'text','Een mooi woordQQ'),'outsideQ':outside,'extraCell':extra_cell,'correctQWithOutsideChange':also_outside}
 for name,mutate in mutations.items():
  try:o.check(fixture,changed(name,mutate),'marker')
  except AssertionError:pass
  else:raise AssertionError(name+' accepted')
 try:o.check(fixture,marker,'restored')
 except AssertionError:pass
 else:raise AssertionError('Undo without restoration accepted')
print('PASS independent table XML oracle: marker/restored positives and7 position/structure/restoration negatives; no native execution')
