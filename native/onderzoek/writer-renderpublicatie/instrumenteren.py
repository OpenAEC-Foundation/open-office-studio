from pathlib import Path
import json,hashlib,shutil
r=Path.cwd();p=Path(__file__).resolve().parent;b=p.parent/'font-doorlopende-momentopname/native';m=json.loads((b/'bronbundel.json').read_text());dist=p/'dist';shutil.copytree(b/'dist',dist);asset=dist/m['editors']['pad'];s=asset.read_text();pairs=[]
def replace(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a));s=s.replace(a,b);pairs.append({'voor':a,'na':b})
helper='''const officeBoundary=(()=>{let active=false,phase=null,rows=[],dropped=0,errors=[],ids=new WeakMap(),next=0;const norm=v=>{if(v===null||typeof v!=="object")return v;if(ArrayBuffer.isView(v))return {bytes:v.byteLength,values:v.byteLength<=256?Array.from(v):null};if(!ids.has(v))ids.set(v,++next);return {object:ids.get(v)}};function point(kind,data={}){if(!active)return;try{if(rows.length>=10000){dropped++;return}rows.push({kind,phase,t:performance.now(),...Object.fromEntries(Object.entries(data).map(([k,v])=>[k,norm(v)]))})}catch(e){if(errors.length<16)errors.push(String(e))}}const api={point,value(kind,value,data){point(kind,data);return value},different(kind,a,b,data){const result=a!==b;point(kind,{...data,a,b,different:result});return result},start(name){if(active)throw Error("Actieve diagnosefase");rows=[];dropped=0;errors=[];phase=name;active=true;return {phase,t:performance.now()}},stop(){active=false;return {phase,rows,dropped,errors}}};globalThis.__officeBoundary=api;return api})();\n'''
# Alle predicate-operanden behouden hun evaluatievolgorde en aantal.
replace('let Nt=performance.now(),wt=b.getStateSeq();if(b.onLayoutStart()', 'let Nt=performance.now(),wt=b.getStateSeq();officeBoundary.point("pipeline-start",{pass:yn,session:n});if(b.onLayoutStart()')
replace('Yt.then(Ht=>{if(!(yn!==Q.current||ie.current!==n))', 'Yt.then(Ht=>{officeBoundary.point("font-result",{pass:yn,currentPass:Q.current,session:n,currentSession:ie.current});if(!(yn!==Q.current||ie.current!==n))')
replace('cn!=null&&Jt()!==cn','cn!=null&&officeBoundary.different("font-source",Jt(),cn,{pass:yn,session:n})')
replace('Vt.then(ut=>{if(yn!==Q.current||ie.current!==n)', 'Vt.then(ut=>{officeBoundary.point("pipeline-result",{pass:yn,currentPass:Q.current,session:n,currentSession:ie.current,result:ut?.layout??null,pending:J.current});if(yn!==Q.current||ie.current!==n)')
replace('let Lt=Jt()!==(U.current?os(n,ae):ae);','let Lt=officeBoundary.different("layout-source",Jt(),(U.current?os(n,ae):ae),{pass:yn,session:n,pending:J.current});')
replace('Qe=(ut,Lt=ft,Yt=ae,Ue=!0)=>{let{layout:cn}=ut;', 'Qe=(ut,Lt=ft,Yt=ae,Ue=!0)=>{let{layout:cn}=ut;officeBoundary.point("layout-publish",{pass:yn,currentPass:Q.current,session:n,layout:cn,version:Yt,final:Ue,pending:J.current});')
replace('q.sync(Oe,"",le?.frameEpoch??0,st,St)', 'q.sync(Oe,"",le?.frameEpoch??0,st,officeBoundary.value("sync-dispatch",St,{engine:D,layoutRevision:ve,epoch:Ze,stateVector:St.stateVector}))')
replace('_e=vt.then(async at=>{if(f(D)', '_e=vt.then(async at=>{officeBoundary.point("sync-result",{engine:D,requestedRevision:ve,resultRevision:at.layoutRevision,documentVersion:at.documentVersion,epoch:Ze,currentEpoch:E.current,provisional:at.layoutProvisional});if(f(D)')
replace('provisional:at.layoutProvisional===!0}),In}', 'provisional:at.layoutProvisional===!0}),officeBoundary.point("worker-layout-ready",{engine:D,layout:In.layout,epoch:Ze,currentEpoch:E.current,previousFrame:Tt,resultRevision:at.layoutRevision}),In}')
replace('pn.contentEpoch===Se&&pn.layoutExtras===JSON.stringify(ht())','!officeBoundary.different("cached-content",pn.contentEpoch,Se,{engine:_e,layout:e})&&pn.layoutExtras===JSON.stringify(ht())')
replace('vt.then(_e=>{if(pt&&$e.current.has(pt)', 'vt.then(_e=>{officeBoundary.point("render-result",{pass:z,currentPass:Ne.current,epoch:Se,currentEpoch:E.current,layout:e,workerProduced:_e.workerProduced,frame:_e.frame});if(pt&&$e.current.has(pt)')
replace('Yg(at.queries,e),S.current=at,wt.current=', 'officeBoundary.point("frame-publish",{pass:z,epoch:Se,layout:e,frame:at.frame}),Yg(at.queries,e),S.current=at,wt.current=')
asset.write_text(helper+s)
(p/'wijzigingen.json').write_text(json.dumps(pairs,indent=2)+'\n');(p/'helper.js').write_text(helper)
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
manifest={str(f.relative_to(dist)):{'bytes':f.stat().st_size,'sha256':sha(f)}for f in dist.rglob('*')if f.is_file()};changes=[n for n in manifest if manifest[n]!=m['manifest'][n]];assert changes==[m['editors']['pad']]
out={role:{'pad':m[role]['pad'],**manifest[m[role]['pad']]}for role in ['main','editors','kern','worker']};out.update(bestanden=529,manifest=manifest,gewijzigd=changes,basis='Private f18c/diagnostische worker op U; alleen diagnosepunten in editors toegevoegd, standaard uit.')
(p/'bronbundel.json').write_text(json.dumps(out,indent=2)+'\n');print({'punten':len(pairs),'editors':out['editors']})
