"""Independent stdlib OPC/XML oracle for the retained app-wrapper regression.

Usage: python audit.py OUTPUT_DIRECTORY [--self-test]
The oracle never uses the app's package, chart or workbook reader.
"""
import copy
import hashlib
import io
import json
import posixpath
import sys
import zipfile
from pathlib import Path
import xml.etree.ElementTree as ET

C = "http://schemas.openxmlformats.org/drawingml/2006/chart"
S = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
R = "http://schemas.openxmlformats.org/package/2006/relationships"
K = "urn:chart66:app-save:unknown"
NS = {"c": C, "s": S}
CHART = "xl/charts/chart1.xml"
SHEET = "xl/worksheets/sheet1.xml"
BOOK = "xl/workbook.xml"
hash_bytes = lambda b: hashlib.sha256(b).hexdigest()


def package(raw):
    assert len(raw) < 1024 * 1024, "bounded fixture ZIP"
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        infos = z.infolist()
        names = [i.filename for i in infos]
        assert len(names) == len(set(names)) == 13
        assert sum(i.file_size for i in infos) < 1024 * 1024
        for i in infos:
            assert not i.filename.startswith(("/", "\\"))
            assert not any(x in ("", ".", "..") for x in i.filename.split("/"))
            assert ":" not in i.filename and "\\" not in i.filename
            assert i.external_attr >> 16 & 0o170000 != 0o120000
        assert z.testzip() is None
        parts = {i.filename: z.read(i) for i in infos}
    for path, data in parts.items():
        if not path.endswith(".rels"):
            continue
        root = ET.fromstring(data)
        ids = []
        owner_dir = "" if path == "_rels/.rels" else posixpath.dirname(posixpath.dirname(path))
        for rel in root:
            assert rel.tag == f"{{{R}}}Relationship"
            ids.append(rel.attrib["Id"])
            assert rel.attrib.get("TargetMode") != "External"
            target = posixpath.normpath(posixpath.join(owner_dir, rel.attrib["Target"])).lstrip("/")
            assert target in parts, (path, target)
        assert len(ids) == len(set(ids))
    return parts


def tree(raw):
    return ET.fromstring(raw, parser=ET.XMLParser(target=ET.TreeBuilder(insert_comments=True, insert_pis=True)))


def shape(e):
    return (str(e.tag), sorted(e.attrib.items()), e.text or "", e.tail or "", [shape(c) for c in e])


def cells(root):
    return {c.attrib["r"]: c for c in root.findall(".//s:c", NS)}


def cell_value(c):
    if c.attrib.get("t") == "inlineStr":
        return "".join(c.itertext())
    return c.findtext("s:v", namespaces=NS)


def state(root):
    return [{
        "refs": [f.text for f in s.findall(".//c:f", NS)],
        "names": [v.text for v in s.findall("c:tx//c:v", NS)],
        "categories": [v.text for v in s.findall("c:cat//c:v", NS)],
        "values": [float(v.text) for v in s.findall("c:val//c:v", NS)],
    } for s in root.findall(".//c:ser", NS)]


def check(source, output):
    assert set(output) == set(source)
    before, after = tree(source[CHART]), tree(output[CHART])
    original = state(before)
    current = state(after)
    refs = [[f"'Blad 1'!${col}$1", "'Blad 1'!$A$2:$A$4", f"'Blad 1'!${col}$2:${col}$4"] for col in ("B", "C")]
    assert [s["refs"] for s in original] == refs
    assert [s["values"] for s in original] == [[12, 14, 16], [1200, 1400, 1600]]
    assert [s["names"] for s in original] == [["Aantal"], ["Prijs"]]
    assert [s["categories"] for s in original] == [["Jan", "Feb", "Mar"]] * 2
    assert [s["refs"] for s in current] == refs
    assert [s["values"] for s in current] == [[77, 14, 16], [1200, 28, 1600]]
    assert [s["names"] for s in current] == [["Hout"], ["Prijs"]]
    assert [s["categories"] for s in current] == [["Jan", "2030", "Mar"]] * 2
    # Cache point counts and index coverage are checked independently of v texts.
    for cache in after.findall(".//c:numCache", NS) + after.findall(".//c:strCache", NS):
        count = int(cache.find("c:ptCount", NS).attrib["val"])
        assert [int(p.attrib["idx"]) for p in cache.findall("c:pt", NS)] == list(range(count))
    axes = after.findall(".//c:valAx", NS)
    assert len(axes) == 2
    chart_axes = [[e.attrib["val"] for e in c.findall("c:axId", NS)] for c in after.findall(".//c:lineChart", NS)]
    assert chart_axes == [["500100001", "500100002"], ["500100003", "500100004"]]
    assert [a.find("c:axId", NS).attrib["val"] for a in axes] == ["500100002", "500100004"]
    trends = after.findall(".//c:trendline", NS)
    assert len(trends) == 1 and trends[0].find("c:trendlineType", NS).attrib["val"] == "linear"
    assert trends[0].findtext("c:name", namespaces=NS) == "Aantal trend"
    unknown = after.findall(f".//{{{K}}}keep")
    assert len(unknown) == 1 and unknown[0].attrib == {"token": "do-not-drop"}
    old_v, new_v = before.findall(".//c:v", NS), after.findall(".//c:v", NS)
    assert len(old_v) == len(new_v)
    for a, b in zip(old_v, new_v):
        b.text = a.text
    assert shape(after) == shape(before), "Only verified scalar cache texts may change in chart"

    old_sheet, new_sheet = tree(source[SHEET]), tree(output[SHEET])
    old_cells, new_cells = cells(old_sheet), cells(new_sheet)
    assert set(new_cells) == set(old_cells)
    expected = {
        "B1": f'<c xmlns="{S}" r="B1" t="inlineStr"><is><t xml:space="preserve">Hout</t></is></c>',
        "B2": f'<c xmlns="{S}" r="B2"><v>77</v></c>',
        "A3": f'<c xmlns="{S}" r="A3"><v>2030</v></c>',
        "C3": f'<c xmlns="{S}" r="C3"><f>B3*2</f><v>28</v></c>',
    }
    assert [cell_value(old_cells[a]) for a in expected] == ["Aantal", "12", "Feb", "1400"]
    for address, expected_xml in expected.items():
        c = new_cells[address]
        assert shape(c) == shape(tree(expected_xml))
        parent = next(e for e in new_sheet.iter() if c in list(e))
        index = list(parent).index(c)
        parent.remove(c)
        parent.insert(index, copy.deepcopy(old_cells[address]))
    assert shape(new_sheet) == shape(old_sheet), "All other worksheet XML is preserved"
    old_book, new_book = tree(source[BOOK]), tree(output[BOOK])
    names = new_book.findall("s:definedNames/s:definedName", NS)
    assert len(names) == 1
    assert names[0].attrib == {"name": "_OpenAEC_NumberLocale", "hidden": "1"}
    assert names[0].text == '"en-US"'
    new_book.find("s:definedNames", NS).remove(names[0])
    assert shape(new_book) == shape(old_book)
    for name in source.keys() - {CHART, SHEET, BOOK}:
        assert output[name] == source[name], name
    return {"series": current, "secondaryAxes": chart_axes, "trendlineCount": 1,
            "unknownXmlPreserved": True, "unchangedParts": len(source) - 3}


def mutants(source, saved):
    cases = {
        "stale-value-cache": (CHART, lambda r: setattr(r.find(".//c:val//c:v", NS), "text", "12")),
        "wrong-series-ref": (CHART, lambda r: setattr(r.find(".//c:ser//c:f", NS), "text", "'Blad 1'!$Z$1")),
        "wrong-cache-index": (CHART, lambda r: r.find(".//c:val//c:pt", NS).set("idx", "99")),
        "wrong-secondary-axis": (CHART, lambda r: r.findall(".//c:lineChart", NS)[1].find("c:axId", NS).set("val", "500100001")),
        "changed-trendline": (CHART, lambda r: r.find(".//c:trendline/c:trendlineType", NS).set("val", "exp")),
        "unknown-attribute-loss": (CHART, lambda r: r.find(f".//{{{K}}}keep").attrib.clear()),
        "unknown-chart-attribute": (CHART, lambda r: r.set("unexpected", "changed")),
        "wrong-formula-cache": (SHEET, lambda r: setattr(cells(r)["C3"].find("s:v", NS), "text", "1400")),
        "unrelated-cell-change": (SHEET, lambda r: setattr(cells(r)["C4"].find("s:v", NS), "text", "999")),
    }
    result = []
    for name, (part, mutate) in cases.items():
        altered = dict(saved)
        r = tree(altered[part])
        mutate(r)
        altered[part] = ET.tostring(r, encoding="utf-8")
        try:
            check(source, altered)
        except (AssertionError, KeyError, ValueError, AttributeError):
            result.append({"case": name, "rejected": True, "alteredPartSha256": hash_bytes(altered[part])})
        else:
            raise AssertionError(f"Oracle accepted mutant {name}")
    altered = dict(saved)
    rel = next(p for p in saved if p.startswith("xl/drawings/") and p.endswith(".rels"))
    altered[rel] += b" "
    try:
        check(source, altered)
    except AssertionError:
        result.append({"case": "drawing-relationship-part-change", "rejected": True})
    else:
        raise AssertionError("Oracle accepted relationship change")
    return result


def main():
    directory = Path(sys.argv[1])
    raws = {name: (directory / name).read_bytes() for name in ("source.xlsx", "saved.xlsx", "fresh-resaved.xlsx")}
    parts = {name: package(raw) for name, raw in raws.items()}
    checks = {name: check(parts["source.xlsx"], parts[name]) for name in ("saved.xlsx", "fresh-resaved.xlsx")}
    assert parts["saved.xlsx"] == parts["fresh-resaved.xlsx"]
    report = {"status": "PASS", "oracle": "Python stdlib zipfile + ElementTree, no app/vendor parsers",
              "files": {name: {"bytes": len(raw), "sha256": hash_bytes(raw)} for name, raw in raws.items()},
              "checks": checks, "resavedAllPartsByteIdentical": True,
              "mutants": mutants(parts["source.xlsx"], parts["saved.xlsx"]) if "--self-test" in sys.argv else []}
    print(json.dumps(report, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
