"""Independent, offline inspection of the already-produced C3 #27 proof.

Python stdlib only; no browser, application, network, or product helper execution.
"""
import argparse
import copy
import hashlib
import io
import json
import pathlib
import posixpath
import struct
import subprocess
import zipfile
import xml.etree.ElementTree as ET

APP = "9a9bdbab5692ea444030a2e8e5ba7a9be7e58280"
TREE = "10d9689f84d53f30118a1a5f06a8dd086a5d9854"
QA = "b6eb651b202c343b34f3dd06f0381e8e9fe551b0"
PROOF_SHA = "ebe758a38e73494f71eb81fb2aa2d5dc07e7e6b9a409065a952f860fe2e2e8e7"
MARK = "C2DEFAULT27_EDIT"  # Exact actual C3 fixture text, not a C2 execution claim.
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
S = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
P = "{http://schemas.openxmlformats.org/presentationml/2006/main}"
A = "{http://schemas.openxmlformats.org/drawingml/2006/main}"
R = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
REL = "{http://schemas.openxmlformats.org/package/2006/relationships}"
CT = "{http://schemas.openxmlformats.org/package/2006/content-types}"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def git_bytes(ref, path):
    return subprocess.check_output(["git", "show", ref + ":" + path])


def package(data):
    z = zipfile.ZipFile(io.BytesIO(data))
    names = z.namelist()
    assert len(names) == len(set(names))
    assert all(not n.startswith("/") and ".." not in pathlib.PurePosixPath(n).parts and "\\" not in n for n in names)
    assert z.testzip() is None
    return {n: z.read(n) for n in names if not n.endswith("/")}


def xml(data):
    assert b"<!DOCTYPE" not in data.upper() and b"<!ENTITY" not in data.upper()
    return ET.fromstring(data)


def canonical(e):
    return (e.tag, tuple(sorted(e.attrib.items())), e.text or "", tuple(canonical(c) for c in e))


def word(data):
    return xml(package(data)["word/document.xml"]).find(W + "body")


def append_word(body, marker):
    body = copy.deepcopy(body)
    paragraphs = body.findall(W + "p")
    assert paragraphs
    texts = list(paragraphs[-1].iter(W + "t"))
    if texts:
        texts[-1].text = (texts[-1].text or "") + marker
    else:
        ET.SubElement(ET.SubElement(paragraphs[-1], W + "r"), W + "t").text = marker
    return body


def word_content(body):
    """Keep all body/container boundaries and controls, permitting run fragmentation."""
    if body.tag == W + "p":
        tokens = []
        for e in body.iter():
            if e.tag == W + "t":
                if tokens and tokens[-1][0] == "text":
                    tokens[-1] = ("text", tokens[-1][1] + (e.text or ""))
                else:
                    tokens.append(("text", e.text or ""))
            elif e.tag in {W + t for t in ("tab", "br", "cr", "fldChar", "instrText", "drawing", "object", "sym")}:
                tokens.append((e.tag, tuple(sorted(e.attrib.items())), e.text or ""))
        return (body.tag, tuple(tokens))
    if body.tag in {W + t for t in ("body", "tbl", "tr", "tc", "sdt", "sdtContent")}:
        return (body.tag, tuple(word_content(c) for c in body if not c.tag.endswith("Pr") and c.tag != W + "tblGrid"))
    return (body.tag,)


def related(pkg, owner):
    rp = posixpath.join(posixpath.dirname(owner), "_rels", posixpath.basename(owner) + ".rels")
    return {r.attrib["Id"]: (r.attrib["Type"], posixpath.normpath(posixpath.join(posixpath.dirname(owner), r.attrib["Target"])).lstrip("/"))
            for r in xml(pkg[rp]) if r.attrib.get("TargetMode") != "External"} if rp in pkg else {}


def spreadsheet(data):
    pkg = package(data)
    wb = xml(pkg["xl/workbook.xml"])
    rels = related(pkg, "xl/workbook.xml")
    strings = []  # Filled only from actual shared-string text nodes.
    if "xl/sharedStrings.xml" in pkg:
        strings = ["".join(t.text or "" for t in si.iter(S + "t")) for si in xml(pkg["xl/sharedStrings.xml"])]
    sheets = []
    for sh in wb.find(S + "sheets"):
        typ, path = rels[sh.attrib[R + "id"]]
        assert typ.endswith("/worksheet")
        ws = xml(pkg[path]); cells = {}
        for cell in ws.iter(S + "c"):
            addr = cell.attrib["r"]; assert addr not in cells
            kind = cell.get("t", "n"); val = cell.find(S + "v"); f = cell.find(S + "f")
            if kind == "s": value = strings[int(val.text)]
            elif kind == "inlineStr": value = "".join(t.text or "" for t in cell.iter(S + "t"))
            else: value = val.text if val is not None else None
            # No orphan shared string or cell outside the referenced worksheet can satisfy Z99.
            if value is not None or f is not None:
                cells[addr] = {"type": "string" if kind in ("s", "inlineStr", "str") else kind,
                               "value": value, "formula": None if f is None else f.text}
        sheets.append({"name": sh.attrib["name"], "cells": cells})
    return sheets


def presentation(data):
    pkg = package(data); root = xml(pkg["ppt/presentation.xml"])
    rels = related(pkg, "ppt/presentation.xml"); slides = []
    for sid in root.find(P + "sldIdLst"):
        typ, slidepath = rels[sid.attrib[R + "id"]]; assert typ.endswith("/slide")
        slide = xml(pkg[slidepath]); notes = []
        for typ, np in related(pkg, slidepath).values():
            if not typ.endswith("/notesSlide"): continue
            nr = xml(pkg[np])
            for shape in nr.iter(P + "sp"):
                ph = shape.find(".//" + P + "ph")
                if ph is not None and ph.get("type") == "body":
                    tx = shape.find(P + "txBody")
                    paragraphs = []
                    if tx is not None:
                        for par in tx.findall(A + "p"):
                            tokens = [(e.tag, e.text or "", tuple(sorted(e.attrib.items()))) for e in par.iter()
                                      if e.tag in {A + "t", A + "br", A + "fld"}]
                            paragraphs.append(tokens)
                    notes.append(paragraphs)
        # Whole slide XML controls are unchanged; target only the related notes body.
        slides.append({"slide": canonical(slide), "notes": notes})
    return slides


def note_texts(slides):
    return ["".join(value if tag == A + "t" else "\n" if tag == A + "br" else "<FIELD>"
                    for body in slide["notes"] for par in body for tag, value, _ in par) for slide in slides]


def read_log_records(data):
    """Reassemble LevelDB WAL fragments to find byte-exact ZIP candidates, not a DB state replay."""
    pending = b""; records = []
    for start in range(0, len(data), 32768):
        block = data[start:start + 32768]; pos = 0
        while pos + 7 <= len(block):
            length = struct.unpack_from("<H", block, pos + 4)[0]; typ = block[pos + 6]
            if not length and typ == 0: break
            assert pos + 7 + length <= len(block)
            chunk = block[pos + 7:pos + 7 + length]; pos += 7 + length
            if typ == 1: records.append(chunk)
            elif typ == 2: pending = chunk
            elif typ == 3: pending += chunk
            elif typ == 4: records.append(pending + chunk); pending = b""
            else: raise AssertionError("Unknown WAL fragment")
    return records


def main():
    parser = argparse.ArgumentParser(); parser.add_argument("evidence", type=pathlib.Path)
    args = parser.parse_args(); dest = args.evidence
    raw = (dest / "original-proof.zip").read_bytes(); assert len(raw) == 2118859 and sha(raw) == PROOF_SHA
    outer = package(raw); prefix = "qa-consumer/.local/joint-c3-default27/"
    original = lambda name: outer[prefix + name]
    report = json.loads(original("report.json"))
    request = json.loads(outer[".chord380-supervisor/counter27-request.json"])
    sup = json.loads(outer[".chord380-supervisor/supervisor-report.json"])
    receipt_raw = outer["application/.local/chord380-optimized-office.build.json"]
    envelope_raw = outer["application/.local/chord380-optimized-office.office-envelope.json"]
    receipt = json.loads(receipt_raw); envelope = json.loads(envelope_raw)
    checks = []
    def check(name, value, details=None):
        assert value, name
        checks.append({"name": name, "passed": True, **({"details": details} if details is not None else {})})
    check("exact C3 source/tree and executed B6 consumer", report["source"] == {"source": APP, "tree": TREE} and report["qa"]["source"] == QA)
    check("request/receipt/envelope SHA and actual run identity", sha(outer[".chord380-supervisor/counter27-request.json"]) == report["requestSha256"] and sha(receipt_raw) == report["receiptSha256"] and sha(envelope_raw) == report["envelopeSha256"] and envelope["execution"]["runId"] == "46424987816" and envelope["execution"]["attempt"] == "1" and envelope == request["build"]["expectedEnvelope"])
    check("consumer manifest is canonical B6 Git bytes", sha(git_bytes(QA, report["qa"]["filesPath"])) == report["qa"]["filesSha256"])
    fixture_bytes = {}
    for f in request["fixtures"]:
        data = git_bytes(QA, f["path"]); fixture_bytes[f["module"]] = data
        check(f["module"] + " source fixture Git size/SHA and preserved runtime observation", len(data) == f["size"] and sha(data) == f["sha256"] and next(c["actual"] for c in report["cases"] if c["name"] == f["module"] + " source file remains byte-identical") == f["sha256"])
    for row in report["saved"]:
        for stage, digest in row.items():
            if stage == "module": continue
            file = row["module"] + "-" + {"subsequentNew": "new-again"}.get(stage, stage) + "." + row["module"]
            check("saved file exact reported SHA: " + file, sha(original(file)) == digest)
    source_word = word(fixture_bytes["docx"])
    source_sheet = spreadsheet(fixture_bytes["xlsx"])
    source_slides = presentation(fixture_bytes["pptx"])
    check("independent source targets", word_content(source_word) == (W + "body", ((W + "p", (("text", "TEMPLATE27_SOURCE"),)),)) and source_sheet[0]["cells"] == {"A1": {"type": "string", "value": "TEMPLATE27_SOURCE", "formula": None}} and note_texts(source_slides) == [""])
    for stage in ("edited", "undo", "redo", "fresh", "new-again"):
        marker = MARK if stage in ("edited", "redo", "fresh") else ""
        expected_word = append_word(source_word, marker) if marker else source_word
        check("Writer main-body/control equality " + stage, word_content(word(original("docx-" + stage + ".docx"))) == word_content(expected_word))
        expected_sheet = copy.deepcopy(source_sheet)
        if marker: expected_sheet[0]["cells"]["Z99"] = {"type": "string", "value": marker, "formula": None}
        check("Spreadsheet referenced cells/types/formulas/Z99 " + stage, spreadsheet(original("xlsx-" + stage + ".xlsx")) == expected_sheet)
        actual = presentation(original("pptx-" + stage + ".pptx"))
        check("Presentation slide XML unchanged and exact related notes target " + stage,
              [s["slide"] for s in actual] == [s["slide"] for s in source_slides] and note_texts(actual) == [marker] and
              all(len(s["notes"]) <= 1 and all(len(b) <= 1 for b in s["notes"]) for s in actual))
    for filename, canonical_path, marker in (("replacement-copy.docx", "public/sjablonen/en/memo.docx", ""), ("cleared-blank.docx", "public/templates/nieuw.docx", "C2DEFAULT27_BLANK"), ("corrupt-blank.docx", "public/templates/nieuw.docx", "C2DEFAULT27_FALLBACK")):
        source = git_bytes(APP, canonical_path)
        check("C3 bundled source matches production manifest " + canonical_path, sha(source) == receipt["files"][canonical_path.removeprefix("public/")])
        expected = word(source); expected = append_word(expected, marker) if marker else expected
        check("independent full Writer body/table/control equality " + filename, word_content(word(original(filename))) == word_content(expected))
    cases = {c["name"]: c["actual"] for c in report["cases"]}
    initial = cases["closed-context local preference persistence"]
    for module in ("docx", "xlsx", "pptx"):
        for label in (" stored snapshots unchanged by editing/history/download", " original preferences still immutable"):
            check(module + label, cases[module + label] == initial)
    others = [c for c in initial["copies"] if c["module"] != "docx"]
    check("replacement and corruption preserve other module snapshot hashes", cases["replace leaves other modules untouched"] == others and cases["Writer negative setup leaves other defaults unchanged"] == others)
    replaced = cases["replacement snapshot remains unchanged after New"]
    check("replacement receives new Writer snapshot ID only", [x for x in replaced["preferences"] if x["soort"] != "docx"] == [x for x in initial["preferences"] if x["soort"] != "docx"] and next(x["id"] for x in replaced["preferences"] if x["soort"] == "docx") != next(x["id"] for x in initial["preferences"] if x["soort"] == "docx") and cases["replacement is a new snapshot"] is True)
    check("clear and corrupt UI observations bounded to Writer", cases["clear removes only Writer default"] == ["pptx", "xlsx"] and cases["corrupt snapshot visible exact editable blank fallback"] is True and len(report["negativeSetup"]) == 1)
    # Recover exact snapshot ZIP byte strings from retained WAL fragments, without launching Chromium or pretending to replay the DB.
    recovered = {}
    for name, data in outer.items():
        if name.startswith(prefix + "profiles/persistent/") and "IndexedDB/" in name and name.endswith(".log"):
            for record in read_log_records(data):
                start = 0
                while (start := record.find(b"PK\x03\x04", start)) >= 0:
                    end = record.find(b"PK\x05\x06", start)
                    if end < 0 or end + 22 > len(record): break
                    end += 22 + struct.unpack_from("<H", record, end + 20)[0]
                    candidate = record[start:end]
                    try: pkg = package(candidate)
                    except Exception: start += 4; continue
                    recovered[sha(candidate)] = (candidate, pkg); start = end
    snapshot_details = []
    for row in initial["copies"]:
        digest = row["sha256"]
        check("snapshot exact byte candidate retained with CRC: " + row["module"], digest in recovered and len(recovered[digest][0]) == row["size"])
        pkg = recovered[digest][1]; src = package(fixture_bytes[row["module"]])
        check("snapshot changes only content-type bytes: " + row["module"], set(pkg) == set(src) and all(pkg[k] == src[k] for k in src if k != "[Content_Types].xml"))
        types = xml(pkg["[Content_Types].xml"])
        check("snapshot is OOXML template: " + row["module"], any("template.main+xml" in e.get("ContentType", "") for e in types))
        source_types = xml(src["[Content_Types].xml"])
        main = {"docx": "/word/document.xml", "xlsx": "/xl/workbook.xml", "pptx": "/ppt/presentation.xml"}[row["module"]]
        source_main = next(e for e in source_types if e.get("PartName") == main)
        stored_main = next(e for e in types if e.get("PartName") == main)
        stored_main.set("ContentType", source_main.get("ContentType"))
        check("snapshot content types differ only at main-part MIME: " + row["module"], canonical(types) == canonical(source_types))
        snapshot_details.append({**row, "recoveredFrom": "CRC-checked ZIP bytes in reassembled retained WAL, not a full LevelDB state replay", "sourceBytesEqual": False})
    for action, before, after in (("undo", MARK, ""), ("redo", "", MARK)):
        n = next(n for n in report["notesHistory"] if n["action"] == action)
        check("notes " + action + " one key/focus/closed modal/history/DOM transition", n["keyAttempts"] == 1 and n["phase"] == "exact-dom-transition" and n["before"]["modalOpen"] is False and all(n[k]["focused"] and n[k]["editable"] and not n[k]["readOnly"] for k in ("before", "after")) and n["before"]["historyEnabled"] and n["before"]["text"] == before and n["after"]["text"] == after)
    before = json.loads(original("output-before.json")); after = json.loads(original("output-after.json"))
    check("recorded complete output before/after dictionaries and receipt agree", before == after and before["files"] == receipt["files"] and report["outputUnchanged"] and report["sourceFixturesUnchanged"], {"files": len(before["files"]), "fullOutputRehashedLocallyByThisAudit": False})
    check("all original 38 UI cases pass; no script/network/server errors", len(report["cases"]) == 38 and all(c["passed"] for c in report["cases"]) and report["passed"] and not report["pageErrors"] and not report["serverErrors"] and not report["deniedRequests"] and all(v is False for v in report["claims"].values()))
    check("owned browser contexts/server cleanup", report["cleanup"]["contexts"] and report["cleanup"]["server"] and not report["cleanup"]["errors"] and report["cleanup"]["supervisorStateWritten"])
    clock = sup["clock"]; t = clock["startedAtMs"]
    check("original single global 17/19/20 minute clock", clock["workStopAtMs"] == t + 17*60000 and clock["cleanupStopAtMs"] == t + 19*60000 and clock["uploadStopAtMs"] == t + 20*60000 and report["deadlines"]["jobStartEpochMs"] == t)
    stage = next(s for s in sup["stages"] if s["stage"] == "counter27-consumer")
    check("consumer and cleanup within original absolute budget; owned tree closed", stage["status"] == "passed" and stage["ownedTreeClosed"] and stage["endedAtMs"] <= clock["workStopAtMs"] and report["cleanup"]["finishedAt"] <= clock["cleanupStopAtMs"] and not report["budgetFailures"] and report["withinGlobalBoundaries"], {"consumerDurationMs": stage["endedAtMs"] - stage["startedAtMs"], "supervisorEndedAtMs": sup["endedAtMs"], "remainingUploadMsAtSupervisorEnd": clock["uploadStopAtMs"] - sup["endedAtMs"]})
    result = {"schema": "default27-c3-independent-content-audit-v1", "passed": True, "source": {"commit": APP, "tree": TREE}, "executedConsumer": QA, "run": {"id": "46424987816", "attempt": 1, "job": "141869543148", "officialStatusSuppliedByCoordinator": "SUCCESS"}, "artifact": {"id": "15381855180", "size": len(raw), "sha256": sha(raw), "files": len(outer), "allZipCRCsChecked": True}, "checks": checks, "snapshotBytes": snapshot_details,
              "limits": ["Optimized Linux-hosted Chromium /office/ route only; no native Windows/Linux/macOS acceptance, live browser handles, ODF, or whole #27 closure.", "Fresh browser contexts and closed/restarted persistent context are not fresh application PIDs or normal native application quit.", "Only preferences.png is a #27 screenshot; save/history/fallback content is decoded from actual OOXML and retained observations, not visual rendering proof.", "LevelDB ZIP recovery verifies retained snapshot bytes against reported hashes; historical database-state transitions are retained browser observations, not independently replayed LevelDB state.", "Full Suite output raw bytes are separately qualified by root/D410; this audit compares complete retained before/after dictionaries and production receipt, not a second local full-output rehash.", "Windows-local201 consumer preparation was not executed; original C2 failure remains a failure."]}
    (dest / "audit.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps({"passed": True, "checks": len(checks), "artifactFiles": len(outer), "recoveredInitialSnapshots": len(snapshot_details), "auditSha256": sha((dest / "audit.json").read_bytes())}))


if __name__ == "__main__":
    main()
