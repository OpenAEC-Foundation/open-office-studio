/** Bundles an isolated QA template against actual C2 production modules. */
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { relative, sep, join } from "node:path";
import { allocation, identity, sourceFile, harnessFile, freshOutput, inventory, hash, verifyPrint, makePrintEntry, loadSourceDependency } from "./contracts.mjs";
const ctx = await allocation(process.argv[2]);
const out = await freshOutput(ctx, process.argv[3]);
await freshOutput(ctx, out + ".build.json");
const entryRoot = await freshOutput(ctx, out + ".input");
const before = identity(ctx.sourceRoot);
const template = await readFile(harnessFile(ctx, "qa/sxc-chord-render/optimized/print/component.mjs"), "utf8");
const entry = makePrintEntry(ctx, template);
await mkdir(entryRoot, { recursive: true });
const html = await readFile(harnessFile(ctx, "qa/sxc-chord-render/optimized/print/index.html"));
await writeFile(join(entryRoot, "index.html"), html);
await writeFile(join(entryRoot, "component.mjs"), entry);
const { build } = await loadSourceDependency(ctx, "vite");
ctx.budget.workRemaining();
await build({ configFile: sourceFile(ctx, "vite.config.ts"), root: entryRoot,
  publicDir: false, base: "./", mode: "production",
  cacheDir: out + ".cache",
  build: { outDir: out, emptyOutDir: false, assetsInlineLimit: 0,
    rollupOptions: { input: join(entryRoot, "index.html") } },
});
ctx.budget.workRemaining();
assert.equal(hash(await readFile(join(entryRoot, "component.mjs"))), hash(entry), "Generated C2 entry changed during build");
assert.equal(hash(await readFile(join(entryRoot, "index.html"))), hash(html));
assert.deepEqual(identity(ctx.sourceRoot), before); assert.deepEqual(identity(ctx.harnessRoot), ctx.producer);
const inputPaths = {
  application: ["src/rekenblad/tekenobjecten.ts", "src/rekenblad/tekenobjectCanvas.ts", "src/rekenblad/chordGeometrie.ts", "qa/sxc-chord-render/fixtures/calcshapes-converted.xlsx", "vite.config.ts"],
  producer: ["qa/sxc-chord-render/optimized/build-print.mjs", "qa/sxc-chord-render/optimized/contracts.mjs", "qa/sxc-chord-render/optimized/print/index.html", "qa/sxc-chord-render/optimized/print/component.mjs"],
};
const inputs = {};
for (const [role, paths] of Object.entries(inputPaths)) {
  const file = role === "application" ? sourceFile : harnessFile;
  inputs[role] = Object.fromEntries(await Promise.all(paths.map(async p => [p, hash(await readFile(file(ctx, p)))])));
}
const receipt = { schema: "chord380-production-print-component-v2", ...ctx.application, producer: ctx.producer, execution: ctx.execution,
  outDir: relative(ctx.sourceRoot, out).split(sep).join("/"), allocationSha256: ctx.sha256, budgetSha256: ctx.value.budgetSha256,
  generatedInputDir: relative(ctx.sourceRoot, entryRoot).split(sep).join("/"),
  generatedEntrySha256: hash(entry), generatedHtmlSha256: hash(html),
  productionImports: [sourceFile(ctx, "src/rekenblad/tekenobjecten.ts"), sourceFile(ctx, "src/rekenblad/tekenobjectCanvas.ts")],
  lockSha256: hash(await readFile(sourceFile(ctx, "pnpm-lock.yaml"))), inputs, files: await inventory(ctx, out),
  scope: "QA template from producer; all source/fixture module imports from exact C2; separate component only" };
await writeFile(out + ".build.json", JSON.stringify(receipt, null, 2) + "\n");
await verifyPrint(ctx, out, out + ".build.json");
