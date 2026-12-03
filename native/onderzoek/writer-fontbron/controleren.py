from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as E
from PIL import Image,ImageChops
import json,hashlib,base64,sys
r=Path.cwd();p=Path(sys.argv[1]).resolve()if len(sys.argv)>1 else Path(__file__).resolve().parent;b=p.parent
read=lambda f:json.loads(f.read_text());sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
fixture=r/'docs/tests/writer-rust-plakbatch/bron-128-tabellen.docx';m=read(b/'native-workerbinding/bronbundel.json');exe=b/'native-workerbinding/open-office-studio-workerbinding'
ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'};ref=Image.open(b/'invoerprofiel-u/native-4-U/selectie-gereed.png').convert('RGB');crop=(300,184,1430,979)
def raw(q):
 data=base64.b64decode(q['base64'],validate=True);assert len(data)==q['bytes']and hashlib.sha256(data).hexdigest()==q['sha256'];return data
def slim(x):
 if isinstance(x,dict):return{k:slim(v)for k,v in x.items()if k!='base64'}
 if isinstance(x,list):return[slim(v)for v in x]
 return x
out=[]
with ZipFile(fixture)as orig:
 xml=E.fromstring(orig.read('word/document.xml'));txt=lambda el:''.join(t.text or ''for t in el.findall('.//w:t',ns));tables=lambda el:[E.tostring(t)for t in el.findall('.//w:tbl',ns)]
 for name in ['compact-een','compact-twee']:
  d=p/name;a=read(d/'rapport.json');assert a['geslaagd']and not any(a['fouten'].values())
  assert a['programma_sha256']==a['startprogramma_sha256']==sha(exe)and a['script_sha256']==sha(p/'proef.py')and a['probe_sha256']==sha(p/'probe-actueel.js')and all(a['wachtrij_herstel'].values())
  for role in ['main','editors','kern','worker']:assert a[role+'_runtime']['sha256']==m[role]['sha256']and a[role+'_runtime']['bytes']==m[role]['bytes']
  assert a['worker_script']['sha256']==m['worker']['sha256']and a['debugger_ijk']==3 and not a['onverwachte_worker_pauzes']and not a['worker_snapshots']['errors']
  for q in a['breakpoints']:
   loc=q['antwoord']['actualLocation'];assert loc['scriptId']==a['worker_script']['meta']['scriptId']and all(loc[k]==v for k,v in q['doel'].items())
  assert all(a['fontbron_herstel'].values())
  hs=a['host_snapshots'];ws=a['worker_snapshots']['shots'];assert len(hs)==len(ws)==2
  cases=[]
  for h,w in zip(hs,ws):
   assert h['id']==w['id']and h['forwarded']and h['pendingSame']and h['reply']['ok']and h['reply']['requirementsJson']==w['requirementsJson']
   assert h['layoutInput']==w['layoutInput']and w['cacheHit']is False and w['ownerSame']and w['nativeMethodRestored']and len(w['nativeCalls'])==1
   source=raw(h['host']['state']);assert source==raw(w['before']['state'])
   vector=raw(h['host']['vector']);assert vector==raw(w['before']['vector'])
   for q in [h['beforeSend'],w['after'],w['nativeCalls'][0]]:
    assert q['state']['bytes']==len(source)and q['state']['sha256']==hashlib.sha256(source).hexdigest()
    assert q['vector']['bytes']==len(vector)and q['vector']['sha256']==hashlib.sha256(vector).hexdigest();raw(q['vector'])
   assert h['host']['version']==h['beforeSend']['version']and h['host']['selection']==h['beforeSend']['selection']
   assert w['before']['version']==w['nativeCalls'][0]['version']==w['after']['version']
   cases.append({'id':h['id'],'host':slim(h['host']),'worker_voor':slim(w['before']),'native_aanroep':slim(w['nativeCalls'][0]),'worker_na':slim(w['after']),'host_worker_bron_bytegelijk':True,'raw_input_gelijk_aan_aanvraag':w['nativeCalls'][0]['layoutInput']==h['layoutInput'],'host_worker_versielabel_gelijk':h['host']['version']==w['before']['version'],'originele_pending':h['pendingSame'],'native_methode_hersteld':w['nativeMethodRestored']})
  assert hs[0]['layoutInput']==hs[1]['layoutInput']and raw(hs[0]['host']['vector'])==raw(hs[1]['host']['vector'])and raw(hs[0]['host']['state'])!=raw(hs[1]['host']['state'])
  assert sha(d/'Ontwerpnotitie.docx')==sha(fixture)and len(a['invoer'])==1110 and a['undo_groepen']>0
  sel=a['selectie']['waarde'];assert sel['anchor']['paraId']==sel['head']['paraId']and abs(sel['anchor']['offset']-sel['head']['offset'])==8
  with ZipFile(d/'bewaard.docx')as z:
   doc=E.fromstring(z.read('word/document.xml'));assert txt(doc)==txt(xml)+a['invoer']and tables(doc)==tables(xml)and len(tables(doc))==128;assert all(orig.read(t)==z.read(t)for t in ['word/styles.xml','word/settings.xml'])
  assert len(a['zichtbare_grepen'])==27
  im=Image.open(d/'selectie-gereed.png').convert('RGB');diff=ImageChops.difference(im,ref).crop(crop);count=sum(any(x)for x in diff.getdata())
  out.append({'ronde':name,'native_bronopname_groen':True,'cases':cases,'gelijke_vector_en_input_andere_volle_bron':True,'debugger_ijk':3,'pauzes':0,'grenzen_hersteld':a['fontbron_herstel'],'bron_document_UndoRedo_selectie_groen':True,'zichtbare_grepen':27,'pixels_versus_opstartreferentie':count,'pixelbbox':diff.getbbox()})
result={'native_fontbron_groen':True,'volledige_gui_acceptatie':False,'ronden':out,'grens':'Momentopname rond mg en bij de daadwerkelijke layoutFontRequirementsJson-aanroep, cachemiss. Bronkopieën bytegelijk host/worker; native na-opnamen volledig gehasht, duplicaatbytes niet opnieuw geëxporteerd. De delete-query is na fysieke BackSpace expliciet via bestaande client.fontRequirements aangevraagd; geen automatische app-query na iedere delete geclaimd. Geen doorlopende bron-/layout-/frame-/pixelcertificatie of gewijzigde toelating.'}
(p/'controle.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n');print([{k:v for k,v in x.items()if k!='cases'}for x in out])
