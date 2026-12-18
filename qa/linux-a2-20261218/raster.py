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

RASTER_DIAGNOSTICS_JS = r"""
function oosRasterInstall(token) {
    if (window.__oosNativeRasterProof) throw Error('Raster receipt already installed');
    const q = {token, events:[], dropped:0, eventMs:0, probeMs:0, probeCount:0, probeCapped:false};
    window.__oosNativeRasterProof = q;
    for (const type of ['keydown','keyup','input','change','focusin','focusout'])
        window.addEventListener(type, e => {
            if (q.events.length >= 64 || q.eventMs >= 10) { q.dropped++; return; }
            const start = performance.now(), t = e.target;
            try {
                q.events.push({type, trusted:e.isTrusted, key:e.key, code:e.code,
                    ctrl:e.ctrlKey, meta:e.metaKey, alt:e.altKey, shift:e.shiftKey, composing:e.isComposing,
                    tag:t?.tagName, testid:t?.getAttribute?.('data-testid'),
                    nameBox:t?.matches?.('.rekenblad-naamvak') === true,
                    focused:document.activeElement === t,
                    value:typeof t?.value === 'string' ? t.value.slice(0,128) : null});
            } catch (error) { q.eventError = String(error).slice(0,256); }
            q.eventMs += performance.now() - start;
        }, {capture:true, passive:true});
}
function oosRasterSnapshot(stage, token) {
    const q = window.__oosNativeRasterProof;
    if (!q || q.token !== token) return {diagnosticError:'Raster receipt missing/stale identity'};
    const start = performance.now(); q.probeCount++;
    if (q.probeMs >= 100) { q.probeCapped = true; return {probeCapped:true, probeMs:q.probeMs}; }
    let result;
    try {
        let clipped = false;
        const more = () => { if (performance.now() - start < 2) return true; clipped = true; return false; };
        function field(el) {
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return {tag:el.tagName, testid:el.getAttribute('data-testid'), connected:el.isConnected,
                disabled:el.disabled, readOnly:el.readOnly, focused:document.activeElement === el,
                ownPane:!!pane && pane.contains(el),
                value:typeof el.value === 'string' ? el.value.slice(0,128) : null,
                start:el.selectionStart, end:el.selectionEnd, rect:[r.x,r.y,r.width,r.height]};
        }
        const panes = document.querySelectorAll('.office-tabpaneel:not([hidden])');
        const pane = panes.length === 1 ? panes[0] : null;
        const grids = pane ? pane.querySelectorAll('[data-testid=xlsx-scroll]') : [];
        const grid = grids.length === 1 ? grids[0] : null;
        const names = document.querySelectorAll('.rekenblad-naamvak');
        const formulas = document.querySelectorAll('[data-testid=xlsx-formula-input]');
        const tabs = document.querySelectorAll('.office-tab[aria-selected=true]');
        const s = {stage, observedMs:performance.now(), paneCount:panes.length, gridCount:grids.length,
            documentFocus:document.hasFocus(), readyState:document.readyState, url:location.href.slice(0,256),
            activeTag:document.activeElement?.tagName, activeTestid:document.activeElement?.getAttribute?.('data-testid'),
            activeTabCount:tabs.length, activeTabText:tabs[0]?.textContent?.slice(0,128), modules:[],
            nameCount:names.length, formulaCount:formulas.length,
            nameBox:field(names[0]), formula:field(formulas[0]), selected:[], dom:[]};
        for (const script of document.scripts) {
            if (s.modules.length >= 4 || !more()) break;
            s.modules.push(script.src.slice(0,256));
        }
        if (grid && more()) {
            for (const e of grid.querySelectorAll('[data-oos-rastercel][aria-selected=true]')) {
                if (s.selected.length >= 16 || !more()) { s.selectedClipped = true; break; }
                s.selected.push(e.getAttribute('aria-colindextext') + e.getAttribute('aria-rowindextext'));
            }
        }
        if (pane && more()) {
            const walker = document.createTreeWalker(pane, NodeFilter.SHOW_ELEMENT);
            let el = pane;
            while (el && s.dom.length < 16 && more()) {
                const attrs = {};
                for (const key of ['data-testid','role','class','aria-selected','aria-rowindextext','aria-colindextext']) {
                    const v = el.getAttribute(key); if (v !== null) attrs[key] = v.slice(0,64);
                }
                s.dom.push({tag:el.tagName, attrs}); el = walker.nextNode();
            }
            s.domClipped = !!el;
        }
        result = {...s, events:q.events.slice(), dropped:q.dropped, eventError:q.eventError,
            eventMs:q.eventMs, probeCount:q.probeCount, probeClipped:clipped};
        return result;
    } finally {
        q.probeMs += performance.now() - start;
        if (result) result.probeMs = q.probeMs;
    }
}
"""

class RasterReceipts:
    """Best-effort passive evidence; never changes the original functional exception."""
    MAX_DISK = 8 * 1024 * 1024
    MAX_JSON = 128 * 1024

    def __init__(self, driver, programma, bestand, directory):
        self.driver, self.programma, self.bestand = driver, programma, bestand
        self.directory = Path(directory) if directory is not None else None
        self.token = str(os.getpid()) + "-" + str(time.monotonic_ns())
        self.primary = self.primary_tb = None
        self.last_digest = None
        self.data = {"scope":"Spreadsheet edit session only", "harnessSource":os.getenv("GITHUB_SHA"),
                     "applicationSource":None, "applicationBinding":"existing batch frontend/program hash and original package inputs",
                     "expectedFrontend":driver.ingang, "program":str(programma), "phase":"before-open", "observerId":self.token,
                     "first":None, "changed":[], "last":None, "changedDropped":0, "events":[],
                     "diagnosticErrors":[], "errorOverflow":0, "copies":[], "ioMs":0, "observerMs":0,
                     "waitStatus":None, "noSignalReceipt":False,
                     "remainingWebKitTree":None, "driverCleanupObserved":False,
                     "eventLimit":"Late passive observer; absent events do not prove non-delivery"}

    def _error(self, label, error):
        self.data["diagnosticComplete"] = False
        try:
            message = str(error)[:256]
        except Exception:
            message = "Unprintable diagnostic error: " + type(error).__name__
        if len(self.data["diagnosticErrors"]) < 8:
            self.data["diagnosticErrors"].append({"label":label, "error":message})
        else:
            self.data["errorOverflow"] += 1

    def _safe(self, label, action):
        if self.directory is None:
            return None
        try:
            return action()
        except Exception as error:
            self._error(label, error)
            return None

    def _copy(self, stage):
        start = time.perf_counter()
        try:
            with self.bestand.open("rb") as f:
                data = f.read(self.MAX_DISK + 1)
            if len(data) > self.MAX_DISK:
                raise ValueError("Synthetic Raster file exceeds receipt limit")
            path = self.directory / (stage + ".xlsx")
            with path.open("xb") as f:
                assert f.write(data) == len(data)
            self.data["copies"].append({"stage":stage, "file":path.name, "bytes":len(data),
                                         "sha256":hashlib.sha256(data).hexdigest()})
        finally:
            self.data["ioMs"] += (time.perf_counter() - start) * 1000
            if self.data["ioMs"] > 200:
                self._error("io-budget", "Receipt copy IO exceeded 200ms; no time renewal")

    def _owned(self):
        rows, scanned = [], 0
        for p in Path("/proc").glob("[0-9]*"):
            scanned += 1
            if scanned > 256:
                self.data["processScanClipped"] = True
                break
            try:
                if (p / "exe").readlink() != self.programma:
                    continue
                command = (p / "cmdline").read_bytes()
                if os.fsencode(self.bestand) in command.split(b"\0"):
                    stat = (p / "stat").read_text().rsplit(")", 1)[1].split()
                    rows.append({"pid":int(p.name), "startTicks":stat[19], "state":stat[0],
                                 "commandSha256":hashlib.sha256(command).hexdigest()})
            except (FileNotFoundError, PermissionError, ProcessLookupError):
                continue
        return rows

    def __enter__(self):
        def begin():
            self.directory.mkdir(parents=True, exist_ok=True)
            self.data["harnessSha256"] = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
            self._copy("original")
        self._safe("begin", begin)
        return self

    def observe(self, sample, stage):
        if self.data["observerMs"] >= 100:
            self.data["observerCapped"] = True
            self._error("observer-budget", "Python receipt processing capped at 100ms")
            return
        started = time.perf_counter()
        def record():
            observation = dict(sample)
            observation["session"] = self.driver.sessie
            events = observation.pop("events", None)
            if events is not None:
                if len(events) > 64:
                    self._error("ledger", "Event cap exceeded")
                self.data["events"] = []
                for event in events[:64]:
                    if len(json.dumps(event)) > 1024:
                        self._error("ledger", "Oversized event")
                    else:
                        self.data["events"].append(event)
            observation["stage"] = stage
            if len(json.dumps(observation)) > 8192:
                raise ValueError("Observation cap exceeded")
            if (observation.get("dropped") or observation.get("diagnosticError") or observation.get("eventError")
                    or observation.get("probeCapped") or observation.get("probeClipped") or observation.get("selectedClipped")
                    or observation.get("probeMs", 0) > 100 or observation.get("eventMs", 0) > 10):
                self._error("browser", "Incomplete passive observation")
            if any(k in observation and observation[k] != 1 for k in ("paneCount", "gridCount", "nameCount", "formulaCount", "activeTabCount")):
                self._error("browser", "Ambiguous or missing own fields/grid")
            if any(k in observation and (not observation[k] or not observation[k].get("ownPane"))
                   for k in ("nameBox", "formula")):
                self._error("browser", "Field outside intended pane")
            if self.data.get("openedSession") and observation["session"] != self.data["openedSession"]:
                self._error("browser", "Session changed")
            if ("modules" in observation and self.driver.ingang
                    and not any(s.endswith(self.driver.ingang) for s in observation["modules"])):
                self._error("browser", "Frontend receipt mismatch")
            if "activeTabText" in observation and self.bestand.name not in (observation["activeTabText"] or ""):
                self._error("browser", "Intended tab missing")
            stable = {k:v for k,v in observation.items() if k not in
                      ("observedMs", "eventMs", "probeMs", "probeCount")}
            digest = hashlib.sha256(json.dumps(stable, sort_keys=True).encode()).hexdigest()
            if self.data["first"] is None:
                self.data["first"] = observation
            elif digest != self.last_digest:
                if len(self.data["changed"]) < 8:
                    self.data["changed"].append(observation)
                else:
                    self.data["changedDropped"] += 1
            self.last_digest = digest
            self.data["last"] = observation
        self._safe("observe", record)
        self.data["observerMs"] += (time.perf_counter() - started) * 1000
        if self.data["observerMs"] > 100:
            self._error("observer-budget", "Python receipt processing exceeded 100ms")

    def focus(self, original_script):
        if self.directory is None:
            return self.driver.js(original_script)
        self.data["phase"] = "before-type"
        # Diagnostic setup/snapshot errors cannot swallow an original focus-script error.
        script = RASTER_DIAGNOSTICS_JS + "\nlet setupError;try{oosRasterInstall(arguments[0])}catch(e){setupError=String(e)}\n" + original_script
        script += "\ntry{return setupError ? {diagnosticError:setupError} : oosRasterSnapshot('before-type',arguments[0])}catch(e){return {diagnosticError:String(e)}}"
        self.data["openedSession"] = self.driver.sessie
        self.observe(self.driver.js(script, self.token), "before-type")
        self.data["ownedBeforeInput"] = self._safe("identity-before", self._owned)
        if not self.data["ownedBeforeInput"] or len(self.data["ownedBeforeInput"]) != 1:
            self._error("identity-before", "No unique owned app identity")

    def read(self, expression, stage):
        if self.directory is None:
            return self.driver.js("return " + expression)
        self.data["phase"] = stage
        # The original getter is outside the diagnostic catch and still fails normally.
        script = "const actual = (" + expression + ");\n" + RASTER_DIAGNOSTICS_JS
        script += "\nlet receipt;try{receipt=oosRasterSnapshot(arguments[0],arguments[1])}catch(e){receipt={diagnosticError:String(e)}};return {actual,receipt}"
        result = self.driver.js(script, stage, self.token)
        self.observe(result["receipt"], stage)
        return result["actual"]

    def enter(self, completed):
        if self.directory is not None:
            self.data["phase"] = "after-enter" if completed else "enter-requested"
            self.data["enterCompleted" if completed else "enterRequested"] = time.monotonic()
            self.data["intendedEnter"] = {"key":"\ue007", "ctrl":False,
                "actions":[{"type":"keyDown", "value":"\ue007"}, {"type":"keyUp", "value":"\ue007"}],
                "releaseActionsAfter":True, "meaning":"source-derived protocol completion, not actual delivery"}

    @contextmanager
    def capture_failure(self):
        if self.directory is None:
            yield
            return
        try:
            yield
        except BaseException as error:
            self.primary, self.primary_tb = error, error.__traceback__
            self._safe("primary-record", lambda: self.data.update(
                primaryError={"type":type(error).__name__, "message":str(error)[:1024]}))
            self.data["failureDomMeaning"] = "last actual poll before failure; no extra failure request"
            self.data["ownedBeforeDelete"] = self._safe("identity-failure", self._owned)
            self._safe("postfailure-copy", lambda: self._copy("postfailure"))
            raise

    def __exit__(self, kind, error, tb):
        self.data["ownedAfterContextCleanup"] = self._safe("identity-after", self._owned)
        if self.data["ownedAfterContextCleanup"]:
            self._error("identity-after", "Owned app process remains after context cleanup")
        def finish():
            self.data["sessionCleared"] = self.driver.sessie == ""
            self.data["normalUiCloseSourcePathCompleted"] = kind is None
            self.data["enterEventIndices"] = [i for i,e in enumerate(self.data["events"])
                if e.get("type") == "keydown" and e.get("key") == "Enter"]
            self.data["enterEventObserved"] = bool(self.data["enterEventIndices"])
            if "enterRequested" in self.data and not self.data["enterEventObserved"]:
                self._error("delivery", "Enter not observed by late logger; not proof of non-delivery")
            if error is not None and error is not self.primary:
                self.data["contextExitError"] = {"type":type(error).__name__, "message":str(error)[:1024]}
            self.data["diagnosticComplete"] = (not self.data["diagnosticErrors"] and not self.data["errorOverflow"]
                and self.data["first"] is not None and not self.data.get("processScanClipped"))
            encoded = (json.dumps(self.data, indent=2) + "\n").encode()
            if len(encoded) > self.MAX_JSON:
                raise ValueError("Receipt JSON cap exceeded")
            with (self.directory / "receipt.json").open("xb") as f:
                assert f.write(encoded) == len(encoded)
        self._safe("finish", finish)
        if self.directory is not None and self.data["diagnosticErrors"]:
            try:
                print(json.dumps({"rasterDiagnosticsIncomplete":self.data["diagnosticErrors"]}))
            except Exception:
                pass
        if self.primary is not None and error is not self.primary:
            raise self.primary.with_traceback(self.primary_tb)
        return False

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

def rekenblad(driver, programma, bestand, proof_dir=None):
    # Een grote maar inhoudelijk lege werkmap doorloopt de lettertype-worker.
    with ZipFile("public/templates/nieuw.xlsx") as bron, ZipFile(bestand, "w") as doel:
        for pad in bron.namelist():
            inhoud = bron.read(pad)
            if pad == "xl/styles.xml":
                inhoud += b" " * (1024 * 1024)
            doel.writestr(pad, inhoud)
    selectie = "return document.querySelector('.rekenblad-naamvak').value"
    begrensd = "return document.querySelector('[data-testid=raster-statusknop]').getAttribute('aria-pressed') === 'true'"
    proof = RasterReceipts(driver, programma, bestand, proof_dir)
    with proof, driver.open(programma, bestand, ".rekenblad-naamvak"), proof.capture_failure():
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
        proof.focus(f"const veld = {formule}; veld.focus(); veld.select()")
        wacht(lambda: driver.js(f"return document.activeElement === {formule}"), "De formulebalk heeft geen focus.")
        for teken in "Rasterproef":
            driver.toetsen(teken)
        wacht(lambda: proof.read(f"{formule}.value", "before-enter") == "Rasterproef", "De invoer in A1 is onvolledig.")
        proof.enter(False)
        driver.toetsen("\ue007")
        proof.enter(True)
        wacht(lambda: proof.read(selectie.removeprefix("return "), "after-enter") == "A2", "De invoer in A1 is nog niet vastgelegd.")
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
