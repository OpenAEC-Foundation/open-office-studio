"""Pure closed-request and read-after-terminal contracts; no provisioning."""
import hashlib
import json
import os
import pathlib
import re
import subprocess
import time

BASE = "6b3affdc39376ae0d99e43db52381f40e791bf4e"
SOURCE = "d3177101ccf40e13a9a6ecbd8a3bf1a1b9e059b9fd4481d444e748933f435723"
DIR = "qa/issue403-research-20261211"
INPUTS = ["src/editors.tsx", "src/opslag.ts", "src/OfficeStudio.tsx", "src/werkbestand.ts", "src/presentatie/saveTrace.ts", "src/presentatie/notitiesSessie.ts", "src/presentatie/dianummers.ts", "src/presentatie/weergaveSnapshot.ts", "scripts/presentatieengine-compatibiliteit.ts", "scripts/presentatie-woordwissen.ts", "scripts/issue403-save-trace.ts", "vite.config.ts", "package.json", "pnpm-lock.yaml", "src-tauri/tauri.conf.json", "tests/fixtures/presentatie-403.pptx", "scripts/proef-native-editorbatch.py"]
sha = lambda b: hashlib.sha256(b).hexdigest()


def profile_snapshot(root, no_owned_app):
    assert no_owned_app is True, "Profile inventory requires no live owned app"
    root = pathlib.Path(root).resolve(strict=True)
    rows = []; total = 0
    for path in sorted(root.rglob("*")):
        assert len(rows) < 2048, "Bounded profile inventory"
        stat = path.lstat(); row = {"path": path.relative_to(root).as_posix(), "mode": stat.st_mode, "bytes": stat.st_size, "mtimeNs": stat.st_mtime_ns}
        if path.is_symlink(): row.update(type="symlink", target=os.readlink(path))
        elif path.is_file():
            total += stat.st_size; assert total <= 128 * 1024 * 1024
            data = path.read_bytes(); after = path.stat()
            assert (stat.st_ino, stat.st_size, stat.st_mtime_ns) == (after.st_ino, after.st_size, after.st_mtime_ns)
            row.update(type="file", sha256=sha(data))
        elif path.is_dir(): row.update(type="directory")
        else: raise AssertionError("Unexpected profile entry type")
        rows.append(row)
    return {"noOwnedApp": True, "wholeProfileAtomicSnapshot": False, "observedAtNs": time.time_ns(), "files": rows, "totalRegularBytes": total}


def read_after_terminal(path, terminal, expected):
    assert terminal is True, "No disk read before qualified terminal"
    path = pathlib.Path(path)
    started = time.time_ns()
    before = path.stat()
    data = path.read_bytes()
    after = path.stat()
    assert (before.st_dev, before.st_ino, before.st_size, before.st_mtime_ns) == (after.st_dev, after.st_ino, after.st_size, after.st_mtime_ns), "File changed during single post-terminal read"
    assert len(data) == before.st_size and sha(data) == expected, "Saved bytes differ; never poll/retry"
    return data, {"startedNs": started, "finishedNs": time.time_ns(), "bytes": len(data), "sha256": sha(data), "statBefore": [before.st_dev, before.st_ino, before.st_size, before.st_mtime_ns], "statAfter": [after.st_dev, after.st_ino, after.st_size, after.st_mtime_ns]}


def validate_request(path, app_root, app, deb, elf_sha, entry, deadline_ms):
    r = json.loads(pathlib.Path(path).read_bytes())
    for key in ["executionApproved", "reviewApproved", "allocationApproved", "allowNative"]:
        assert r.get(key) is True, "Closed authority: " + key
    for key in ["allowRetry", "allowMain", "allowPublish", "allowBuild", "allowFeedbackSend"]:
        assert r.get(key) is False, "Unexpected scope: " + key
    assert r.get("scope") == "ISSUE403_SHARED_CONTEXT_PAIR_V1"
    assert re.fullmatch("[0-9a-f]{32}", r.get("nonce", "")) and os.getenv("OOS_SCOPE") == r["nonce"]
    now = int(time.time() * 1000)
    assert isinstance(r.get("startedAtMs"), int) and r["startedAtMs"] <= now < deadline_ms == r["workDeadlineMs"]
    assert deadline_ms - r["startedAtMs"] <= 15 * 60 * 1000 and r["cleanupDeadlineMs"] <= deadline_ms + 60000
    assert r["cleanupDeadlineMs"] < r["hardStopMs"]
    root = pathlib.Path(app_root).resolve(strict=True)
    git = lambda *a: subprocess.check_output(["git", "-C", str(root), *a])
    assert git("rev-parse", "HEAD").decode().strip() == r["sourceCommit"]
    assert git("rev-parse", "HEAD^{tree}").decode().strip() == r["sourceTree"]
    git("diff", "--exit-code", "HEAD", "--")
    subprocess.check_call(["git", "-C", str(root), "merge-base", "--is-ancestor", BASE, r["sourceCommit"]])
    own = git("ls-tree", "-r", "--name-only", r["sourceCommit"], "--", DIR).decode().splitlines()
    expected = sorted(set(INPUTS + own))
    assert sorted(r["files"]) == expected, "Every own source/consumer witness required"
    for name in expected:
        canonical = git("show", r["sourceCommit"] + ":" + name)
        assert sha(canonical) == r["files"][name] and (root / name).read_bytes() == canonical
    assert sha((root / "tests/fixtures/presentatie-403.pptx").read_bytes()) == SOURCE
    package = r["package"]
    from index_contract import validate_package
    validate_package(package["frontend"],package,root,r["nonce"])
    assert package["sourceCommit"] == r["sourceCommit"] and package["sourceTree"] == r["sourceTree"]
    assert package["traceFlag"] == "1" and package["identity"] == "org.openaec.office-studio.qa403"
    assert package["elfSha256"] == elf_sha == sha(pathlib.Path(app).read_bytes())
    assert package["debSha256"] == sha(pathlib.Path(deb).read_bytes())
    assert package["frontend"]["moduleLiteral"] == entry
    assert r["host"]["platform"] == "Linux x86_64" and r["host"]["tauriDriver"] == "2.1.0"
    driver=r['host']['tauriDriverProvenance']
    assert driver['schema']=='TAURI_DRIVER_CARGO_PROVENANCE_V1' and driver['version']=='2.1.0'
    assert driver['binarySHA256']==r['host']['toolHashes']['tauri-driver'] and driver['compiler'].startswith('rustc ')
    assert r["host"]["ua"] and r["host"]["webkitVersion"] and r["host"]["prerequisitesQualified"] is True
    return r
