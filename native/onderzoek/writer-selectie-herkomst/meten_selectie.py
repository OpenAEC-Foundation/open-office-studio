"""Vergelijk heropenen met selectie na Undo/Redo, meteen of na een rustige periode."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import time

HIER = Path(__file__).resolve().parent
sys.path.insert(0, str(HIER.parent / "writer-batchcadans"))
from meten import BASIS_SHA, BOUW, LOKAAL, PROEF, REPO, omgeving, sha

VENSTER = LOKAAL / "writer-batchvenster-32"
HEROPEN = VENSTER / "1796646364525828604/1-basis/bewaard.docx"
INSPRONG = "                "


def vervang(bron, oud, nieuw):
    assert bron.count(oud) == 1, oud
    return bron.replace(oud, nieuw)


def harnas(zonder_navigatie=False):
    bron = (PROEF / "proef.py").read_text()
    bron = vervang(bron, "shutil.copyfile(REPO / 'docs/tests/writer-rust-plakbatch/bron-128-tabellen.docx', bron)",
                   "shutil.copyfile(Path(os.environ['SELECTIE_BRON']), bron)")
    start = bron.index(INSPRONG + "r['klokkalibratie']")
    stop = bron.index(INSPRONG + "profiel_start=await start_profiel('selectie')", start)
    geschiedenis = bron[start:stop]
    for merk, grens in [("groepen=0", "undo"), ("for _ in range(groepen):await toets(p,'ctrl+y')", "redo"),
                        ("await toets(p,'ctrl+End')", "eindtoets")]:
        geschiedenis = vervang(geschiedenis, INSPRONG + merk, INSPRONG + f"await p.ev('__selectieFase(\"{grens}\")')\n" + INSPRONG + merk)
    if zonder_navigatie:
        # Laat Redo zijn renderwerk afronden vóór enige volgende fysieke toets.
        anker = INSPRONG + "await p.ev('__selectieFase(\"eindtoets\")')"
        geschiedenis = vervang(geschiedenis, anker, INSPRONG + "await p.ev('__selectieFase(\"na_redo_zonder_toets\")')\n"
                               + INSPRONG + "await asyncio.sleep(2.5)\n" + anker)
    installatie = """assert await p.ev((Path(__file__).parent/'waarnemer.js').read_text())
await p.ev('__selectieFase("typen")')
"""
    rust = """if os.environ['SELECTIE_ROUTE']=='heropen':
    assert await p.ev('tekst().endsWith("EINDEPROEF.")')
    await p.ev('window._getypt=stand();true')
    await p.ev('__selectieFase("heropen")')
if os.environ['SELECTIE_ROUTE']!='direct':
    await p.ev('__selectieFase("rust")')
    await asyncio.sleep(2.5)
await p.ev('__selectieFase("selectie")')
"""
    if zonder_navigatie:
        installatie += "await p.ev('window.__officeBoundary.start(\"selectieherkomst\");true')\n"
    def blok(s):
        return "".join(INSPRONG + regel + "\n" for regel in s.splitlines())
    bron = bron[:start] + blok(installatie) + blok("if os.environ['SELECTIE_ROUTE']!='heropen':") + "".join(
        "    " + regel for regel in geschiedenis.splitlines(keepends=True)) + blok(rust) + bron[stop:]
    anker = INSPRONG + "assert await p.ev('stand()===_getypt')\n" + INSPRONG + "await beeld_stabiel(p,'selectie-gereed')"
    if zonder_navigatie:
        layout = "(a.uitvoer/'layout.json').write_text(json.dumps(await p.ev('__officeBoundary.stop()'),indent=2))\n"
    else:
        layout = ""
    bron = vervang(bron, anker, blok(layout + """await p.ev('__selectieFase("naloop")')
await asyncio.sleep(1)
(a.uitvoer/'spoor.json').write_text(json.dumps(await p.ev('__selectieEinde()'), indent=2))
""") + anker)
    if zonder_navigatie:
        foto = INSPRONG + "await beeld_stabiel(p,'selectie-gereed')"
        bron = vervang(bron, foto, foto + "\n" + blok("""geometrie=(Path(__file__).parent/'beeldpositie.js').read_text()
r['beeld_voor']=await p.ev(geometrie)
r['getoonde_positie']=await p.run('const ref=api().getEditorRef(),pos=ref.yrsLocToDisplayPosition(sessie().selection().head);if(!Number.isFinite(pos))throw Error("Geen weergavepositie");await ref.revealDisplayPosition(pos);return pos')
await beeld_stabiel(p,'selectie-na-tonen')
r['beeld_na']=await p.ev(geometrie)
assert await p.ev('stand()===_getypt') and r['beeld_na']['selectie']==r['beeld_voor']['selectie'] and r['beeld_na']['versie']==r['beeld_voor']['versie']
"""))
    return bron


def uitvoeren(zonder_navigatie=False):
    scripts = json.loads((PROEF / "proefbronnen.json").read_text())
    for naam, verwacht in scripts.items():
        assert sha(REPO / naam) == verwacht
    assert sha(HEROPEN) == "4cd3e84d287f9e1d05b4a7be727a292ff059ff7a285a16a0170e885ef19b6c67"
    programma = {"basis": BOUW / "open-office-studio-basis", "venster": VENSTER / "open-office-studio"}
    assert sha(programma["basis"]) == BASIS_SHA
    assert sha(programma["venster"]) == "d4276e67dca8798171cda586be11eafdfae970258af75660f31d50bc96587d48"
    uitvoer = LOKAAL / "selectie-herkomst" / str(time.time_ns())
    uitvoer.mkdir(parents=True)
    (uitvoer / "proef.py").write_text(harnas(zonder_navigatie))
    shutil.copyfile(HIER / "waarnemer.js", uitvoer / "waarnemer.js")
    if zonder_navigatie:
        shutil.copyfile(HIER / "beeldpositie.js", uitvoer / "beeldpositie.js")
    print(uitvoer, flush=True)
    routes = [("direct","venster"), ("heropen","basis"), ("rust","venster"),
                           ("direct","basis"), ("heropen","venster"), ("rust","basis")]
    if zonder_navigatie:
        routes = [("direct", "venster"), ("heropen", "basis"), ("direct", "basis"), ("heropen", "venster")]
    for route, variant in routes:
        meta = json.loads((LOKAAL / "native-workerbinding/bronbundel.json").read_text())
        if variant == "venster":
            meta["editors"] = json.loads((VENSTER / "editors.json").read_text())
        env = omgeving(meta)
        env.update(SELECTIE_ROUTE=route, OFFICE_WACHTRIJ_PROBE="0", SELECTIE_BRON=str(
            HEROPEN if route == "heropen" else REPO / "docs/tests/writer-rust-plakbatch/bron-128-tabellen.docx"))
        doel = uitvoer / (variant + "-" + route)
        with doel.with_suffix(".log").open("x") as log:
            subprocess.run([sys.executable, str(uitvoer / "proef.py"), "--programma", str(programma[variant]),
                            "--uitvoer", str(doel), "--versie", "2026.45.52"],
                           env=env, stdout=log, stderr=subprocess.STDOUT, check=True, timeout=400)
        print(doel.name, flush=True)


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--rust-na-redo", action="store_true")
    uitvoeren(parser.parse_args().rust_na_redo)
