import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { authorize } from "./authority.mjs";
import { available, fixture, sha, validateEdit, summarize } from "./checks.mjs";

const read = (path) =>
  readFileSync(new URL(path, import.meta.url), "utf8").replaceAll("\r\n", "\n");
const template = JSON.parse(read("./request.disabled.json"));
const t = "2026-12-18T10:00:00Z",
  now = Date.parse(t);
const req = {
  ...template,
  qaSource: "a".repeat(40),
  qaTree: "b".repeat(40),
  nonce: "1".repeat(32),
  reviewSha256: "2".repeat(64),
  issuedAtUTC: t,
  startNotAfterUTC: "2026-12-18T10:05:00Z",
  inputStopAtUTC: "2026-12-18T10:29:00Z",
  stopAtUTC: "2026-12-18T10:35:00Z",
  executionApproved: true,
};
function env(request = req) {
  const buf = Buffer.from(JSON.stringify(request));
  const repo = "OpenAEC-Foundation/open-office-studio";
  return {
    CI: "true",
    GITHUB_ACTIONS: "true",
    GITHUB_EVENT_NAME: "workflow_dispatch",
    GITHUB_RUN_ATTEMPT: "1",
    GITHUB_RUN_ID: "123",
    GITHUB_JOB: "perf74",
    GITHUB_REPOSITORY: repo,
    RUNNER_OS: "Linux",
    GITHUB_REF: req.qaRef,
    GITHUB_SHA: req.qaSource,
    GITHUB_WORKFLOW_SHA: req.qaSource,
    GITHUB_WORKFLOW_REF:
      repo + "/.github/workflows/rekenbladmatrix.yml@" + req.qaRef,
    GITHUB_ACTOR: "jungle-diff",
    GITHUB_TRIGGERING_ACTOR: "jungle-diff",
    PERF_REQUEST: buf.toString("base64"),
    PERF_HASH: sha(buf),
    PERF_PURPOSE: "perf74",
  };
}
test("exact workflow and first-step code", () => {
  const yaml = read(
    (import.meta.url.endsWith("/.local/qa/contract.test.mjs")
      ? "../../../qa-source/"
      : "../../") + ".github/workflows/rekenbladmatrix.yml",
  );
  assert(
    yaml.includes(
      read("./authority.mjs")
        .trim()
        .split("\n")
        .map((l) => (l ? "          " + l : ""))
        .join("\n"),
    ),
  );
  assert(yaml.includes("default: legacy"));
  assert(
    yaml.includes(
      "if: github.event_name != 'workflow_dispatch' || inputs.purpose == 'legacy'",
    ),
  );
  assert(yaml.includes("ref: " + template.appSource));
  assert(yaml.indexOf("mkdir evidence") < yaml.indexOf("actions/checkout@"));
  assert.equal(
    sha(readFileSync(new URL("./own-command.mjs", import.meta.url))),
    "ead46e273d621879060c780fbcba80c0f45c84d4d498c85e6cf147330f7e7613",
  );
});
test("queue consumed from one immutable 35-minute budget", () => {
  const clock = authorize(env(), now + 300000);
  assert.equal(clock.workEnd - now, 29 * 60000);
  assert.equal(clock.cleanupEnd - now, 32 * 60000);
  assert.equal(clock.stop - now, 35 * 60000);
  assert.throws(() => authorize(env(), now + 300001));
  assert.throws(() => authorize(env(), now - 1));
  assert.throws(() => authorize(env(template), now));
});
for (const key of [
  "GITHUB_SHA",
  "GITHUB_ACTOR",
  "GITHUB_TRIGGERING_ACTOR",
  "GITHUB_REF",
  "GITHUB_RUN_ATTEMPT",
  "GITHUB_EVENT_NAME",
  "RUNNER_OS",
  "PERF_HASH",
]) {
  test("wrong " + key, () =>
    assert.throws(() => authorize({ ...env(), [key]: "bad" }, now)),
  );
}
for (const patch of [
  { main: true },
  { native: true },
  { publication: true },
  { executionApproved: "true" },
  { appSource: "0".repeat(40) },
  { qaTree: null },
  { nonce: 0 },
  { reviewSha256: null },
  { inputStopAtUTC: "2026-12-18T10:29:01Z" },
  { stopAtUTC: "2026-12-18T10:35:01Z" },
]) {
  test("reject " + JSON.stringify(patch), () =>
    assert.throws(() => authorize(env({ ...req, ...patch }), now)),
  );
}
test("whole UTC allocation must fit before winddown", () => {
  const late = {
    ...req,
    issuedAtUTC: "2026-12-18T13:42:00Z",
    startNotAfterUTC: "2026-12-18T13:47:00Z",
    inputStopAtUTC: "2026-12-18T14:11:00Z",
    stopAtUTC: "2026-12-18T14:17:00Z",
  };
  assert.throws(() => authorize(env(late), Date.parse(late.issuedAtUTC)));
});
const GiB = 1024 ** 3;
const linux = {
  "/proc/meminfo": "MemAvailable:     12582912 kB",
  "/proc/self/cgroup": "0::/foo/bar",
  "/sys/fs/cgroup/memory.max": "max",
  "/sys/fs/cgroup/foo/bar/memory.max": "max",
  "/sys/fs/cgroup/foo/memory.max": String(10 * GiB),
  "/sys/fs/cgroup/foo/memory.current": String(2 * GiB),
};
test("headroom includes host, parent and namespaced cgroup root", () => {
  assert.equal(
    available((path) => linux[path]),
    8 * 1024 ** 2,
  );
  for (const patch of [
    { "/proc/meminfo": "MemAvailable:     8388607 kB" },
    { "/sys/fs/cgroup/foo/memory.current": String(2 * GiB + 1) },
    {
      "/sys/fs/cgroup/memory.max": String(4 * GiB),
      "/sys/fs/cgroup/memory.current": "0",
    },
    { "/sys/fs/cgroup/foo/bar/memory.max": "NaN" },
    { "/proc/self/cgroup": "0::/../bad" },
  ])
    assert.throws(() => available((path) => ({ ...linux, ...patch })[path]));
});
test("v1 memory cgroup and unconstrained host v2 root", () => {
  const v1 = {
    ...linux,
    "/proc/self/cgroup": "4:memory:/",
    "/sys/fs/cgroup/memory/memory.limit_in_bytes": String(16 * GiB),
    "/sys/fs/cgroup/memory/memory.usage_in_bytes": String(10 * GiB),
  };
  assert.throws(() => available((path) => v1[path]));
  assert.equal(
    available((path) => {
      if (path === "/sys/fs/cgroup/memory.max")
        throw Object.assign(Error(), { code: "ENOENT" });
      return linux[path];
    }),
    8 * 1024 ** 2,
  );
});
test("reject partial or altered fixture", () => {
  const bytes = Buffer.from("abc");
  const book = {
    bestand: "100k-rijen-30-kolommen.xlsx",
    rijen: 100000,
    kolommen: 30,
    cellen: 3000000,
    formules: 0,
    bytes: 3,
    sha256: sha(bytes),
  };
  assert.equal(fixture([book], bytes), book);
  assert.throws(() => fixture([book], Buffer.from("abd")));
  assert.throws(() => fixture([{ ...book, rijen: 10 }], bytes));
});
test("keystrokes alone never prove a committed edit", () => {
  const edit = {
    typed: "7401",
    changed: true,
    away: "A2",
    back: "A1",
    readback: "7401",
    typedMs: 11,
    dirtyMs: 12,
    readbackMs: 15,
  };
  validateEdit(edit, "7401");
  for (const patch of [
    { readback: "1" },
    { away: "A1" },
    { back: "A2" },
    { changed: false },
    { typed: "741" },
    { readbackMs: 8 },
  ])
    assert.throws(() => validateEdit({ ...edit, ...patch }, "7401"));
});
test("twelve completed alternating wheel motions require moving row headers", () => {
  const steps = Array.from({ length: 12 }, (_, i) =>
    i % 2
      ? { from: 120, to: 0, first: 6, last: 0, ms: 50 }
      : { from: 0, to: 120, first: 0, last: 6, ms: 60 },
  );
  const frames = [...Array(19).fill(17), 125];
  assert.deepEqual(summarize({ steps, frames }), {
    count: 20,
    p95Ms: 17,
    maxMs: 125,
    over50ms: 1,
  });
  assert.throws(() => summarize({ steps: steps.slice(1), frames }));
  steps[0].last = 0;
  assert.throws(() => summarize({ steps, frames }));
});
