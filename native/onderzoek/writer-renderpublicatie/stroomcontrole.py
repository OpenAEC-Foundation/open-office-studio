from pathlib import Path
import json,collections
p=Path(__file__).resolve().parent;out=[]
for name in ['een','twee','controle/natief']:
 b=json.loads((p/name/'wachtrij-invoer.json').read_text());rs=b['boundary']['rows'];get=lambda k:[x for x in rs if x['kind']==k]
 font=get('font-result');checks=get('font-source');layouts=get('pipeline-result');ready=get('worker-layout-ready');pub=get('layout-publish');frame=get('frame-publish');dispatch=get('sync-dispatch');answers=get('sync-result')
 assert len(font)==len(get('pipeline-start'))
 old=[x for x in font if x['pass']!=x['currentPass']];current=[x for x in font if x['pass']==x['currentPass']];assert all(x['session']==x['currentSession']for x in font+layouts)
 assert len(current)==len(checks);changed=[x for x in checks if x['different']];fresh=[x for x in checks if not x['different']];assert len(font)==len(old)+len(changed)+len(layouts) and len(fresh)==len(layouts)
 assert all(x['different']==(x['a']!=x['b'])for x in checks+get('layout-source')+get('cached-content'))
 assert len(ready)==len(layouts)==len(dispatch)==len(answers)
 assert [x['layout']for x in ready]==[x['result']for x in layouts];assert all(x['result']is not None and x['pending']is False for x in layouts)
 stale=[x for x in layouts if x['pass']!=x['currentPass']];live=[x for x in layouts if x['pass']==x['currentPass']]
 assert len(live)==len(pub)==len(frame)==len(get('layout-source'))==len(get('cached-content'))==len(get('render-result'))==1
 assert pub[0]['pass']==live[0]['pass'];assert pub[0]['layout']==live[0]['result']==get('render-result')[0]['layout']==frame[0]['layout'];assert get('layout-source')[0]['different']is False and get('cached-content')[0]['different']is False
 assert get('render-result')[0]['pass']==get('render-result')[0]['currentPass']and get('render-result')[0]['epoch']==get('render-result')[0]['currentEpoch']
 es=b['events'];req=[e for e in es if e['method']=='worker-request'and e['type']=='sync'];assert len(req)==len(dispatch);assert [x['layoutRevision']for x in dispatch]==[x['snapshotRevision']for x in req]
 byid={(x['worker'],x['id']):x for x in es if x['method']=='worker-answer'};matched=[byid[(x['worker'],x['id'])]for x in req];assert [x['resultRevision']for x in answers]==[x['layoutRevision']for x in matched]
 out.append({'ronde':name,'fontvragen':len(font),'fontantwoord_achterhaalde_pass':len(old),'fontantwoord_actuele_pass':len(current),'actuele_pass_maar_bron_veranderd':len(changed),'font_doorgelaten_naar_layout':len(fresh),'syncs':len(dispatch),'sync_op_id_en_snapshotrevision_gekoppeld':True,'worker_layoutobjecten_zelfde_als_pipeline_resultaten':True,'layoutresultaat_achterhaalde_pass':len(stale),'alle_sessies_gelijk':True,'pending_bij_alle_layoutresultaten':False,'layout_publicaties':len(pub),'frame_publicaties':len(frame),'laatste_bronvergelijking_gelijk':True,'laatste_cached_content_gelijk':True,'laatste_renderpass_en_epoch_gelijk':True,'font_partition_exact':True,'stale_passparen':[{'pass':x['pass'],'currentPass':x['currentPass'],'layout':x['result']}for x in stale]})
result={'geslaagd':True,'ronden':out,'conclusie':'Bij de private fontkern is de achterhaalde layoutpass de eerste geobserveerde afwijzingsgrens van tussenlayouts. Bij de actieve269db-controle ligt de uitval eerder:72vervangen fontpasses en2bronwissels laten slechts de eindlayout door. De verworpen private tussenlayouts bereiken bronvergelijking/layoutpublicatie niet; geen afwijzing door cached-frame- of render-epochguards daaruit afgeleid. Alleen de eindlayout bereikt die latere guards en voldoet eraan.','grens':'Twee geïnstrumenteerde native processen met private fontkern en één met actieve269db-kern/oorspronkelijke worker. Geen universele oorzaak, oorzaak van selectie-CPU, fysieke paint-/FPS- of veilige versoepeling van guards bewezen.'};(p/'stroomcontrole.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n');print([{k:v for k,v in x.items()if k!='stale_passparen'}for x in out])
