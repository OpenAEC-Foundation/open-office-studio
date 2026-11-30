"""Offline actual ZIP/XML mutants; no renderer or native app."""
import copy,json,subprocess,sys,tempfile,zipfile
from pathlib import Path
from xml.etree import ElementTree as E
from files import content,P,A

source=Path(sys.argv[1]);original=content(source)
with zipfile.ZipFile(source) as z:parts={n:z.read(n) for n in z.namelist()}
def mutate(path,fn):
 root=E.fromstring(parts['ppt/slides/slide1.xml']);tree=root.find('.//'+P+'spTree');shapes=tree.findall(P+'sp');fn(tree,shapes)
 with zipfile.ZipFile(path,'w',zipfile.ZIP_DEFLATED) as z:
  for n,b in parts.items():z.writestr(n,E.tostring(root,encoding='utf-8') if n=='ppt/slides/slide1.xml' else b)

def extra(tree,shapes):
 added=copy.deepcopy(shapes[1]);added.find('.//'+P+'cNvPr').set('id','99');tree.append(added)
def subtitle(_tree,shapes):shapes[1].find('.//'+A+'t').text='CHANGED CONTROL'
def identity(_tree,shapes):shapes[0].find('.//'+P+'cNvPr').set('name','Wrong title identity')
def paragraph(_tree,shapes):E.SubElement(shapes[0].find(P+'txBody'),A+'p')
def reorder(tree,shapes):tree.remove(shapes[0]);tree.append(shapes[0])
def extra_run(_tree,shapes):
 run=E.SubElement(shapes[0].find('.//'+A+'p'),A+'r');E.SubElement(run,A+'t').text='EXTRA'

with tempfile.TemporaryDirectory() as t:
 for name,fn in [('extra-object',extra),('deleted-subtitle',lambda tree,shapes:tree.remove(shapes[1])),('changed-subtitle',subtitle),('wrong-title-id-name',identity),('extra-title-paragraph',paragraph),('reordered-object',reorder)]:
  p=Path(t)/(name+'.pptx');mutate(p,fn)
  try:content(p,source)
  except AssertionError:continue
  raise AssertionError('Control mutation accepted: '+name)
 p=Path(t)/'expected-first-title-plus-extra-run.pptx';mutate(p,extra_run)
 assert content(p,source)['text']==original['text']+'EXTRA'
 result=subprocess.run([sys.executable,'-B',str(Path(__file__).with_name('files.py')),'inspect',str(p),'--baseline',str(source),'--expected',original['text']],capture_output=True)
 assert result.returncode!=0,'Expected title plus unexamined extra run must reject'
print(json.dumps(dict(status='PASS offline presentation structural controls',extraDeletedChangedObjectOrderTitleIdentityParagraphAndExtraRunRejected=True,nativeExecuted=False)))
