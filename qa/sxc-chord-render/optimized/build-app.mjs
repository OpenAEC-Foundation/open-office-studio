/** Calls the unchanged production builder FROM THE ALLOCATED C3 checkout. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { allocation, freshOutput, sourceFile, harnessFile, loadSourceModule, hash } from "./contracts.mjs";
const ctx = await allocation(process.argv[2]);
const out = await freshOutput(ctx, process.argv[3]);
await freshOutput(ctx, out + ".build.json"); await freshOutput(ctx, out + ".office-envelope.json");
assert(!process.env.VITE_STUDIO_VARIANT || process.env.VITE_STUDIO_VARIANT === "office");
execFileSync(process.execPath, [sourceFile(ctx, "scripts/writer-proefbuild.mjs"), "build", out, "/office/"], {
  cwd: ctx.sourceRoot, stdio: "inherit",
  timeout: ctx.budget.workRemaining(), killSignal: "SIGTERM",
  env: { ...process.env, VITE_STUDIO_VARIANT: "office", OFFICE_TEST_SOURCE: ctx.application.source },
});
const { verifyBuildReceipt } = await loadSourceModule(ctx, "scripts/writer-proefbuild.mjs");
const receipt = await verifyBuildReceipt({ outDir: out, route: "/office/", receiptPath: out + ".build.json", cwd: ctx.sourceRoot });
ctx.budget.workRemaining();
await writeFile(out + ".office-envelope.json", JSON.stringify({
  schema: "chord380-optimized-office-build-v2", variant: "office", route: "/office/",
  source: receipt.source, tree: receipt.tree, producer: ctx.producer, execution: ctx.execution, allocationSha256: ctx.sha256, budgetSha256: ctx.value.budgetSha256,
  receiptSha256: hash(await readFile(out + ".build.json")),
  wrapperSha256: hash(await readFile(harnessFile(ctx, "qa/sxc-chord-render/optimized/build-app.mjs"))),
  builderSha256: hash(await readFile(sourceFile(ctx, "scripts/writer-proefbuild.mjs"))),
  scope: "Separate reviewed QA producer; exact C3 Suite frontend only",
}, null, 2) + "\n");
