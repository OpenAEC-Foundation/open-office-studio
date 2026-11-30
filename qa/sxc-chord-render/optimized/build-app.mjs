/** Reviewed allocation wrapper around the existing unchanged production builder. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { allocation, freshOutput, hash } from "./contracts.mjs";
import { verifyBuildReceipt } from "../../../scripts/writer-proefbuild.mjs";
const approved = await allocation(process.argv[2]);
const out = await freshOutput(process.argv[3]);
await freshOutput(out + ".build.json");
await freshOutput(out + ".office-envelope.json");
assert(!process.env.VITE_STUDIO_VARIANT || process.env.VITE_STUDIO_VARIANT === "office", "No standalone variant substitution");
execFileSync(process.execPath, ["scripts/writer-proefbuild.mjs", "build", out, "/office/"], {
  stdio: "inherit", env: { ...process.env, VITE_STUDIO_VARIANT: "office", OFFICE_TEST_SOURCE: approved.value.source },
});
const receipt = await verifyBuildReceipt({ outDir: out, route: "/office/", receiptPath: out + ".build.json" });
await writeFile(out + ".office-envelope.json", JSON.stringify({
  schema: "chord380-optimized-office-build-v1", variant: "office", route: "/office/",
  source: receipt.source, tree: receipt.tree, allocationSha256: approved.sha256,
  receiptSha256: hash(await readFile(out + ".build.json")),
  wrapperSha256: hash(await readFile("qa/sxc-chord-render/optimized/build-app.mjs")),
  builderSha256: hash(await readFile("scripts/writer-proefbuild.mjs")),
  scope: "Suite frontend only; no native app/runtime/package build",
}, null, 2) + "\n");
