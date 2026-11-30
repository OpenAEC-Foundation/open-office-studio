"""Independent optimized saved-file XML audit; no app, engine or renderer imports."""
import hashlib
import importlib.util
import json
from pathlib import Path
import sys

BASE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("chord_xml_helpers", BASE.parent / "audit_outputs.py")
helpers = importlib.util.module_from_spec(spec)
spec.loader.exec_module(helpers)
sha = lambda b: hashlib.sha256(b).hexdigest()

def audit(output):
    report = json.loads((output / "report.json").read_bytes())
    assert report["status"] == "functional-collected-optimized-office-and-separate-print-pending-xml-audit"
    assert report["buildsVerifiedBeforeAndAfter"] is True
    assert report["sourceUnchanged"] is True
    assert all(report["cleanup"].values()) and not report["cleanupErrors"]
    assert not report["staticFailures"] and not report["externalAttempts"] and report["staticResponses"]
    assert report["officeEnvelope"]["budgetSha256"] == report["budgetSha256"] == report["printBuild"]["budgetSha256"]
    app, component = report["appBuild"], report["printBuild"]
    for r in [app, component]:
        assert r["source"] == report["sourceCommit"] and r["tree"] == report["sourceTree"]
    assert app["route"] == "/office/" and app["base"] == "./"
    assert report["officeEnvelope"]["variant"] == "office"
    assert component["schema"] == "chord380-production-print-component-v2"
    assert component["producer"] == report["producer"] == report["officeEnvelope"]["producer"]
    roots = report["checkoutRoots"]
    assert roots["application"] != roots["producer"]
    for path in component["productionImports"]:
        assert Path(path).is_relative_to(Path(roots["application"]) / "src")
        assert not Path(path).is_relative_to(Path(roots["producer"]))
    for response in report["staticResponses"]:
        assert response["phase"] in ["office", "print-component"]
        receipt = app if response["phase"] == "office" else component
        assert receipt["files"][response["path"]] == response["sha256"] and response["status"] == 200
    assert any(r["path"] == "index.html" and r["phase"] == "office" for r in report["staticResponses"])
    assert any(r["path"] == "index.html" and r["phase"] == "print-component" for r in report["staticResponses"])
    source = BASE.parent / "fixtures/calcshapes-converted.xlsx"
    assert sha(source.read_bytes()) == "7b3410fa3b5cb0897bf6a4caf61390e65199aa5e9f5c1f95f3025c49932c1196"
    original = helpers.parts(source)
    assert len(report["routes"]) == 1
    route = report["routes"][0]
    assert route["route"] == "/office/" and not route["errors"]
    assert route["status"] == "collected-optimized-office-ui-edit-undo-redo-save-fresh-reopen"
    assert all(route["shortPreflight"].get(k) for k in ["focus", "actualSaveDownload", "closedContextAndFreshReopen"])
    saved = []
    for stage in ["preflight", "edited", "reopened"]:
        path = output / ("office-" + stage + ".xlsx")
        raw = path.read_bytes(); package = helpers.parts(path)
        assert sha(raw) == route["outputHashes"][stage]
        assert helpers.objects(package) == helpers.objects(original), "Original object parts changed"
        cells = helpers.cells(package)
        assert cells[1:] == [{}, {}]
        assert set(cells[0]) == ({"C13"} if stage == "preflight" else {"C13", "H1", "I1"})
        assert cells[0]["C13"]["value"] == "Note attached" and cells[0]["C13"]["formula"] is None
        if stage != "preflight":
            assert cells[0]["H1"]["value"] == "QA_CHORD_380" and cells[0]["H1"]["formula"] is None
            assert cells[0]["I1"]["formula"] == "40+2" and float(cells[0]["I1"]["value"]) == 42
        saved.append({"file": path.name, "sha256": sha(raw), "objectsUnchanged": True})
    assert [c["case"] for c in report["canvas"]] == ["source-major", "minor-flip", "major-rotated", "full-turn"]
    for c in report["canvas"]:
        assert c["checked"] > 1500 and c["inside"] > 100 and c["mismatches"] == []
        assert c["pngFile"] == "canvas-" + c["case"] + ".png"
        assert sha((output / c["pngFile"]).read_bytes()) == c["pngSha256"]
    return {"status": "passed-independent-optimized-office-xml-and-separate-print-audit",
            "source": report["sourceCommit"], "tree": report["sourceTree"], "saved": saved,
            "scope": "Optimized /office/ modern XLSX plus separate source-bundled print component only; no native, SXC browser import, complete PDF or all-object appearance claim"}

if __name__ == "__main__":
    print(json.dumps(audit(Path(sys.argv[1]))))
