"""Voer na de ruimtegrens echte Rust-regressies en de vastgelegde invoerketen uit."""
from pathlib import Path
import json,os,shutil,subprocess,sys,time,fcntl,re
from controleren import controleer,REPO
MINIMUM=4*1024**3

def voer_uit(uit):
 uit=Path(uit).resolve();controleer(uit);poging=uit/'toetspogingen'/str(time.time_ns());poging.mkdir(parents=True)
 verslag={'Rust_uitgevoerd':False,'geslaagd':False,'vrije_bytes':shutil.disk_usage(uit).free,'minimum_bytes':MINIMUM,'logs':[]}
 def bewaar():(poging/'rapport.json').write_text(json.dumps(verslag,indent=2)+'\n')
 if verslag['vrije_bytes']<MINIMUM:
  verslag['status']='niet_gestart_onvoldoende_vrije_ruimte';bewaar();print(json.dumps(verslag));return 2
 slot=(uit/'bouwslot').open('w');fcntl.flock(slot,fcntl.LOCK_EX|fcntl.LOCK_NB)
 env={**os.environ,'PATH':str(Path.home()/'.cargo/bin')+':'+os.environ['PATH'],'CARGO_NET_OFFLINE':'true','CARGO_BUILD_JOBS':'2'};names={};antwoorden={}
 def run(cmd,naam,stdin=None):
  if shutil.disk_usage(uit).free<MINIMUM:raise RuntimeError('Vrije ruimte onder bouwvloer; geen volgende opdracht')
  with(poging/(naam+'.log')).open('w')as log:
   q=subprocess.run(cmd,input=stdin,text=True,stdout=log,stderr=subprocess.STDOUT,env=env,timeout=1800)
  verslag['Rust_uitgevoerd']=True;verslag['logs'].append({'naam':naam,'code':q.returncode});bewaar()
  if q.returncode:raise RuntimeError('Afgekeurd: '+naam)
  return(poging/(naam+'.log')).read_text()
 try:
  raw=json.loads((REPO/'.local/integratiecontrole/native-rust-bronfasen/ronde/rapport.json').read_text());count=len(raw['invoermeting']['monsters']);requests=raw['native_opdrachten'][:count];assert count>1
  invoer=''.join(json.dumps(x['opnameAanvraag'])+'\n'for x in requests)
  for variant in ['basis','kandidaat']:
   env['CARGO_TARGET_DIR']=str(uit/'targets'/variant);base=['cargo','test','--release','--locked','--offline','--manifest-path',str(uit/variant/'Cargo.toml'),'-p','office-writer-plakken','--lib']
   listing=run(base+['--','--list'],variant+'-lijst');names[variant]={x[:-6]for x in listing.splitlines()if x.endswith(': test')};assert names[variant]
   log=run(base+['--'],variant+'-regressies');assert f"{len(names[variant])} passed; 0 failed; 0 ignored; 0 measured; 0 filtered out"in log
   encoder=run(['cargo','test','--release','--locked','--offline','--manifest-path',str(uit/variant/'Cargo.toml'),'-p','betteroffice-docx-edit','--lib','deterministic::tests','--','--nocapture'],variant+'-encoder');assert '0 failed'in encoder and re.search(r'[1-9][0-9]* passed',encoder)
   run(['cargo','build','--release','--locked','--offline','--manifest-path',str(uit/variant/'Cargo.toml'),'--bin','office-writer-invoerprofiel'],variant+'-protocolbouw')
   text=run([str(uit/'targets'/variant/'release/office-writer-invoerprofiel')],variant+'-byteketen',invoer);rows=[json.loads(line)for line in text.splitlines()if line.startswith('{')];assert len(rows)==count
   clean=[]
   for row,request in zip(rows,requests):
    assert row['ok']and row['antwoord'];a=row['antwoord'];flat={**a['resultaat'],'basis':a['basis'],'bronvector':a['bronvector']};flat['schema']=2;flat.pop('preparationMs');expected={k:v for k,v in request['opnameAntwoord'].items()if k!='preparationMs'};assert flat==expected;clean.append(flat)
   antwoorden[variant]=clean
  extra=names['kandidaat']-names['basis'];assert names['basis']<=names['kandidaat']and len(extra)==1 and next(iter(extra)).endswith('encodercachecontroles::cachegewicht_wordt_geteld_en_na_afgekeurde_vector_vrijgegeven');assert antwoorden['basis']==antwoorden['kandidaat'];controleer(uit)
  verslag.update(geslaagd=True,status='Rust_regressies_en_byteketen_groen',verzoeken=count,testnamen={k:sorted(v)for k,v in names.items()});bewaar();return 0
 except Exception as fout:
  verslag.update(status='afgekeurd',fout=repr(fout));bewaar();raise
if __name__=='__main__':raise SystemExit(voer_uit(sys.argv[1]))
