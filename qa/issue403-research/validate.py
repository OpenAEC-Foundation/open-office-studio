"""Read-only disabled-recipe/authority checks, never a build or native launcher."""
import datetime as dt
import hashlib
import json
import pathlib
import re

HERE = pathlib.Path(__file__).resolve().parent
BASE = "25ab02b9cd386c62b81e61abd2f25c44d403aefe"
OBSERVER = "325b9fb0fedfc091da7cf6578f5cac2ea9ed5de7"
PATCH = "ae48ef9c2fae2b93fb0e1d4c4e7f0aa3bf87823decdff67b6c039d05a59beedf"
RECIPE_SHA256 = hashlib.sha256((HERE / "recipe.json").read_bytes()).hexdigest()


def utc(value):
    assert isinstance(value, str) and value.endswith("Z"), "UTC timestamp required"
    return dt.datetime.fromisoformat(value.replace("Z", "+00:00"))


def check_recipe(recipe):
    assert recipe["base"]["source"] == BASE
    assert recipe["observer"]["source"] == OBSERVER and recipe["observer"]["patchSha256"] == PATCH
    assert recipe["executionApproved"] is False and recipe["workflowCreated"] is False
    b = recipe["build"]
    assert (b["variant"], b["count"], b["frontendCount"], b["bundle"]) == ("office", 1, 1, "deb")
    assert b["environment"] == {"VITE_STUDIO_VARIANT":"office", "VITE_PPTX_SAVE_TRACE":"1"}
    assert b["privateOverlaySha256"] == hashlib.sha256((HERE / "overlay.proposed.json").read_bytes()).hexdigest()
    assert b["noOtherAppsPlatformsOrPackageFallback"] is True
    n = recipe["native"]
    assert n["armCount"] == 2 and n["arms"] == [{"name":"matched-ordinary","history":False},{"name":"matched-history","history":True}]
    assert n["noForcedException"] and n["no24Loop"] and n["noAutomaticRetry"]
    c = recipe["sharedClock"]
    assert c["resetAllowed"] is False and c["captureBeforeSetupOrCheckout"] is True
    assert (c["workMinutes"],c["cleanupMinutes"],c["uploadMinutes"],c["totalMinutes"]) == (75,85,90,90)
    assert sum(c["phaseCapsMinutes"].values()) == 75
    assert utc(c["workCalendarCutoff"]) < utc(c["cleanupCalendarCutoff"]) < utc(c["uploadCalendarCutoff"]) < utc(c["hardStop"])
    assert utc(c["latestStart"]) + dt.timedelta(minutes=90) == utc(c["uploadCalendarCutoff"])


def check_disabled(recipe, request):
    check_recipe(recipe)
    assert request["schema"] == "issue403-linux-research-request-v1"
    assert request["recipeSha256"] == RECIPE_SHA256
    for key in ("executionApproved","reviewApproved","allocationApproved"):
        assert request[key] is False, "Disabled approval required"
    for key in ("nonce","issuedAt","startNotAfter","researchSource","researchTree","harnessSource","harnessManifestSha256","observerReviewReceiptSha256","typecheckReceipt","package"):
        assert request[key] is None, "Live field in disabled template: " + key
    assert all(value is None for value in request["clock"].values())
    assert request["baseSource"] == BASE and request["observerSource"] == OBSERVER and request["observerPatchSha256"] == PATCH


def authority_preview(recipe, request, now, host_started):
    """Pure proposed arithmetic; NOT authorization or an execution interface."""
    check_recipe(recipe)
    assert request["recipeSha256"] == RECIPE_SHA256
    assert all(request[k] is True for k in ("executionApproved","reviewApproved","allocationApproved"))
    assert re.fullmatch(r"[0-9a-f]{32}", request["nonce"] or "")
    assert utc(request["issuedAt"]) <= now <= utc(request["startNotAfter"]) <= utc(recipe["sharedClock"]["latestStart"])
    assert utc(request["issuedAt"]) <= host_started <= now
    for key, length in (("researchSource",40),("researchTree",40),("harnessSource",40),("harnessManifestSha256",64),("observerReviewReceiptSha256",64)):
        assert re.fullmatch(r"[0-9a-f]{%d}" % length, request[key] or ""), key
    assert request["researchSource"] != BASE, "Uninstrumented source is not research source"
    tc = request["typecheckReceipt"]
    assert tc and tc["status"] == "PASS" and tc["fullProject"] is True and tc["source"] == request["researchSource"] and tc["tree"] == request["researchTree"]
    assert re.fullmatch(r"[0-9a-f]{64}", tc["receiptSha256"])
    c = recipe["sharedClock"]
    deadlines = {name:min(host_started+dt.timedelta(minutes=c[minutes]), utc(c[cutoff])) for name,minutes,cutoff in (
        ("work","workMinutes","workCalendarCutoff"),("cleanup","cleanupMinutes","cleanupCalendarCutoff"),("upload","uploadMinutes","uploadCalendarCutoff"))}
    assert host_started < deadlines["work"] < deadlines["cleanup"] < deadlines["upload"] < utc(c["hardStop"])
    # No phase can create a new relative clock or a fresh 90-minute authority.
    return {name:value.isoformat().replace("+00:00","Z") for name,value in deadlines.items()}


if __name__ == "__main__":
    recipe = json.loads((HERE / "recipe.json").read_bytes())
    request = json.loads((HERE / "request.disabled.json").read_bytes())
    check_disabled(recipe, request)
    print(json.dumps({"disabledRecipeValid":True,"executionStarted":False,"pending":recipe["pending"]}))
