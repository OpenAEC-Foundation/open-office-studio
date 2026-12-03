"""Controleer de uitgepakte inhoud van een Office-installer."""
from pathlib import Path
import sys


def controleer_pakketinhoud(map):
    if not map.is_dir():
        raise ValueError(f"Pakketmap ontbreekt: {map}")
    verboden = {"kantoorruntime", "libreoffice.app", "soffice", "soffice.bin",
                "soffice.com", "soffice.exe", "libmergedlo.so", "mergedlo.dll"}
    for pad in map.rglob("*"):
        if pad.name.casefold() in verboden:
            raise ValueError(f"Geneste kantoorruntime in pakket: {pad.relative_to(map)}")


if __name__ == "__main__":
    controleer_pakketinhoud(Path(sys.argv[1]))
