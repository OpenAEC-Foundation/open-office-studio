"""Controleer bronbinding en scheiding; dit voert geen Rust-proeven uit."""
from pathlib import Path
import hashlib,json,sys
REPO=Path(__file__).resolve().parents[3]
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def controleer(uit):
 uit=Path(uit).resolve();b=json.loads((uit/'bronnen.json').read_text())
 for rel,v in b.get('testfixtures',{}).items():
  assert sha(Path(v['bron']))==v['sha256'],rel
  for variant in ['basis','kandidaat']:assert sha(uit/variant/rel)==v['sha256'],(variant,rel)
 for n,h in json.loads((uit/'afhankelijkheden.json').read_text()).items():assert sha(REPO/n)==h,n
 for n,h in (b['basis_bestanden']|b['historische_pinnen']).items():assert sha(REPO/n)==h,n
 for variant,files in b['varianten'].items():
  actual={str(f.relative_to(uit/variant)):sha(f)for f in(uit/variant).rglob('*')if f.is_file()}
  assert actual==files,variant
 base=uit/'basis/vendor/docx-edit/src';cand=uit/'kandidaat/vendor/docx-edit/src'
 old=(base/'clipboard_batch.rs').read_text();new=(cand/'clipboard_batch.rs').read_text();start=old.index('    let cached = cached.filter');end=old.index('    let reused = cached.is_some();')
 assert old[start:end]in new
 for guard in ['if doc.holds_pending_update()','StateVector::decode_v1(&vector)','if snapshot.len() > max_source_bytes']:
  assert guard in old and guard in new
 a=(base/'deterministic.rs').read_text();c=(cand/'deterministic.rs').read_text();anchor='#[derive(Default)]\nstruct CountingEncoderV1';assert c.split(anchor)[1].startswith(a.split(anchor)[1])
 assert 'if txn.store().pending_update().is_some() || txn.store().pending_ds().is_some()'in c and 'return encode_state_as_update_v1(txn,&StateVector::default())'in c
 assert '(c.doc,c.encoding_cache)'in new and 'WaardeCache::nieuw(32*1024*1024)'in new
 spiegel=(uit/'kandidaat/vendor/office-writer-plakken/src/bronspiegel.rs').read_text();assert '.saturating_add(self.voorstel.as_ref().map_or(0,|p|p.encoding_cache_bytes()))'in spiegel and 'cachegewicht_wordt_geteld_en_na_afgekeurde_vector_vrijgegeven'in spiegel
 assert set(b['gewijzigde_bestanden'])=={'vendor/docx-edit/src/deterministic.rs','vendor/docx-edit/src/clipboard_batch.rs','vendor/docx-edit/src/lib.rs','vendor/office-writer-plakken/src/bronspiegel.rs'}
 return {'broncontroles_groen':True,'varianten':2,'gewijzigde_bestanden':4,'Rust_uitgevoerd':False,'byte_vector_pending_geheugen_gedrag_bewezen':False}
if __name__=='__main__':print(json.dumps(controleer(sys.argv[1]),indent=2))
