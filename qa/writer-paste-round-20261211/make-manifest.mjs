/** Canonical LF source inventory; no execution authority and no self-hash. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sha256 } from "./authority.mjs";
const root = path.resolve(fileURLToPath(new URL("../..", import.meta.url))), dir = path.join(root, "qa/writer-paste-round-20261211");
const paths = [...new Set([".github/workflows/office-tab-focus.yml", ...fs.readdirSync(dir).filter(p => !["manifest.json", "results.json", "controls.tap"].includes(p)).map(p => `qa/writer-paste-round-20261211/${p}`), ...["consumer-interface.json", "baseline435-interface.json"].flatMap(name => JSON.parse(fs.readFileSync(path.join(dir,name),"utf8")).inputs.map(entry=>entry.path))])].sort();
const inputs = paths.map(p => {
  assert(fs.lstatSync(path.join(root, p)).isFile());
  const raw = fs.readFileSync(path.join(root, p)), bytes = Buffer.from(raw.toString("utf8").replace(/\r\n/g, "\n"));
  assert(raw.equals(bytes) || raw.equals(Buffer.from(bytes.toString("utf8").replace(/\n/g, "\r\n"))), "Reject mixed EOL/source bytes");
  return { path: p, bytes: bytes.length, sha256: sha256(bytes) };
});
const out = Buffer.from(JSON.stringify({ schema: "writer-paste-parent-canonical-inputs-v1", baseSource: "6b3affdc39376ae0d99e43db52381f40e791bf4e", inputs }, null, 2) + "\n");
fs.writeFileSync(path.join(dir, "manifest.json"), out);
console.log(JSON.stringify({ inputs: inputs.length, sha256: sha256(out) }));
