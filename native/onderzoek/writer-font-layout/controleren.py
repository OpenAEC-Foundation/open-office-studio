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
 for name in ['definitief-een','definitief-twee']:
  d=p/name;a=read(d/'rapport.json');assert a['geslaagd']and not any(a['fouten'].values())and a['proefmarker_verwijderd']
  assert a['programma_sha256']==a['startprogramma_sha256']==sha(exe)and a['script_sha256']==sha(p/'proef.py')and a['probe_sha256']==sha(p/'probe-actueel.js')and all(a['wachtrij_herstel'].values())
  for role in ['main','editors','kern','worker']:assert a[role+'_runtime']['sha256']==m[role]['sha256']and a[role+'_runtime']['bytes']==m[role]['bytes']
  for name2,h in a['model_hashes'].items():assert sha(r/'native/onderzoek/writer-layoutcyclus'/name2)==h
  assert a['worker_script']['sha256']==m['worker']['sha256']and a['debugger_ijk']==3 and not a['onverwachte_worker_pauzes']and not a['worker_snapshots']['errors']
  assert len(a['breakpoints'])==4
  for q in a['breakpoints']:
   loc=q['antwoord']['actualLocation'];assert loc['scriptId']==a['worker_script']['meta']['scriptId']and all(loc[k]==v for k,v in q['doel'].items())
  assert all(a['fontbron_herstel'].values())
  host=a['host_snapshots'];worker=a['worker_snapshots'];assert len(host['shots'])==len(worker['shots'])==1
  hf=host['shots'][0];wf=worker['shots'][0];hl=host['layout'];wl=worker['layout'];assert hl and wl
  assert hf['id']==wf['id']and hl['id']==wl['id']and hl['id']!=hf['id']
  assert hf['forwarded']and hf['pendingSame']and hf['reply']['ok']and hf['reply']['requirementsJson']==wf['requirementsJson']
  assert hl['forwarded']and hl['pendingSame']and hl['reply']['ok']and hl['reply']['hasFrame']and hl['modelStart']
  serial=hf['fontPost']['nummer'];assert hf['fontPost']['status']['fase']=='font-wacht'
  for key,phase in [('fontBefore','font-klaar'),('fontAfterStart','layout-wacht'),('fontAfter','layout-wacht'),('fontAtExport','layout-wacht')]:
   z=hl[key];assert z['nummer']==serial and z['status']['fase']==phase and z['status']['actief']and z['certified']is False
  assert hf['layoutInput']==wf['layoutInput']and wf['cacheHit']is False and wf['ownerSame']and wf['nativeMethodRestored']and len(wf['nativeCalls'])==1
  assert wl['descriptorsExact']and len(wl['calls'])==1
  state=raw(hf['host']['state']);vector=raw(hf['host']['vector'])
  for q in [wf['before'],hl['host'],wl['before']]:assert raw(q['state'])==state and raw(q['vector'])==vector
  allstates=[hf['beforeSend'],wf['after'],wf['nativeCalls'][0],hl['beforeSend'],wl['after'],wl['calls'][0]['before'],wl['calls'][0]['after']]
  for q in allstates:
   assert q['state']['bytes']==len(state)and q['state']['sha256']==hashlib.sha256(state).hexdigest()
   assert q['vector']['bytes']==len(vector)and q['vector']['sha256']==hashlib.sha256(vector).hexdigest();raw(q['vector'])
  assert sha(d/'Ontwerpnotitie.docx')==sha(fixture)and len(a['invoer'])==1110 and a['undo_groepen']>0
  sel=a['selectie']['waarde'];assert sel['anchor']['paraId']==sel['head']['paraId']and abs(sel['anchor']['offset']-sel['head']['offset'])==8
  with ZipFile(d/'bewaard.docx')as z:
   doc=E.fromstring(z.read('word/document.xml'));assert txt(doc)==txt(xml)+a['invoer']and tables(doc)==tables(xml)and len(tables(doc))==128;assert all(orig.read(t)==z.read(t)for t in ['word/styles.xml','word/settings.xml'])
  assert len(a['zichtbare_grepen'])==27
  im=Image.open(d/'selectie-gereed.png').convert('RGB');diff=ImageChops.difference(im,ref).crop(crop);count=sum(any(x)for x in diff.getdata())
  out.append({'ronde':name,'font_naar_layout_bronbinding_groen':True,'font_id':hf['id'],'sync_id':hl['id'],'zelfde_modeltoken_nummer':serial,'host_font':slim(hf),'worker_font':slim(wf),'host_sync':slim(hl),'worker_layout':slim(wl),'model_hashes':a['model_hashes'],'grenzen_hersteld':a['fontbron_herstel'],'bron_document_UndoRedo_selectie_groen':True,'zichtbare_grepen':27,'pixels_versus_opstartreferentie':count,'pixelbbox':diff.getbbox()})
result={'native_font_layout_groen':True,'volledige_gui_acceptatie':False,'ronden':out,'grens':'Zelfde private fonttoken start layout-wacht vóór echte sync; volledige bronkopieën/hash sluiten aan tot daadwerkelijke native layoutmethode. Alleen bronmomentopnamen; loadState-aanroep, reset-/omgeving-/framegeneraties en commit niet gecertificeerd. Zes overige contextgeneraties controledubbels. Layout-/frameverifiers blijven weigeren, certified:false; SDK-beleid ongewijzigd.'}
(p/'controle.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n');print([{k:v for k,v in x.items()if k in ['ronde','font_id','sync_id','zelfde_modeltoken_nummer','font_naar_layout_bronbinding_groen','pixels_versus_opstartreferentie','pixelbbox']}for x in out])
