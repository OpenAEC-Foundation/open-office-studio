"""Maak twee geïsoleerde actuele proefkopieën; historische pinnen blijven behouden."""
from pathlib import Path
import hashlib,importlib.util,json,shutil,tomllib,sys,difflib,subprocess
ROOT=Path(__file__).resolve().parent;REPO=ROOT.parents[2]
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def afhankelijkheden():
 files=[REPO/'native/Cargo.toml',REPO/'.local/integratiecontrole/native-rust-bronfasen/ronde/rapport.json']
 for folder in ['native/vendor/yrs','native/vendor/docx-parse']:
  files.extend(f for f in(REPO/folder).rglob('*')if f.is_file()and(f.suffix=='.rs'or f.name=='Cargo.toml')and'target'not in f.parts)
 return {str(f.relative_to(REPO)):sha(f)for f in files}
def bereid(uit):
 uit=Path(uit).resolve()
 if uit.exists():raise RuntimeError('Bestaande proefmap behouden: '+str(uit))
 hist=REPO/'native/onderzoek/writer-replicacache';spec=importlib.util.spec_from_file_location('historische_transformatie',hist/'voorbereiden.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
 pins={str(f.relative_to(REPO)):sha(f)for f in [hist/'voorbereiden.py',hist/'cachecontroles.rs',hist.parent/'writer-encodercache/cache.rs',hist.parent/'writer-invoerfasen/src/main.rs',hist.parent/'writer-invoerfasen/Cargo.lock']}
 # Gebruik alleen de zuivere transformaties, nooit de historische bereid()/bouwen().
 wp=tomllib.loads((REPO/'native/Cargo.toml').read_text())['workspace'];uit.mkdir(parents=True)
 bewijs={'basis_bestanden':{},'historische_pinnen':pins,'varianten':{},'testfixtures':{},'productwijziging':False}
 # De kern-testbuild compileert ook niet-geselecteerde tests met include_bytes!.
 # Gebruik hun gelijknamige fixtures uit de lokale pakketbron, geen vervangers.
 fixtures=[
  ('betteroffice-ooxml-text','tests/fonts/LiberationSans-Regular.ttf','vendor/ooxml-text/tests/fonts/LiberationSans-Regular.ttf'),
  ('betteroffice-docx-raster','tests/assets/Carlito-Regular.ttf','vendor/docx-raster/tests/assets/Carlito-Regular.ttf'),
  ('betteroffice-docx','tests/corpus/fixtures/wordprocessingml-comprehensive.docx','vendor/betteroffice-docx/tests/corpus/fixtures/wordprocessingml-comprehensive.docx'),
  ('betteroffice-docx','tests/corpus/fixtures/betteroffice-demo.docx','apps/demo/public/betteroffice-demo.docx')]
 for pakket,rel,doelpad in fixtures:
  gevonden=list((Path.home()/'.cargo/registry/src').glob('*/'+pakket+'-0.5.1/'+rel))
  if len(gevonden)!=1:raise RuntimeError('Testfixture ontbreekt of is niet eenduidig: '+pakket+'/'+rel)
  bewijs['testfixtures'][doelpad]={'bron':str(gevonden[0]),'sha256':sha(gevonden[0])}
 for naam in ['basis','kandidaat']:
  doel=uit/naam;doel.mkdir()
  for bron,rel in [(REPO/'native/vendor/docx-edit','vendor/docx-edit'),(REPO/'native/crates/office-writer-plakken','vendor/office-writer-plakken')]:
   shutil.copytree(bron,doel/rel)
   for f in bron.rglob('*'):
    if f.is_file():bewijs['basis_bestanden'][str(f.relative_to(REPO))]=sha(f)
  for rel,v in bewijs['testfixtures'].items():
   f=doel/rel;f.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(v['bron'],f)
  manifest=doel/'vendor/office-writer-plakken/Cargo.toml';tekst=manifest.read_text()
  for groep in ['package','dependencies']:
   for k,v in wp[groep].items():
    anker=k+'.workspace = true'
    if anker not in tekst:continue
    waarde=json.dumps(v)if not isinstance(v,dict)else'{ '+', '.join(n+' = '+json.dumps(x)for n,x in v.items())+' }'
    tekst=tekst.replace(anker,k+' = '+waarde)
  if '.workspace = true'in tekst:raise RuntimeError('Onbekende workspace-erfenis')
  manifest.write_text(tekst)
  if naam=='kandidaat':
   f=doel/'vendor/docx-edit/src/deterministic.rs';f.write_text(m.encodercode(f.read_text(),(hist.parent/'writer-encodercache/cache.rs').read_text()))
   f=doel/'vendor/docx-edit/src/clipboard_batch.rs';f.write_text(m.replicacode(f.read_text()))
   f=doel/'vendor/docx-edit/src/lib.rs';s=f.read_text();f.write_text(m.vervang(s,'    pub fn encode_state_vector_v1(&self) -> Vec<u8> {','    pub(crate) fn encode_state_cached_v1(&self, cache:&mut deterministic::WaardeCache)->Vec<u8> {\n        deterministic::encode_state_cached_v1(&self.doc.transact(),cache)\n    }\n\n    pub fn encode_state_vector_v1(&self) -> Vec<u8> {'))
   f=doel/'vendor/office-writer-plakken/src/bronspiegel.rs';f.write_text(m.spiegelcode(f.read_text())+'\n'+(hist/'cachecontroles.rs').read_text())
  cargo='''[package]
name = "office-writer-invoerprofiel"
version = "0.1.0"
edition = "2024"
publish = false
[workspace]
members = ["vendor/docx-edit"]
[[bin]]
name = "office-writer-invoerprofiel"
path = "src/main.rs"
[dependencies]
office-writer-plakken = { path = "vendor/office-writer-plakken" }
serde_json = { version = "1", features = ["raw_value", "float_roundtrip"] }
[profile.release]
opt-level = 3
lto = "thin"
codegen-units = 8
[patch.crates-io]
betteroffice-docx-edit = { path = "vendor/docx-edit" }
'''+f'betteroffice-docx-parse = {{ path = {json.dumps(str(REPO/"native/vendor/docx-parse"))} }}\nyrs = {{ path = {json.dumps(str(REPO/"native/vendor/yrs"))} }}\n'
  (doel/'Cargo.toml').write_text(cargo);(doel/'src').mkdir();shutil.copy2(hist.parent/'writer-invoerfasen/src/main.rs',doel/'src/main.rs');shutil.copy2(hist.parent/'writer-invoerfasen/Cargo.lock',doel/'Cargo.lock')
  # Workspace-testafhankelijkheden horen vóór het vastzetten van bronhashes
  # in het eigen lockbestand. Bestaande pakketversies blijven vastgezet.
  vast=tomllib.loads((doel/'Cargo.lock').read_text())['package']
  opdracht=[str(Path.home()/'.cargo/bin/cargo'),'metadata','--offline','--format-version','1','--manifest-path',str(doel/'Cargo.toml')]
  with (uit/('resolutie-'+naam+'.log')).open('w') as log:
   subprocess.run(opdracht,stdout=log,stderr=subprocess.STDOUT,check=True)
  actueel=tomllib.loads((doel/'Cargo.lock').read_text())['package']
  sleutels=lambda pakketten:{(x['name'],x['version'],x.get('source')):x.get('checksum')for x in pakketten}
  assert sleutels(vast).items()<=sleutels(actueel).items(),'Bestaande lockversies gewijzigd'
  bewijs['varianten'][naam]={str(f.relative_to(doel)):sha(f)for f in doel.rglob('*')if f.is_file()}
 veranderingen=[];patch=[]
 for n,h in bewijs['varianten']['basis'].items():
  if bewijs['varianten']['kandidaat'][n]!=h:
   veranderingen.append(n);patch.extend(difflib.unified_diff((uit/'basis'/n).read_text().splitlines(True),(uit/'kandidaat'/n).read_text().splitlines(True),fromfile='a/'+n,tofile='b/'+n))
 assert set(veranderingen)=={'vendor/docx-edit/src/deterministic.rs','vendor/docx-edit/src/clipboard_batch.rs','vendor/docx-edit/src/lib.rs','vendor/office-writer-plakken/src/bronspiegel.rs'}
 bewijs['gewijzigde_bestanden']=veranderingen;(uit/'kandidaat.patch').write_text(''.join(patch));(uit/'bronnen.json').write_text(json.dumps(bewijs,indent=2)+'\n');(uit/'afhankelijkheden.json').write_text(json.dumps(afhankelijkheden(),indent=2)+'\n');return bewijs
if __name__=='__main__':print(json.dumps({'voorbereid':True,'wijzigingen':bereid(sys.argv[1])['gewijzigde_bestanden']}))
