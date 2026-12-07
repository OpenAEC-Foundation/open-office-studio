"""Controleer documentbehoud, workerberichtparen en hun revisies over de fasegrenzen."""
from collections import Counter
import hashlib
import json
from pathlib import Path
import sys
from xml.etree import ElementTree as ET
from zipfile import ZipFile

from PIL import Image, ImageChops

HIER = Path(__file__).resolve().parent
sys.path.insert(0, str(HIER.parent / "writer-batchcadans"))
from controleren import DOCUMENTCROP_SHA, document
from meten import BASIS_SHA, REPO, sha

KANDIDAAT_SHA = "d4276e67dca8798171cda586be11eafdfae970258af75660f31d50bc96587d48"
HEROPEN_SHA = "4cd3e84d287f9e1d05b4a7be727a292ff059ff7a285a16a0170e885ef19b6c67"
INVOER = " FONTMAPPINGPROEF " + "gewone woorden en spaties. " * 40 + " EINDEPROEF."


def lees(f):
    return json.loads(f.read_text())


def beeld(f):
    with Image.open(f) as im:
        assert im.size == (1440, 1000)
        return hashlib.sha256(im.convert("RGB").crop((300, 184, 1430, 979)).tobytes()).hexdigest()


def markering(f):
    # De egale achtergrondkleur van deze acht geselecteerde tekens in het Forge-testbeeld.
    with Image.open(f) as im:
        strook = im.convert("RGB").crop((800, 208, 855, 978))
        verschil = ImageChops.difference(strook, Image.new("RGB", strook.size, (41, 61, 95)))
        rood, groen, blauw = verschil.split()
        masker = ImageChops.lighter(ImageChops.lighter(rood, groen), blauw).point(lambda v: 0 if v else 255)
        vak = masker.getbbox()
        return [vak[0] + 800, vak[1] + 208, vak[2] + 800, vak[3] + 208] if vak else None


def alineas(f):
    ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    with ZipFile(f) as z:
        body = ET.fromstring(z.read("word/document.xml")).find("w:body", ns)
        return ["".join(t.text or "" for t in p.findall(".//w:t", ns)) for p in body.findall("w:p", ns)]


def ronde(d):
    r = lees(d / "rapport.json")
    assert r["geslaagd"] and not any(r["fouten"].values()) and not r["profiel_aan"]
    assert r["script_sha256"] == sha(d.parent / "proef.py")
    assert r["programma_sha256"] == r["startprogramma_sha256"] == (
        BASIS_SHA if d.name.startswith("basis") else KANDIDAAT_SHA)
    fixture = REPO / "docs/tests/writer-rust-plakbatch/bron-128-tabellen.docx"
    heropen = d.name.endswith("heropen")
    assert sha(d / "Ontwerpnotitie.docx") == (HEROPEN_SHA if heropen else sha(fixture))
    begin, *delen = document(fixture)
    assert len(delen[0]) == 128 and document(d / "bewaard.docx") == (begin + INVOER, *delen)
    paras = alineas(fixture)
    paras[-1] += INVOER
    assert alineas(d / "bewaard.docx") == paras
    assert len(r["werkelijke_grepen"]) == 27 and (heropen or r["undo_groepen"] > 0)

    spoor = lees(d / "spoor.json")
    assert spoor["hersteld"] and not spoor["gemist"]
    regels = spoor["regels"]
    grenzen = {e["fase"]: e for e in regels if e["soort"] == "grens"}
    begin_sel = grenzen["selectie"]["selectie"]
    eind_sel = grenzen["naloop"]["selectie"]
    assert begin_sel["anchor"] == begin_sel["head"] == eind_sel["anchor"]
    assert eind_sel == r["selectie"]["waarde"] and eind_sel["head"]["offset"] == eind_sel["anchor"]["offset"] - 8
    assert len({e["versie"] for e in regels if e["fase"] in ("selectie", "naloop")}) == 1
    selectie_toetsen = [e for e in regels if e["fase"] == "selectie" and e["soort"] == "keydown"]
    assert sum(e["toets"] == "ArrowLeft" and e["shift"] for e in selectie_toetsen) == 8
    assert not any(e["soort"] == "keydown" for e in regels if e["fase"] in ("rust", "na_redo_zonder_toets"))
    verzoeken = {}
    antwoorden = {}
    for e in regels:
        if e["soort"] not in ("verzoek", "antwoord") or e["id"] is None:
            continue
        if e["id"] == 0 and e["soort"] == "antwoord":
            continue  # Asynchrone workermeldingen delen nummer nul.
        lijst = verzoeken if e["soort"] == "verzoek" else antwoorden
        k = (e["nr"], e["id"])
        assert k not in lijst
        lijst[k] = e
    paren = []
    for k, v in verzoeken.items():
        if v["fase"] in ("installatie", "typen"):
            continue
        a = antwoorden.get(k)
        if v["type"] in ("sync", "buildPages", "fontRequirements"):
            assert a and a["ok"] and a["t"] >= v["t"] and v["stapel"]
        if v["type"] == "sync":
            assert a["info"]["layoutRevision"] == v["snapshot"]["layoutRevision"] and a["frame"]
        paren.append({"id": k, "opdracht": v["type"], "verzonden_in": v["fase"], "hostversie": v["versie"],
                      "antwoord_in": a["fase"] if a else None, "info": v["info"], "snapshot": v["snapshot"],
                      "pagina": v["pagina"], "antwoordinfo": a["info"] if a else None})
    resultaat = {"variant_route": d.name, "selectie_ms": r["selectie"]["begin_tot_bron_en_twee_raf_ms"],
                 "laatste_hostversie": grenzen["selectie"]["versie"],
                 "werk_tijdens_selectie": dict(Counter(e["type"] for e in regels
                                                       if e["fase"] == "selectie" and e["soort"] == "verzoek")),
                 "berichten_na_typen": paren,
                 "meldingen_id_nul": sum(e["soort"] == "antwoord" and e["id"] == 0 for e in regels), "onbekende_antwoord_ids": sorted(antwoorden.keys() - verzoeken.keys()),
                 "markering": markering(d / "selectie-gereed.png"),
                 "crop": beeld(d / "selectie-gereed.png"), "crop_gelijk_aan_typen": beeld(d / "selectie-gereed.png") == DOCUMENTCROP_SHA}
    if (d / "layout.json").exists():
        layout = lees(d / "layout.json")
        assert not layout["dropped"] and not layout["errors"]
        select = lambda soort: [e for e in layout["rows"] if e["kind"] == soort]
        dispatch = select("sync-dispatch")
        syncs = [v for v in verzoeken.values() if v["type"] == "sync"]
        assert [e["layoutRevision"] for e in dispatch] == [v["snapshot"]["layoutRevision"] for v in syncs]
        gereed = select("sync-result")
        for v, e in zip(syncs, gereed, strict=True):
            a = antwoorden[v["nr"], v["id"]]
            assert e["requestedRevision"] == e["resultRevision"] == a["info"]["layoutRevision"]
            assert e["documentVersion"] == a["info"]["documentVersion"]
        if not heropen:
            eindversie = grenzen["na_redo_zonder_toets"]["versie"]
            einde = grenzen["eindtoets"]["t"]
            # Bind aan versies en objecten; de twee replica's hebben elk hun eigen versienotatie.
            latere_sync = [(k, v) for k, v in verzoeken.items() if v["type"] == "sync"
                           and v["versie"] == eindversie and grenzen["redo"]["t"] <= v["t"] < einde]
            assert len(latere_sync) == 1
            k, v = latere_sync[0]
            a = antwoorden[k]
            revisie = v["snapshot"]["layoutRevision"]
            klaar, = [e for e in select("worker-layout-ready") if e["resultRevision"] == revisie]
            publicatie, = [e for e in select("layout-publish") if e["layout"] == klaar["layout"] and e["final"]]
            assert publicatie["version"] == eindversie and publicatie["pass"] == publicatie["currentPass"]
            frame = [e for e in select("frame-publish") if e["layout"] == klaar["layout"]]
            assert frame and frame[0]["t"] < einde
            paginas = [(pk, pv) for pk, pv in verzoeken.items() if pv["type"] == "buildPages"
                       and v["t"] <= pv["t"] < einde and pv["versie"] == eindversie]
            assert paginas
            for pk, pv in paginas:
                assert pv["info"]["background"] and antwoorden[pk]["info"]["documentVersion"] == a["info"]["documentVersion"]
                assert antwoorden[pk]["info"]["layoutRevision"] == revisie
            resultaat["redo_voor_navigatie"] = {
                "hostversie": eindversie, "worker_documentversie": a["info"]["documentVersion"],
                "sync_id": k, "layoutrevisie": revisie, "layoutpass": publicatie["pass"],
                "epoch": klaar["epoch"], "frameobject": frame[0]["frame"], "sync_fase": v["fase"],
                "paginaopbouw": [{"id": pk, "fase": pv["fase"], "paginas": pv["pagina"]} for pk, pv in paginas]}
        resultaat.update(layout_syncs=len(syncs), beeld_voor=r["beeld_voor"], beeld_na=r["beeld_na"],
                         getoonde_positie=r["getoonde_positie"], markering_na_tonen=markering(d / "selectie-na-tonen.png"), crop_na_tonen=beeld(d / "selectie-na-tonen.png"))
    return resultaat


if __name__ == "__main__":
    mappen = []
    for arg in sys.argv[1:]:
        root = Path(arg)
        routes = ["heropen", "direct"] if (root / "beeldpositie.js").is_file() else ["heropen", "direct", "rust"]
        for variant in ["basis", "venster"]:
            for route in routes:
                mappen.append(root / f"{variant}-{route}")
    if not mappen:
        raise SystemExit("Geef de rondenmap op.")
    print(json.dumps([ronde(d) for d in mappen], indent=2))
