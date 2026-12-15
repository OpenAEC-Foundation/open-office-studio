"""Offline Linux report delta. No network, package execution or new native operation."""
from pathlib import Path
import hashlib,io,json,zipfile
import xml.etree.ElementTree as ET
ROOT=Path(__file__).resolve().parent
load=lambda n:json.loads((ROOT/n).read_bytes())
sha=lambda b:hashlib.sha256(b).hexdigest()
APP="b214cc9fb7554954a385b8e69cdcb694eea51b2a"
TREE="fa11de220d3207aaaaea4d999ade62932101f1d6"
run=load("linux-complete-run-snapshot.json");jobs=load("linux-complete-jobs-snapshot.json")["jobs"]
assert run["id"]==49503134467 and run["run_attempt"]==1 and run["head_sha"]==APP
assert run["status"]=="completed" and run["conclusion"]=="success"
assert len(jobs)==3 and all(j["head_sha"]==APP and j["run_attempt"]==1 and j["conclusion"]=="success" for j in jobs)
job=next(j for j in jobs if j["id"]==152398390721)
steps={s["name"]:s for s in job["steps"]}
for name in ["Linux-installers werkelijk uitpakken en controleren","Native Linux Writer edit, save and full application reopen","Check native Presentation title saves and Writer first paint","Verify the installed Office MCP server"]:
    assert steps[name]["conclusion"]=="success"
count=0
for ident,size,digest,members,upload in [
 (16863196461,694,"c6d806f52a784c3f433fd020a26f64fb9bdc48fc66c2b15fea490487c309fa50",1,"Pakketrapport bewaren"),
 (16863791167,1243001,"5e40b991cd3babc4f24681e63a02be74fe5da69afb9dd7a6864a3e4c0294313c",34,"Preserve actual native Linux roundtrip proof")]:
    folder=str(ident);meta=load(folder+"/artifact.json");raw=(ROOT/folder/"original-proof.zip").read_bytes()
    assert len(raw)==size==meta["size_in_bytes"] and sha(raw)==digest
    assert meta["id"]==ident and meta["digest"]=="sha256:"+digest
    assert meta["workflow_run"]["id"]==run["id"] and meta["workflow_run"]["head_sha"]==APP and not meta["expired"]
    step=steps[upload];assert step["conclusion"]=="success"
    assert job["started_at"]<=step["started_at"]<=meta["created_at"]<=step["completed_at"]<=job["completed_at"]
    manifest=load(folder+"/members.json")
    with zipfile.ZipFile(ROOT/folder/"original-proof.zip") as archive:
        assert archive.testzip() is None
        infos=[m for m in archive.infolist() if not m.is_dir()]
        assert len(infos)==members==len(manifest)
        for info in infos:
            data=archive.read(info)
            row=[r for r in manifest if r["path"]==info.filename]
            assert len(row)==1 and row[0]["bytes"]==len(data) and row[0]["sha256"]==sha(data)
            assert row[0]["crc32"]==format(info.CRC,"08x")
            selected=ROOT/folder/"raw-reports"/info.filename.replace("/","__")
            if selected.exists():assert selected.read_bytes()==data
        count+=len(infos)
with zipfile.ZipFile(ROOT/"16863791167/original-proof.zip") as archive:
    report=json.loads(archive.read("native-linux-basis/report.json"))
    batch=json.loads(archive.read("native-editorbatch/resultaat.json"))
    docx=archive.read("native-linux-basis/Native Linux roundtrip.docx")
package=load("16863196461/raw-reports/pakketcontrole-Linux.json")
binding=load("linux-source-bindings.json")
assert report["sourceCommit"]==report["harnessCommit"]==APP and report["sourceTree"]==TREE
assert report["harnessSha256"]==binding["paths"]["scripts/proef-native-linux-basis.mjs"]["sha256"]
assert report["originalTemplateSha256"]==binding["paths"]["public/templates/nieuw.docx"]["sha256"]
assert all(v["sameAs8f"] for v in binding["paths"].values())
deb=next(p for p in package["pakketten"] if p["naam"].endswith(".deb"))
assert deb["sha256"]==report["package"]["sha256"]=="38513a6e5957019681710584eb0751947c844e742cc99ad10aac0a6a7b342831"
assert report["packagedExecutableSha256"]==report["executableSha256"]==batch["programmaSha256"]=="e71b65292858606665bb1f78e37229811c0c238a117cee5cedbdffa5fefe72a2"
assert report["status"]=="passed" and report["ownedApplicationClosed"] is True
assert sha(docx)==report["savedSha256"]=="0abe0cb3c135d74798d160b4ebac76b3e8fd402c1d05013499cb44c6264efdcd"
with zipfile.ZipFile(io.BytesIO(docx)) as saved:
    assert saved.testzip() is None
    document=ET.fromstring(saved.read("word/document.xml"))
    text="".join(document.itertext())
    assert text.count("NATIVE_LINUX_SAVED_MARKER")==1 and "Synthetic native Linux document." in text
    ns={"w":"http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    assert ["".join(p.itertext()) for p in document.findall(".//w:body/w:p",ns)]==["NATIVE_LINUX_SAVED_MARKER Synthetic native Linux document."]
assert batch["geslaagd"] is True and batch["frontend"]=="/assets/index-vrZGQmQp.js"
assert len(batch["pptx"])==3 and len(set(batch["pptx"]))==1
assert batch["pptxOpslagNaFout"]==batch["pptxOpslagNaFoutSneltoets"]
assert batch["sorteerderEnThema"]["heropend"] is True and batch["xlsx"]["rasterHeropend"] is True
assert package["versie"]=="2026.50.2"
# This structural package field is not silently rewritten by a subsequent bounded DEB smoke.
assert package["installatie_en_native_bediening"]=="niet_gecontroleerd"
print(json.dumps({"status":"LINUX_CACHED_REPORT_DELTA_QUALIFIED_WITH_RUNTIME_LIMITS","members":count,"DOCXIndependentXML":"PASS","source":APP,"packagePayloadBatchSHAJoin":"PASS","MCP":"Official step success with pinned source; raw replies/lifecycle transcript not retained","nativeCalDAVAcceptance":False,"native443Acceptance":False,"MacSignatureFailurePreserved":True}))
