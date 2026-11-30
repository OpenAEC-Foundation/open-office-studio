"""Linux-only absolute-budget stage supervisor; never creates/resets its clock.
All children get a private stage scope; signal only matching PID/starttime/scope.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import signal
import shutil
import subprocess
import sys
import time
import uuid

PROFILES = {"solo15": [12, 14, 15], "joint20": [17, 19, 20]}

def now_ms():
    return int(time.time() * 1000)

def validate_clock(clock):
    if clock.get("schema") != "chord380-absolute-budget-v2":
        raise ValueError("Unknown absolute clock")
    if clock.get("profile") not in PROFILES:
        raise ValueError("Unknown fixed budget profile")
    expected_caps = {"setup":360000,"build":240000,"consumers":360000,"audit":60000} if clock["profile"]=="joint20" else {"setup":240000,"build":180000,"consumers":240000,"audit":60000}
    if clock.get("phaseCapsMs") != expected_caps: raise ValueError("Phase caps changed")
    for field, minutes in zip(["workStopAtMs", "cleanupStopAtMs", "uploadStopAtMs"], PROFILES[clock["profile"]]):
        if clock[field] != clock["startedAtMs"] + minutes * 60000:
            raise ValueError("Clock reset/interval changed: " + field)
    for field, env in [("runId", "GITHUB_RUN_ID"), ("attempt", "GITHUB_RUN_ATTEMPT")]:
        if clock[field] != os.environ.get(env):
            raise ValueError("Clock execution mismatch")
    return clock

def remaining(clock, field, now):
    if now < clock["startedAtMs"]:
        raise TimeoutError("Clock moved backwards")
    value = clock[field] - now
    if value <= 0:
        raise TimeoutError("Absolute " + field + " exhausted")
    return value

def phase_deadline(clock, phase_stops, phase, now):
    if phase not in clock["phaseCapsMs"]:
        raise ValueError("Unknown bounded phase")
    if phase not in phase_stops:
        start = clock["startedAtMs"] if phase == "setup" else now
        phase_stops[phase] = min(clock["workStopAtMs"], start + clock["phaseCapsMs"][phase])
    return phase_stops[phase]

def eligible_signal(record, current, scope):
    return (record["pid"] > 1 and current is not None
            and record["pid"] == current["pid"]
            and record["start"] == current["start"]
            and current.get("scope") == scope)

def process_record(pid, scope):
    try:
        root = Path("/proc") / str(pid)
        parts = (root / "stat").read_text().rsplit(")", 1)[1].split()
        if parts[0] == "Z":
            return None
        # Never retain/output other environment values or credentials.
        tag = ("CHORD380_SCOPE=" + scope).encode()
        if tag not in (root / "environ").read_bytes().split(b"\0"):
            return None
        return {"pid": int(pid), "start": int(parts[19]), "scope": scope}
    except (FileNotFoundError, ProcessLookupError, PermissionError):
        return None

def owned(scope):
    return [record for p in Path("/proc").iterdir() if p.name.isdigit()
            for record in [process_record(int(p.name), scope)] if record]

def stop_owned(scope, deadline, record):
    # TERM, then KILL only this stage's inherited tagged tree, including detached
    # browser children. Recheck starttime and scope immediately before signaling.
    term_until = min(deadline - 1000, now_ms() + 2000)
    for sig, until in [(signal.SIGTERM, term_until), (signal.SIGKILL, deadline)]:
        sent = set()
        while now_ms() < until:
            targets = owned(scope)
            if not targets:
                return True
            for target in targets:
                identity = (target["pid"], target["start"])
                if identity in sent:
                    continue
                current = process_record(target["pid"], scope)
                if eligible_signal(target, current, scope):
                    try:
                        os.kill(target["pid"], sig)
                        record.setdefault("signals", []).append({"pid": target["pid"], "start": target["start"], "signal": int(sig)})
                    except ProcessLookupError:
                        pass
                    except PermissionError as error:
                        record.setdefault("signalErrors", []).append({"pid":target["pid"],"start":target["start"],"errno":error.errno})
                    sent.add(identity)
            time.sleep(0.05)
    return not owned(scope)

def cleanup_deadline(path, scope, clock, stage_stop):
    try:
        value = json.loads(path.read_bytes())
        at = value.get("atMs")
        if (value.get("schema") == "chord380-stage-state-v1"
                and value.get("scope") == scope and value.get("phase") == "cleanup"
                and value.get("startedAtMs") == clock["startedAtMs"]
                and isinstance(at, int) and clock["startedAtMs"] <= at <= stage_stop):
            return min(clock["cleanupStopAtMs"] - 5000, at + 120000)
    except (FileNotFoundError, ValueError):
        pass
    return None

def run_stage(args, cwd, name, clock, logs, env=None, stage_stop=None):
    stage_stop = min(clock["workStopAtMs"], stage_stop or clock["workStopAtMs"])
    if not re.fullmatch(r"[a-z][a-z0-9-]{0,60}", name): raise ValueError("Unsafe stage name")
    left = min(remaining(clock, "workStopAtMs", now_ms()), stage_stop-now_ms())
    if left <= 0: raise TimeoutError("Original phase work deadline exhausted")
    scope = uuid.uuid4().hex
    state = logs / (name + ".state.json")
    record = {"stage": name, "command": args, "startedAtMs": now_ms(), "allowedWorkMs": left, "stageStopAtMs": stage_stop, "status": "failed"}
    child_env = dict(os.environ if env is None else env)
    child_env.update(CHORD380_SCOPE=scope, CHORD380_STAGE_STATE=str(state), CHORD380_STAGE_TIMEOUT_MS=str(left), CHORD380_STAGE_STOP_AT_MS=str(stage_stop))
    proc = None
    for suffix in [".log", ".json", ".state.json"]:
        if (logs / (name+suffix)).exists(): raise RuntimeError("Original stage evidence already exists")
    observed = {}
    with (logs / (name + ".log")).open("xb") as log:
        try:
            proc = subprocess.Popen(args, cwd=cwd, env=child_env, stdout=log, stderr=subprocess.STDOUT, start_new_session=True)
            while True:
                stamp = now_ms()
                for child in owned(scope): observed[(child["pid"],child["start"])]=child
                # At most two minutes for own cleanup; never borrow upload time.
                deadline = cleanup_deadline(state, scope, clock, stage_stop) or stage_stop
                code = proc.poll()
                if stamp >= deadline:
                    raise TimeoutError("Absolute stage work/cleanup deadline")
                if code is not None:
                    record["exitCode"] = code
                    if code:
                        raise RuntimeError("Stage exit " + str(code))
                    drain_until = min(clock["cleanupStopAtMs"]-5000, now_ms()+2000)
                    while owned(scope) and now_ms()<drain_until: time.sleep(0.05)
                    if owned(scope):
                        raise RuntimeError("Stage returned with owned descendants still alive")
                    record.update(status="passed", ownedTreeClosed=True)
                    break
                time.sleep(0.05)
        except BaseException as error:
            record["error"] = type(error).__name__ + ": " + str(error)
            record["forcedCleanup"] = True
            record["ownedTreeClosed"] = stop_owned(scope, min(clock["cleanupStopAtMs"] - 5000, now_ms()+120000), record)
        finally:
            if proc is not None:
                try:
                    proc.wait(timeout=max(0.01, (clock["cleanupStopAtMs"] - 5000 - now_ms()) / 1000))
                except subprocess.TimeoutExpired:
                    record["ownedTreeClosed"] = False
            record["observedOwnedIdentities"] = list(observed.values())
            record["endedAtMs"] = now_ms()
            (logs / (name + ".json")).write_text(json.dumps(record, indent=2) + "\n")
    if record["status"] != "passed":
        raise RuntimeError("Scoped stage failed: " + name)
    return record

def require_counter_stage(stages):
    marker = "qa/default-template27/optimized/run.mjs"
    for stage in stages:
        args = stage.get("command", [])
        if stage.get("stage") != "counter27-consumer" or stage.get("status") != "passed" or len(args) < 2:
            continue
        entry = str(args[1]).replace("\\", "/")
        if Path(args[0]).name in ["node", "node.exe"] and (entry == marker or entry.endswith("/"+marker)):
            return
    raise RuntimeError("Root27 adapter did not execute its reviewed consumer stage")

def main(counter27_stage=None):
    if sys.platform != "linux" or os.environ.get("GITHUB_ACTIONS") != "true":
        raise RuntimeError("Allocated Linux CI only")
    clock_path = Path(os.environ["CHORD380_BUDGET"])
    raw = clock_path.read_bytes()
    clock = validate_clock(json.loads(raw))
    remaining(clock, "workStopAtMs", now_ms())
    workspace = Path(os.environ["GITHUB_WORKSPACE"]).resolve()
    qa = Path(__file__).resolve().parents[3]
    app = workspace / "application"
    logs = workspace / ".chord380-supervisor"
    logs.mkdir(exist_ok=True)
    report = {"schema": "chord380-supervisor-v1", "clock": clock, "budgetSha256": hashlib.sha256(raw).hexdigest(), "status": "failed", "stages": []}
    env = dict(os.environ, CHORD380_APP_ROOT=str(app), OOS_LETTERTYPEN_OFFLINE="1", OOS_WOORDENBOEKEN_OFFLINE="1", VITE_STUDIO_VARIANT="office")
    phase_stops = {"setup": clock["startedAtMs"] + clock["phaseCapsMs"]["setup"]}
    def stage(args, cwd, name, phase="setup"):
        deadline = phase_deadline(clock, phase_stops, phase, now_ms())
        result = run_stage(args, cwd, name, clock, logs, env, deadline)
        report["stages"].append(result)
    try:
        if clock["profile"] == "joint20" and counter27_stage is None:
            raise RuntimeError("Disabled joint plan: root must bind reviewed27 callback before host GO")
        # Tools/caches are frontend prerequisites, not permission for an app build.
        node = shutil.which(os.environ.get("CHORD380_NODE", "node"))
        if not node: raise RuntimeError("Qualified Node22 binary unavailable")
        env["PATH"] = str(Path(node).parent) + os.pathsep + env.get("PATH", "")
        stage([node, "--version"], workspace, "node-version")
        # A concrete allocated host must provide Node22 and pnpm11.25.0.
        version = (logs / "node-version.log").read_text().strip()
        if not version.startswith("v22."):
            raise RuntimeError("Qualified Node22 host required")
        if app.exists():
            raise RuntimeError("Fresh application checkout required; no reuse/delete")
        app.mkdir()
        stage(["git", "init", "--quiet"], app, "app-init")
        stage(["git", "remote", "add", "origin", os.environ["CHORD380_REPOSITORY_URL"]], app, "app-remote")
        stage(["git", "-c", "credential.helper=", "fetch", "--no-tags", "origin", clock["source"]], app, "app-fetch")
        stage(["git", "checkout", "--detach", clock["source"]], app, "app-checkout")
        env["CHORD380_BUDGET"] = str(clock_path)
        stage(["pnpm", "--version"], app, "pnpm-version")
        pnpm_version = (logs / "pnpm-version.log").read_text().strip()
        if pnpm_version != "11.25.0":
            raise RuntimeError("Qualified pnpm11.25.0 host required")
        stage(["pnpm", "install", "--frozen-lockfile", "--ignore-scripts"], app, "dependencies")
        # System libraries/font/dictionary caches must be prequalified. No sudo,
        # sidecar runtime or native package build; missing prereqs remain FAIL.
        stage(["pnpm", "exec", "playwright", "install", "chromium"], app, "chromium")
        allocation = dict(approved=True, scope="chord380-optimized-office-and-print-component", variant="office", route="/office/",
            source=clock["source"], tree=clock["tree"], harnessSource=clock["harnessSource"], harnessTree=clock["harnessTree"],
            runId=clock["runId"], attempt=clock["attempt"], reviewManifestSha256=os.environ["MANIFEST_SHA"], budgetSha256=hashlib.sha256(raw).hexdigest())
        local = app / ".local"
        local.mkdir(exist_ok=True)
        allocation_path = local / "chord380-approved.json"
        allocation_path.write_text(json.dumps(allocation) + "\n")
        script = qa / "qa/sxc-chord-render/optimized"
        stage([node, str(script / "preflight.mjs"), str(allocation_path)], app, "preflight")
        stage([node, "--test", str(script / "contracts.node-test.mjs")], app, "contracts")
        args = [str(allocation_path)]
        stage([node, str(script / "build-app.mjs"), *args, ".local/chord380-optimized-office"], app, "frontend", "build")
        stage([node, str(script / "build-print.mjs"), *args, ".local/chord380-print-component"], app, "print-build", "build")
        stage([node, str(script / "run.mjs"), *args, ".local/chord380-optimized-office", ".local/chord380-print-component", ".local/chord380-optimized-proof"], app, "browser-print", "consumers")
        if counter27_stage is not None:
            # Root owns this reviewed administrative adapter; it must call the
            # supplied stage(..., phase="consumers") and use SAME Suite output.
            before27 = len(report["stages"])
            counter27_stage(stage, app, qa, clock, report)
            added = report["stages"][before27:]
            require_counter_stage(added)
            report["counter27"] = "Root-owned consumer executed on shared Suite output; see exact counter27-consumer command/receipt"
        stage([sys.executable, "-B", str(script / "audit_outputs.py"), ".local/chord380-optimized-proof"], app, "independent-xml", "audit")
        report["sharedSuiteOutput"] = str(app / ".local/chord380-optimized-office")

        report["phaseStopsAtMs"] = phase_stops
        report["status"] = "passed-stages-pending-independent-official-artifact-review"
    except BaseException as error:
        report["error"] = type(error).__name__ + ": " + str(error)
    finally:
        report["endedAtMs"] = now_ms()
        report["remainingUploadMs"] = max(0, clock["uploadStopAtMs"] - now_ms())
        (logs / "supervisor-report.json").write_text(json.dumps(report, indent=2) + "\n")
    return 0 if report["status"].startswith("passed-") else 1

if __name__ == "__main__":
    raise SystemExit(main())
