"""Voer directe cachegevallen en de behouden encoderselectie offline uit."""
from pathlib import Path
import fcntl,hashlib,json,os,re,shutil,subprocess,sys,time
ROOT=Path(__file__).resolve().parent;REPO=ROOT.parents[2]
sys.path.insert(0,str(ROOT.parent/'writer-encodercache-actueel'))
from controleren import controleer
def controle(uit):
 controleer(uit);b=json.loads((uit/'bronnen.json').read_text());v=b['directe_proeven'];test=(REPO/v['testbron']).read_bytes()
 assert hashlib.sha256(test).hexdigest()==v['testbron_sha256']
 f=(uit/'kandidaat/vendor/docx-edit/src/deterministic.rs').read_bytes()
 assert f.endswith(b'\n'+test)
 assert hashlib.sha256(f[:-len(test)-1]).hexdigest()==v['vorige_kandidaat_prefix_sha256']
 assert test.startswith(b'#[cfg(test)]\nmod cacheproeven_direct {')
def voer_uit(uit):
 uit=Path(uit).resolve();controle(uit);poging=uit/'toetspogingen'/str(time.time_ns());poging.mkdir(parents=True)
 verslag={'geslaagd':False,'Rust_tests_groen':False,'vrije_bytes':shutil.disk_usage(uit).free,'minimum_bytes':4*1024**3,'opdrachten':[]}
 def bewaar():(poging/'rapport.json').write_text(json.dumps(verslag,indent=2)+'\n')
 if verslag['vrije_bytes']<verslag['minimum_bytes']:
  verslag['status']='niet_gestart_onvoldoende_vrije_ruimte';bewaar();return 2
 slot=(uit/'bouwslot').open('w');fcntl.flock(slot,fcntl.LOCK_EX|fcntl.LOCK_NB)
 env={**os.environ,'PATH':str(Path.home()/'.cargo/bin')+':'+os.environ['PATH'],'CARGO_NET_OFFLINE':'true','CARGO_BUILD_JOBS':'2','CARGO_TARGET_DIR':str(uit/'targets/kandidaat')}
 base=['cargo','test','--release','--locked','--offline','--manifest-path',str(uit/'kandidaat/Cargo.toml'),'-p','betteroffice-docx-edit','--lib','deterministic::']
 def run(cmd,naam):
  if shutil.disk_usage(uit).free<verslag['minimum_bytes']:raise RuntimeError('Geen volgende opdracht onder de bouwvloer')
  with(poging/(naam+'.log')).open('w')as log:q=subprocess.run(cmd,stdout=log,stderr=subprocess.STDOUT,env=env,timeout=1800)
  verslag['opdrachten'].append({'naam':naam,'code':q.returncode});bewaar()
  if q.returncode:raise RuntimeError('Afgekeurd: '+naam)
  return(poging/(naam+'.log')).read_text()
 try:
  lijst=run(base+['--','--list'],'lijst');namen={s[:-6]for s in lijst.splitlines()if s.endswith(': test')}
  nieuw={s for s in namen if s.startswith('deterministic::cacheproeven_direct::')}
  bestaand=namen-nieuw
  # De oorspronkelijke elf namen volgen uit de behouden Rust-testfuncties.
  bron=(uit/'basis/vendor/docx-edit/src/deterministic.rs').read_text()
  verwacht={'deterministic::tests::'+s for s in re.findall(r'#\[test\]\s+fn\s+(\w+)\(',bron)}
  sortering=(uit/'basis/vendor/docx-edit/src/deterministic/sorteringproeven.rs').read_text()
  verwacht|={'deterministic::sorteringproeven::'+s for s in re.findall(r'#\[test\]\s+fn\s+(\w+)\(',sortering)}
  assert bestaand==verwacht and len(bestaand)==12 and len(nieuw)==7 and namen==bestaand|nieuw
  log=run(base+['--','--nocapture'],'regressies')
  assert '19 passed; 0 failed; 0 ignored; 0 measured; 972 filtered out'in log
  controle(uit)
  verslag.update(geslaagd=True,Rust_tests_groen=True,status='directe_cache_en_encoderselectie_groen',testnamen=sorted(namen),directe_tests=7,bestaande_encoderselectie=12,uitgefilterd=972)
  bewaar();return 0
 except Exception as fout:
  verslag.update(status='afgekeurd',fout=repr(fout));bewaar();raise
if __name__=='__main__':raise SystemExit(voer_uit(sys.argv[1]))
