import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { mergeConfig } from "vite";
import current from "../../vite.config";
const target = resolve("src/rekenblad/aantalInvoegen.ts").replaceAll("\\", "/");
const before = execFileSync("git", ["show", "7bd107fceab5e010377d692f656d8bec0dfa0b16:src/rekenblad/aantalInvoegen.ts"], { encoding: "utf8" });
export default mergeConfig(current, { plugins: [{ name: "review-376-before-source-only", enforce: "pre", transform(_code, id) {
  if (id.replaceAll("\\", "/") === target) return { code: before, map: null };
} }] });
