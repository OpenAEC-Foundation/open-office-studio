"""Maak twee private Tauri-kopieën met één gedeelde, behouden frontend."""
from pathlib import Path
import hashlib,importlib.util,json,shutil,sys,subprocess
ROOT=Path(__file__).resolve().parent;REPO=ROOT.parents[2]
spec=importlib.util.spec_from_file_location('encodercache_kerncontrole',ROOT.parent/'writer-encodercache-actueel/controleren.py')
kerncontrole=importlib.util.module_from_spec(spec);spec.loader.exec_module(kerncontrole)
controleer_kern=kerncontrole.controleer
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def manifest(map):
 return {str(f.relative_to(map)):sha(f)for f in map.rglob('*')if f.is_file()and not str(f.relative_to(map)).startswith('src-tauri/gen/')}
def bereid(uit):
 uit=Path(uit).resolve()
 if uit.exists():raise RuntimeError('Bestaande proefmap behouden: '+str(uit))
 bron=REPO/'.local/integratiecontrole/encodercache-actueel-werkruimte-v3';controleer_kern(bron)
 frontend=REPO/'.local/integratiecontrole/native-workerbinding';meta=json.loads((frontend/'bronbundel.json').read_text())
 for n,v in meta['manifest'].items():assert sha(frontend/'dist'/n)==v['sha256'],n
 uit.mkdir(parents=True)
 verslag={'kernbron':str(bron),'kernmanifest_sha256':sha(bron/'bronnen.json'),'frontend':str(frontend/'dist'),'frontend_manifest_sha256':sha(frontend/'bronbundel.json'),'frontend_bestanden':529,'metadata_platform':'x86_64-unknown-linux-gnu','origineel':{},'varianten':{},'gen_uitgesloten':'Alleen src-tauri/gen is gegenereerde private uitvoer; andere bron- en lockbestanden blijven exact.'}
 for variant in ['basis','kandidaat']:
  doel=uit/variant;shutil.copytree(REPO/'src-tauri',doel/'src-tauri')
  for f in (REPO/'src/i18n/locales').rglob('desktop.json'):
   rel=f.relative_to(REPO);d=doel/rel;d.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(f,d)
  (doel/'src').mkdir(exist_ok=True);shutil.copy2(REPO/'src/formaten.json',doel/'src/formaten.json')
  for n,h in manifest(doel).items():
   assert sha(REPO/n)==h,n;verslag['origineel'][n]=h
  f=doel/'src-tauri/Cargo.toml';tekst=f.read_text()
  for oud,nieuw in [('../native/crates/office-writer-plakken',bron/variant/'vendor/office-writer-plakken'),('../native/vendor/docx-edit',bron/variant/'vendor/docx-edit'),('../native/vendor/docx-parse',REPO/'native/vendor/docx-parse'),('../native/vendor/yrs',REPO/'native/vendor/yrs')]:
   assert tekst.count('"'+oud+'"')==1,oud;tekst=tekst.replace('"'+oud+'"',json.dumps(str(nieuw)))
  f.write_text(tekst);verslag['varianten'][variant]=manifest(doel)
  with(uit/('metadata-'+variant+'.log')).open('w')as log:
   subprocess.run([str(Path.home()/'.cargo/bin/cargo'),'metadata','--locked','--offline','--filter-platform','x86_64-unknown-linux-gnu','--format-version','1','--manifest-path',str(f)],stdout=log,stderr=subprocess.STDOUT,check=True)
  assert verslag['varianten'][variant]==manifest(doel)
 verschillen=[n for n,h in verslag['varianten']['basis'].items()if verslag['varianten']['kandidaat'][n]!=h]
 assert verschillen==['src-tauri/Cargo.toml'];verslag['app_verschillen']=verschillen
 (uit/'bronnen.json').write_text(json.dumps(verslag,indent=2)+'\n');return verslag
if __name__=='__main__':print(json.dumps({'voorbereid':True,'varianten':list(bereid(sys.argv[1])['varianten'])}))
