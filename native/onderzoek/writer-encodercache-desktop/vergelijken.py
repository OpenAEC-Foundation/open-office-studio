"""Voer vier afzonderlijke native proeven in ABBA-volgorde uit op eigen XDG/Xvfb."""
from pathlib import Path
import json,os,shutil,subprocess,sys,time
from controleren import controleer
from voorbereiden import REPO,sha
def voer_uit(uit,bouwmap):
 uit=Path(uit).resolve();bouwmap=Path(bouwmap).resolve();controleer(uit)
 bouw=json.loads((bouwmap/'rapport.json').read_text());assert bouw['geslaagd']and len(bouw['resultaten'])==2
 programma={x['variant']:x for x in bouw['resultaten']}
 for x in programma.values():assert x['code']==0 and sha(Path(x['programma']))==x['sha256']
 poging=uit/'vergelijkingen'/str(time.time_ns());poging.mkdir(parents=True)
 bron=REPO/'.local/integratiecontrole/native-rust-invoermeting'
 for naam in ['proef.py','probe-actueel.js']:shutil.copy2(bron/naam,poging/naam)
 bronnen={str((poging/n).relative_to(REPO)):sha(poging/n)for n in ['proef.py','probe-actueel.js']}
 for f in [REPO/'.local/integratiecontrole/native-raster-lease/basis-native.py',REPO/'scripts/gui/webkit_inspector.py']:
  bronnen[str(f.relative_to(REPO))]=sha(f)
 (poging/'proefbronnen.json').write_text(json.dumps(bronnen,indent=2)+'\n')
 frontend=REPO/'.local/integratiecontrole/native-workerbinding';meta=json.loads((frontend/'bronbundel.json').read_text());tools=REPO/'.local/integratiecontrole/font-rij-native/gereedschap/uitgepakt/usr';rows=[]
 env={**os.environ,'PATH':str(tools/'bin')+':/usr/bin:/bin','LD_LIBRARY_PATH':str(tools/'lib/x86_64-linux-gnu'),'GDK_SCALE':'1','GDK_DPI_SCALE':'1','OFFICE_FRAMEBASIS_RESET':'0','OFFICE_MUTATIE':'0','OFFICE_NAV_VARIANT':'E','OFFICE_E_PROFIEL':'0','OFFICE_RENDER_TELLERS':'0','OFFICE_WACHTRIJ_PROBE':'1','OFFICE_PRIVATE_OPT_IN':'0','OFFICE_VERWACHT_MAIN':meta['main']['sha256'],'OFFICE_VERWACHT_EDITORS':meta['editors']['sha256'],'OFFICE_MAIN_PAD':meta['main']['pad'],'OFFICE_EDITORS_PAD':meta['editors']['pad'],'OFFICE_VERWACHT_KERN':meta['kern']['sha256'],'OFFICE_VERWACHT_WORKER':meta['worker']['sha256']}
 for n in ['OFFICE_TEST_JOURNAAL','OFFICE_DOM_KLIK']:env.pop(n,None)
 for i,v in enumerate(['basis','kandidaat','kandidaat','basis'],1):
  controleer(uit)
  for n,h in bronnen.items():assert sha(REPO/n)==h,n
  doel=poging/(str(i)+'-'+v);begin=time.monotonic()
  with(poging/(str(i)+'-'+v+'.log')).open('w')as log:
   q=subprocess.run(['/usr/bin/python3',str(poging/'proef.py'),'--programma',programma[v]['programma'],'--uitvoer',str(doel),'--versie','2026.45.52'],env=env,stdout=log,stderr=subprocess.STDOUT,timeout=450)
  rows.append({'volgorde':i,'variant':v,'code':q.returncode,'duur_s':time.monotonic()-begin,'uitvoer':str(doel),'programma_sha256':programma[v]['sha256']})
  (poging/'ronden.json').write_text(json.dumps({'geslaagd':len(rows)==4 and all(x['code']==0 for x in rows),'volgorde':'ABBA','ronden':rows},indent=2)+'\n')
  if q.returncode:return 1
 controleer(uit);return 0
if __name__=='__main__':raise SystemExit(voer_uit(sys.argv[1],sys.argv[2]))
