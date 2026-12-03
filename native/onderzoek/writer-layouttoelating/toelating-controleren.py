from pathlib import Path
import json,collections
p=Path(__file__).resolve().parent;out=[]
for name in ['een','twee','overlap/natief']:
 b=json.loads((p/name/'wachtrij-invoer.json').read_text());tr=b['boundary'];assert not tr['errors']and tr['dropped']==0;rows=tr['rows'];waiting=set();pairs=[];maxwait=0;waits=0;results=0
 for i,x in enumerate(rows):
  k=x['kind']
  if k=='font-wait':
   assert x['pass']not in waiting;waiting.add(x['pass']);waits+=1;maxwait=max(maxwait,len(waiting))
  elif k=='font-result':
   assert x['pass']in waiting;waiting.remove(x['pass']);results+=1
  elif k=='admission-read':
   nxt=rows[i+1];assert nxt['kind']in ['admission-start','admission-deferred'];assert nxt.get('previousPass',nxt.get('currentPass'))==x['currentPass'];pairs.append({**x,'genomen_tak':nxt['kind'],'uitstaande_fontpasses':sorted(waiting)})
  elif k=='layout-flight-set':assert i>0
 assert waits==results and not waiting
 starts=[x for x in pairs if x['genomen_tak']=='admission-start'];deferred=[x for x in pairs if x['genomen_tak']=='admission-deferred'];no_layout=[x for x in pairs if x['uitstaande_fontpasses']and not x['flightSameSession']];with_layout=[x for x in pairs if x['flightSameSession']];onhost=[x for x in with_layout if x['onHostPath']and not x['remotePending']];assert all(x['genomen_tak']=='admission-start'for x in onhost)
 get=lambda k:[x for x in rows if x['kind']==k]
 assert len(starts)==len(get('pipeline-start')) and len(pairs)==len(starts)+len(deferred)
 out.append({'ronde':name,'aanmeldingen':len(pairs),'toegelaten':len(starts),'uitgesteld':len(deferred),'fontverzoeken_met_wachtpunt':waits,'max_tegelijk_uitstaande_fontpasses':maxwait,'fontpasses_na_einde':0,'aanmeldingen_met_fontwerk_zonder_layoutvlucht':len(no_layout),'daarvan_toegelaten':sum(x['genomen_tak']=='admission-start'for x in no_layout),'aanmeldingen_met_layoutvlucht':len(with_layout),'vluchtcontexten':dict(collections.Counter(str((x['onHostPath'],x['workerOwned'],x['remotePending'],x['deferred'],x.get('flightOpening')))for x in with_layout)),'layoutvlucht_hostpad_zonder_remote_pending':len(onhost),'daarvan_alle_toegelaten':True,'onHost_waarden':dict(collections.Counter(str(x.get('onHost'))for x in pairs)),'pending_waarden':dict(collections.Counter(str(x['pending'])for x in pairs)),'font_wachtpunten_met_layoutvlucht':sum(x['flightSameSession']for x in get('font-wait')),'layoutvlucht_registraties':len(get('layout-flight-set')),'layoutvlucht_opruimingen':len(get('layout-flight-clear')),'font_herstarts':len(get('font-restart')),'gevallen':pairs})
res={'geslaagd':True,'ronden':out,'grens':'Alleen waargenomen eigen native proeven; geen veilige toelatingswijziging, snapshot-/frameversheid of algemene snelheidswinst afgeleid.'};(p/'toelating-controle.json').write_text(json.dumps(res,indent=2,ensure_ascii=False)+'\n');print([{k:v for k,v in x.items()if k!='gevallen'}for x in out])
