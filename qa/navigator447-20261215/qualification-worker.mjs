// Read-only build qualification in an owned, parent-supervised Node child.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import childProcess from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolve } from "node:path";

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const jobBytes = await readFile(process.argv[2]);
assert.equal(sha(jobBytes), process.argv[3], "Qualification job changed");
const job = JSON.parse(jobBytes);
assert.equal(job.kind, "NAVIGATOR447_READ_ONLY_QUALIFICATION");
assert.ok(
  Number.isFinite(job.workUntil) &&
    job.workUntil <= Date.parse("2026-12-18T14:30:00Z"),
  "Unknown parent work clock",
);
const remaining = () => {
  const ms = Math.floor(job.workUntil - Date.now());
  assert.ok(
    Number.isFinite(ms) && ms > 100,
    "Parent work clock expired during qualification",
  );
  return ms - 100; // Leave drain time before the parent's original hard timeout.
};
remaining();
assert.equal(
  sha(await readFile(fileURLToPath(import.meta.url))),
  job.workerSha256,
);
assert.equal(sha(await readFile(job.helperPath)), job.helperSha256);
assert.equal(
  sha(
    Buffer.from(
      (await readFile(job.helperPath, "utf8")).replaceAll("\r\n", "\n"),
    ),
  ),
  job.canonicalHelperSha256,
);

// Only this owned child changes its Node command envelope. The canonical
// validator bytes and checks are unchanged; every synchronous child command
// receives a hard timeout clipped to the SAME absolute parent deadline.
const originalExec = childProcess.execFileSync;
childProcess.execFileSync = (command, args, options = {}) =>
  originalExec(command, args, {
    ...options,
    timeout: Math.min(options.timeout ?? Infinity, remaining()),
    killSignal: "SIGKILL",
    windowsHide: true,
  });
syncBuiltinESMExports();

// Keep a genuinely waiting verifier alive so parent supervision owns and
// terminates it, rather than confusing unsettled top-level-await exit with pass.
const lifetime = setInterval(() => {}, 1000);
try {
  const { verifyBuildReceipt } = await import(
    pathToFileURL(job.helperPath).href
  );
  assert.equal(typeof verifyBuildReceipt, "function");
  const build = await verifyBuildReceipt({ ...job.build, route: job.route });
  remaining();
  assert.equal(build.source, job.build.source);
  assert.equal(build.tree, job.build.tree);
  for (const source of job.sourceFiles) {
    const bytes = childProcess.execFileSync(
      "git",
      [
        "-c",
        `safe.directory=${job.build.cwd}`,
        "show",
        `${build.source}:${source.path}`,
      ],
      { cwd: job.build.cwd },
    );
    assert.equal(sha(bytes), source.sha256, source.path);
  }
  const rawReceipt = await readFile(
    resolve(job.build.cwd, job.build.receiptPath),
  );
  assert.deepEqual(
    JSON.parse(rawReceipt),
    build,
    "Receipt changed after verification",
  );
  assert.equal(sha(await readFile(job.helperPath)), job.helperSha256);
  remaining();
  console.log(
    JSON.stringify({
      build,
      rawReceiptBase64: rawReceipt.toString("base64"),
      helperSha256: job.helperSha256,
      workerSha256: job.workerSha256,
      sourceFilesVerified: job.sourceFiles.length,
    }),
  );
} catch (error) {
  console.error(
    JSON.stringify({
      message: String(error),
      stack: error.stack,
      code: error.code,
    }),
  );
  process.exitCode = 1;
} finally {
  clearInterval(lifetime);
}
