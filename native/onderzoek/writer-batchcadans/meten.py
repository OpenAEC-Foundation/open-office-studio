"""Herhaal de gewone desktopproef met batchlengte en IPC-antwoordtijd."""
from pathlib import Path
import hashlib
import json
import os
import shutil
import subprocess
import sys
import time

HIER = Path(__file__).resolve().parent
REPO = HIER.parents[2]
LOKAAL = REPO / ".local/integratiecontrole"
DUO = LOKAAL / "encodercache-desktop-v2"
PROEF = DUO / "vergelijkingen/1796639754027210678"
BOUW = DUO / "bouwpogingen/1796639024593659928"
BASIS_SHA = "609fa83815360989126264caee785e5e2a4bda701a271d1fa3ef9287b868b776"


def sha(pad):
    return hashlib.sha256(pad.read_bytes()).hexdigest()


def omgeving(meta):
    hulp = LOKAAL / "font-rij-native/gereedschap/uitgepakt/usr"
    env = {**os.environ, "PATH": f"{hulp}/bin:/usr/bin:/bin",
           "LD_LIBRARY_PATH": str(hulp / "lib/x86_64-linux-gnu"),
           "GDK_SCALE": "1", "GDK_DPI_SCALE": "1", "OFFICE_FRAMEBASIS_RESET": "0",
           "OFFICE_MUTATIE": "0", "OFFICE_NAV_VARIANT": "E", "OFFICE_E_PROFIEL": "0",
           "OFFICE_RENDER_TELLERS": "0", "OFFICE_WACHTRIJ_PROBE": "1", "OFFICE_PRIVATE_OPT_IN": "0"}
    for naam in ("OFFICE_TEST_JOURNAAL", "OFFICE_DOM_KLIK"):
        env.pop(naam, None)
    for rol in ("main", "editors", "kern", "worker"):
        env["OFFICE_VERWACHT_" + rol.upper()] = meta[rol]["sha256"]
    for rol in ("main", "editors"):
        env["OFFICE_" + rol.upper() + "_PAD"] = meta[rol]["pad"]
    return env


def meten():
    programma = BOUW / "open-office-studio-basis"
    assert sha(programma) == BASIS_SHA
    for naam, verwacht in json.loads((PROEF / "proefbronnen.json").read_text()).items():
        assert sha(REPO / naam) == verwacht, naam
    poging = LOKAAL / "writer-batchcadans" / str(time.time_ns())
    poging.mkdir(parents=True)
    print(poging, flush=True)
    shutil.copyfile(PROEF / "proef.py", poging / "proef.py")
    origineel = (PROEF / "probe-actueel.js").read_text().strip()
    uitbreiding = (HIER / "ipc.js").read_text()
    (poging / "probe-actueel.js").write_text(
        "(() => {const ijking = " + origineel + ";\n" + uitbreiding + ";\nreturn ijking;})()"
    )
    meta = json.loads((LOKAAL / "native-workerbinding/bronbundel.json").read_text())
    env = omgeving(meta)
    for nummer in ("1", "2"):
        with (poging / (nummer + ".log")).open("w") as log:
            subprocess.run([sys.executable, str(poging / "proef.py"), "--programma", str(programma),
                            "--uitvoer", str(poging / nummer), "--versie", "2026.45.52"],
                           env=env, stdout=log, stderr=subprocess.STDOUT, check=True, timeout=450)


if __name__ == "__main__":
    meten()
