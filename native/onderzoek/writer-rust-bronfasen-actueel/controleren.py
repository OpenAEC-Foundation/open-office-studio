from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as E
from collections import Counter
import hashlib,json,base64,sys
r=Path.cwd();p=Path(sys.argv[1]).resolve();b=p.parent;old=b/'bronfasen';read=lambda f:json.loads(f.read_text());sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
j=read(p/'ronde/rapport.json');pins=read(p/'bronbinding.json');assert j['geslaagd']and not any(j['fouten'].values())and j['schema']==2 and read(p/'ronde.json')['code']==0
assert j['script_sha256']==sha(p/'proef.py')and j['programma_sha256']==j['startprogramma_sha256']==pins['binary_sha256']==sha(old/'open-office-studio-bronfasen')
assert pins['aantal']==len(pins['bestanden'])==184
for name,v in pins['bestanden'].items():
 assert sha(r/'native/vendor/docx-edit'/name)==v['bron_sha256'];q=(old/'docx-edit'/name).read_bytes();assert hashlib.sha256(q).hexdigest()==v['kopie_sha256']
 if name=='src/clipboard_batch.rs':q=b'\n'.join(line for line in q.split(b'\n')if not any(mark in line for mark in [b'let meetbegin =',b'let mut meetfasen =',b'meetfasen.push(',b'eprintln!("WRITER_BRONFASEN']))
 assert hashlib.sha256(q).hexdigest()==v['genormaliseerd_sha256']==v['bron_sha256']
m=j['invoermeting'];assert m['overgeslagen']==0 and j['opname_grens']['overloop']==0
monsters=m['monsters'];n=len(monsters);assert n>1 and all(x['uitkomst']=='rust'and x['pogingen']==1 for x in monsters)
rows=[json.loads(line.split(' ',1)[1])for line in(p/'ronde/programma.log').read_text().splitlines()if line.startswith('WRITER_BRONFASEN ')];assert len(rows)>=n
commands=j['native_opdrachten'][:n];assert len(commands)==n
labels=['validatie','cachebinding','import','vector','snapshot','mutatie','replicahash'];total=Counter();warm=Counter();cold=Counter();binding=[]
for i,(phase,command,measure)in enumerate(zip(rows[:n],commands,monsters)):
 req=command['opnameAanvraag'];ans=command['opnameAntwoord'];assert req['schema']==ans['schema']==2 and command['gereed']
 for key in ['requestId','documentId','sourceVersion','snapshotSha256','clientId']:assert req[key]==ans[key]
 data=base64.b64decode(req['snapshot'],validate=True);assert hashlib.sha256(data).hexdigest()==req['snapshotSha256']
 assert ans['preparationMs']==measure['rustBinnenMs']and [x[0]for x in phase['fasen_ns']]==labels and phase['hergebruikt']==(i>0)
 if i:
  prev=commands[i-1]['opnameAntwoord'];assert req['basis']==prev['basis']and data==base64.b64decode(prev['delta'],validate=True)and req['clientId']==prev['clientId']and req['documentId']==prev['documentId']and req['position']==prev['caret']
 else:assert 'basis'not in req
 before=0
 for label,stamp in phase['fasen_ns']:
  assert stamp>=before;delta=stamp-before;total[label]+=delta;(warm if i else cold)[label]+=delta;before=stamp
 assert before/1e6<=ans['preparationMs']+1
 binding.append({'volgorde':i,'hergebruikt':phase['hergebruikt'],'bronbytes':phase['bronbytes'],'invoerbytes':len(data),'tekstlengte':len(req['text']),'bron_sha256':req['snapshotSha256']})
text=''.join(c['opnameAanvraag']['text']for c in commands);assert len(text)==j['lange_invoer']['tekens']==1052
fixture=r/'docs/tests/writer-rust-plakbatch/bron-128-tabellen.docx';saved=p/'ronde/Ontwerpnotitie.docx';assert sha(saved)==j['bewaring_sha256']
ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
with ZipFile(fixture)as orig,ZipFile(saved)as z:
 a=E.fromstring(orig.read('word/document.xml'));d=E.fromstring(z.read('word/document.xml'));tables=lambda x:[E.tostring(v)for v in x.findall('.//w:tbl',ns)];txt=lambda x:''.join(v.text or ''for v in x.findall('.//w:t',ns));assert tables(a)==tables(d)and len(tables(d))==j['bewaarde_tabellen_exact']==128
 assert txt(d)==txt(a)+text+' S!'
 assert all(orig.read(t)==z.read(t)for t in ['word/styles.xml','word/settings.xml'])
assert j['undo_groepen_lange_invoer']>0 and len(j['stappen'])==3 and '14 characters'in j['status_nieuw_document']
result={'geslaagd':True,'kernbestanden_exact_na_meetregels':184,'nieuwe_bouw':False,'productwijziging':False,'huidige_frontend_acceptatie':False,'programma_sha256':pins['binary_sha256'],'gewone_verzoeken':n,'warme_hergebruiken':n-1,'binding':binding,'fasen_totaal_ms':{k:v/1e6 for k,v in total.items()},'koude_fasen_ms':{k:v/1e6 for k,v in cold.items()},'warme_fasen_ms':{k:v/1e6 for k,v in warm.items()},'rust_binnen_ms_som':sum(x['rustBinnenMs']for x in monsters),'lange_invoer':j['lange_invoer'],'functioneel':{'tekens':1052,'tabellen_XML_exact':128,'styles_settings_exact':True,'Undo_Redo_exact_harnas':True,'Save_voor_antwoord':True,'Niet_opslaan_laat_antwoord_nieuwe_editor':True},'beelden':{f.name:sha(f)for f in(p/'ronde').glob('*.png')},'grens':'Bestaande geïnstrumenteerde native binary met oudere frontend; Rust-kern184bestanden exact na uitsluitend meetregels. Volgorde/koppeling eerste gewone verzoeken en metingen gecontroleerd; geen per-logregel request-id. Geen prestatieratio met actuele desktop, exclusieve CPUtijd, nieuwe build of snelheidsacceptatie.'}
(p/'controle.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print({k:v for k,v in result.items()if k not in ['binding','beelden']})
