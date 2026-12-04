"""Produce a NOT-APPLIED QA-only research patch from exact canonical main25."""
import difflib
import hashlib
import json
import pathlib
import subprocess

BASE = "25ab02b9cd386c62b81e61abd2f25c44d403aefe"
ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / "qa/issue403-observability"
changes = {}
inputs = []


def modify(path, replacements, header=""):
    raw = subprocess.check_output(["git", "show", BASE + ":" + path], cwd=ROOT)
    source = raw.decode("utf-8")
    original = source
    for before, after in replacements:
        assert source.count(before) == 1, (path, before)
        source = source.replace(before, after)
    if header:
        source = header + source
    inputs.append({"path": path, "sha256": hashlib.sha256(raw).hexdigest()})
    changes[path] = (original, source)


imp = 'import { qaSaveTrace, qaSaveTraceId } from "./presentatie/saveTrace";\n'
modify("src/editors.tsx", [
    ("      const api = metRijkeNotities(\n        nativeApi,", "      qaSaveTrace(\"editor.ready\", nativeApi, {handle:qaSaveTraceId(nativeApi.handle)});\n      const api = metRijkeNotities(\n        nativeApi,"),
    ("          await api.flushPendingInput();\n          return werkDianummersBij(api.save());", "          qaSaveTrace(\"editor.flush.enter\", api, {handle:qaSaveTraceId(api.handle)});\n          await api.flushPendingInput();\n          qaSaveTrace(\"editor.flush.exit\", api);\n          qaSaveTrace(\"editor.save.enter\", api);\n          const qaBytes = api.save();\n          qaSaveTrace(\"editor.save.exit\", api, {bytes:qaBytes.byteLength});\n          const qaResult = werkDianummersBij(qaBytes);\n          qaSaveTrace(\"editor.postprocess.exit\", api, {bytes:qaResult.byteLength});\n          return qaResult;"),
    ("      stopDiaWijzigingen.current = api.handle.onUpdate((_, herkomst) => {\n        if", "      stopDiaWijzigingen.current = api.handle.onUpdate((_, herkomst) => {\n        qaSaveTrace(\"editor.update\", api, {handle:qaSaveTraceId(api.handle),origin:herkomst});\n        if"),
], imp)
modify("src/opslag.ts", [
    ("    if (this.actief) return { status: \"bezig\" };", "    qaSaveTrace(\"storage.request\", this, {busy:this.actief,documentId:this.documentId,serializer:qaSaveTraceId(serialiseer)});\n    if (this.actief) return { status: \"bezig\" };"),
    ("      if (serialiseer.bereidVoor) await serialiseer.bereidVoor();", "      if (serialiseer.bereidVoor) {\n        qaSaveTrace(\"storage.prepare.enter\", this);\n        await serialiseer.bereidVoor();\n        qaSaveTrace(\"storage.prepare.exit\", this);\n      }"),
    ("      const bytes = await serialiseer();", "      qaSaveTrace(\"storage.serialize.enter\", this, {documentId,revisie});\n      const bytes = await serialiseer();\n      qaSaveTrace(\"storage.serialize.exit\", this, {bytes:bytes.byteLength});"),
    ("      const uitkomst = await bewaar(bytes);", "      qaSaveTrace(\"storage.write.enter\", this);\n      const uitkomst = await bewaar(bytes);\n      qaSaveTrace(\"storage.write.exit\", this, {status:uitkomst.status});"),
    ("    } catch (error) {\n      return {", "    } catch (error) {\n      qaSaveTrace(\"storage.error\", this, {documentId,currentDocumentId:this.documentId}, error);\n      return {"),
    ("    } finally {\n      this.actief = false;", "    } finally {\n      qaSaveTrace(\"storage.finish\", this, {documentId,currentDocumentId:this.documentId});\n      this.actief = false;"),
], imp)
modify("src/OfficeStudio.tsx", [
    ("      const resultaat = await opslag.opslaan(bronSerialiseer, (bytes) => {", "      qaSaveTrace(\"shell.save.enter\", opslag, {tabId:tabblad.id,route:plan.route});\n      const resultaat = await opslag.opslaan(bronSerialiseer, (bytes) => {\n        qaSaveTrace(\"shell.write.callback\", opslag, {tabId:tabblad.id,bytes:bytes.byteLength});"),
    ("      if (resultaat.status === \"mislukt\") {", "      qaSaveTrace(\"shell.save.exit\", opslag, {tabId:tabblad.id,status:resultaat.status});\n      if (resultaat.status === \"mislukt\") {"),
], 'import { qaSaveTrace } from "./presentatie/saveTrace";\n')
modify("src/werkbestand.ts", [
    ("  const uitkomst = await invoke<Terugschrijfuitkomst>(\n    \"bewaar_document\",", "  qaSaveTrace(\"native.write.enter\", werkbestand, {bytes:uitvoer.byteLength,ext});\n  const uitkomst = await invoke<Terugschrijfuitkomst>(\n    \"bewaar_document\","),
    ("  const vertaald = vertaal(uitkomst, werkbestand.naam);", "  qaSaveTrace(\"native.write.exit\", werkbestand, {status:uitkomst.status});\n  const vertaald = vertaal(uitkomst, werkbestand.naam);"),
], 'import { qaSaveTrace } from "./presentatie/saveTrace";\n')
modify("vite.config.ts", [
    ('import { presentatieengineCompatibiliteit } from "./scripts/presentatieengine-compatibiliteit";', 'import { presentatieengineCompatibiliteit } from "./scripts/presentatieengine-compatibiliteit";\nimport { pptxSaveTrace } from "./scripts/issue403-save-trace";'),
    ("rekenbladengineCompatibiliteit(), presentatieengineCompatibiliteit()],", "rekenbladengineCompatibiliteit(), presentatieengineCompatibiliteit(), pptxSaveTrace()],"),
])
for path, source in (("src/presentatie/saveTrace.ts", OUT / "saveTrace.ts"), ("scripts/issue403-save-trace.ts", OUT / "sdkTraceTransform.ts")):
    changes[path] = ("", source.read_text(encoding="utf-8"))
patch = ""
for path, (before, after) in changes.items():
    patch += "diff --git a/" + path + " b/" + path + "\n"
    if not before:
        patch += "new file mode 100644\n"
    patch += "".join(difflib.unified_diff(before.splitlines(True), after.splitlines(True), fromfile="a/"+path if before else "/dev/null", tofile="b/"+path))
(OUT / "instrumentation.proposed.patch").write_text(patch, encoding="utf-8", newline="\n")
manifest = {"schema":"issue403-static-observer-proposal-v1", "source":BASE, "executionApproved":False,"applied":False,"buildApproved":False,"nativeApproved":False,"buildFlag":"VITE_PPTX_SAVE_TRACE=1", "default":"off", "inputs":inputs,"patchSha256":hashlib.sha256(patch.encode()).hexdigest(),"changedFiles":list(changes),"sameExistingPackageRoute":False,"reason":"Existing package does not contain these passively inserted source/SDK boundaries. No naïve descriptor replacement through rich-notes proxy. A separately frozen research source/build with QA identity and explicit allocation is required.","limits":["Instrumentation overhead can change timing; a passing run is non-recurrence, never root-cause/fix proof.","Compile/typecheck/signing/native behavior remains NOT RUN.","No retry/delay/reload, new awaits or document/model mutation added.","Observer loss makes the diagnostic result inconclusive; full error stack retained or complete=false."]}
(OUT / "proposal.json").write_text(json.dumps(manifest,indent=2)+"\n",encoding="utf-8",newline="\n")
print(json.dumps({"patchSha256":manifest["patchSha256"],"files":len(changes),"applied":False}))
