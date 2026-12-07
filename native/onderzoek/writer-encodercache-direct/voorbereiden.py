"""Voeg uitsluitend cfg(test)-proeven toe aan een nieuwe actuele kandidaatkopie."""
from pathlib import Path
import hashlib,importlib.util,json,sys
ROOT=Path(__file__).resolve().parent;REPO=ROOT.parents[2]
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def bereid(uit):
 uit=Path(uit).resolve()
 vorige=REPO/'.local/integratiecontrole/encodercache-actueel-werkruimte-v3'
 spec=importlib.util.spec_from_file_location('actuele_voorbereiding',ROOT.parent/'writer-encodercache-actueel/voorbereiden.py')
 m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);b=m.bereid(uit)
 oud=json.loads((vorige/'bronnen.json').read_text())
 assert b['varianten']==oud['varianten'],'De nieuwe kopie moet exact aan de vorige bronkopie zijn'
 rel='vendor/docx-edit/src/deterministic.rs';f=uit/'kandidaat'/rel;prefix=f.read_bytes();tests=(ROOT/'regressies.rs').read_bytes()
 assert tests.startswith(b'#[cfg(test)]\nmod cacheproeven_direct {') and b'mod cacheproeven_direct'not in prefix
 f.write_bytes(prefix+b'\n'+tests)
 b['varianten']['kandidaat'][rel]=sha(f)
 b['directe_proeven']={'vorig_manifest_sha256':sha(vorige/'bronnen.json'),'vorige_kandidaat_prefix_sha256':hashlib.sha256(prefix).hexdigest(),'testbron':str((ROOT/'regressies.rs').relative_to(REPO)),'testbron_sha256':sha(ROOT/'regressies.rs'),'tests':7,'productcode_gewijzigd':False}
 (uit/'bronnen.json').write_text(json.dumps(b,indent=2)+'\n')
 deps=json.loads((uit/'afhankelijkheden.json').read_text())
 for bron in [ROOT/'regressies.rs',ROOT/'voorbereiden.py',ROOT/'uitvoeren.py',vorige/'bronnen.json']:
  deps[str(bron.relative_to(REPO))]=sha(bron)
 (uit/'afhankelijkheden.json').write_text(json.dumps(deps,indent=2)+'\n')
 return b
if __name__=='__main__':print(json.dumps({'voorbereid':True,'directe_tests':bereid(sys.argv[1])['directe_proeven']['tests']}))
