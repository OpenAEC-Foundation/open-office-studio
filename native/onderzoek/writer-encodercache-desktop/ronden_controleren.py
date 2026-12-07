"""Verifieer rijke bron, beelden en gemeten grenzen van het private ABBA-duo."""
from pathlib import Path
from collections import defaultdict
from zipfile import ZipFile
from xml.etree import ElementTree as E
import json,sys
from controleren import controleer
from voorbereiden import REPO,sha
def controle(uit,poging):
 from PIL import Image,ImageChops
 uit=Path(uit).resolve();poging=Path(poging).resolve();controleer(uit)
 rr=json.loads((poging/'ronden.json').read_text());assert rr['geslaagd']and [x['variant']for x in rr['ronden']]==['basis','kandidaat','kandidaat','basis']
 bronnen=json.loads((poging/'proefbronnen.json').read_text())
 for n,h in bronnen.items():assert sha(REPO/n)==h,n
 meta=json.loads((REPO/'.local/integratiecontrole/native-workerbinding/bronbundel.json').read_text())
 fixture=REPO/'docs/tests/writer-rust-plakbatch/bron-128-tabellen.docx';ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
 with ZipFile(fixture)as z:
  xml=E.fromstring(z.read('word/document.xml'));styles=z.read('word/styles.xml');settings=z.read('word/settings.xml')
 tekst=lambda x:''.join(t.text or ''for t in x.findall('.//w:t',ns))
 tabellen=lambda x:[E.tostring(t)for t in x.findall('.//w:tbl',ns)]
 assert len(tabellen(xml))==128
 ref=None;metingen=[];beelden=[]
 for row in rr['ronden']:
  d=Path(row['uitvoer']);r=json.loads((d/'rapport.json').read_text());assert row['code']==0 and r['geslaagd']and not any(r['fouten'].values())
  assert r['programma_sha256']==r['startprogramma_sha256']==row['programma_sha256']
  assert r['script_sha256']==sha(poging/'proef.py')and r['probe_sha256']==sha(poging/'probe-actueel.js')and not r['profiel_aan']
  for rol in ['main','editors','kern','worker']:
   assert r[rol+'_runtime']['sha256']==meta[rol]['sha256']and r[rol+'_runtime']['bytes']==meta[rol]['bytes']
  assert all(r['wachtrij_herstel'].values())and r['wachtrij_ijk']['geen_periodieke_documentlezing']and r['wachtrij_ijk']['geen_workerberichtwijziging']
  assert sha(d/'Ontwerpnotitie.docx')==sha(fixture)and len(r['invoer'])==1110 and r['undo_groepen']>0 and len(r['werkelijke_grepen'])==27
  with ZipFile(d/'bewaard.docx')as z:
   saved=E.fromstring(z.read('word/document.xml'));assert tekst(saved)==tekst(xml)+r['invoer']and tabellen(saved)==tabellen(xml)
   assert z.read('word/styles.xml')==styles and z.read('word/settings.xml')==settings
  sel=r['selectie']['waarde'];assert sel['anchor']['paraId']==sel['head']['paraId']and abs(sel['anchor']['offset']-sel['head']['offset'])==8
  q=r['rust_invoermeting'];assert q['overgeslagen']==0 and q['monsters']and all(x['uitkomst']=='rust'and x['pogingen']==1 for x in q['monsters'])
  stappen=defaultdict(float)
  for x in q['monsters']:
   for k,v in x['stappen'].items():stappen[k]+=v
  metingen.append({'volgorde':row['volgorde'],'variant':row['variant'],'native_monsters':len(q['monsters']),'rust_binnen_ms_som':sum(x['rustBinnenMs']for x in q['monsters']),'adapter_ms_som':sum(x['duurMs']for x in q['monsters']),'stappen_ms_som':dict(stappen),'invoer':r['meting'],'selectie':r['selectie'],'undo_groepen':r['undo_groepen']})
  im=Image.open(d/'selectie-gereed.png').convert('RGB')
  if ref is None:ref=im.copy()
  assert im.size==ref.size
  crop=(300,184,1430,979);verschil=ImageChops.difference(im,ref).crop(crop);box=verschil.getbbox()
  if box:verschil.save(d/'documentverschil.png')
  beelden.append({'volgorde':row['volgorde'],'variant':row['variant'],'beeld':str(d/'selectie-gereed.png'),'documentcrop':crop,'RGB_exact_aan_eerste_basis':box is None,'verschilvak_in_crop':box})
 out={'functionele_controles_groen':True,'ronden':4,'metingen':metingen,'beelden':beelden,'alle_documentcrops_RGB_exact':all(x['RGB_exact_aan_eerste_basis']for x in beelden),'grenzen':'Eén ABBA op eigen Linux/XDG/Xvfb en identiek geïnstrumenteerde frontend. Geen exclusieve CPUtijd, per-toets-paintlatency, volledige GUI-/IME-/duur-/platform- of snelheidsacceptatie. Wandmeting omvat fysieke zending/planning, flush, renderlijstcontrole en twee rAF; Rust-binnentijd zit binnen transport.'}
 (poging/'controle.json').write_text(json.dumps(out,indent=2)+'\n');return out
if __name__=='__main__':print(json.dumps(controle(sys.argv[1],sys.argv[2]),indent=2))
