"""Offline audit of retained small reports; no network, execution or new native claim."""
from pathlib import Path
import base64, hashlib, io, json, zipfile
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parent
sha = lambda b: hashlib.sha256(b).hexdigest()
receipt = json.loads((ROOT / "receipt.json").read_bytes())
for name, identity in receipt["proof"].items():
    data = (ROOT / name).read_bytes()
    assert len(data) == identity["bytes"] and sha(data) == identity["sha256"], name
run = json.loads((ROOT / "run-attempt1.json").read_bytes())
assert run["id"] == 49496635775 and run["run_attempt"] == 1
assert run["head_sha"] == receipt["sourceCommit"] and run["conclusion"] == "success"
jobs = json.loads((ROOT / "jobs-attempt1.json").read_bytes())["jobs"]
assert {j["id"] for j in jobs} == {152376207702, 152376208089, 152376208095}
assert all(j["conclusion"] == "success" for j in jobs)
artifacts = json.loads((ROOT / "artifacts.json").read_bytes())["artifacts"]
metadata = {a["id"]: a for a in artifacts}
expected = json.loads((ROOT / "members.json").read_bytes())
actual = []
for file in sorted(ROOT.glob("*.zip")):
    ident = int(file.stem)
    data = file.read_bytes()
    meta = metadata[ident]
    assert len(data) == meta["size_in_bytes"]
    assert "sha256:" + sha(data) == meta["digest"]
    assert meta["workflow_run"]["id"] == run["id"]
    assert meta["workflow_run"]["head_sha"] == receipt["sourceCommit"]
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        assert archive.testzip() is None
        for member in archive.infolist():
            if member.is_dir():
                continue
            payload = archive.read(member)
            actual.append((ident, member.filename, len(payload), sha(payload)))
# Accept only the retained member manifest's exact field schema.
assert len(actual) == 58
for ident, path, size, digest in actual:
    rows = [r for r in expected if r["artifact"] == ident and r["path"] == path]
    assert len(rows) == 1 and rows[0]["bytes"] == size and rows[0]["sha256"] == digest, path
sig = json.loads((ROOT / "raw-reports/16858987989/pakketcontrole-macOS-signature.json").read_bytes())
assert sig["collectionComplete"] is True and sig["releaseSignatureAcceptance"] is False
assert sig["commands"]["codesignVerify"]["exitCode"] == 1
for command in sig["commands"].values():
    for key in ("stdout", "stderr"):
        stream = command[key]
        raw = base64.b64decode(stream["base64"], validate=True)
        assert sha(raw) == stream["sha256"] and len(raw) == stream["bytes"]
assert receipt["macOS"]["signatureVerify"] == "FAIL"
report = json.loads((ROOT / "raw-reports/16860695126/report.json").read_bytes())
with zipfile.ZipFile(ROOT / "16860695126.zip") as archive:
    matches = []
    for item in archive.infolist():
        if item.filename.lower().endswith(".docx"):
            data = archive.read(item)
            if sha(data) == report["savedSha256"]:
                matches.append(data)
    assert matches
    for data in matches:
        with zipfile.ZipFile(io.BytesIO(data)) as docx:
            document = ET.fromstring(docx.read("word/document.xml"))
            text = "".join(document.itertext())
            assert text.count("NATIVE_LINUX_SAVED_MARKER") == 1
            assert "Synthetic native Linux document." in text
print("PASS: four official small ZIP digests, 58 member/CRC identities, source/job APIs, Mac signature FAIL preserved, saved DOCX XML")
