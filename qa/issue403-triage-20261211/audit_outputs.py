"""Independent read-only OOXML audit of the explicitly offline SDK controls."""
import copy
import hashlib
import json
import pathlib
import xml.etree.ElementTree as ET
from zipfile import ZipFile

HERE = pathlib.Path(__file__).resolve().parents[2] / "docs/tests/issue403-triage-20261211"


def package(path):
    with ZipFile(path) as archive:
        assert archive.testzip() is None
        return {name: archive.read(name) for name in archive.namelist()}


def tree(node):
    return (node.tag, tuple(sorted(node.attrib.items())), node.text or "", node.tail or "", tuple(tree(child) for child in node))


checks = []
for arm in ("ordinary", "history"):
    before = package(HERE / "sdk-model-output" / (arm + "-before.pptx"))
    after = package(HERE / "sdk-model-output" / (arm + "-deleted.pptx"))
    assert set(before) == set(after)
    assert [name for name in before if before[name] != after[name]] == ["ppt/slides/slide1.xml"]
    expected = copy.deepcopy(ET.fromstring(before["ppt/slides/slide1.xml"]))
    shapes = expected.findall(".//{http://schemas.openxmlformats.org/presentationml/2006/main}sp")
    assert len(shapes) == 2
    title = shapes[0]
    identity = title.find("./{*}nvSpPr/{*}cNvPr")
    assert identity.attrib["id"] == "2" and identity.attrib["name"] == "Title 1"
    runs = title.findall(".//{http://schemas.openxmlformats.org/drawingml/2006/main}t")
    assert len(runs) == 1 and runs[0].text == "Een mooi woord"
    runs[0].text = "Een mooi "
    assert tree(expected) == tree(ET.fromstring(after["ppt/slides/slide1.xml"]))
    checks.append({"arm": arm, "CRC": "PASS", "allOtherPartsUnchanged": True, "exactWholeSlideTreeExceptTitleText": True})

print(json.dumps({"status": "PASS_OFFLINE_OUTPUT_ONLY", "checks": checks, "native": False, "freshProcess": False}, indent=2))
