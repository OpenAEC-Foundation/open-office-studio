"""Maak een afzonderlijke frontend voor de proef met een begrensd invoervenster."""
from pathlib import Path
import hashlib
import json
import shutil
import sys

REPO = Path(__file__).resolve().parents[3]
LOKAAL = REPO / ".local/integratiecontrole"
BASIS = LOKAAL / "native-workerbinding"
ANKER = 'let gt={text:ne,first:ye,last:ye};$e(async()=>{Ne.current===gt'
# De extra wachtrijtaak loopt vóór de bestaande selectie-, sessie- en mutatiecontroles.
WACHT = """if(U&&!Re&&oe.current?.hasPending()){
  oe.current.enqueue(()=>{
    if(Ne.current===gt && gt.text.length>ne.length)
      return new Promise(klaar=>setTimeout(klaar,32));
  },false);
}"""


def voorbereiden(uit):
    meta = json.loads((BASIS / "bronbundel.json").read_text())
    uit.mkdir(parents=True, exist_ok=False)
    dist = uit / "dist"
    shutil.copytree(BASIS / "dist", dist)
    assert {str(p.relative_to(dist)) for p in dist.rglob("*") if p.is_file()} == set(meta["manifest"])
    for naam, item in meta["manifest"].items():
        assert hashlib.sha256((dist / naam).read_bytes()).hexdigest() == item["sha256"]
    editor = dist / meta["editors"]["pad"]
    bron = editor.read_bytes()
    assert bron.count(ANKER.encode()) == 1
    nieuw = bron.replace(ANKER.encode(), ANKER.replace(';$e(', ';' + WACHT + '$e(').encode())
    editor.write_bytes(nieuw)
    alternatief = dict(pad=meta["editors"]["pad"], bytes=len(nieuw), sha256=hashlib.sha256(nieuw).hexdigest())
    (uit / "editors.json").write_text(json.dumps(alternatief, indent=2) + "\n")


if __name__ == "__main__":
    voorbereiden(Path(sys.argv[1]).resolve())
