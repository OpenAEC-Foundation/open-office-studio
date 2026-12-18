"""Independent XML check extending the immutable Q4 oracle; no Office calls."""
from copy import deepcopy
from hashlib import sha256
from importlib.util import module_from_spec, spec_from_file_location
from io import BytesIO
import json
from pathlib import Path
import sys
from xml.etree import ElementTree as E
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
Q4_PATH = "qa/paste-special-20261210/oracle.py"


def load_q4(path):
    expected = json.loads((HERE / "source-pins.json").read_text())["q4"][Q4_PATH]
    assert sha256(Path(path).read_bytes()).hexdigest() == expected["sha256"], "Q4 oracle bytes"
    spec = spec_from_file_location("q4_oracle_448", path)
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def expected(q4, region, stage):
    assert region in ("en-US", "nl-NL")
    assert stage in ("baseline", "final", "preflight")
    if stage == "preflight":
        return q4.expected("preflight")
    cells = deepcopy(q4.baseline())
    if stage == "final":
        # Fixed decimal arithmetic, not a result read from either calculation engine.
        a, c1, total = ("1.234", "4.234", "2.468") if region == "en-US" else ("1234", "1237", "2468")
        for address, value in [("A1", a), ("A2", a), ("C1", c1), ("C2", total), ("L1", total)]:
            cells[address]["value"] = value
    return cells


def inspect(data, fixture, q4, region, stage):
    actual = q4.snapshot(data)
    wanted = expected(q4, region, stage)
    with ZipFile(BytesIO(data)) as z, ZipFile(BytesIO(fixture)) as original:
        # No formatting command is part of this case; keep every style byte and cell style index.
        styles_equal = z.read("xl/styles.xml") == original.read("xl/styles.xml")
        names = E.fromstring(z.read("xl/workbook.xml")).findall("{*}definedNames/{*}definedName")
        setting = [n for n in names if n.get("name") == "_OpenAEC_NumberLocale"]
        region_ok = len(setting) == 1 and setting[0].get("hidden") == "1" and setting[0].text == json.dumps(region)
        def indices(archive):
            sheet = E.fromstring(archive.read("xl/worksheets/sheet1.xml"))
            assert sheet.tag == "{" + q4.NS + "}worksheet"
            cells = sheet.findall("{*}sheetData/{*}row/{*}c")
            assert len(cells) == len({c.get("r") for c in cells}), "Duplicate worksheet cell"
            return {c.get("r"): c.get("s", "0") for c in cells}
        original_indices = indices(original)
        if stage == "preflight":
            original_indices["N1"] = "0"
        current_indices = indices(z)
        indices_equal = current_indices == original_indices
        def formulas(archive):
            sheet = E.fromstring(archive.read("xl/worksheets/sheet1.xml"))
            return {c.get("r"): (dict(f.attrib), f.text, len(f))
                    for c in sheet.findall("{*}sheetData/{*}row/{*}c") if (f := c.find("{*}f")) is not None}
        formula_structure_equal = formulas(z) == formulas(original)
    return {"pass": actual == wanted and styles_equal and region_ok and indices_equal and formula_structure_equal,
            "region": region, "stage": stage, "sha256": sha256(data).hexdigest(),
            "actual": actual, "expected": wanted, "allStyleBytesEqual": styles_equal,
            "cellStyleIndicesEqual": indices_equal, "regionPreserved": region_ok,
            "formulaStructureEqual": formula_structure_equal}


if __name__ == "__main__":
    # CLI reads existing bytes only; it never creates a browser or computes formulas.
    _, q4_path, source, fixture, region, stage = sys.argv
    try:
        result = inspect(Path(source).read_bytes(), Path(fixture).read_bytes(), load_q4(q4_path), region, stage)
    except Exception as error:
        result = {"pass": False, "error": repr(error), "region": region, "stage": stage}
    print(json.dumps(result, sort_keys=True))
