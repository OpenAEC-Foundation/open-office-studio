from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as E
from PIL import Image,ImageChops
import json,hashlib,base64,sys,struct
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
 for name in ['fontgeneraties-geijkt']:
  d=p/name;a=read(d/'rapport.json');assert a['geslaagd']and not any(a['fouten'].values())and a['proefmarker_verwijderd']
  assert a['programma_sha256']==a['startprogramma_sha256']==sha(exe)and a['script_sha256']==sha(p/'proef.py')and a['probe_sha256']==sha(p/'probe-actueel.js')and all(a['wachtrij_herstel'].values())
  for role in ['main','editors','kern','worker']:assert a[role+'_runtime']['sha256']==m[role]['sha256']and a[role+'_runtime']['bytes']==m[role]['bytes']
  for name2,h in a['model_hashes'].items():assert sha(r/'native/onderzoek/writer-layoutcyclus'/name2)==h
  assert a['worker_script']['sha256']==m['worker']['sha256']and a['debugger_ijk']==3 and not a['onverwachte_worker_pauzes']and not a['worker_snapshots']['errors']
  assert len(a['breakpoints'])==8
  for q in a['breakpoints']:
   loc=q['antwoord']['actualLocation'];assert loc['scriptId']==a['worker_script']['meta']['scriptId']and all(loc[k]==v for k,v in q['doel'].items())
  assert all(a['fontbron_herstel'].values())
  wi=a['worker_snapshots']['wasmInput'];fp=a['worker_snapshots']['frameProbe'];explicit=False
  assert wi['ownerSame']and wi['opnameVoorNativeCall']and wi['utf8Afgeleid']and wi['managedMethodRestored']
  assert raw(wi['bytes'])==wi['input'].encode('utf-8')
  original=(b/'native-workerbinding/dist'/m['worker']['pad']).read_text();assert wi['originalFunctionSource']in original
  assert fp['expliciet']is explicit and fp['nativeResetCalls']==int(explicit)and fp['frameBuilderRestored']and fp['resetMethodRestored']
  assert fp['rawBefore']['reset']==fp['rawAfter']['reset']==1 and fp['rawBefore']['layout']==fp['rawAfter']['layout']==1
  assert fp['rawBefore']['frameBasis']==0 and fp['rawAfter']['frameBasis']==int(explicit)
  assert fp['frameBefore']and fp['frameOldAfter']is(not explicit)and fp['frameNewAfter']and fp['layoutBefore']and fp['layoutAfter']and fp['inputBefore']and fp['inputAfter']and fp['retainedLayoutExact']
  header=bytes(fp['packet']['header']);assert header[:4]==b'FDV1'
  version,hlen,total,flags=struct.unpack_from('<HHII',header,4);docEpoch,layoutEpoch,frameEpoch,baseEpoch=struct.unpack_from('<QQQQ',header,16)
  assert version==1 and hlen==80 and total==fp['packet']['bytes']and flags in [0,1]
  if explicit:assert flags==1 and baseEpoch==0 and fp['resetOriginalFunctionSource']in original
  else:assert flags==0 and baseEpoch==fp['packet']['expectedFrameEpoch']
  fp['header_gelezen']={'volledig':flags==1,'docEpoch':docEpoch,'layoutEpoch':layoutEpoch,'frameEpoch':frameEpoch,'baseEpoch':baseEpoch,'bytes':total}

  hs=a['fontset_host'];fs=a['fontset_worker'];recs=fs['records']
  assert a['fontset_installatie']['geinstalleerd'] and hs['beforeBase'] is None and hs['afterBase'] is None
  sync=a['fontset_sync'];assert sync['request']['revision']==hs['afterRevision'] and sync['request']['fonts']==len(hs['fonts']) and sync['request']['base'] is None
  assert sync['response']['id']==sync['request']['id'] and sync['response']['ok'] and sync['response']['frameBytes']>0 and sync['response']['pendingSame'] and sync['hersteld'] and sync['decodedFrameBytes']>0
  assert fs['hersteld'] and not fs['errors'] and all(hs[k] for k in ['bronExact','vectorExact','versieExact','selectieExact'])
  assert hs['fonts']==hs['afterFonts'] and hs['afterRevision']==hs['beforeRevision']+1+len(hs['fonts'])
  assert len(recs)==len(hs['fonts'])+1 and recs[0]['name']=='clearFonts' and recs[0]['args']==[]
  assert all(q['sameOwner'] and q['klaar'] and q['bronExact'] and q['vectorExact'] for q in recs)
  helper=r/'native/onderzoek/writer-layoutcyclus/font-generaties.mjs'
  assert fs['factorySha']==a['fontset_installatie']['fontFactorySha']==sha(helper)
  assert helper.read_text().replace('export function ','function ') in (p/'font-init.js').read_text()
  assert fs['initState']['bekend'] is False and fs['initState']['certified'] is False
  ctx=fs['context'];assert ctx['id']==sync['request']['id'] and ctx['revision']==hs['afterRevision'] and ctx['fonts']==len(hs['fonts']) and ctx['pointer']>0
  assert ctx['before']['reeks'] and not ctx['before']['bekend'] and ctx['after']['bekend'] and not ctx['after']['reeks'] and ctx['actueel']
  assert fs['leaseBeforeStop'] and not fs['leaseAfterStop'] and fs['stopState']['gestopt'] and not fs['stopState']['bekend']
  assert all(q['modelBegin'] and q['modelEnd'] and q['sameRequest'] and q['requestId']==ctx['id'] and q['pointer']==ctx['pointer'] and q['originalFunctionSource'] in original for q in recs)
  assert a['fontset_debugger_ijk']==3 and len(a['fontset_breakpoints'])==2
  for q in a['fontset_breakpoints']:
   loc=q['antwoord']['actualLocation'];assert loc['scriptId']==a['worker_script']['meta']['scriptId'] and all(loc[k]==v for k,v in q['doel'].items())
  assert [q['result'] for q in recs[1:]]==hs['results']
  for f,q in zip(hs['fonts'],recs[1:]):
   if f['soort']=='bytes':
    assert q['name']=='registerFont' and len(q['args'])==1 and raw(f)==raw(q['args'][0])
   else:
    assert f['soort']=='substitutie' and q['name']=='registerSubstituteFont' and q['args']==[f['substituteOf'],f['family']]
  for q in [fs['begin'],fs['end']]:raw(q['state']);raw(q['vector'])
  host=a['host_snapshots'];worker=a['worker_snapshots'];assert len(host['shots'])==len(worker['shots'])==1
  hf=host['shots'][0];wf=worker['shots'][0];hl=host['layout'];wl=worker['layout'];assert hl and wl
  assert hf['id']==wf['id']and hl['id']==wl['id']and hl['id']!=hf['id']
  assert hf['forwarded']and hf['pendingSame']and hf['reply']['ok']and hf['reply']['requirementsJson']==wf['requirementsJson']
  assert hl['forwarded']and hl['pendingSame']and hl['reply']['ok']and hl['reply']['hasFrame']and hl['modelStart']
  serial=hf['fontPost']['nummer'];assert hf['fontPost']['status']['fase']=='font-wacht'
  for key,phase in [('fontBefore','font-klaar'),('fontAfterStart','layout-wacht')]:
   z=hl[key];assert z['nummer']==serial and z['status']['fase']==phase and z['status']['actief']and z['certified']is False
  for key in ['fontAfter','fontAtExport']:
   z=hl[key];assert z['nummer']==serial and z['status']['fase']=='afgesloten'and z['status']['reden']=='native-raw-reset'and not z['status']['actief']and z['certified']is False
  control=a['raw_model_intrekking'];assert control['genuineReceivedEvent']and control['notice']and all(control[k]for k in ['bronExact','vectorExact','versieExact','selectieExact'])
  assert control['tokenBefore']['status']['actief']and control['tokenAfter']['status']['reden']=='native-raw-reset'and not control['tokenAfter']['status']['actief']
  g=a['raw_generaties'];assert not g['errors']and g['factorySha']==sha(r/'native/onderzoek/writer-layoutcyclus/raw-generaties.mjs')
  z=g['metingen'];names=['font','resetBegin','resetEnd','layoutBegin','layoutEnd'];assert set(z)==set(names)
  assert len({z[k]['raw']['eigenaar']for k in names})==1
  assert[z[k]['raw']['reset']for k in names]==[0,1,1,1,1]and[z[k]['raw']['layout']for k in names]==[0,0,0,1,1]
  assert z['font']['actueel']and not any(z[k]['fontActueel']for k in names[1:])and z['resetEnd']['afgerond']and z['layoutEnd']['layoutActueel']
  assert all(z[k]['raw']['certified']is False for k in names)
  assert g['facade']=={'font':'w=>r.layout_font_requirements_json(w)','load':'w=>{re.clear(),f=null,r.load(w)}','layout':'w=>r.layout_document_with_regions_retained_json(R(w))'}
  assert hf['layoutInput']==wf['layoutInput']and wf['cacheHit']is False and wf['ownerSame']and wf['nativeMethodRestored']and len(wf['nativeCalls'])==1
  assert wl['descriptorsExact']and len(wl['calls'])==1
  state=raw(hf['host']['state']);vector=raw(hf['host']['vector'])
  for q in [wf['before'],hl['host'],wl['before']]:assert raw(q['state'])==state and raw(q['vector'])==vector
  allstates=[hf['beforeSend'],wf['after'],wf['nativeCalls'][0],hl['beforeSend'],wl['after'],wl['calls'][0]['before'],wl['calls'][0]['after'],fp['sourceBefore'],fp['sourceAfter']]
  for q in allstates:
   assert q['state']['bytes']==len(state)and q['state']['sha256']==hashlib.sha256(state).hexdigest()
   assert q['vector']['bytes']==len(vector)and q['vector']['sha256']==hashlib.sha256(vector).hexdigest();raw(q['vector'])
  assert sha(d/'Ontwerpnotitie.docx')==sha(fixture)and len(a['invoer'])==1110 and a['undo_groepen']>0
  sel=a['selectie']['waarde'];assert sel['anchor']['paraId']==sel['head']['paraId']and abs(sel['anchor']['offset']-sel['head']['offset'])==8
  with ZipFile(d/'bewaard.docx')as z:
   doc=E.fromstring(z.read('word/document.xml'));assert txt(doc)==txt(xml)+a['invoer']and tables(doc)==tables(xml)and len(tables(doc))==128;assert all(orig.read(t)==z.read(t)for t in ['word/styles.xml','word/settings.xml'])
  assert len(a['zichtbare_grepen'])==27
  im=Image.open(d/'selectie-gereed.png').convert('RGB');diff=ImageChops.difference(im,ref).crop(crop);count=sum(any(x)for x in diff.getdata());assert count==0
  out.append({'ronde':name,'font_naar_layout_bronbinding_groen':True,'font_id':hf['id'],'sync_id':hl['id'],'zelfde_modeltoken_nummer':serial,'host_font':slim(hf),'worker_font':slim(wf),'host_sync':slim(hl),'worker_layout':slim(wl),'model_hashes':a['model_hashes'],'fontset':{'installatie':a['fontset_installatie'],'sync':sync,'breakpoints':a['fontset_breakpoints'],'host':slim(hs),'worker':slim(fs)},'wasm_managed_argument':slim(wi),'framebasis':slim(fp),'raw_generaties':g,'model_intrekking':control,'grenzen_hersteld':a['fontbron_herstel'],'bron_document_UndoRedo_selectie_groen':True,'zichtbare_grepen':27,'pixels_versus_opstartreferentie':count,'pixelbbox':diff.getbbox()})
result={'native_fontgeneraties_groen':True,'volledige_gui_acceptatie':False,'ronden':out,'grens':'Nieuwe helper live aan dezelfde managed eigenaar en oorspronkelijk workerrequest gekoppeld op twee exacte oorspronkelijke producerpunten; actueel na volledige reeks, ongeldig na stop. APIobserverlease, geen native Rust-fontcounter of glyph/framecertificaat. Expliciete eigen volledige hostfontverversing na startup, daarna gewone SDK-sync bij verwijderen van de eigen proefmarker. Geen dekking van de oorspronkelijke startupregistratie of alle fontpaden. Uitgevoerde fontfacade-aanroepen, originele argumentbytes en resultaten vastgelegd; geen positief framecertificaat. Managed Wasm-argument vóór call na R(w), met afgeleide UTF8 en behoud van origineel resultaat/descriptor. Geen rechtstreeks bewijs van lineaire geheugenbytes vóór Rustread. Framebasis-reset is expliciete eigen testinterventie; behoudt layout/bron, roteert alleen de beperkte framecontext. Werkelijk packet control delta/reset full; geen framecommit-/omgeving-/pixelcertificering en SDK/guards ongewijzigd.'}
(p/'controle.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n');print([{k:v for k,v in x.items()if k in ['ronde','font_id','sync_id','zelfde_modeltoken_nummer','font_naar_layout_bronbinding_groen','pixels_versus_opstartreferentie','pixelbbox']}for x in out])
