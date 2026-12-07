"""Controleer losse invoer en direct fysiek bewaren op de eigen documentkopie."""
import asyncio
import hashlib
import json
import shutil
import subprocess
import time
from xml.etree import ElementTree as ET
from zipfile import ZipFile


async def controle(p, toets, bron, meting):
    await toets(p, "ctrl+End")
    await p.ev("window._voorLos=stand();true")
    begintekst = await p.ev("tekst()")
    await p.ev("window._losBegin=performance.now();window._losVanaf=_keyupTijden.length;true")
    subprocess.run(["xdotool", "key", "--clearmodifiers", "q"], check=True)
    los = await p.run("""
        const eind=performance.now()+15000;
        while(!_keyupTijden.slice(_losVanaf).some(x=>x.key==='q')){
          if(performance.now()>eind)throw Error('Losse toets ontbreekt');
          await new Promise(klaar=>setTimeout(klaar,10));
        }
        await api().flushPendingInput();
        return {bron:tekst(),duur_ms:performance.now()-_losBegin};
    """)
    assert los.pop("bron") == begintekst + "q"
    meting["losse_toets"] = los
    await p.ev("window._naLos=stand();true")
    await asyncio.sleep(.75)
    kopie = bron.with_name("voor-bewaren.docx")
    assert not kopie.exists()
    shutil.copyfile(bron, kopie)
    voor = bron.stat().st_mtime_ns
    staart = "abcdefghijklmnopqrstuvwxyzzz"
    subprocess.run(["xdotool", "type", "--clearmodifiers", "--delay", "2", staart], check=True)
    subprocess.run(["xdotool", "key", "--clearmodifiers", *["shift+Left"] * 3], check=True)
    subprocess.run(["xdotool", "type", "--clearmodifiers", "--delay", "2", "einde"], check=True)
    subprocess.run(["xdotool", "key", "--clearmodifiers", "ctrl+s"], check=True)
    eind = time.monotonic() + 30
    while bron.stat().st_mtime_ns == voor:
        if time.monotonic() >= eind:
            raise TimeoutError("Sneltoets heeft eigen bestand niet opgeslagen")
        await asyncio.sleep(.05)
    verwacht = begintekst + "q" + staart[:-3] + "einde"
    ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    with ZipFile(bron) as z, ZipFile(kopie) as orig:
        xml = ET.fromstring(z.read("word/document.xml"))
        oud = ET.fromstring(orig.read("word/document.xml"))
        opgeslagen = "".join(t.text or "" for para in xml.findall(".//w:body/w:p", ns)
                             for t in para.findall(".//w:t", ns))
        assert opgeslagen == verwacht, (opgeslagen[-100:], verwacht[-100:])
        for naam in ["styles", "settings"]:
            onderdeel = f"word/{naam}.xml"
            assert z.read(onderdeel) == orig.read(onderdeel)
        assert [ET.tostring(t) for t in xml.findall(".//w:tbl", ns)] == [
            ET.tostring(t) for t in oud.findall(".//w:tbl", ns)]
    assert await p.ev("tekst()") == verwacht
    meting.update(vervanging_na_selectie=True, direct_ctrl_s_exact=True,
                  bewaard_sha256=hashlib.sha256(bron.read_bytes()).hexdigest())
    await p.ev("window._naGemengd=stand();true")
    groepen = 0
    while not await p.ev("stand()===_naLos"):
        assert groepen < 8, "Undo keert niet terug tot de pauze"
        await toets(p, "ctrl+z")
        groepen += 1
        assert await p.ev("tekst().startsWith(" + json.dumps(begintekst + "q") + ")")
    await toets(p, "ctrl+z")
    assert await p.ev("stand()===_voorLos")
    for _ in range(groepen + 1):
        await toets(p, "ctrl+y")
    assert await p.ev("stand()===_naGemengd")
    meting.update(undo_tot_pauze=groepen, losse_undo_en_redo_exact=True)
