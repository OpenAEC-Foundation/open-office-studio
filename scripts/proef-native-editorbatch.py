"""Linux WebKitGTK-proef voor Writer-tekst, presentatieopslag en het begrensde rekenblad.
Start onder dbus-run-session met een X11-display en WebKitWebDriver op PATH.
De proef werkt op tijdelijke kopieën en een eigen app-profiel.
"""
import argparse
import base64
from contextlib import contextmanager
import hashlib
import json
import os
import re
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from xml.etree import ElementTree as ET
from zipfile import BadZipFile, ZipFile

from matrix_kenmerken import Pakket
from writer_glyphs import leesbaar, maak_document


def wacht(lezen, omschrijving, seconden=45):
    einde = time.monotonic() + seconden
    while time.monotonic() < einde:
        uitkomst = lezen()
        if uitkomst:
            return uitkomst
        time.sleep(.25)
    raise RuntimeError(omschrijving)


class WebKit:
    def __init__(self, poort, ingang):
        self.ingang = ingang
        self.adres = f"http://127.0.0.1:{poort}"
        self.sessie = ""

    def vraag(self, methode, pad, data=None):
        req = Request(self.adres + pad, method=methode, headers={"Content-Type": "application/json"},
                      data=None if data is None else json.dumps(data).encode())
        with urlopen(req, timeout=60) as antwoord:
            return json.load(antwoord)["value"]

    def gereed(self):
        try:
            return self.vraag("GET", "/status")["ready"]
        except URLError:
            return False

    def js(self, script, *args):
        return self.vraag("POST", self.sessie + "/execute/sync", {"script": script, "args": args})

    def toetsen(self, toets, ctrl=False):
        reeks = ([("keyDown", "\ue009")] if ctrl else []) + [("keyDown", toets), ("keyUp", toets)]
        if ctrl:
            reeks.append(("keyUp", "\ue009"))
        self.actie("key", [{"type": soort, "value": waarde} for soort, waarde in reeks])

    def actie(self, soort, reeks):
        bron = {"type": soort, "id": soort, "actions": reeks}
        if soort == "pointer":
            bron["parameters"] = {"pointerType": "mouse"}
        try:
            self.vraag("POST", self.sessie + "/actions", {"actions": [bron]})
            self.vraag("DELETE", self.sessie + "/actions")
        except HTTPError as fout:
            melding = fout.read().decode(errors="replace")[:1000]
            raise RuntimeError(f"WebKit {soort} HTTP {fout.code}: {melding}") from fout

    @contextmanager
    def open(self, programma, bestand, selector):
        caps = {"webkitgtk:browserOptions": {"binary": str(programma), "args": [str(bestand)]}}
        sessie = self.vraag("POST", "/session", {"capabilities": {"alwaysMatch": caps}})
        self.sessie = "/session/" + sessie["sessionId"]
        try:
            try:
                wacht(lambda: self.js("return [...document.querySelectorAll(arguments[0])].some(e=>e.getClientRects().length)", selector),
                      "Editor is niet zichtbaar.", 90)
            except RuntimeError as fout:
                zichtbaar = self.js("return {tekst:document.body.innerText.slice(-700), "
                                    "invoer:!!document.querySelector('[data-testid=yrs-input]'), "
                                    "donker:!!document.querySelector('.office-tekst-donker')}")
                raise RuntimeError(f"{bestand.name}: {zichtbaar}") from fout
            if self.ingang and not self.js("return [...document.scripts].some(s => s.src.endsWith(arguments[0]))", self.ingang):
                raise RuntimeError("Het pakket bevat een andere frontend dan de lokale productiebuild.")
            # Een geïmporteerde ODT opent als bewerkbare DOCX-kopie.
            tabnaam = bestand.with_suffix(".docx").name if bestand.suffix == ".odt" else bestand.name
            wacht(lambda: self.js("return document.querySelector('.office-tab[aria-selected=true]')?.textContent.includes(arguments[0])",
                                  tabnaam), "Een ander document is actief.")
            # De eigen WebDriver start het pakket met exact dit proefbestand.
            pids = []
            for proces in Path("/proc").glob("[0-9]*"):
                try:
                    if (proces / "exe").readlink() == programma and os.fsencode(bestand) in (proces / "cmdline").read_bytes().split(b"\0"):
                        pids.append(proces)
                except (FileNotFoundError, PermissionError, ProcessLookupError):
                    continue
            if len(pids) != 1:
                raise RuntimeError("Geen unieke instantie voor het geopende proefbestand.")
            yield
            def sluitknop(selector, *argumenten, laatste):
                # De WebKit-context mag verdwijnen tussen de klik en het HTTP-antwoord.
                # Alleen de laatste opdracht mag haar context verliezen. De eigen PID
                # moet daarna verdwijnen; protocolfouten met een levend venster blijven rood.
                script = "const knop = " + selector + "; if (!knop) return false; knop.click(); return true"
                try:
                    return self.js(script, *argumenten)
                except HTTPError as fout:
                    if not laatste or fout.code not in (404, 500):
                        raise
                    details = fout.read().decode(errors="replace")
                    try:
                        wacht(lambda: not (pids[0] / "exe").exists(), "Venster bleef open.", 5)
                    except RuntimeError:
                        raise RuntimeError(f"WebKit kon het venster niet sluiten: {details}") from fout
                    return True

            is_import = bestand.suffix == ".odt"
            sluit = "document.querySelector('.office-vensterknop-sluiten')"
            if not self.js("return !!" + sluit):
                raise RuntimeError("Geen sluitknop voor het geopende proefbestand.")
            if not sluitknop(sluit, laatste=not is_import):
                raise RuntimeError("Sluitknop verdwenen.")
            if is_import:
                verwerp = """(() => { const p = document.querySelector('#verlaat-uitleg');
                    if (!p?.textContent.includes(arguments[0])) return null;
                    return [...p.parentElement.querySelectorAll('button')].find(
                        b => ['Don’t save','Discard changes'].includes(b.textContent.trim())); })()"""
                wacht(lambda: self.js("return !!" + verwerp, tabnaam), "Geen verwerpknop voor de ODT-werkkopie.", 15)
                if not sluitknop(verwerp, tabnaam, laatste=True):
                    raise RuntimeError("Verwerpknop verdwenen.")
            wacht(lambda: not (pids[0] / "exe").exists(), "De proefapp sloot niet normaal af.", 15)
        finally:
            try:
                self.vraag("DELETE", self.sessie)
            except HTTPError as fout:
                if fout.code != 404:
                    raise
            self.sessie = ""

    def screenshot(self, pad):
        pad.write_bytes(base64.b64decode(self.vraag("GET", self.sessie + "/screenshot")))


def lees_dia(bestand):
    with ZipFile(bestand) as zip_:
        xml = ET.fromstring(zip_.read("ppt/slides/slide1.xml"))
    uit = []
    for shape in xml.findall(".//{*}sp"):
        naam = shape.find("./{*}nvSpPr/{*}cNvPr")
        uit.append([naam.get("id"), naam.get("name"), "".join(t.text or "" for t in shape.findall(".//{*}t"))])
    return uit


def lees_scherm(driver, pad, pagina=False):
    driver.screenshot(pad)
    if pagina:
        # WebDriver meet in CSS-pixels; het opgeslagen originele scherm blijft het bewijs.
        rect = driver.js("const r = document.querySelector('.canvas-page').getBoundingClientRect();"
                         "return [r.left, r.top, r.right, r.bottom, innerWidth, innerHeight]")
        return lees_pagina(pad, rect)
    return subprocess.check_output(["tesseract", str(pad), "stdout", "-l", "eng"], text=True, timeout=30,
                                   env={**os.environ, "OMP_THREAD_LIMIT": "1"})


def lees_pagina(pad, rect):
    from PIL import Image, ImageOps
    from io import BytesIO

    x, y, rechts, onder, breedte, hoogte = rect
    with Image.open(pad) as scherm:
        schaal_x, schaal_y = scherm.width / breedte, scherm.height / hoogte
        grenzen = (round(max(0, x) * schaal_x), round(max(0, y) * schaal_y),
                   round(min(breedte, rechts) * schaal_x), round(min(hoogte, onder) * schaal_y))
        if grenzen[2] <= grenzen[0] or grenzen[3] <= grenzen[1]:
            return ""
        # Het groene kanaal onderdrukt rode spellinglijnen in de donkere documentweergave.
        vlak = ImageOps.autocontrast(ImageOps.invert(scherm.convert("RGB").crop(grenzen).getchannel("G")))
    invoer = BytesIO()
    vlak.resize((vlak.width * 3, vlak.height * 3), Image.Resampling.LANCZOS).save(invoer, "PNG")
    tekst = subprocess.run(["tesseract", "stdin", "stdout", "--psm", "6", "-l", "eng"],
                           input=invoer.getvalue(), stdout=subprocess.PIPE, check=True, timeout=30,
                           env={**os.environ, "OMP_THREAD_LIMIT": "1"})
    return tekst.stdout.decode()


def writer(driver, rapport, programma, bestand, doel):
    bronhash = hashlib.sha256(bestand.read_bytes()).digest()
    for fase in ("open", "heropen"):
        with driver.open(programma, bestand, ".canvas-page"):
            if not driver.js("return [...document.querySelectorAll('.canvas-page')].some("
                             "el => getComputedStyle(el).filter.includes('invert'))"):
                raise RuntimeError("De pagina van de proef staat niet in donkere documentweergave.")
            begin = time.monotonic()
            pad = doel / f"writer-{bestand.suffix[1:]}-{fase}.png"
            def pixels():
                tekst = lees_scherm(driver, pad, pagina=True)
                sleutel = fase + "-eerste"
                if sleutel not in rapport:
                    rapport[sleutel] = leesbaar(tekst, bestand)
                    shutil.copyfile(pad, pad.with_stem(pad.stem + "-eerste"))
                return leesbaar(tekst, bestand)
            wacht(pixels, "Niet alle drie de regels zijn zichtbaar vóór de eerste bewerking.")
            rapport[fase + "-seconden"] = round(time.monotonic() - begin, 2)
        assert hashlib.sha256(bestand.read_bytes()).digest() == bronhash


def presentatie(driver, programma, bestand, beeld, *, toets_opslaan_na_fout=False,
                toets_geschiedenis=False, herstel_met_sneltoets=False):
    verwacht = lees_dia(bestand)
    assert verwacht[0] == ["2", "Title 1", "Een mooi woord"]
    canvas = '[data-testid="pptx-slide-canvas"]'
    with driver.open(programma, bestand, canvas):
        gereed = ("const k=document.querySelector('.office-snelknop[aria-label=Save]');"
                  "const t=document.querySelector('.office-tab[aria-selected=true]');"
                  "return !!k && !k.disabled && !!t && !t.classList.contains('is-gewijzigd') && "
                  "![...document.querySelectorAll('[role=dialog]')].some(e=>e.getClientRects().length)")
        wacht(lambda: driver.js(gereed), "Presentatie is nog niet klaar om op te slaan.")
        # Genormaliseerd punt binnen de titel uit de dia-indeling van de vaste fixture.
        vorig_punt = None
        def titel_in_beeld():
            nonlocal vorig_punt
            punt = driver.js("""
                const c = [...document.querySelectorAll(arguments[0])].find(e => e.getClientRects().length);
                if (!c) return null;
                const r = c.getBoundingClientRect();
                const x = Math.round(r.x + r.width * .31125), y = Math.round(r.y + r.height * .417824);
                return r.width > 0 && r.height > 0 && x >= 0 && x < innerWidth && y >= 0 && y < innerHeight
                    && document.elementFromPoint(x, y) ? [x, y] : null;
            """, canvas)
            stabiel = punt is not None and punt == vorig_punt
            vorig_punt = punt
            return punt if stabiel else None
        x, y = wacht(titel_in_beeld, "De diatitel heeft geen stabiel aanklikbaar punt in het venster.")
        klik = [{"type": "pointerDown", "button": 0}, {"type": "pointerUp", "button": 0}]
        driver.actie("pointer", [{"type": "pointerMove", "x": x, "y": y}] + klik + [{"type": "pause", "duration": 80}] + klik)
        assert driver.js("return document.activeElement?.getAttribute('role')") == "application"
        driver.toetsen("\ue011")
        driver.toetsen("\ue010")
        driver.toetsen("s", ctrl=True)
        stabiel = 0
        def eerste_opslag_klaar():
            nonlocal stabiel
            stabiel = stabiel + 1 if driver.js(gereed) and lees_dia(bestand) == verwacht else 0
            return stabiel >= 3
        wacht(eerste_opslag_klaar, "De eerste opslag is niet afgerond.")
        if toets_opslaan_na_fout:
            # Eén gewone opslagfout in het testproces, zonder de presentatie te wijzigen.
            driver.js("""
                const el = document.querySelector('.office-tabpaneel:not([hidden]) .office-presentatie');
                const key = Object.keys(el).find(k => k.startsWith('__reactFiber$'));
                for (let f = el[key]; f; f = f.return) {
                    const api = f.memoizedProps?.value?.presentatie;
                    if (!api) continue;
                    const descriptor = Object.getOwnPropertyDescriptor(api, 'save');
                    Object.defineProperty(api, 'save', {configurable: true, value() {
                        throw new Error('PPTX retry control');
                    }});
                    window.herstelOpslagproef = () => {
                        if (descriptor) Object.defineProperty(api, 'save', descriptor);
                        else delete api.save;
                        delete window.herstelOpslagproef;
                    };
                    return;
                }
                throw new Error('Presentatie-API niet gevonden');
            """)
        driver.toetsen("\ue003", ctrl=True)
        if toets_opslaan_na_fout:
            voor_fout = hashlib.sha256(bestand.read_bytes()).digest()
            driver.toetsen("s", ctrl=True)
            wacht(lambda: driver.js("return document.body.innerText.includes('PPTX retry control')"),
                  "De editor meldt de opgewekte opslagfout niet.")
            assert driver.js("return !!document.querySelector('.office-tab.is-gewijzigd[aria-selected=true]')")
            assert hashlib.sha256(bestand.read_bytes()).digest() == voor_fout
            driver.js("window.herstelOpslagproef()")
            # Het document moet na de fout ook echt verder bewerkbaar zijn.
            for teken in "boek":
                driver.toetsen(teken)
            if herstel_met_sneltoets:
                driver.toetsen("s", ctrl=True)
            else:
                assert driver.js("""
                    const fout = [...document.querySelectorAll('.office-melding[data-toon=fout]')]
                        .find(el => el.textContent.includes('PPTX retry control'));
                    const knop = [...(fout?.querySelectorAll('button') ?? [])]
                        .find(el => el.textContent.trim() === 'Try again');
                    if (!knop || knop.disabled) return false;
                    knop.click();
                    return true;
                """), "De opslagmelding biedt geen werkende nieuwe poging."
        else:
            driver.toetsen("s", ctrl=True)
        verwacht[0][2] = "Een mooi boek" if toets_opslaan_na_fout else "Een mooi "
        try:
            wacht(lambda: lees_dia(bestand) == verwacht and driver.js(gereed), "De titelopslag is niet afgerond.")
            if toets_opslaan_na_fout:
                wacht(lambda: driver.js("return !document.body.innerText.includes('PPTX retry control')"),
                      "Een verouderde opslagfout bleef zichtbaar na geslaagd opslaan.")
        except RuntimeError as fout:
            driver.screenshot(beeld.with_stem(beeld.stem + "-opslagfout"))
            raise RuntimeError(f"{lees_dia(bestand)!r}; verwacht {verwacht!r}. "
                               f"Appmelding: {driver.js('return document.body.innerText.slice(-650)')}") from fout
        if toets_geschiedenis:
            # Elke stap gaat door het werkelijke sneltoets- en schijfpad.
            for toets, titel in [("z", "Een mooi woord"), ("y", "Een mooi ")]:
                driver.toetsen(toets, ctrl=True)
                wacht(lambda: driver.js("return !!document.querySelector('.office-tab.is-gewijzigd[aria-selected=true]')"),
                      "De geschiedenisbewerking heeft de presentatie niet gewijzigd.")
                driver.toetsen("s", ctrl=True)
                verwacht[0][2] = titel
                wacht(lambda: lees_dia(bestand) == verwacht and driver.js(gereed),
                      f"De presentatie op schijf komt na Ctrl+{toets} niet overeen.")
        bewaarde_hash = hashlib.sha256(bestand.read_bytes()).hexdigest()
    with driver.open(programma, bestand, canvas):
        assert lees_dia(bestand) == verwacht
        def titel_zichtbaar():
            tekst = " ".join(lees_scherm(driver, beeld).casefold().split())
            return verwacht[0][2].strip().casefold() in tekst and "een mooi woord" not in tekst
        wacht(titel_zichtbaar, "De gewijzigde titel is na heropenen niet zichtbaar.")
        assert hashlib.sha256(bestand.read_bytes()).hexdigest() == bewaarde_hash
    return bewaarde_hash


def sorter_en_thema(driver, programma, bestand):
    """Echte lint-, sorteer- en bewaarroute, met controle van de PPTX op schijf."""
    def klik(selector, naam):
        wacht(lambda: driver.js("""
            const el = [...document.querySelectorAll(arguments[0])].find(e => !e.disabled && e.getClientRects().length &&
                [e.getAttribute('aria-label'), e.title, e.textContent.trim()].includes(arguments[1]));
            if (el) el.click();
            return !!el;
        """, selector, naam), f"Knop {naam} ontbreekt.")
    def heeft_sectie():
        try:
            with ZipFile(bestand) as zip_:
                return any(s.get("name") == "Technical review"
                           for s in ET.fromstring(zip_.read("ppt/presentation.xml")).findall(".//{*}section"))
        except (BadZipFile, ET.ParseError):
            return False
    def heeft_thema():
        try:
            pakket = Pakket(bestand)
            deel = "ppt/slides/slide1.xml"
            for soort in ("slideLayout", "slideMaster", "theme"):
                doelen = pakket.rel_doelen(deel, soort)
                if len(doelen) != 1:
                    return False
                deel = doelen[0]
            accent = pakket.xml(deel).find(".//{*}clrScheme/{*}accent1/{*}srgbClr")
            return accent is not None and accent.get("val", "").upper() == "007F8B"
        except (BadZipFile, ET.ParseError):
            return False
    canvas = '[data-testid="pptx-slide-canvas"]'
    with driver.open(programma, bestand, canvas):
        assert not heeft_sectie() and not heeft_thema()
        klik(".statusbalk-weergave button", "Slide Sorter")
        wacht(lambda: driver.js("return document.querySelectorAll('.sorteerder [data-dia]').length === 3"), "Verwacht drie dia's.")
        klik(".sorteerder button", "New section")
        wacht(lambda: driver.js("return document.activeElement.matches('.sorteerder-naam input')"), "Het naamveld heeft geen focus.")
        for teken in "Technical review":
            driver.toetsen(teken)
        klik(".sorteerder-naam button", "OK")
        wacht(lambda: driver.js("return document.querySelector('.sorteerder-sectie-knop')?.textContent.includes('Technical review')"),
              "Sectienaam ontbreekt.")
        klik(".sorteerder button", "Normal view")
        driver.toetsen("s", ctrl=True)
        wacht(heeft_sectie, "De sectie staat niet in de opgeslagen PPTX.")
        klik('button[role="tab"]', "Slide")
        klik("button", "Themes")
        klik('[role="dialog"] button', "Ocean")
        klik('[role="dialog"] button', "Apply")
        wacht(lambda: driver.js("return ![...document.querySelectorAll('[role=dialog]')].some(e=>e.getClientRects().length)"),
              "Themadialoog bleef geopend.")
        driver.toetsen("s", ctrl=True)
        wacht(heeft_thema, "Het gekozen thema staat niet in de opgeslagen PPTX.")
    with driver.open(programma, bestand, canvas):
        klik(".statusbalk-weergave button", "Slide Sorter")
        wacht(lambda: driver.js("return document.querySelector('.sorteerder-sectie-knop')?.textContent.includes('Technical review')"),
              "Sectie ontbreekt na heropenen.")
        assert heeft_thema()
    return {"sectie": "Technical review", "thema": "Ocean", "heropend": True}


def rekenblad(driver, programma, bestand):
    # Een grote maar inhoudelijk lege werkmap doorloopt de lettertype-worker.
    with ZipFile("public/templates/nieuw.xlsx") as bron, ZipFile(bestand, "w") as doel:
        for pad in bron.namelist():
            inhoud = bron.read(pad)
            if pad == "xl/styles.xml":
                inhoud += b" " * (1024 * 1024)
            doel.writestr(pad, inhoud)
    selectie = "return document.querySelector('.rekenblad-naamvak').value"
    begrensd = "return document.querySelector('[data-testid=raster-statusknop]').getAttribute('aria-pressed') === 'true'"
    with driver.open(programma, bestand, ".rekenblad-naamvak"):
        driver.js("document.querySelector('[data-testid=raster-statusknop]').click()")
        wacht(lambda: driver.js(begrensd), "Begrensd raster is niet actief.")
        driver.js("const veld = document.querySelector('.rekenblad-naamvak'); veld.focus(); veld.select()")
        for teken in "H(last)":
            driver.toetsen(teken)
        driver.toetsen("\ue007")  # Enter
        wacht(lambda: driver.js(selectie) == "H20", "Het naamvak springt niet naar H20.")
        driver.toetsen("\ue015", ctrl=True)  # Ctrl+pijl-omlaag op de laatste rij
        wacht(lambda: "20" in driver.js("return document.querySelector('.rekenblad-rastermelding')?.textContent ?? ''"),
              "De laatste rij is niet aangekondigd.")
        assert driver.js(selectie) == "H20"
        driver.toetsen("\ue011", ctrl=True)  # Ctrl+Home
        wacht(lambda: driver.js(selectie) == "A1", "Cel A1 is niet actief.")
        # Geef de formulebalk focus nadat de selectie is verplaatst. De eerste
        # letter op het raster start anders asynchroon een nieuwe celinvoer.
        formule = "document.querySelector('[data-testid=xlsx-formula-input]')"
        driver.js(f"const veld = {formule}; veld.focus(); veld.select()")
        wacht(lambda: driver.js(f"return document.activeElement === {formule}"), "De formulebalk heeft geen focus.")
        for teken in "Rasterproef":
            driver.toetsen(teken)
        wacht(lambda: driver.js(f"return {formule}.value") == "Rasterproef", "De invoer in A1 is onvolledig.")
        driver.toetsen("\ue007")
        wacht(lambda: driver.js(selectie) == "A2", "De invoer in A1 is nog niet vastgelegd.")
        driver.toetsen("s", ctrl=True)
        def opgeslagen():
            try:
                with ZipFile(bestand) as zip_:
                    return "docProps/custom.xml" in zip_.namelist() and any(
                        b"Rasterproef" in zip_.read(pad) for pad in ("xl/worksheets/sheet1.xml", "xl/sharedStrings.xml")
                        if pad in zip_.namelist())
            except (OSError, BadZipFile):
                return False
        wacht(opgeslagen, "De rasterkeuze is niet in XLSX opgeslagen.")
    with driver.open(programma, bestand, ".rekenblad-naamvak"):
        wacht(lambda: driver.js(begrensd), "De opgeslagen rasterkeuze is niet hersteld.")
    return {"laatsteCel": "H20", "rasterHeropend": True}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("programma", type=Path)
    parser.add_argument("--uit", type=Path, default=Path(".local/native-editorbatch"))
    parser.add_argument("--dist", type=Path, help="Controleer de frontend van het pakket tegen deze productiebuild")
    args = parser.parse_args()
    ingang = None
    if args.dist:
        scripts = re.findall(r'<script[^>]+type="module"[^>]+src="([^"]+)"', (args.dist / "index.html").read_text())
        if len(scripts) != 1:
            raise RuntimeError("Geen unieke module-ingang in de productiebuild.")
        ingang = scripts[0].removeprefix(".")
    programma = args.programma.resolve(strict=True)
    args.uit.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="office-editorbatch-") as tijdelijk:
        map_ = Path(tijdelijk)
        env = dict(os.environ, XDG_CONFIG_HOME=str(map_ / "config"), XDG_DATA_HOME=str(map_ / "data"),
                   XDG_CACHE_HOME=str(map_ / "cache"), GDK_BACKEND="x11", LIBGL_ALWAYS_SOFTWARE="1",
                   TAURI_WEBVIEW_AUTOMATION="true", WEBKIT_DISABLE_DMABUF_RENDERER="1")
        profiel = map_ / "config/org.openaec.office-studio"
        profiel.mkdir(parents=True)
        (profiel / "voorkeuren.json").write_text(json.dumps({"taal":"en", "tekst":{"documentWeergave":"donker"},
                                                              "updates":{"automatisch":False}}))
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            poort = sock.getsockname()[1]
        rapport = {"frontend": ingang, "programmaSha256": hashlib.sha256(programma.read_bytes()).hexdigest(),
                   "pptx": [], "geslaagd": False}
        with subprocess.Popen(["WebKitWebDriver", "-p", str(poort)], env=env) as proces:
            try:
                driver = WebKit(poort, ingang)
                wacht(driver.gereed, "WebKitWebDriver is niet gestart.")
                # Ongewijzigde source.pptx uit docs/tests/linux-c3-reference-20261130/save-triage
                # bij revisie 9235dd784473922b9d598aa65b8de7d0b1783868 (issue #403).
                bron = Path("tests/fixtures/presentatie-403.pptx")
                assert hashlib.sha256(bron.read_bytes()).hexdigest() == "d3177101ccf40e13a9a6ecbd8a3bf1a1b9e059b9fd4481d444e748933f435723"
                for i in range(3):
                    bestand = map_ / f"Dia {i}.pptx"
                    shutil.copyfile(bron, bestand)
                    rapport["pptx"].append(presentatie(driver, programma, bestand, args.uit / f"dia-{i}-heropen.png",
                                                      toets_geschiedenis=(i == 2)))
                bestand = map_ / "Opslagcontrole.pptx"
                shutil.copyfile(bron, bestand)
                rapport["pptxOpslagNaFout"] = presentatie(driver, programma, bestand,
                    args.uit / "dia-herstel-heropen.png", toets_opslaan_na_fout=True)
                bestand = map_ / "Opslagcontrole sneltoets.pptx"
                shutil.copyfile(bron, bestand)
                rapport["pptxOpslagNaFoutSneltoets"] = presentatie(
                    driver, programma, bestand, args.uit / "dia-herstel-sneltoets-heropen.png",
                    toets_opslaan_na_fout=True, herstel_met_sneltoets=True)
                bestand = map_ / "Presentation.pptx"
                shutil.copyfile("docs/voorbeelden/Ontwerpvisie.pptx", bestand)
                rapport["sorteerderEnThema"] = sorter_en_thema(driver, programma, bestand)
                for soort in ("docx", "odt"):
                    bestand = map_ / ("Document.docx" if soort == "docx" else "Import.odt")
                    maak_document(Path("public/templates/nieuw.docx"), bestand)
                    rapport[soort] = {}
                    writer(driver, rapport[soort], programma, bestand, args.uit)
                rapport["xlsx"] = rekenblad(driver, programma, map_ / "Raster.xlsx")
                rapport["geslaagd"] = True
            finally:
                proces.terminate()
                print(json.dumps(rapport, indent=2))
                (args.uit / "resultaat.json").write_text(json.dumps(rapport, indent=2) + "\n")


if __name__ == "__main__":
    main()
