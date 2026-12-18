"""Pure XML positives and mutants. Not UI/product acceptance."""
from io import BytesIO
import os
from pathlib import Path
import unittest
from zipfile import ZipFile, ZIP_DEFLATED
from oracle import load_q4, expected, inspect

HERE = Path(__file__).resolve().parent
Q4 = load_q4(Path(os.environ["OOS448_Q4_ROOT"]) / "qa/paste-special-20261210/oracle.py")


def replace(data, name, change):
    out = BytesIO()
    with ZipFile(BytesIO(data)) as z, ZipFile(out, "w", ZIP_DEFLATED) as target:
        for p in z.namelist():
            target.writestr(p, change(z.read(p)) if p == name else z.read(p))
    return out.getvalue()


def saved(region, stage):
    data = Q4.workbook(expected(Q4, region, stage))
    with ZipFile(HERE / "fixtures" / (region + ".xlsx")) as z:
        workbook = z.read("xl/workbook.xml")
    return replace(data, "xl/workbook.xml", lambda _b: workbook)


class OracleChecks(unittest.TestCase):
    def check_bytes(self, data, region="en-US", stage="final"):
        return inspect(data, (HERE / "fixtures" / (region + ".xlsx")).read_bytes(), Q4, region, stage)

    def test_baseline_and_hand_enumerated_final_and_preflight(self):
        for region in ["en-US", "nl-NL"]:
            for stage in ["baseline", "final", "preflight"]:
                with self.subTest(region=region, stage=stage):
                    self.assertTrue(self.check_bytes(saved(region, stage), region, stage)["pass"])

    def test_mutants_cannot_be_promoted(self):
        data = saved("en-US", "final")
        mutations = [
            ("xl/worksheets/sheet1.xml", lambda b: b.replace(b">1.234<", b">1234<", 1)),
            ("xl/worksheets/sheet1.xml", lambda b: b.replace(b">4.234<", b">999<", 1)),
            ("xl/worksheets/sheet1.xml", lambda b: b.replace(b"$A$1+B1", b"$A$1+B2")),
            ("xl/worksheets/sheet1.xml", lambda b: b.replace(b":f>", b':f t="array">', 1)),
            ("xl/worksheets/sheet1.xml", lambda b: b.replace(b'r="A1" s="1"', b'r="A1" s="2"')),
            ("xl/worksheets/sheet1.xml", lambda b: b.replace(b"</ns0:row>", b'<ns0:c r="Z1" s="1"/></ns0:row>', 1)),
            ("xl/worksheets/sheet1.xml", lambda b: b.replace(b"</ns0:row>", b'<ns0:c r="A1" s="1"><ns0:v>1.234</ns0:v></ns0:c></ns0:row>', 1)),
            ("xl/styles.xml", lambda b: b + b" "),
            ("xl/workbook.xml", lambda b: b.replace(b"en-US", b"nl-NL")),
        ]
        for name, change in mutations:
            with self.subTest(name=name, mutation=mutations.index((name, change))):
                changed = replace(data, name, change)
                self.assertNotEqual(data, changed, "mutation must actually change bytes")
                try:
                    result = self.check_bytes(changed)
                except Exception:
                    continue
                self.assertFalse(result["pass"])

    def test_locale_only_checkpoint_is_not_cell_edit_or_lost_metadata(self):
        checkpoint = saved("nl-NL", "baseline")
        self.assertTrue(self.check_bytes(checkpoint, "nl-NL", "baseline")["pass"])
        # A locale-only checkpoint must retain all original values/styles/formulas.
        self.assertFalse(self.check_bytes(saved("nl-NL", "final"), "nl-NL", "baseline")["pass"])
        self.assertFalse(self.check_bytes(saved("en-US", "baseline"), "nl-NL", "baseline")["pass"])
        self.assertFalse(self.check_bytes(checkpoint, "nl-NL", "final")["pass"])


if __name__ == "__main__":
    unittest.main()
