"""Same-native-origin index/module observations, bound to a future qualified producer ledger."""
import base64
import hashlib
import json
import time
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from pathlib import Path

HERE = Path(__file__).resolve().parent
sha = lambda b: hashlib.sha256(b).hexdigest()


def native_url(value):
    u = urlsplit(value)
    assert u.scheme == "tauri" and u.hostname == "localhost" and not u.port and not u.username and not u.password and not u.query and not u.fragment
    return u


def validate(value, index, module, contract):
    assert value["ok"] and value["tauri"] and value["platform"].startswith("Linux") and "AppleWebKit/" in value["ua"]
    assert native_url(value["windowHref"]).path in ("", "/", "/index.html")
    for key in ["indexURL", "loadedURL", "moduleURL"]:
        native_url(value[key])
    literal = contract["moduleLiteral"]
    assert literal.startswith("/assets/") and literal.endswith(".js") and ".." not in literal
    assert value["indexURL"] == "tauri://localhost/index.html"
    assert value["loadedLiteral"] == value["indexLiteral"] == literal
    assert value["loadedURL"] == value["moduleURL"] == "tauri://localhost" + literal
    assert 0 < len(index) <= 65536 and sha(index) == contract["indexSha256"]
    assert base64.b64encode(index).decode() == contract["indexBase64"]
    assert 0 < len(module) <= 8 * 1024 * 1024 and sha(module) == contract["moduleSha256"]
    index.decode("utf-8", errors="strict"); module.decode("utf-8", errors="strict")


def qualify_frontend(driver, armout, label, identity, deadline, contract):
    expected = base64.b64decode(contract["indexBase64"], validate=True)
    assert sha(expected) == contract["indexSha256"]
    milliseconds = min(20000, int((deadline - time.time()) * 1000) - 1500)
    assert milliseconds > 1000
    script = (HERE / "frontend.js").read_text(encoding="utf-8")
    data = {"indexBase64": contract["indexBase64"], "moduleLiteral": contract["moduleLiteral"]}
    driver.vraag("POST", driver.sessie + "/timeouts", {"script": milliseconds + 500})
    value = driver.vraag("POST", driver.sessie + "/execute/async", {"script": script, "args": [data, milliseconds]})
    receipt = {k: v for k, v in value.items() if k not in ["indexBase64", "moduleBase64"]}
    receipt.update(windowPID=identity, deadline=deadline, readAt=time.time())
    index = base64.b64decode(value.get("indexBase64", ""), validate=True)
    module = base64.b64decode(value.get("moduleBase64", ""), validate=True)
    for name, blob in [("index", index), ("module", module)]:
        if blob: (armout / (label + "-actual-" + name + (".html" if name == "index" else ".js"))).write_bytes(blob)
        receipt[name + "Sha256"] = sha(blob); receipt[name + "Bytes"] = len(blob)
    (armout / (label + "-frontend.json")).write_text(json.dumps(receipt, indent=2) + "\n")
    validate(value, index, module, contract)
    assert time.time() < deadline
