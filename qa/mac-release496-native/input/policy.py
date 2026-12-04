"""C1 input planning only. No app launch, network, dispatch or input API.

NativeInput.swift supplies a fresh live observation and rechecks ownership/focus
before each down event. JSON fixtures exercise this planner, not macOS itself.
"""
import json
import math
import re
import sys
import time

SOURCE = "460c5dd9fb22db337cbfcb00f49d68a88cb253d1"
TREE = "81857cb3072bd83259e61a71314b2f33e4ea312a"
PACKAGE_SHA = "3ebfb6b03ef449654ba3f813ffceacb29597cf7e9483b789cf1c9878fc2a88e9"  # Actual immutable C3 parent; all execution requests remain disabled
SIGNATURE_MODE = "DEVELOPER_ID_NOTARIZED_RELEASE_AS_IS"
MARKER = "C1 feedback marker"
LABELS = {"writer": "Document input"}
KEYS = {
    "backspace": (51, []), "option-backspace": (51, [58]),
    "document-end": (125, [55]), "undo": (6, [55]), "redo": (6, [55, 56]),
    "save": (1, [55]), "quit": (12, [55]),
}


def need(ok, message):
    if not ok:
        raise ValueError(message)


def finite(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def rect(value):
    need(isinstance(value, dict) and set(value) == {"x", "y", "width", "height"}, "Bad rectangle")
    need(all(finite(x) for x in value.values()) and value["width"] > 0 and value["height"] > 0, "Bad geometry")
    return value


def contains(outer, inner):
    a, b = rect(outer), rect(inner)
    return (a["x"] <= b["x"] and a["y"] <= b["y"] and
            b["x"] + b["width"] <= a["x"] + a["width"] and
            b["y"] + b["height"] <= a["y"] + a["height"])


def ancestors(nodes, index):
    result = []
    while index is not None:
        need(len(result) <= 48, "Ancestry depth exceeded")
        need(type(index) is int and 0 <= index < len(nodes) and index not in result, "Broken/cyclic ancestry")
        result.append(index)
        index = nodes[index]["parent"]
    return result


def modal(node):
    return (node["role"] in ("AXDialog", "AXSheet") or "Dialog" in node.get("subrole", "") or
            node.get("modal") is True or node.get("identifier") in ("open-panel", "save-panel"))


def label(node, value):
    return value in (node.get("title"), node.get("description"))


def plan(request, observation, now=None):
    now = time.time() if now is None else now
    need(request.get("context") in LABELS,"Only current Writer context allowed")
    need(request.get("action") in set(KEYS)|{"focus-body"},"Only frozen Writer actions allowed")
    need(request.get("approved") is True and request.get("allowInput") is True, "Input request disabled")
    need(isinstance(PACKAGE_SHA,str) and re.fullmatch(r"[a-f0-9]{64}", PACKAGE_SHA) is not None, "Actual C2 package binding pending")
    need(request.get("source") == SOURCE and request.get("tree") == TREE, "Wrong C1 source")
    need(re.fullmatch(r"[a-f0-9]{32}", request.get("nonce", "")) is not None, "Bad nonce")
    issued, expiry = request.get("issued"), request.get("expires")
    need(finite(issued) and finite(expiry) and issued <= now < expiry and 0 < expiry-issued <= 3600, "Expired/excessive request")
    need(request.get("packageSha256") == PACKAGE_SHA and request.get("packageGatesVerified") is True, "Unverified C1 package")
    need(request.get("signatureQualificationMode")==SIGNATURE_MODE and request.get("signatureVerificationPassed") is True and request.get("notarized") is True and isinstance(request.get("teamIdentifier"),str) and request["teamIdentifier"] not in ("", "not set") and request["teamIdentifier"].strip()==request["teamIdentifier"] and bool(request["teamIdentifier"].strip()) and request.get("signedReleaseAcceptance") is False,"Only the qualified signed/notarized fixed release may receive input; no release approval inferred")
    need(re.fullmatch(r"[a-f0-9]{64}", request.get("executableSha256", "")) is not None, "Missing actual executable hash")
    need(observation.get("pid") == request.get("pid") == observation.get("frontmostPid") and type(request.get("pid")) is int and request["pid"] > 0, "Wrong/frontmost PID")
    need(finite(request.get("birth")) and observation.get("birth") == request["birth"], "PID birth changed")
    need(all(observation.get(k) is True for k in ("active", "trusted", "posting", "capture")), "Native capability/activation unavailable")
    need(observation.get("unsafeModifiers") == [], "Preexisting physical modifier (including Fn)")
    need(observation.get("bundleIdentifier") == "org.openaec.office-studio" and observation.get("version") == "2026.49.6", "Wrong bundle identity/version")
    need(observation.get("executable") == request.get("executable") and observation.get("executableSha256") == request["executableSha256"], "Executable changed")
    need(observation.get("ownRootVerified") is True, "Executable/proof outside own nonce root")
    need(observation.get("documentOwned") is True, "Document outside own synthetic root")
    need(finite(observation.get("at")) and 0 <= now-observation["at"] <= 2, "Stale observation")
    need(observation.get("windowTitle") == request.get("windowTitle") and bool(request.get("windowTitle")), "Wrong window")
    need(observation.get("onscreen") is True and contains(observation["screen"], observation["window"]), "Window not wholly onscreen")
    need(observation.get("treeComplete") is True, "Incomplete native window tree")
    nodes = observation.get("nodes")
    need(isinstance(nodes, list) and 0 < len(nodes) <= 12000, "Bad tree size")
    for i, n in enumerate(nodes):
        need(isinstance(n, dict) and n.get("index") == i and isinstance(n.get("role"), str) and bool(n["role"].strip()) and n.get("discriminatorsComplete") is True, "Unreadable/incomplete tree discriminator")
        ancestors(nodes, i)
    focus = observation.get("focus")
    need(type(focus) is int and 0 <= focus < len(nodes), "Missing actual focus")
    chain = ancestors(nodes, focus)
    need(nodes[chain[-1]]["role"] == "AXWindow", "Focus outside owned window")
    dialogs = [i for i, n in enumerate(nodes) if modal(n)]
    context, action = request.get("context"), request.get("action")
    need(context in (*LABELS, "feedback"), "Unsupported context")

    if context == "feedback":
        need(len(dialogs) == 1 and dialogs[0] in chain and label(nodes[dialogs[0]], "Send feedback"), "Unknown/background feedback modal")
        dialog = dialogs[0]
        need(nodes[dialog].get("enabled") is True and nodes[dialog].get("hidden") is False and contains(observation["window"], nodes[dialog]["frame"]), "Invisible feedback modal")
        def in_dialog(i):
            return dialog in ancestors(nodes, i)
        titles = [i for i, n in enumerate(nodes) if n["role"] == "AXTextField" and label(n, "Title") and in_dialog(i)]
        need(len(titles) == 1, "Ambiguous feedback Title")
        need(nodes[titles[0]].get("secure") is False and nodes[titles[0]].get("subrole") != "AXSecureTextField", "Feedback Title is secure")
        target = titles[0]
        if action == "cancel-feedback":
            matches = [i for i, n in enumerate(nodes) if n["role"] == "AXButton" and label(n, "Cancel") and in_dialog(i)]
            need(len(matches) == 1, "Ambiguous Cancel")
            target = matches[0]
        else:
            need(action in ("focus-feedback", "type-feedback", "option-backspace"), "Forbidden feedback action (no Send/Enter/save)")
            if action != "focus-feedback":
                need(focus == target, "Title not actually focused")
            if action == "type-feedback":
                need(nodes[target].get("value") == "", "Synthetic Title is not empty")
            if action == "option-backspace":
                need(nodes[target].get("value") == MARKER, "Unexpected feedback marker/replayed delete")
        n = nodes[target]
        need(n.get("enabled") is True and n.get("hidden") is False and n.get("secure") is False and n.get("subrole") != "AXSecureTextField", "Unsafe field/control")
        need(contains(nodes[dialog]["frame"], n["frame"]) and n["frame"]["width"] >= 4 and n["frame"]["height"] >= 4, "Control not visible in modal")
        if action in ("focus-feedback", "cancel-feedback"):
            return {"kind": "click", "targetIndex": target, "count": 1,
                    "x": n["frame"]["x"]+n["frame"]["width"]/2, "y": n["frame"]["y"]+n["frame"]["height"]/2}
        if action == "type-feedback":
            return {"kind": "unicode", "targetIndex": target, "text": MARKER}
    else:
        need(not dialogs, "A modal blocks document input")
        need(action in (*KEYS, "focus-body", "open-feedback"), "Unsupported body action")
        target = focus
        if action != "focus-body":
            matches = [i for i, n in enumerate(nodes) if n["role"] == "AXTextArea" and label(n, LABELS[context])]
            need(matches == [focus] and nodes[focus].get("enabled") is True and nodes[focus].get("secure") is False and nodes[focus].get("subrole") != "AXSecureTextField", "Exact document/slide input not focused (Outline is not body)")
        proof = request.get("proof", {})
        need(proof.get("pid") == request["pid"] and proof.get("windowId") == observation.get("windowId"), "Wrong visual-proof ownership")
        need(proof.get("kind") == ("writer-body" if context == "writer" else "slide-body"), "Wrong visible body route")
        need(proof.get("source") == "Vision OCR on untouched no-shadow native capture" and finite(proof.get("confidence")) and .8 <= proof["confidence"] <= 1, "No original OCR target")
        need(proof.get("text") in ("Een mooi woord", "Een mooi woor", "Een mooi"), "Unexpected synthetic body text")
        if action == 'document-end':
            endpoint=request.get('writerEndpoint',{})
            need(context=='writer' and proof['text']=='Een mooi woord' and endpoint.get('sourceFixtureSha256')=='0ade183fe9fae3e871b0590996afba8338f02e7fa59d2cf1699a0857d688c6dd', 'Unqualified Writer document endpoint')
            need(all(type(endpoint.get(k)) is int and endpoint[k]==v for k,v in [('paragraphs',1),('tables',0),('characters',14)]) and endpoint.get('text')=='Een mooi woord', 'Wrong one-paragraph endpoint fixture')
            need(all(isinstance(endpoint.get(k),str) and re.fullmatch('[a-f0-9]{64}',endpoint[k]) for k in ['fileSha256','xmlSha256']), 'Missing exact endpoint file/XML binding')
        need(finite(proof.get("at")) and 0 <= now-proof["at"] <= 10, "Stale visual proof")
        need(proof.get("imageSha256") == observation.get("proofImageSha256") and observation.get("proofPathOwned") is True and re.fullmatch(r"[a-f0-9]{64}", proof.get("imageSha256", "")), "Unverified original capture")
        need(proof.get("window") == observation["window"], "Window geometry changed")
        point = {"x": proof.get("x"), "y": proof.get("y"), "width": 1, "height": 1}
        need(contains(proof["body"], point) and contains(observation["window"], proof["body"]), "Target outside visible body")
        if action == "focus-body":
            return {"kind": "click", "targetIndex": None, "count": 2 if context == "presentation" else 1, "x": point["x"], "y": point["y"]}
        if action == "open-feedback":
            matches = [i for i,n in enumerate(nodes) if n["role"] == "AXButton" and label(n,"Send feedback")]
            need(len(matches)==1,"Unique native feedback opener required")
            target=matches[0];n=nodes[target]
            need(n.get("enabled") is True and n.get("hidden") is False and n.get("secure") is False and n.get("subrole")!="AXSecureTextField", "Unsafe feedback opener")
            need(contains(observation["window"],n["frame"]) and n["frame"]["width"]>=4 and n["frame"]["height"]>=4,"Feedback opener outside window")
            return {"kind":"click","targetIndex":target,"count":1,"x":n["frame"]["x"]+n["frame"]["width"]/2,"y":n["frame"]["y"]+n["frame"]["height"]/2}
    code, modifiers = KEYS[action]
    return {"kind": "key", "targetIndex": target, "code": code, "modifiers": modifiers}


if __name__ == "__main__":
    try:
        raw = sys.stdin.buffer.read(8*1024*1024+1)
        need(len(raw) <= 8*1024*1024, "Oversized guard input")
        data = json.loads(raw)
        print(json.dumps({"allowed": True, "plan": plan(data["request"], data["observation"])}))
    except (ValueError, KeyError, TypeError, IndexError, OverflowError, AttributeError) as error:
        print(json.dumps({"allowed": False, "reason": str(error)}))
        sys.exit(3)
