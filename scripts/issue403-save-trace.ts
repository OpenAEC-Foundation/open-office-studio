import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";

export const SDK_SHA256 = "bc579100b9fc5daa7e05ad348c29ef83026f80bc1caef0400088f400a4902b37";
export function injectSdkSaveTrace(source: string) {
  if (createHash("sha256").update(source).digest("hex") !== SDK_SHA256) throw new Error("Unreviewed PPTX core source");
  const edits = [
    ["save(){return x(()=>l.saveBytes(a))}", "save(){qaSaveTrace(\"sdk.save.enter\",O,{document:qaSaveTraceId(a),renderer:qaSaveTraceId(l),disposed:E});try{const __qaBytes=x(()=>l.saveBytes(a));qaSaveTrace(\"sdk.save.exit\",O,{bytes:__qaBytes.byteLength});return __qaBytes}catch(__qaError){qaSaveTrace(\"sdk.save.error\",O,{},__qaError);throw __qaError}}"],
    ["dispose(){if(E)return;E=true,i.length=0,s.clear(),h.length=0;", "dispose(){qaSaveTrace(\"sdk.dispose.enter\",O,{document:qaSaveTraceId(a),renderer:qaSaveTraceId(l),alreadyDisposed:E});if(E)return;E=true,i.length=0,s.clear(),h.length=0;"],
    ["if(p!==void 0)throw D(p)}};if(ke.set", "qaSaveTrace(\"sdk.dispose.exit\",O,{failed:p!==void 0},p);if(p!==void 0)throw D(p)}};if(ke.set"],
  ];
  for (const [before, after] of edits) {
    if (source.split(before).length !== 2) throw new Error("Ambiguous PPTX trace anchor");
    source = source.replace(before, () => after);
  }
  return 'import { qaSaveTrace, qaSaveTraceId } from "openaec-pptx-save-trace";\n' + source;
}
export function pptxSaveTrace(): Plugin | undefined {
  if (process.env.VITE_PPTX_SAVE_TRACE !== "1") return;
  return { name: "qa-only-issue403-save-trace", enforce: "pre",
    resolveId(id) { if (id === "openaec-pptx-save-trace") return fileURLToPath(new URL("../src/presentatie/saveTrace.ts", import.meta.url)); },
    transform(code, id) { if (/\/@betteroffice\/pptx\/dist\/chunk-DDNX2Z7E\.js(?:\?.*)?$/.test(id.replaceAll("\\", "/"))) return { code: injectSdkSaveTrace(code), map: null }; } };
}
