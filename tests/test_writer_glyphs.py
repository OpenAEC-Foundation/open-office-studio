from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from writer_glyphs import leesbaar, writer_lint_zichtbaar


class EersteWriterOpname(unittest.TestCase):
    def test_splash_lint_en_documenttekst_zijn_afzonderlijk_herkenbaar(self):
        doel = Path("Document.docx")
        inhoud = "Winter morning\nSilver lantern\nGarden window"
        for tekst, lint, document in [
            ("Open Office Studio — Document.docx", False, False),
            ("Invoegen\nKlembord\nLettertype", True, False),
            (inhoud, False, True),
            ("Insert\nParagraph\n" + inhoud, True, True),
        ]:
            with self.subTest(tekst=tekst):
                self.assertEqual(writer_lint_zichtbaar(tekst), lint)
                self.assertEqual(leesbaar(tekst, doel), document)
