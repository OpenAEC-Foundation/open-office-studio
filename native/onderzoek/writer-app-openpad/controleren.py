from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as E
from PIL import Image,ImageChops
import json,hashlib,sys
r=Path.cwd();p=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path(__file__).resolve().parent
read=lambda f:json.loads(f.read_text())
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
fixture=r/'docs/tests/writer-rust-plakbatch/bron-128-tabellen.docx'
ref=Image.open(p.parent/'invoerprofiel-u/native-4-U/selectie-gereed.png').convert('RGB')
crop=(300,184,1430,979);out=[]
with ZipFile(fixture) as orig:
 xml=E.fromstring(orig.read('word/document.xml'))
 txt=lambda el:''.join(t.text or ''for t in el.findall('.//w:t',ns))
 tables=lambda el:[E.tostring(t)for t in el.findall('.//w:tbl',ns)]
 for name in ['gereed-een','gereed-controle','gereed-twee']:
  d=p/name;a=read(d/'rapport.json');hook=name!='gereed-controle'
  base=p.parent/('native-workerbinding'if hook else'layout-toelating')
  m=read(base/'bronbundel.json');exe=base/('open-office-studio-workerbinding'if hook else'open-office-studio-layouttoelating')
  assert a['geslaagd']and not any(a['fouten'].values())
  assert a['programma_sha256']==a['startprogramma_sha256']==sha(exe)
  assert a['script_sha256']==sha(p/'proef.py')and a['probe_sha256']==sha(p/'probe-actueel.js')and all(a['wachtrij_herstel'].values())
  for role in ['main','editors','kern','worker']:assert a[role+'_runtime']['sha256']==m[role]['sha256']and a[role+'_runtime']['bytes']==m[role]['bytes']
  assert sha(d/'Ontwerpnotitie.docx')==sha(d/'Laadcontrole.docx')==sha(fixture)
  assert len(a['invoer'])==1110 and a['undo_groepen']>0 and a['oude_bron_einde_exact']
  assert a['oude_invoer_gereed']['markerExact'] and len(a['zichtbare_grepen'])==27
  assert a['zelfde_bestand']['tabbladen']==1 and a['nieuw_bestand']['tabbladen']==2
  assert all(a['zelfde_bestand'][k] for k in ['zelfdeSessie','bronExact','versieExact','selectieExact'])
  assert all(a['nieuw_bestand'][k] for k in ['andereApi','andereSessie','oudeBronExact','oudeVersieExact','oudeSelectieExact'])
  sel=a['selectie']['waarde'];assert sel['anchor']['paraId']==sel['head']['paraId']and abs(sel['anchor']['offset']-sel['head']['offset'])==8
  with ZipFile(d/'bewaard.docx') as z:
   x=E.fromstring(z.read('word/document.xml'));assert txt(x)==txt(xml)+a['invoer'] and tables(x)==tables(xml)and len(tables(x))==128
   assert all(orig.read(t)==z.read(t)for t in ['word/styles.xml','word/settings.xml'])
  im=Image.open(d/'selectie-gereed.png').convert('RGB');diff=ImageChops.difference(im,ref).crop(crop)
  count=sum(any(x)for x in diff.getdata());pix=[]
  if count<=16:
   for y in range(diff.height):
    for x in range(diff.width):
     if any(diff.getpixel((x,y))):pix.append({'xy':[x+crop[0],y+crop[1]],'referentie':ref.getpixel((x+crop[0],y+crop[1])),'nieuw':im.getpixel((x+crop[0],y+crop[1]))})
  late=None
  if hook:
   assert a['vastgehouden']['pendingAanwezig'];z=a['late_aflevering'];assert all(v for k,v in z.items()if k!='release') and z['release']['genuineReceivedEvent']
   assert z['release']['before'] is None and z['release']['proof']['ended'] is None
   assert z['release']['proof']['allowed'] is False and z['release']['proof']['reason']=='canvas-replaced' and z['release']['proof']['certified'] is False
   assert a['owner_ijk']['client']!=a['nieuw_bestand']['owner']['client']
   late={'oud':a['owner_ijk'],'nieuw':a['nieuw_bestand']['owner'],'aflevering':z}
  out.append({'ronde':name,'bron_document_UndoRedo_selectie_groen':True,'zelfde_bestand':a['zelfde_bestand'],'nieuw_bestand':a['nieuw_bestand'],'oude_bron_einde_exact':True,'zichtbare_grepen':a['zichtbare_grepen'],'alle_grepen':len(a['werkelijke_grepen']),'pixels_versus_opstartreferentie':count,'pixel_details':pix,'pixelbbox':diff.getbbox(),'late_antwoord':late})
control=out[1]
for x in [out[0],out[2]]:
 x['zichtbare_grepen_exact_aan_controle']=x['zichtbare_grepen']==control['zichtbare_grepen']
 assert x['zichtbare_grepen_exact_aan_controle']
res={'bron_en_openroute_groen':True,'volledige_gui_acceptatie':False,'documentuitsneden_alle_RGB_exact':all(x['pixels_versus_opstartreferentie']==0 for x in out),'ronden':out,'grens':'Echte native tweede-start-route in eigen D-Bus/Xvfb/profiel. Geen fysieke bestandskiezer of algemene layout-/framecertificatie. Oude gewijzigde tab wordt behouden; dit is geen SDK-load in dezelfde editor.'}
(p/'controle.json').write_text(json.dumps(res,indent=2,ensure_ascii=False)+'\n')
print([{k:v for k,v in x.items()if k not in ['zichtbare_grepen','late_antwoord','pixel_details','nieuw_bestand']}for x in out])
