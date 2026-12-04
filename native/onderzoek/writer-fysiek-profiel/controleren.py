from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as E
from PIL import Image,ImageChops
from collections import Counter,defaultdict
import json,hashlib,sys
r=Path.cwd();p=Path(sys.argv[1]).resolve();d=p/'fysiek-profiel';b=p.parent
read=lambda f:json.loads(f.read_text());sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
a=read(d/'rapport.json');meta=read(b/'native-workerbinding/bronbundel.json');binary=b/'native-workerbinding/open-office-studio-workerbinding'
assert a['geslaagd']and not any(a['fouten'].values())and a['programma_sha256']==a['startprogramma_sha256']==sha(binary)
assert a['script_sha256']==sha(p/'proef.py')and a['probe_sha256']==sha(p/'probe-actueel.js')and not a['profiel_aan']
for role in ['main','editors','kern','worker']:assert a[role+'_runtime']['sha256']==meta[role]['sha256']and a[role+'_runtime']['bytes']==meta[role]['bytes']
assert all(a['wachtrij_herstel'].values())and a['wachtrij_ijk']['geen_periodieke_documentlezing']and a['wachtrij_ijk']['geen_workerberichtwijziging']
assert {'paragraphSpans','setSelection'}<={m['name']for m in a['wachtrij_ijk']['methods']}
fixture=r/'docs/tests/writer-rust-plakbatch/bron-128-tabellen.docx';ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
with ZipFile(fixture)as orig,ZipFile(d/'bewaard.docx')as z:
 xml=E.fromstring(orig.read('word/document.xml'));saved=E.fromstring(z.read('word/document.xml'))
 text=lambda el:''.join(t.text or ''for t in el.findall('.//w:t',ns));tables=lambda el:[E.tostring(t)for t in el.findall('.//w:tbl',ns)]
 assert text(saved)==text(xml)+a['invoer']and len(a['invoer'])==1110 and tables(saved)==tables(xml)and len(tables(xml))==128
 assert all(orig.read(t)==z.read(t)for t in ['word/styles.xml','word/settings.xml'])
assert sha(d/'Ontwerpnotitie.docx')==sha(fixture)and a['undo_groepen']>0 and len(a['werkelijke_grepen'])==27
sel=a['selectie']['waarde'];assert sel['anchor']['paraId']==sel['head']['paraId']and abs(sel['anchor']['offset']-sel['head']['offset'])==8
crop=(300,184,1430,979);ref=Image.open(b/'invoerprofiel-u/native-4-U/selectie-gereed.png').convert('RGB');im=Image.open(d/'selectie-gereed.png').convert('RGB');assert ImageChops.difference(im,ref).crop(crop).getbbox()is None
phases={}
for name in ['invoer','selectie']:
 q=read(d/('wachtrij-'+name+'.json'));assert q['fase']==name and q['dropped']==0
 calls=[x for x in q['events']if x['method']not in ['worker-request','worker-answer']];assert all(x['ok']and x['end']>=x['begin']for x in calls)
 by=defaultdict(list)
 for x in calls:by[x['method']].append(x['end']-x['begin'])
 sends=[x for x in q['events']if x['method']=='worker-request'];answers=[x for x in q['events']if x['method']=='worker-answer']
 assert all(x['ok']is not False for x in answers)
 types=Counter(x['type']for x in sends)
 base=a['wachtrij_markers']['meetBegin'];frameTimes=[{'id':x['id'],'type':next((y['type']for y in sends if y['worker']==x['worker']and y['id']==x['id']),None),'na_meetstart_ms':x['t']-base}for x in answers if x['frame']]
 pair={(x['worker'],x['id']):x for x in sends};roundtrips=defaultdict(list)
 for x in answers:
  send=pair.get((x['worker'],x['id']))
  if send:roundtrips[send['type']].append(x['t']-send['t'])
 phases[name]={'aanroepen':{k:{'aantal':len(v),'waargenomen_ms_som':sum(v),'waargenomen_ms_max':max(v),'nulduur':sum(t==0 for t in v)}for k,v in by.items()},'worker_rondreizen_ms':{str(k):{'aantal':len(v),'min':min(v),'max':max(v)}for k,v in roundtrips.items()},'worker_verzoeken':dict(types),'worker_antwoorden':len(answers),'frameantwoord_tijden':frameTimes,'worker_frames':sum(x['frame']for x in answers),'events':len(q['events'])}
assert phases['invoer']['aanroepen']['paragraphSpans']['aantal']>0 and phases['selectie']['aanroepen']['setSelection']['aantal']>=8
prior=read(r/'docs/tests/2026-12-04-writer-native-caretpagina-input.json');assert prior['caret_live_callsite_toewijzing']and prior['private_binary']==sha(binary)
for role in ['main','editors','kern','worker']:assert prior['runtime'][role]['sha256']==meta[role]['sha256']
result={'geslaagd':True,'binary_sha256':sha(binary),'phases':phases,'meting':a['meting'],'selectie':a['selectie'],'klok_ijk':a['klokkalibratie'],'directe_route_referentie':'docs/tests/2026-12-04-writer-native-caretpagina-input.json','directe_route':'Expliciete oorspronkelijke renderer-callback gaf applyInput26/apply_input; geen timingvergelijking met zwaar geobserveerde referentie.','functioneel_visueel':{'tekens':1110,'selectieposities':8,'XML_exacte_tabellen':128,'grepen':27,'RGB_documentuitsnede_exact':True,'fixture_exact':True,'herstel_exact':True},'productwijziging':False,'snelheidsacceptatie':False,'grens':'Eén eigen native Linux/schema2/2026.45.52-proces met doorgegeven methodetiming/Workerberichtwaarneming; geen nieuwe build of bron-/framepoll per toets. Waargenomen hosttijden zijn inclusief nesting, klokafronding en waarnemeroverhead; geen exclusieve CPUtijd of precieze render-/inputlatency. Geen bewijs van interne Rustfuncties. Routes vergelijken, geen prestatieratio met eerdere zwaar geobserveerde directe proef; geen verklaring van iedere vertraging of producttoelating.'}
(p/'controle.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(json.dumps(result,ensure_ascii=False,indent=2))
