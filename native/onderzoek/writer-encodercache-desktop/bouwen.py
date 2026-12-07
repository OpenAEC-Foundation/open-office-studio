"""Bouw het desktopduo na elkaar met schijfvloer en eigen procesgroepen."""
from pathlib import Path
import fcntl,json,os,shutil,signal,subprocess,sys,time
from controleren import controleer
from voorbereiden import REPO,sha
def bouw(uit):
 uit=Path(uit).resolve();controleer(uit);bronnen=json.loads((uit/'bronnen.json').read_text())
 target=REPO/'.local/integratiecontrole/render-publicatiegrenzen/target'
 slot=(target.parent/'encodercache-bouwslot').open('w');fcntl.flock(slot,fcntl.LOCK_EX|fcntl.LOCK_NB)
 poging=uit/'bouwpogingen'/str(time.time_ns());poging.mkdir(parents=True)
 resultaten=[]
 for variant in ['basis','kandidaat']:
  vrij=shutil.disk_usage(uit).free
  if vrij<4*1024**3:
   (poging/'rapport.json').write_text(json.dumps({'geslaagd':False,'status':'geen_volgende_bouw_onder_schijfvloer','vrije_bytes':vrij,'resultaten':resultaten},indent=2)+'\n');return 2
  env={**os.environ,'PATH':str(Path.home()/'.cargo/bin')+':'+os.environ['PATH'],'CARGO_NET_OFFLINE':'true','CARGO_BUILD_JOBS':'2','CARGO_TARGET_DIR':str(target),'TAURI_CONFIG':json.dumps({'build':{'frontendDist':bronnen['frontend']}})}
  cmd=['cargo','build','--manifest-path',str(uit/variant/'src-tauri/Cargo.toml'),'--release','--locked','--offline','--features','tauri/custom-protocol']
  begin=time.monotonic();minimum=vrij;reden=None
  with(poging/(variant+'.log')).open('w')as log:
   q=subprocess.Popen(cmd,cwd=REPO,env=env,stdout=log,stderr=subprocess.STDOUT,start_new_session=True)
   while q.poll()is None:
    time.sleep(1);minimum=min(minimum,shutil.disk_usage(uit).free)
    if minimum<4*1024**3 or time.monotonic()-begin>1800:
     reden='Schijfvloer of bouwtijd bereikt';os.killpg(q.pid,signal.SIGTERM);q.wait(timeout=20);break
  row={'variant':variant,'code':q.returncode,'minimum_vrije_bytes':minimum,'duur_s':time.monotonic()-begin,'reden':reden,'opdracht':cmd};resultaten.append(row)
  controleer(uit)
  if q.returncode:
   (poging/'rapport.json').write_text(json.dumps({'geslaagd':False,'status':'bouw_afgekeurd','resultaten':resultaten},indent=2)+'\n');return 1
  doel=poging/('open-office-studio-'+variant);shutil.copy2(target/'release/open-office-studio',doel);row.update(programma=str(doel),sha256=sha(doel))
  (poging/'rapport.json').write_text(json.dumps({'geslaagd':len(resultaten)==2,'status':'duo_gebouwd'if len(resultaten)==2 else'basis_gebouwd','resultaten':resultaten},indent=2)+'\n')
 return 0
if __name__=='__main__':raise SystemExit(bouw(sys.argv[1]))
