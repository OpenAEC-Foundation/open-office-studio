"""Read-only audit of the retained joint job; no build, network or browser.

Usage: python -B audit.py ORIGINAL_PROOF_DIRECTORY REQUEST_JSON
The proof directory contains original-proof.zip, inventory.json and unpacked/.
Prints a receipt; never changes its input. Pillow decodes the original PNGs.
"""
from pathlib import Path, PurePosixPath
import hashlib
import importlib.util
import json
import math
import subprocess
import sys
import zipfile
from PIL import Image

HERE = Path(__file__).resolve().parent
QA = HERE.parents[1]
REPO = QA.parents[1]
APP = "9a9bdbab5692ea444030a2e8e5ba7a9be7e58280"
PRODUCER = "1ae258fb44e57b9341888df48ab4d90c4aee270a"
ADMIN = "54960e390c11f097125ecccaced79e783473a436"


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def git_bytes(commit, path):
    return subprocess.check_output(["git", "show", commit + ":" + path], cwd=REPO)


def audit(proof, request_path):
    inventory = json.loads((proof / "inventory.json").read_bytes())
    raw_zip = (proof / "original-proof.zip").read_bytes()
    assert len(raw_zip) == inventory["zipBytes"] == 2118859
    assert sha(raw_zip) == inventory["zipSha256"] == "ebe758a38e73494f71eb81fb2aa2d5dc07e7e6b9a409065a952f860fe2e2e8e7"
    official = json.loads((HERE / "official-api.json").read_bytes())
    assert official["artifact"]["digest"] == "sha256:" + sha(raw_zip)
    assert official["artifact"]["id"] == inventory["artifact"]
    assert official["artifact"]["size_in_bytes"] == len(raw_zip)
    assert official["artifact"]["workflow_run"]["head_sha"] == ADMIN
    assert official["artifact"]["workflow_run"]["id"] == 46424987816
    assert official["attempt1Job"]["conclusion"] == "success" and official["attempt1Job"]["name"] == "joint"
    root = proof / "unpacked"
    indexed = {i["path"]: i for i in inventory["files"]}
    assert len(indexed) == len(inventory["files"])
    with zipfile.ZipFile(proof / "original-proof.zip") as z:
        names = [i.filename for i in z.infolist() if not i.is_dir()]
        assert len(names) == len(set(names)) and set(names) == set(indexed)
        for name in names:
            p = PurePosixPath(name)
            assert not p.is_absolute() and ".." not in p.parts and "\\" not in name
            raw = z.read(name)
            assert len(raw) == indexed[name]["bytes"] and sha(raw) == indexed[name]["sha256"]
            assert (root / name).read_bytes() == raw

    base = root / "application/.local"
    output = base / "chord380-optimized-proof"
    raw_report = (output / "report.json").read_bytes()
    report = json.loads(raw_report)
    spec = importlib.util.spec_from_file_location("pinned_xml", QA / "optimized/audit_outputs.py")
    xml = importlib.util.module_from_spec(spec)
    assert (QA / "optimized/audit_outputs.py").read_bytes().replace(b"\r\n", b"\n") == git_bytes(PRODUCER, "qa/sxc-chord-render/optimized/audit_outputs.py")
    spec.loader.exec_module(xml)
    independent_xml = xml.audit(output)

    request_raw = request_path.read_bytes()
    assert sha(request_raw) == "9dd36305d98c00826e257399b247af333eb32d6975befb2cfcaf133370ba7ac4"
    request = json.loads(request_raw)
    allocation_raw = (base / "chord380-approved.json").read_bytes()
    allocation = json.loads(allocation_raw)
    assert sha(allocation_raw) == report["allocationSha256"]
    assert report["sourceCommit"] == allocation["source"] == request["application"]["source"] == APP
    assert report["sourceTree"] == allocation["tree"] == request["application"]["tree"] == "10d9689f84d53f30118a1a5f06a8dd086a5d9854"
    assert report["producer"] == {"source": PRODUCER, "tree": request["producer"]["tree"]}
    assert report["execution"]["workflowHead"] == request["admin"]["source"] == ADMIN
    assert report["execution"]["runId"] == allocation["runId"] == "46424987816"
    assert report["execution"]["attempt"] == allocation["attempt"] == "1"
    review = git_bytes(PRODUCER, "qa/sxc-chord-render/optimized/review-manifest.json")
    assert sha(review) == allocation["reviewManifestSha256"] == request["producer"]["reviewManifestSha256"]
    manifest = json.loads(review)
    for role, entries in manifest["inputs"].items():
        for path, expected in entries.items():
            assert sha(git_bytes(APP if role == "application" else PRODUCER, path)) == expected
    admin_review = git_bytes(ADMIN, request["admin"]["reviewReceiptPath"])
    assert sha(admin_review) == request["admin"]["reviewReceiptSha256"]

    clock_raw = (root / ".chord380-supervisor/absolute-clock.json").read_bytes()
    assert sha(clock_raw) == report["budgetSha256"] == allocation["budgetSha256"]
    assert json.loads(clock_raw) == report["budget"]
    clock = report["budget"]
    assert clock["profile"] == "joint20"
    assert clock["phaseCapsMs"] == dict(setup=360000, build=240000, consumers=360000, audit=60000)
    for field, minutes in [("workStopAtMs", 17), ("cleanupStopAtMs", 19), ("uploadStopAtMs", 20)]:
        assert clock[field] == clock["startedAtMs"] + minutes * 60000
    assert clock["source"] == APP and clock["harnessSource"] == PRODUCER
    supervisor = json.loads((root / ".chord380-supervisor/supervisor-report.json").read_bytes())
    assert supervisor["status"] == "passed-stages-pending-independent-official-artifact-review" and "error" not in supervisor
    assert supervisor["clock"] == clock and supervisor["budgetSha256"] == sha(clock_raw)
    assert supervisor["endedAtMs"] < clock["workStopAtMs"]
    stages = []
    for name in ["frontend", "print-build", "browser-print", "independent-xml"]:
        s = json.loads((root / (".chord380-supervisor/" + name + ".json")).read_bytes())
        assert s["status"] == "passed" and s["exitCode"] == 0 and s["ownedTreeClosed"] is True
        assert s["endedAtMs"] < s["stageStopAtMs"] <= report["budget"]["workStopAtMs"]
        stages.append({k: s[k] for k in ["stage", "status", "exitCode", "ownedTreeClosed", "startedAtMs", "endedAtMs"]})

    app_raw = (base / "chord380-optimized-office.build.json").read_bytes()
    print_raw = (base / "chord380-print-component.build.json").read_bytes()
    envelope = json.loads((base / "chord380-optimized-office.office-envelope.json").read_bytes())
    assert envelope["scope"] == "Separate reviewed QA producer; exact C3 Suite frontend only"
    assert sha(app_raw) == report["appReceiptSha256"] == envelope["receiptSha256"]
    assert sha(print_raw) == report["printReceiptSha256"]
    assert json.loads(app_raw) == report["appBuild"] and json.loads(print_raw) == report["printBuild"]
    assert envelope == report["officeEnvelope"]
    assert envelope["builderSha256"] == sha(git_bytes(APP, "scripts/writer-proefbuild.mjs"))
    assert envelope["wrapperSha256"] == sha(git_bytes(PRODUCER, "qa/sxc-chord-render/optimized/build-app.mjs"))
    for role, entries in report["printBuild"]["inputs"].items():
        for path, expected in entries.items():
            assert sha(git_bytes(APP if role == "application" else PRODUCER, path)) == expected
    entry_dir = base / "chord380-print-component.input"
    assert sha((entry_dir / "component.mjs").read_bytes()) == report["printBuild"]["generatedEntrySha256"]
    assert sha((entry_dir / "index.html").read_bytes()) == report["printBuild"]["generatedHtmlSha256"]
    entry = (entry_dir / "component.mjs").read_text()
    for path in report["printBuild"]["productionImports"]:
        assert path in entry
    assert "/qa-producer/src/" not in entry and "__APPLICATION_" not in entry

    # Source/renderer independent: inverse transform + ellipse and chord half-plane.
    variants = [
        ("source-major", 200, 100, 0, False, False, 7798761, 347606),
        ("minor-flip", 100, 200, 30, True, False, 0, 5400000),
        ("major-rotated", 200, 100, 270, False, True, 2700000, 16200000),
        ("full-turn", 200, 100, 0, False, False, 0, 0),
    ]
    pixels = []
    for (name, w, h, rotation, flip_x, flip_y, begin, end), recorded in zip(variants, report["canvas"]):
        image = Image.open(output / ("canvas-" + name + ".png"))
        assert image.size == (400, 400) and image.mode == "RGBA"
        pxs = image.load()
        rx, ry = w / 2, h / 2
        def ray(a):
            angle = a * math.pi / 10800000
            radius = rx * ry / math.hypot(ry * math.cos(angle), rx * math.sin(angle))
            return rx + radius * math.cos(angle), ry + radius * math.sin(angle)
        sx, sy = ray(begin)
        ex, ey = ray(end)
        dx, dy = ex - sx, ey - sy
        length = math.hypot(dx, dy)
        angle = rotation * math.pi / 180
        co, si = math.cos(angle), math.sin(angle)
        checked, inside, mismatches = 0, 0, []
        for y in range(1, 400, 2):
            for x in range(1, 400, 2):
                xx, yy = x + .5 - (80 + rx), y + .5 - (80 + ry)
                u, v = co * xx + si * yy, -si * xx + co * yy
                u, v = (-u if flip_x else u) + rx, (-v if flip_y else v) + ry
                ellipse = ((u - rx) / rx) ** 2 + ((v - ry) / ry) ** 2
                cross = dx * (v - sy) - dy * (u - sx)
                if abs(ellipse - 1) < .06 or (length > 1e-8 and abs(cross) / length < 2):
                    continue
                wanted = ellipse < 1 and (begin == end or cross < 0)
                rgba = pxs[x, y]
                actual = rgba[3] > 200 and rgba[:3] == (153, 204, 255)
                checked += 1
                inside += int(wanted)
                if actual != wanted:
                    mismatches.append([x, y, list(rgba)])
        assert not mismatches and checked == recorded["checked"] and inside == recorded["inside"]
        pixels.append(dict(case=name, checked=checked, inside=inside, mismatches=0))

    original = xml.helpers.parts(QA / "fixtures/calcshapes-converted.xlsx")
    preservation = []
    for name in ["office-preflight.xlsx", "office-edited.xlsx", "office-reopened.xlsx"]:
        saved = xml.helpers.parts(output / name)
        assert saved.keys() == original.keys()
        unchanged = [p for p in original if saved[p] == original[p]]
        assert "xl/styles.xml" in unchanged
        assert all(p in unchanged for p in original if p.startswith(("xl/drawings/", "xl/ctrlProps/", "xl/media/", "xl/comments")))
        preservation.append(dict(file=name, packageParts=len(saved), identicalParts=len(unchanged), stylesUnchanged=True,
                                 changedParts=sorted(p for p in original if p not in unchanged)))
    geometry = []
    for name in ["originalGeometry", "reopenedGeometry"]:
        value = report["routes"][0][name]
        import re
        nums = [float(x) for x in re.findall(r"-?\d+(?:\.\d+)?(?:e[+-]?\d+)?", value["d"], flags=re.I)]
        _, _, w, h = map(float, value["viewBox"].split())
        rx, ry = w / 2, h / 2
        assert len(nums) == 9 and nums[5:7] == [1, 1] and value["fill"] == "#99CCFF"
        for a, indexes in [(7798761, (0, 1)), (347606, (7, 8))]:
            angle = a * math.pi / 10800000
            radius = rx * ry / math.hypot(ry * math.cos(angle), rx * math.sin(angle))
            assert abs(nums[indexes[0]] - (rx + radius * math.cos(angle))) < 1e-8
            assert abs(nums[indexes[1]] - (ry + radius * math.sin(angle))) < 1e-8
        geometry.append(dict(stage=name, rayEndpointsMatch=True, majorArc=True, closed=True))

    return dict(status="PASS_SCOPED_380_OPTIMIZED_UI_XML_AND_PRINT_COMPONENT_ONLY", jointRunStatus="SUCCESS_JOB_COUNTER27_AUDIT_SEPARATE",
        run="46424987816", attempt=1, job=official["attempt1Job"]["id"], artifactExpiresAt=official["artifact"]["expires_at"],
        source=APP, tree=report["sourceTree"], producer=report["producer"], execution=report["execution"],
        originalProof=dict(artifact=inventory["artifact"], bytes=len(raw_zip), sha256=sha(raw_zip), allMembersVerified=len(indexed)),
        requestSha256=sha(request_raw), originalReportSha256=sha(raw_report), xml=independent_xml, pixels=pixels,
        preservation=preservation, geometryFromRecordedDOM=geometry, stages=stages,
        receipts=dict(applicationFiles=len(report["appBuild"]["files"]), printFiles=len(report["printBuild"]["files"]),
            staticResponsesMatched=len(report["staticResponses"]), externalAttempts=0, localFullOutputAvailable=False,
            fullOutputRehash="Runtime verified before/after; audit checks canonical receipts and recorded static-response hashes only. No full output artifact downloaded."),
        budget=dict(profile=clock["profile"], sha256=sha(clock_raw), stageCapsMs=clock["phaseCapsMs"],
            jobElapsedMs=supervisor["endedAtMs"]-clock["startedAtMs"], absolute17Work19Cleanup20Upload=True,
            allAuditedStagesEndedBeforeOwnDeadline=True),
        cleanup=report["cleanup"], limits=["Joint job succeeded; independent #27 functional audit remains with its owner; this audit accepts #380 scope only.",
            "Modern converted XLSX fixture; no new SXC import/conversion test.",
            "Separate exact-production-source canvas component; no native app print dialog, complete PDF or standalone acceptance.",
            "Native Windows/Linux/macOS checks remain with their platform owners.",
            "UI preflight/UndoRedo/noTauri evidence is from the pinned runner and original images, not a new local GUI test."])


if __name__ == "__main__":
    # Derived receipt uses canonical UTF8/LF on Windows as well as Linux.
    sys.stdout.buffer.write((json.dumps(audit(Path(sys.argv[1]), Path(sys.argv[2])), indent=2) + "\n").encode("utf-8"))
