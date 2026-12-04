"""Herkenbare documenttekst voor de native eerste-tekeningproef (#359)."""
from pathlib import Path
import re
from zipfile import ZipFile

REGELS = {".docx": ("Winter morning", "Silver lantern", "Garden window"),
          ".odt": ("Spring garden", "Open window", "Morning light")}


def maak_document(sjabloon: Path, doel: Path):
    if doel.suffix == ".odt":
        media = "application/vnd.oasis.opendocument.text"
        office = "urn:oasis:names:tc:opendocument:xmlns:office:1.0"
        tekst = "urn:oasis:names:tc:opendocument:xmlns:text:1.0"
        manifest = "urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"
        alineas = "".join(f"<text:p>{regel}</text:p>" for regel in REGELS[doel.suffix])
        with ZipFile(doel, "w") as uit:
            uit.writestr("mimetype", media)
            uit.writestr("content.xml", f'<office:document-content xmlns:office="{office}" xmlns:text="{tekst}" '
                         f'office:version="1.3"><office:body><office:text>{alineas}</office:text></office:body></office:document-content>')
            uit.writestr("META-INF/manifest.xml", f'<manifest:manifest xmlns:manifest="{manifest}" manifest:version="1.3">'
                         f'<manifest:file-entry manifest:full-path="/" manifest:media-type="{media}"/>'
                         '<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>')
        return
    with ZipFile(sjabloon) as bron, ZipFile(doel, "w") as uit:
        for deel in bron.infolist():
            inhoud = bron.read(deel)
            if deel.filename == "word/document.xml":
                tekst = inhoud.decode("utf-8")
                sectie = re.search(r"<w:sectPr\b.*?</w:sectPr>", tekst, re.S)
                alineas = "".join(
                    f"<w:p><w:r><w:rPr><w:sz w:val=\"36\"/></w:rPr><w:t>{regel}</w:t></w:r></w:p>"
                    for regel in REGELS[doel.suffix]
                )
                tekst, aantal = re.subn(r"<w:body>.*?</w:body>", "<w:body>" + alineas +
                                        (sectie.group() if sectie else "") + "</w:body>", tekst, flags=re.S)
                if aantal != 1:
                    raise ValueError("Onverwachte indeling van het Writer-sjabloon.")
                inhoud = tekst.encode("utf-8")
            uit.writestr(deel, inhoud)


def leesbaar(tekst: str, doel: Path):
    woorden = " ".join(tekst.casefold().split())
    return all(regel.casefold() in woorden for regel in REGELS[doel.suffix])


def writer_lint_zichtbaar(tekst: str):
    """Zoek twee onafhankelijke lintgroepen; een titelbalk of splash telt niet."""
    woorden = set(re.findall(r"[^\W\d_]+", tekst.casefold()))
    groepen = ({"insert", "invoegen"}, {"clipboard", "klembord"},
               {"paragraph", "alinea"}, {"font", "lettertype"})
    return sum(bool(woorden & groep) for groep in groepen) >= 2
