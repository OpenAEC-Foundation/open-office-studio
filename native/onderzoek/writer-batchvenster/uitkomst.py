"""Verifieer afzonderlijk de snelle invoerreeks en de direct opgeslagen DOCX."""
import hashlib
import json
from pathlib import Path
import sys
from PIL import Image

HIER = Path(__file__).resolve().parent
sys.path.insert(0, str(HIER.parent / "writer-batchcadans"))
from controleren import DOCUMENTCROP_SHA, document, lees, meet_wachtrij
from meten import BASIS_SHA, REPO, sha


def controleren(poging, kandidaat_sha, editors_sha):
    fixture = REPO / "docs/tests/writer-rust-plakbatch/bron-128-tabellen.docx"
    bron, *onderdelen = document(fixture)
    assert len(onderdelen[0]) == 128
    resultaten = []
    for naam in ["1-basis", "2-venster", "3-venster", "4-basis"]:
        mapje = poging / naam
        r = lees(mapje / "rapport.json")
        basis = naam.endswith("basis")
        assert r["programma_sha256"] == r["startprogramma_sha256"] == (BASIS_SHA if basis else kandidaat_sha)
        assert r["editors_runtime"]["sha256"] == (
            "7789971cecc226c4c0dd0a804f1071e7241e0a3c1610a15491ae37cebf5c94c9" if basis else editors_sha)
        assert r["script_sha256"] == sha(poging / "proef.py") and r["probe_sha256"] == sha(poging / "probe-actueel.js")
        assert all(r["wachtrij_herstel"].values()) and not r["profiel_aan"]
        assert len(r["invoer"]) == 1110 and r["undo_groepen"] and len(r["werkelijke_grepen"]) == 27
        assert document(mapje / "bewaard.docx") == (bron + r["invoer"], *onderdelen)
        assert sha(mapje / "voor-bewaren.docx") == sha(fixture)
        with Image.open(mapje / "selectie-gereed.png") as im:
            assert im.size == (1440, 1000)
            assert hashlib.sha256(im.convert("RGB").crop((300,184,1430,979)).tobytes()).hexdigest() == DOCUMENTCROP_SHA
        q = meet_wachtrij(mapje, r)
        sel = r["selectie"]["waarde"]
        assert sel["anchor"]["paraId"] == sel["head"]["paraId"]
        assert abs(sel["anchor"]["offset"] - sel["head"]["offset"]) == 8
        selectierij = lees(mapje / "wachtrij-selectie.json")
        assert not selectierij["batches"] and not selectierij["dropped"]
        begintijd = r["wachtrij_markers"]["selectieBegin"]
        eindtijd = begintijd + r["selectie"]["begin_tot_bron_en_twee_raf_ms"]
        werk = [{"richting": e["method"], "type": e["type"], "id": e["id"], "frame": e["frame"],
                 "na_begin_ms": e["t"] - begintijd} for e in selectierij["events"]
                if e["method"].startswith("worker-") and begintijd <= e["t"] <= eindtijd]
        eindtekst = bron + r["invoer"] + "qabcdefghijklmnopqrstuvwxy" + "einde"
        opgeslagen, *overig = document(mapje / "Ontwerpnotitie.docx")
        assert overig == onderdelen
        bewaard = opgeslagen == eindtekst
        resultaten.append({"ronde": naam, **q, "invoer_ms": r["meting"]["begin_tot_frame_ms"],
                           "selectie_ms": r["selectie"]["begin_tot_bron_en_twee_raf_ms"],
                           "worker_tijdens_selectie": werk, "gemengd": r.get("gemengd"), "fout": r.get("fout"),
                           "geslaagd": r["geslaagd"], "direct_bewaard_exact": bewaard,
                           "gemengde_staart": opgeslagen[-45:], "eindbeeld_crop_exact": True})
        if r["geslaagd"]:
            assert bewaard and r["gemengd"]["direct_ctrl_s_exact"] and not any(r["fouten"].values())
    return resultaten


if __name__ == "__main__":
    print(json.dumps(controleren(Path(sys.argv[1]), *sys.argv[2:]), indent=2))
