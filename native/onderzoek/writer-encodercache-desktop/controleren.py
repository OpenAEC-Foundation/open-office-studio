"""Controleer de bronbinding van het private desktopduo, zonder acceptatieclaim."""
from pathlib import Path
import json,sys
from voorbereiden import REPO,sha,manifest,controleer_kern
def controleer(uit):
 uit=Path(uit).resolve();b=json.loads((uit/'bronnen.json').read_text());kern=Path(b['kernbron']);controleer_kern(kern)
 assert sha(kern/'bronnen.json')==b['kernmanifest_sha256']
 for n,h in b['origineel'].items():assert sha(REPO/n)==h,n
 for v,m in b['varianten'].items():assert manifest(uit/v)==m,v
 meta=Path(b['frontend']).parent/'bronbundel.json';assert sha(meta)==b['frontend_manifest_sha256']
 m=json.loads(meta.read_text());assert len(m['manifest'])==529
 for n,v in m['manifest'].items():assert sha(Path(b['frontend'])/n)==v['sha256'],n
 return {'bronbinding_groen':True,'frontend_bestanden':529,'private_varianten':2,'functionele_visuele_acceptatie':False}
if __name__=='__main__':print(json.dumps(controleer(sys.argv[1]),indent=2))
