"""Native LaunchServices-proef voor de eigen gebouwde app op de macOS-bouwrunner."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import plistlib
import shutil
import signal
import subprocess
import sys
import tempfile
import time

from writer_glyphs import leesbaar, maak_document, writer_lint_zichtbaar


def processen(programma):
    tekst = subprocess.check_output(['ps', '-axww', '-o', 'pid=', '-o', 'comm='], text=True)
    gevonden = []
    for regel in tekst.splitlines():
        delen = regel.strip().split(None, 1)
        if len(delen) == 2 and Path(delen[1]).resolve() == programma.resolve():
            gevonden.append(int(delen[0]))
    return gevonden


def wacht_op_afsluiten(programma):
    einde = time.monotonic() + 15
    while processen(programma) and time.monotonic() < einde:
        time.sleep(.25)
    if processen(programma):
        raise RuntimeError("De proefapp sloot niet normaal af.")


def toets_eerste_tekst(app, programma, map_, rapportpad, rapport):
    lezer = map_ / "lees-venster"
    subprocess.run(["swiftc", "scripts/writer-glyphs-macos.swift", "-o", lezer], check=True, timeout=90)
    for soort in ("docx", "odt"):
        toets_document(app, programma, lezer, map_ / f"Document.{soort}", rapportpad, rapport)


def toets_document(app, programma, lezer, doel, rapportpad, rapport):
    maak_document(Path("public/templates/nieuw.docx"), doel)
    bronhash = hashlib.sha256(doel.read_bytes()).hexdigest()
    rapportpad.parent.mkdir(parents=True, exist_ok=True)
    voor = processen(programma)
    for fase in ("open", "heropen"):
        if len(voor) != 1:
            raise RuntimeError("Verwacht één bestaande proefapp.")
        # Een ODT-import heeft een onbewaarde DOCX-werkkopie. De tweede meting
        # start een nieuw proces zonder die kopie op te slaan of het bronbestand te raken.
        if doel.suffix == ".odt" and fase == "heropen":
            os.kill(voor[0], signal.SIGTERM)
            afsluiting = "SIGTERM"
        else:
            subprocess.run([lezer, "quit", str(voor[0])], check=True, timeout=10)
            afsluiting = "NSRunningApplication.terminate"
        wacht_op_afsluiten(programma)
        subprocess.run(["open", "-a", app, doel], check=True, timeout=20)
        begin = time.monotonic()
        eerste = None
        eerste_lint = None
        metingen = []
        doelregio = None
        stap = {"writer": fase, "formaat": doel.suffix[1:], "bronSha256": bronhash,
                "vorigProcesAfgeslotenVia": afsluiting, "opnamen": metingen}
        rapport["stappen"].append(stap)
        pad = rapportpad.with_name(f"writer-{doel.suffix[1:]}-{fase}.png")
        while time.monotonic() - begin < 60:
            pids = processen(programma)
            if len(pids) == 1 and pids != voor:
                venster = subprocess.run([lezer, "window", str(pids[0])], capture_output=True, text=True, timeout=10)
                if venster.returncode == 0:
                    if doelregio is None:
                        passend = subprocess.run([lezer, "fit", str(pids[0])], capture_output=True, text=True, timeout=10)
                        if passend.returncode:
                            time.sleep(.25)
                            continue
                        doelregio = passend.stdout.strip()
                        stap["gevraagdeVensterregio"] = doelregio
                    regio = subprocess.check_output([lezer, "bounds", str(pids[0])], text=True, timeout=10).strip()
                    stap["gemetenVensterregio"] = regio
                    if regio != doelregio:
                        time.sleep(.25)
                        continue
                    beeld = subprocess.run(["screencapture", "-x", "-l", venster.stdout.strip(), pad], capture_output=True, timeout=10)
                    if beeld.returncode == 0 and pad.is_file():
                        seconden = round(time.monotonic() - begin, 2)
                        # Vergelijk de losse vensterlaag met het door macOS samengestelde scherm op dezelfde plek.
                        scherm = pad.with_stem(pad.stem + f"-scherm-{len(metingen)}")
                        subprocess.run(["screencapture", "-x", "-R" + regio, scherm], check=True, timeout=10)
                        schermtijd = round(time.monotonic() - begin, 2)
                        schermtekst = subprocess.check_output([lezer, "text", scherm], text=True, timeout=20)
                        tekst = subprocess.check_output([lezer, "text", pad], text=True, timeout=20)
                        lichaam = leesbaar(tekst, doel)
                        lint = writer_lint_zichtbaar(tekst)
                        titel = subprocess.check_output([lezer, "ax-title", str(pids[0])], text=True, timeout=10).strip()
                        meting = {"seconden": seconden, "lint": lint, "documenttekst": lichaam, "axTitelNaOpname": titel,
                                  "sha256": hashlib.sha256(pad.read_bytes()).hexdigest()}
                        schermlint = writer_lint_zichtbaar(schermtekst)
                        schermlichaam = leesbaar(schermtekst, doel)
                        lintlezer = "Vision"
                        # Vision mist soms de kleine lintlabels in de compositie. Dezelfde
                        # twee lintgroepen moeten ook bij de onafhankelijke lezer herkenbaar zijn.
                        if lint and lichaam and schermlichaam and not schermlint:
                            andere_tekst = subprocess.check_output(
                                ["tesseract", scherm, "stdout", "-l", "eng"], text=True,
                                stderr=subprocess.DEVNULL, timeout=15)
                            schermlint = writer_lint_zichtbaar(andere_tekst)
                            lintlezer = "Tesseract"
                        meting["scherm"] = {"seconden": schermtijd, "regio": regio, "lintlezer": lintlezer,
                            "lint": schermlint, "documenttekst": schermlichaam,
                            "sha256": hashlib.sha256(scherm.read_bytes()).hexdigest()}
                        metingen.append(meting)
                        if eerste is None:
                            eerste = lichaam
                            shutil.copyfile(pad, pad.with_stem(pad.stem + "-eerste"))
                        if lint and eerste_lint is None:
                            eerste_lint = meting
                            stap["eersteLint"] = meting
                            shutil.copyfile(pad, pad.with_stem(pad.stem + "-lint"))
                        if lichaam and lint and meting["scherm"]["documenttekst"] and meting["scherm"]["lint"]:
                            stap.update({"pid": pids[0], "eersteOpnameLeesbaar": eerste,
                                         "secondenTotLeesbaar": seconden})
                            voor = pids
                            break
            time.sleep(.5)
        else:
            raise RuntimeError(f"Lint of documenttekst ontbreekt bij {fase} in het native venster.")
        if hashlib.sha256(doel.read_bytes()).hexdigest() != bronhash:
            raise RuntimeError("De leesproef veranderde het document.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--bundels', type=Path, default=Path('src-tauri/target/release/bundle'))
    parser.add_argument('--rapport', type=Path, required=True)
    args = parser.parse_args()
    if sys.platform != 'darwin' or os.environ.get('GITHUB_ACTIONS') != 'true':
        raise RuntimeError('Deze proef gebruikt uitsluitend de eigen macOS-bouwrunner.')
    apps = list((args.bundels / 'macos').glob('*.app'))
    if len(apps) != 1:
        raise RuntimeError('Er moet precies één gebouwde app aanwezig zijn.')
    app = apps[0].resolve()
    info = plistlib.loads((app / 'Contents/Info.plist').read_bytes())
    if info['CFBundleIdentifier'] != 'org.openaec.office-studio':
        raise RuntimeError('Onverwachte app-identificatie.')
    programma = app / 'Contents/MacOS' / info['CFBundleExecutable']
    if processen(programma):
        raise RuntimeError('De eigen proefapp draait al vóór de proef.')
    recent = Path.home() / 'Library/Application Support' / info['CFBundleIdentifier'] / 'recent.json'
    voorkeuren = recent.with_name('voorkeuren.json')
    vorige_voorkeuren = voorkeuren.read_bytes() if voorkeuren.exists() else None
    instellingen = json.loads(vorige_voorkeuren) if vorige_voorkeuren else {}
    instellingen.setdefault('tekst', {})['documentWeergave'] = 'donker'
    instellingen.setdefault('updates', {})['automatisch'] = False
    instellingen['taal'] = 'nl'  # Het lint heeft in elke CI-opname dezelfde opschriften.
    voorkeuren.parent.mkdir(parents=True, exist_ok=True)
    voorkeuren.write_text(json.dumps(instellingen), encoding='utf-8')
    rapport = {'stappen': []}
    gestart = False
    try:
        with tempfile.TemporaryDirectory(prefix='office-macos-openen-') as mapnaam:
            map_ = Path(mapnaam)
            for bron, naam in [('nieuw.xlsx', 'Rekenblad met spaties %.xlsx'),
                              ('nieuw.docx', 'Tweede document.docx')]:
                bestand = map_ / naam
                shutil.copyfile(Path('public/templates') / bron, bestand)
                voor = hashlib.sha256(bestand.read_bytes()).hexdigest()
                # Ook de eerste opening loopt via LaunchServices, zonder bestandsargumenten
                # rechtstreeks aan het programma te geven. De tweede bereikt de draaiende app.
                gestart = True
                subprocess.run(['open', '-a', str(app), str(bestand)], check=True, timeout=20)
                einde = time.monotonic() + 60
                verwerkt = False
                while time.monotonic() < einde:
                    try:
                        lijst = json.loads(recent.read_text(encoding='utf-8'))
                    except (FileNotFoundError, json.JSONDecodeError):
                        lijst = []
                    if any(Path(i['pad']).resolve() == bestand.resolve() for i in lijst):
                        verwerkt = True
                        break
                    time.sleep(.25)
                if not verwerkt or len(processen(programma)) != 1:
                    raise RuntimeError(f'Bestand {naam} is niet door precies één draaiende app verwerkt.')
                if hashlib.sha256(bestand.read_bytes()).hexdigest() != voor:
                    raise RuntimeError('Openen heeft het oorspronkelijke proefbestand gewijzigd.')
                rapport['stappen'].append({'naam': naam, 'sha256': voor,
                                          'viaLaunchServicesVerwerkt': True, 'eenAppProces': True,
                                          'bronOngewijzigd': True})
                print(f'Native macOS-opening geslaagd: {naam}', flush=True)
            toets_eerste_tekst(app, programma, map_, args.rapport, rapport)
    finally:
        if gestart:
            for pid in processen(programma):
                os.kill(pid, signal.SIGTERM)
            einde = time.monotonic() + 10
            while processen(programma) and time.monotonic() < einde:
                time.sleep(.25)
        if vorige_voorkeuren is None:
            voorkeuren.unlink(missing_ok=True)
        else:
            voorkeuren.write_bytes(vorige_voorkeuren)
        rapport['eigenAppAfgesloten'] = not processen(programma)
        args.rapport.parent.mkdir(parents=True, exist_ok=True)
        args.rapport.write_text(json.dumps(rapport, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    if not rapport['eigenAppAfgesloten']:
        raise RuntimeError('De eigen proefapp is niet afgesloten.')


if __name__ == '__main__':
    main()
