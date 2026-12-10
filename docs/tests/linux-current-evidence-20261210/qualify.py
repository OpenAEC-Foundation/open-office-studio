"""Offline audit of existing CI evidence. Never downloads, installs or runs Office."""
from datetime import datetime
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path, PurePosixPath
import subprocess
import sys
from xml.etree import ElementTree as ET
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
RAW = HERE / "raw"
REPO = HERE.parents[2]
APP = "ba7df995831e25f3cce9d7881062e13718dbddc3"
PRODUCER = "7fa6bc1b634994b7d73bc1e05f9b7ce86f2d6c9d"
TREE = "a7c901fc4462c70667e40012f157b606eccea3c0"
RUN, JOB = 48366380668, 148526357150
INPUTS = [
    ("native", 16316506805, 1301703,
     "2c452bf4e0f25eec9f60ea98cabfb800d7f3ed067b9572ebe92eb434c3f2ded8", 30),
    ("package-report", 16316621577, 693,
     "e1b2d1dbb23f6d1f518c9f8cbe2222d065b9d841b9c76a19cb361969f52a29ae", 1),
]


def digest(b):
    return sha256(b).hexdigest()


def load(p):
    return json.loads(p.read_bytes().decode("utf-8-sig"))


def git(*args):
    return subprocess.check_output(["git", "-C", str(REPO), *args])


def stamp(s):
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


def main():
    for commit in (APP, PRODUCER):
        assert git("rev-parse", commit + "^{tree}").decode().strip() == TREE
    run = load(RAW / "run.json")
    assert (run["id"], run["run_attempt"], run["head_sha"], run["status"],
            run["conclusion"], run["path"]) == (
                RUN, 1, PRODUCER, "completed", "success", ".github/workflows/desktop.yml")
    job = next(j for j in load(RAW / "jobs.json")["jobs"] if j["id"] == JOB)
    assert (job["run_id"], job["run_attempt"], job["status"], job["conclusion"], job["name"]) == (
        RUN, 1, "completed", "success", "desktop (ubuntu-22.04)")
    steps = {s["name"]: s for s in job["steps"]}
    required = ["Linux-installers werkelijk uitpakken en controleren",
                "Native Linux Writer edit, save and full application reopen",
                "Check native Presentation title saves and Writer first paint",
                "Verify the installed Office MCP server",
                "Preserve actual native Linux roundtrip proof"]
    for name in required:
        assert steps[name]["conclusion"] == "success", name

    archives, whole = {}, []
    for name, aid, size, expected, count in INPUTS:
        meta = load(RAW / (name + "-artifact.json"))
        b = (RAW / (name + ".zip")).read_bytes()
        assert meta["id"] == aid and meta["size_in_bytes"] == len(b) == size
        assert meta["digest"] == "sha256:" + digest(b) == "sha256:" + expected
        assert meta["workflow_run"]["id"] == RUN
        assert meta["workflow_run"]["head_sha"] == PRODUCER
        created = stamp(meta["created_at"])
        assert stamp(job["started_at"]) <= created <= stamp(job["completed_at"])
        with ZipFile(BytesIO(b)) as z:
            assert z.testzip() is None
            names, rows, content = set(), [], {}
            for entry in z.infolist():
                p = PurePosixPath(entry.filename)
                assert not p.is_absolute() and ".." not in p.parts
                assert "\\" not in entry.filename and ":" not in entry.filename
                assert entry.filename not in names
                names.add(entry.filename)
                assert ((entry.external_attr >> 16) & 0o170000) != 0o120000
                if entry.is_dir():
                    continue
                data = z.read(entry)
                rows.append({"path": entry.filename, "bytes": len(data), "sha256": digest(data)})
                content[entry.filename] = data
            assert len(content) == count
            assert sum(r["bytes"] for r in rows) < 128 * 1024 * 1024
        # Compare actual member hashes with the independently captured intake inventory.
        inventory = load(RAW / (name + "-inventory.json"))
        expected_rows = inventory if isinstance(inventory, list) else inventory["files"]
        assert {(r["path"], r["bytes"], r["sha256"]) for r in rows} == {
            (r["path"], r["bytes"], r["sha256"]) for r in expected_rows}
        archives[name] = content
        whole.append({"artifact": aid, "bytes": size, "sha256": expected,
                      "members": count, "expiresAt": meta["expires_at"]})

    source_inventory = load(RAW / "source-inventory.json")
    for row in source_inventory:
        b = git("show", PRODUCER + ":" + row["path"])
        assert digest(b) == row["sha256"] and len(b) == row["bytes"]
        assert git("rev-parse", PRODUCER + ":" + row["path"]).decode().strip() == row["blob"]
    for path in ("package.json", "src-tauri/tauri.conf.json"):
        assert json.loads(git("show", PRODUCER + ":" + path))["version"] == "2026.50.1"

    native = archives["native"]
    writer = json.loads(native["native-linux-basis/report.json"])
    batch = json.loads(native["native-editorbatch/resultaat.json"])
    package_bytes = archives["package-report"]["pakketcontrole-Linux.json"]
    package = json.loads(package_bytes)
    assert digest(package_bytes) == "229afebbca612b625d9b40b348ca944f227e08d5edf69c54c1138f6b62d69a16"
    assert writer["status"] == "passed" and writer["ownedApplicationClosed"] is True
    assert writer["sourceCommit"] == writer["harnessCommit"] == PRODUCER
    assert writer["sourceTree"] == TREE
    assert writer["harnessSha256"] == digest(git("show", PRODUCER + ":scripts/proef-native-linux-basis.mjs"))
    assert writer["originalTemplateSha256"] == digest(git("show", PRODUCER + ":public/templates/nieuw.docx"))
    deb = next(p for p in package["pakketten"] if p["naam"].endswith(".deb"))
    assert deb["bytes"] == 74323916
    assert deb["sha256"] == writer["package"]["sha256"] == (
        "0e8e86ce2f3e6b324b630c8b3ea73ecd2e2196ea02fbe4c61d54f73cb2499d94")
    assert writer["packagedExecutableSha256"] == writer["executableSha256"] == batch["programmaSha256"]
    assert writer["executableSha256"] == "3d2f5a78227059880cb10e3a848b1a2daa651eb66eaff07f1911455dc4b68fe7"
    saved = native["native-linux-basis/Native Linux roundtrip.docx"]
    assert digest(saved) == writer["savedSha256"] == (
        "0c80f2af0f739646846b1865289cfb22d368f9d83542285a38f626bdf8ac339a")
    with ZipFile(BytesIO(saved)) as z:
        assert z.testzip() is None
        assert len(z.namelist()) == len(set(z.namelist()))
        xml_count = 0
        for name in z.namelist():
            if name.endswith((".xml", ".rels")):
                ET.fromstring(z.read(name))
                xml_count += 1
        document_xml = z.read("word/document.xml")
    doc = ET.fromstring(document_xml)
    ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    paras = ["".join(t.text or "" for t in p.findall(".//w:t", ns))
             for p in doc.findall("w:body/w:p", ns)]
    assert paras == ["NATIVE_LINUX_SAVED_MARKER Synthetic native Linux document."]
    assert len(doc.findall("w:body/w:sectPr", ns)) == 1
    assert len(doc.findall("w:body/w:tbl", ns)) == 0
    assert batch["geslaagd"] is True and len(batch["pptx"]) == 3
    assert len(set(batch["pptx"])) == 1
    assert batch["pptxOpslagNaFout"] == batch["pptxOpslagNaFoutSneltoets"]
    assert batch["xlsx"] == {"laatsteCel": "H20", "rasterHeropend": True}
    assert batch["odt"]["heropen-eerste"] is False  # Preserve the recorded initial detector result.
    retained_office = [p for p in native if p.endswith((".docx", ".pptx", ".xlsx", ".odt"))]
    assert retained_office == ["native-linux-basis/Native Linux roundtrip.docx"]
    log_bytes = (RAW / "linux-job-log.txt").read_bytes()
    assert digest(log_bytes) == "6f9eb335163303b0953f31d55fff6086f75d2cda2fe53bab14f2d0a0257954c4"
    log = log_bytes.decode("utf-8-sig")
    assert "PASS native stdio manifest, actual Writer edit, search and undo" in log
    logged_writer = [json.loads(line.split(" ", 1)[1]) for line in log.splitlines()
                     if ' {"sourceCommit":' in line]
    assert logged_writer == [writer]
    receipt = {
        "status": "PASS_EXISTING_LINUX_SMOKE_EVIDENCE_WITH_LIMITS",
        "newProductExecution": False, "installerDownloadedByThisAudit": False,
        "applicationCommit": APP, "producerCommit": PRODUCER, "equalTree": TREE,
        "version": "2026.50.1", "run": RUN, "attempt": 1, "linuxJob": JOB,
        "officialWholeArchives": whole, "gitSourceFilesChecked": len(source_inventory),
        "savedDocx": {"sha256": digest(saved), "documentXmlSha256": digest(document_xml),
                      "bodyParagraphs": paras, "wellFormedXmlParts": xml_count},
        "recordedNativeBatchSuccess": True, "recordedMcpSuccess": True,
        "retainedOfficeFiles": retained_office,
        "normalUiQuitWithActualExitZero": "NOT_PROVEN_BY_RETAINED_RECEIPTS",
        "allIssueAcceptanceOrAllPlatforms": "NOT_CLAIMED",
        "details": "See README.md for source-derived limits, manual PNG observations and unexecuted proposal."
    }
    output = json.dumps(receipt, indent=2) + "\n"
    if len(sys.argv) == 2:
        Path(sys.argv[1]).write_text(output, encoding="utf-8", newline="\n")
    else:
        print(output, end="")


if __name__ == "__main__":
    main()
