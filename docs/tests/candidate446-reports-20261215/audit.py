"""Offline audit only: cached official reports, not installer or runtime acceptance."""
from pathlib import Path
import base64, hashlib, json, plistlib, zipfile
ROOT = Path(__file__).resolve().parent
APP = "b214cc9fb7554954a385b8e69cdcb694eea51b2a"
TREE = "fa11de220d3207aaaaea4d999ade62932101f1d6"
RUN = 49503134467
sha = lambda b: hashlib.sha256(b).hexdigest()
load = lambda f: json.loads((ROOT / f).read_bytes())
run, job_snapshot = load("run.json"), load("jobs.json")
assert run["id"] == RUN and run["run_attempt"] == 1 and run["head_sha"] == APP
assert run["event"] == "pull_request" and run["path"] == ".github/workflows/desktop.yml"
jobs = {j["id"]: j for j in job_snapshot["jobs"]}
expected = {
  16860439798: (152398390326, 541, "bd23a98814bf581fec88cc8e31e3112f2d780181f2fd5b4cf73a202a343848c2", 1),
  16861504348: (152398391142, 1194612, "535b88225a0479d902b6bd809ee041b8547dca7a008a9574ca969127839d878b", 26),
}
member_count = 0
for ident, (jobid, size, digest, count) in expected.items():
    folder = str(ident)
    job = jobs[jobid]
    assert job["head_sha"] == APP and job["run_attempt"] == 1
    assert job["status"] == "completed" and job["conclusion"] == "success"
    artifact = load(folder + "/artifact.json")
    raw = (ROOT / folder / "original-proof.zip").read_bytes()
    assert len(raw) == size == artifact["size_in_bytes"]
    assert sha(raw) == digest and artifact["digest"] == "sha256:" + digest
    assert artifact["id"] == ident and artifact["workflow_run"]["id"] == RUN
    assert artifact["workflow_run"]["head_sha"] == APP and not artifact["expired"]
    upload = [s for s in job["steps"] if s["name"] == "Pakketrapport bewaren"]
    assert len(upload) == 1 and upload[0]["conclusion"] == "success"
    assert job["started_at"] <= upload[0]["started_at"] <= artifact["created_at"] <= upload[0]["completed_at"] <= job["completed_at"]
    retained = load(folder + "/members.json")
    with zipfile.ZipFile(ROOT / folder / "original-proof.zip") as archive:
        assert archive.testzip() is None
        members = [m for m in archive.infolist() if not m.is_dir()]
        assert len(members) == count == len(retained)
        for member in members:
            data = archive.read(member)
            row = [r for r in retained if r["path"] == member.filename]
            assert len(row) == 1
            assert row[0]["bytes"] == len(data) and row[0]["sha256"] == sha(data)
            assert row[0]["crc32"] == format(member.CRC, "08x")
            extracted = ROOT / folder / "raw-reports" / member.filename
            if extracted.exists():
                assert extracted.read_bytes() == data
        member_count += len(members)
mac = load("16861504348/raw-reports/pakketcontrole-macOS-signature.json")
assert mac["collectionComplete"] and mac["errors"] == []
assert mac["nativeFunctionalAcceptance"] is False and mac["releaseSignatureAcceptance"] is False
assert mac["appWriteOrLaunchRequested"] is False
for command in list(mac["commands"].values()) + [mac["sourceHead"], mac["sourceTree"]]:
    for key in ("stdout", "stderr"):
        stream = command[key]
        raw = base64.b64decode(stream["base64"], validate=True)
        assert len(raw) == stream["bytes"] and sha(raw) == stream["sha256"]
        assert raw.decode("utf-8", errors="replace") == stream["utf8"]
assert mac["sourceHead"]["exitCode"] == mac["sourceTree"]["exitCode"] == 0
assert mac["sourceHead"]["stdout"]["utf8"].strip() == APP
assert mac["sourceTree"]["stdout"]["utf8"].strip() == TREE
assert mac["producer"]["GITHUB_RUN_ID"] == str(RUN) and mac["producer"]["GITHUB_RUN_ATTEMPT"] == "1"
assert mac["producer"]["RUNNER_OS"] == "macOS" and mac["producer"]["RUNNER_ARCH"] == "ARM64"
assert mac["commands"]["codesignVerify"]["exitCode"] == 1
assert "code has no resources but signature indicates they must be present" in mac["commands"]["codesignVerify"]["stderr"]["utf8"]
assert mac["displayFields"]["TeamIdentifier"] == ["not set"]
assert "Sealed Resources=none" in mac["commands"]["codesignDisplay"]["stderr"]["utf8"]
assert mac["bundleEntriesUnchanged"] is True
inventory = mac["inventory"]
assert sha(json.dumps(inventory["entries"],sort_keys=True,separators=(",",":"),ensure_ascii=True).encode()) == inventory["sha256"] == mac["inventoryAfterSha256"]
raw = base64.b64decode(mac["infoPlist"]["rawBase64"], validate=True)
assert len(raw) == mac["infoPlist"]["bytes"] and sha(raw) == mac["infoPlist"]["sha256"]
plist = plistlib.loads(raw)
assert plist["CFBundleIdentifier"] == "org.openaec.office-studio"
assert plist["CFBundleShortVersionString"] == plist["CFBundleVersion"] == "2026.50.2"
bindings = load("source-bindings.json")
assert all(bindings["reusedOnlyWhenEqual"].values())
assert mac["scriptSha256"] == bindings["currentFileHashes"]["scripts/registreer-macos-pakketidentiteit.py"]
assert mac["configSha256"] == bindings["currentFileHashes"]["src-tauri/tauri.conf.json"]
assoc = load("16861504348/raw-reports/pakketcontrole-macOS.json")
assert assoc["plistSha256"] == sha(raw) and assoc["aantal"] == len(assoc["extensies"]) == 32
opened = load("16861504348/raw-reports/pakketcontrole-macOS-openen.json")
writer = [s for s in opened["stappen"] if "writer" in s]
assert len(writer) == 4 and len({s["pid"] for s in writer}) == 4 and opened["eigenAppAfgesloten"]
for row in writer:
    assert row["eersteOpnameLeesbaar"] is False
    last = row["opnamen"][-1]
    assert last["documenttekst"] and last["lint"] and last["seconden"] == row["secondenTotLeesbaar"]
    path = "writer-" + row["formaat"] + "-" + row["writer"] + ".png"
    assert sha((ROOT / "16861504348/raw-reports" / path).read_bytes()) == last["sha256"]
win = load("16860439798/raw-reports/pakketcontrole-Windows.json")
assert win["versie"] == "2026.50.2" and win["installatie_en_native_bediening"] == "niet_gecontroleerd"
print(json.dumps({"status":"CACHED_REPORT_AUDIT_PASS_WITH_EXPLICIT_LIMITS", "run":RUN,"source":APP,"members":member_count,"macSignatureVerify":"FAIL", "nativeCalDAVAcceptance":False,"wholeRunConclusionNotInferred":True}))
