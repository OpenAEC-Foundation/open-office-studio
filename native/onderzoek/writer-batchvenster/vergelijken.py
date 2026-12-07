"""Voer de twee native varianten in vier nieuwe processen uit."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import time

HIER = Path(__file__).resolve().parent
sys.path.insert(0, str(HIER.parent / "writer-batchcadans"))
from meten import BASIS_SHA, BOUW, LOKAAL, PROEF, REPO, omgeving, sha


def uitvoeren(uit):
    basis = BOUW / "open-office-studio-basis"
    assert sha(basis) == BASIS_SHA
    for naam, waarde in json.loads((PROEF / "proefbronnen.json").read_text()).items():
        assert sha(REPO / naam) == waarde
    poging = uit / str(time.time_ns())
    poging.mkdir()
    print(poging, flush=True)
    bron = (PROEF / "proef.py").read_text()
    anker = "                r['geslaagd']=True"
    assert bron.count(anker) == 1
    extra = "                from gemengd import controle\n                r['gemengd']={}\n                await controle(p,toets,bron,r['gemengd'])\n                r['fouten']=await p.fouten();assert not any(r['fouten'].values())\n"
    (poging / "proef.py").write_text(bron.replace(anker, extra + anker))
    shutil.copyfile(HIER / "gemengd.py", poging / "gemengd.py")
    probe = (PROEF / "probe-actueel.js").read_text().strip()
    ipc = (HIER.parent / "writer-batchcadans/ipc.js").read_text()
    (poging / "probe-actueel.js").write_text("(() => {const ijking = " + probe + ";\n" + ipc + ";\nreturn ijking;})()")
    uitval = []
    for nr, variant in enumerate(["basis", "venster", "venster", "basis"], 1):
        programma = basis if variant == "basis" else uit / "open-office-studio"
        meta = json.loads((LOKAAL / "native-workerbinding/bronbundel.json").read_text())
        if variant == "venster":
            meta["editors"] = json.loads((uit / "editors.json").read_text())
        doel = poging / f"{nr}-{variant}"
        with doel.with_suffix(".log").open("x") as log:
            resultaat = subprocess.run([sys.executable, str(poging / "proef.py"), "--programma",
                                        str(programma), "--uitvoer", str(doel), "--versie", "2026.45.52"],
                                       env=omgeving(meta), stdout=log, stderr=subprocess.STDOUT, timeout=450)
        # Bewaar ook beide varianten als de bewaar-/selectieproef wordt afgekeurd.
        print(doel.name, resultaat.returncode, flush=True)
        if resultaat.returncode:
            uitval.append(doel.name)
            if not (doel / "wachtrij-invoer.json").exists():
                break
    if uitval:
        raise SystemExit("Native proef afgekeurd: " + ", ".join(uitval))


if __name__ == "__main__":
    uitvoeren(Path(sys.argv[1]).resolve())
