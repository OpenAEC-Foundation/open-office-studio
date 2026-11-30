/** Small frontend-only production component build; never an app/native build. */
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, dirname, relative, sep } from "node:path";
import { allocation, identity, freshOutput, inventory, hash, verifyPrint } from "./contracts.mjs";
const approved = await allocation(process.argv[2]);
const out = await freshOutput(process.argv[3]);
await freshOutput(out + ".build.json");
const before = identity();
const { build } = await import("vite");
await build({
  configFile: resolve("vite.config.ts"),
  root: resolve("qa/sxc-chord-render/optimized/print"),
  publicDir: false, base: "./", mode: "production",
  cacheDir: resolve(".local/chord380-print-build-cache"),
  build: { outDir: out, emptyOutDir: false, assetsInlineLimit: 0, rollupOptions: { input: resolve("qa/sxc-chord-render/optimized/print/index.html") } },
});
assert.deepEqual(identity(), before, "Source changed during component build");
const paths = ["qa/sxc-chord-render/optimized/build-print.mjs", "qa/sxc-chord-render/optimized/contracts.mjs", "qa/sxc-chord-render/optimized/print/index.html", "qa/sxc-chord-render/optimized/print/component.mjs", "src/rekenblad/tekenobjecten.ts", "src/rekenblad/tekenobjectCanvas.ts", "src/rekenblad/chordGeometrie.ts", "vite.config.ts"];
const inputs = Object.fromEntries(await Promise.all(paths.map(async p => [p, hash(await readFile(p))])));
const receipt = { schema: "chord380-production-print-component-v1", ...before,
  outDir: relative(process.cwd(), out).split(sep).join("/"),
  allocationSha256: approved.sha256, lockSha256: hash(await readFile("pnpm-lock.yaml")),
  inputs, files: await inventory(out),
  scope: "Separate exact-source production-bundled print canvas component, not app/native/PDF UI acceptance" };
await mkdir(dirname(out), { recursive: true });
await writeFile(out + ".build.json", JSON.stringify(receipt, null, 2) + "\n");
await verifyPrint(out, out + ".build.json", approved.value);
