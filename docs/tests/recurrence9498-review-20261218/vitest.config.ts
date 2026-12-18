import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { mergeConfig } from "vitest/config";
import base from "../../../vite.config";

if (![undefined, "parent"].includes(process.env.OOS_REVIEW9498_CONTROL)) throw new Error("Unknown review profile");
const profile = process.env.OOS_REVIEW9498_CONTROL === "parent" ? "parent" : "current";
const source = profile === "parent" ? "075767a288fc0d301e4367db5e8cc50cb2c05b30" : "f1df6816e4c0cf76c5efb3256c5e5aa633c8d2cd";
const main = "ab7c5243ef3d053ee666ec4d729b873336e532d0";
const files = ["packages/email/src/agenda/ics.ts", "packages/email/src/agenda/bestandslaag.test.ts"];
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const git = (ref: string, file: string) => execFileSync("git", ["show", `${ref}:${file}`]);
const overlays = new Map(files.map((file) => [resolve(file).replaceAll("\\", "/"), git(source, file).toString("utf8")]));
const inputs = [...files, "packages/email/src/agenda/caldav.ts", "packages/email/src/agenda/Agenda.tsx", "packages/email/src/agenda/model.ts", "pnpm-lock.yaml", "package.json"].map((file) => {
  const actual = readFileSync(file), original = git(main, file);
  if (!actual.equals(original) && actual.toString().replaceAll("\r\n", "\n") !== original.toString()) throw new Error(`Local product changed: ${file}`);
  return { file, mainSha256: sha(original), effectiveSha256: sha(files.includes(file) ? git(source, file) : original) };
});
mkdirSync(".local/review9498", { recursive: true });
writeFileSync(`.local/review9498/overlay-${profile}-${(process.env.TZ ?? "default").replaceAll("/", "_")}.json`, JSON.stringify({ main, source, inputs, profile, requestedTimezone: process.env.TZ ?? null, actualIntlTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone, januaryOffsetMinutes: new Date(2026, 0, 1).getTimezoneOffset(), productFilesWritten: false, note: "Read-only Vite load overlay of exact Git source/test bytes; all other source remains main including #103." }, null, 2));

export default mergeConfig(base, {
  plugins: [{ name: "review-exact-ics-git-overlay", enforce: "pre", load(id) { return overlays.get(id.split("?")[0].replaceAll("\\", "/")) ?? null; } }],
});
