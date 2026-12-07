"""Koppel de invoer aan de gemeten IPC-, mutatie- en workergrenzen."""
from collections import Counter
import hashlib
import json
from pathlib import Path
from statistics import median
import sys
from xml.etree import ElementTree as ET
from zipfile import ZipFile

from PIL import Image
from meten import BASIS_SHA, REPO, sha

# Vastgelegd op de eerste basisronde van de eerdere desktopvergelijking.
PROEF_SHA = "e112fdd596f60c0c998f2f6214023fd34aef46c9b5ac5113e6c4230be541f073"
DOCUMENTCROP_SHA = "ef9121f0812c237ef95920119bd292ef2ce1c2f9f792b230539bbb0441769456"


def lees(pad):
    return json.loads(pad.read_text())


def bereik(waarden):
    return {"minimum": min(waarden), "mediaan": median(waarden), "maximum": max(waarden)}


def document(pad):
    ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    with ZipFile(pad) as z:
        xml = ET.fromstring(z.read("word/document.xml"))
        return ("".join(t.text or "" for t in xml.findall(".//w:t", ns)),
                [ET.tostring(t) for t in xml.findall(".//w:tbl", ns)],
                z.read("word/styles.xml"), z.read("word/settings.xml"))


def controleer(root, nummer):
    mapje = root / nummer
    verslag = lees(mapje / "rapport.json")
    assert verslag["geslaagd"] and not any(verslag["fouten"].values())
    assert verslag["programma_sha256"] == verslag["startprogramma_sha256"] == BASIS_SHA
    assert verslag["script_sha256"] == PROEF_SHA == sha(root / "proef.py")
    assert verslag["probe_sha256"] == sha(root / "probe-actueel.js")
    assert all(verslag["wachtrij_herstel"].values()) and not verslag["profiel_aan"]
    selectie = verslag["selectie"]["waarde"]
    assert selectie["anchor"]["paraId"] == selectie["head"]["paraId"]
    assert abs(selectie["anchor"]["offset"] - selectie["head"]["offset"]) == 8
    fixture = REPO / "docs/tests/writer-rust-plakbatch/bron-128-tabellen.docx"
    assert sha(fixture) == sha(mapje / "Ontwerpnotitie.docx")
    bron, tabellen, stijlen, instellingen = document(fixture)
    tekst = verslag["invoer"]
    assert len(tekst) == 1110 and tekst.isascii() and len(tabellen) == 128
    assert document(mapje / "bewaard.docx") == (bron + tekst, tabellen, stijlen, instellingen)
    assert verslag["undo_groepen"] and len(verslag["werkelijke_grepen"]) == 27
    with Image.open(mapje / "selectie-gereed.png") as beeld:
        vak = (300, 184, 1430, 979)
        assert beeld.size == (1440, 1000)
        assert hashlib.sha256(beeld.convert("RGB").crop(vak).tobytes()).hexdigest() == DOCUMENTCROP_SHA

    return {**meet_wachtrij(mapje, verslag), "documentcrop_rgb_exact": True, "undo_groepen": verslag["undo_groepen"]}


def meet_wachtrij(mapje, verslag):
    tekst = verslag["invoer"]
    opname = lees(mapje / "wachtrij-invoer.json")
    batches = opname["batches"]
    rust = verslag["rust_invoermeting"]
    assert not opname["dropped"] and not rust["overgeslagen"]
    assert len({b["id"] for b in batches}) == len(batches) == len(rust["monsters"])
    assert all(m["pogingen"] == 1 and m["uitkomst"] == "rust" for m in rust["monsters"])
    assert all(b["ascii"] and b["lengte"] > 0 and b["schema"] == 2 and b["status"] == 200 for b in batches)
    lengten = [b["lengte"] for b in batches]
    assert sum(lengten) == len(tekst)
    events = opname["events"]
    mutaties = [e for e in events if e["method"] == "applyLocalUpdate"]
    updates = [e for e in events if e.get("type") == "applyUpdate"]
    assert len(mutaties) == len(updates) == len(batches)
    lettertypen = [e for e in events if e.get("type") == "fontRequirements"]
    fonts_per_mutatie = Counter()
    for i, (b, m, u) in enumerate(zip(batches, mutaties, updates)):
        assert m["ok"] and b["start"] <= b["antwoord"] <= m["begin"] <= u["t"] <= m["end"]
        if i + 1 < len(batches):
            volgende = batches[i + 1]
            assert m["end"] <= volgende["start"]
            assert b["positie"] + b["lengte"] == volgende["positie"]
        grens = mutaties[i + 1]["begin"] if i + 1 < len(mutaties) else opname["einde"]
        fonts_per_mutatie[sum(m["begin"] <= f["t"] < grens for f in lettertypen)] += 1

    open_fonts = {}
    wachttijden = []
    piek = 0
    frames = []
    for e in events:
        if e["method"] not in ("worker-request", "worker-answer"):
            continue
        sleutel = (e["worker"], e["id"])
        if e.get("type") == "fontRequirements":
            assert sleutel not in open_fonts
            open_fonts[sleutel] = e["t"]
            piek = max(piek, len(open_fonts))
        if e["method"] == "worker-answer":
            if sleutel in open_fonts:
                assert e["ok"]
                wachttijden.append(e["t"] - open_fonts.pop(sleutel))
            if e["frame"]:
                frames.append(e["t"] - mutaties[-1]["end"])
    assert not open_fonts and len(wachttijden) == len(lettertypen)
    return {
        "batches": len(batches), "tekens": sum(lengten), "batchlengte": bereik(lengten),
        "lengtehistogram": dict(sorted(Counter(lengten).items())),
        "headers_onderling_ms": bereik([b["antwoord"] - a["antwoord"] for a, b in zip(batches, batches[1:])]),
        "aanvraag_tot_headers_ms": bereik([b["antwoord"] - b["start"] for b in batches]),
        "headers_tot_mutatie_ms": bereik([m["begin"] - b["antwoord"] for b, m in zip(batches, mutaties)]),
        "applyUpdate": len(updates), "fontRequirements": len(lettertypen),
        "fontvragen_per_mutatievenster_histogram": dict(fonts_per_mutatie),
        "piek_onbeantwoorde_fontvragen": piek, "fontvraag_tot_ontvangen_antwoord_ms": bereik(wachttijden),
        "frameantwoorden_tov_laatste_mutatie_ms": frames,
    }


if __name__ == "__main__":
    print(json.dumps([controleer(Path(sys.argv[1]), n) for n in ("1", "2")], indent=2))
