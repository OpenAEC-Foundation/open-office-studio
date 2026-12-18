import { runInNewContext } from "node:vm";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { authorize } from "./authority.mjs";
import {
  available,
  fixture,
  sha,
  validateEdit,
  summarize,
  prepareRust,
  toolchain,
} from "./checks.mjs";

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

// Run the actual driver functions from this checkout, without opening a browser.
// Each scripted await can exhaust the clock while its timer is still pending.
function lateDriver(stopAfter) {
  const source = read("./measure.mjs");
  const code = source.slice(
    source.indexOf("function inputBudget("),
    source.indexOf("// Browser-wide"),
  );
  let now = 10,
    focusReads = 0;
  const actions = [];
  const did = (label, value) => {
    if (label === stopAfter) now = 20;
    return value;
  };
  const action = (label, value) => {
    actions.push(label);
    return did(label, value);
  };
  const locator = {
    waitFor: async () => did("attached"),
    count: async () => did("clean", 0),
    evaluate: async () =>
      did(++focusReads === 1 ? "focused" : "typed-focus", true),
    inputValue: async () => did("value", "12"),
    click: async () => action("click"),
    fill: async () => action("fill"),
    press: async () => action("name-enter"),
    setInputFiles: async () => action("upload"),
    boundingBox: async () =>
      did("box", { x: 0, y: 0, width: 400, height: 400 }),
    first: () => locator,
    getByRole: () => locator,
  };
  const page = {
    locator: (selector) =>
      selector === "address"
        ? { ...locator, inputValue: async () => did("away", "A2") }
        : locator,
    getByRole: () => locator,
    waitForFunction: async () => did("cell"),
    keyboard: { press: async (key) => action(key) },
    mouse: {
      move: async () => action("move"),
      wheel: async () => action("wheel"),
    },
    waitForEvent: () => new Promise(() => {}),
    on: () => {},
    setDefaultTimeout: () => {},
    route: async () => {},
    addInitScript: async () => did("init"),
    goto: async () => action("goto"),
    url: () => "http://127.0.0.1/office/",
    evaluate: async () => did("snapshot", { top: 0, header: 0 }),
  };
  const browser = { newPage: async () => action("open", page) };
  const driver = runInNewContext(
    code + "\n({edit,persist,newDocument,scroll,inputBudget})",
    {
      assert,
      URL,
      clock: { workEnd: 20 },
      expired: false,
      Date: { now: () => now },
      performance,
      save: () => {},
      browser,
      report: { edits: [] },
      grid: "grid",
      formula: "field",
      row: "row",
      address: "address",
      origin: "http://127.0.0.1",
      route: "/office/",
    },
  );
  return {
    driver,
    page,
    actions,
    expire: () => {
      now = 20;
    },
  };
}
for (const [stop, method, expected] of [
  ["init", "newDocument", ["open"]],
  ["attached", "newDocument", ["open", "goto"]],
  ["clean", "edit", []],
  ["focused", "edit", ["click"]],
  ["Control+a", "edit", ["click", "Control+a"]],
  ["1", "edit", ["click", "Control+a", "1"]],
  ["typed-focus", "edit", ["click", "Control+a", "1", "2"]],
  ["away", "edit", ["click", "Control+a", "1", "2", "Enter"]],
  ["fill", "edit", ["click", "Control+a", "1", "2", "Enter", "fill"]],
  ["Control+s", "persist", ["Control+s"]],
  ["box", "scroll", []],
  ["snapshot", "scroll", ["move"]],
]) {
  test("late " + stop + " blocks next " + method + " input", async () => {
    const { driver, page, actions } = lateDriver(stop);
    await assert.rejects(
      driver[method](page, 0, "", "12", ""),
      /Absolute input deadline/,
    );
    assert.deepEqual(actions, expected);
  });
}
test("delayed download resolution cannot issue saveAs after expiry", async () => {
  const { driver, page, actions, expire } = lateDriver("none");
  let download;
  page.waitForEvent = () =>
    new Promise((resolve) => {
      download = resolve;
    });
  page.getByRole = () => ({ waitFor: () => new Promise(() => {}) });
  const result = driver.persist(page, "unused", "12");
  assert.deepEqual(actions, ["Control+s"]);
  expire();
  download({ saveAs: () => actions.push("saveAs") });
  await assert.rejects(result, /Absolute input deadline/);
  assert.deepEqual(actions, ["Control+s"]);
});
test("expired before browser context and cap never renews", async () => {
  const { driver, page, actions, expire } = lateDriver("none");
  assert.equal(driver.inputBudget(5), 5);
  assert.equal(driver.inputBudget(360000), 10);
  expire();
  await assert.rejects(driver.newDocument("x"), /Absolute input deadline/);
  await assert.rejects(
    driver.persist(page, "x", "12"),
    /Absolute input deadline/,
  );
  assert.deepEqual(actions, []);
});

const stable = {
  "rust-targets": "wasm32-unknown-unknown\nx86_64-unknown-linux-gnu\n",
  "rust-version":
    "rustc 1.99.0 (test)\nhost: x86_64-unknown-linux-gnu\nrelease: 1.99.0\n",
  "cargo-version": "cargo 1.99.0 (test)\n",
};
test("supervised stable setup checks the exact target before the stock frontend", async () => {
  const calls = [];
  await prepareRust(async (label, command, args) => {
    calls.push([command, ...args].join(" "));
    return stable[label];
  });
  assert.equal(toolchain, "stable");
  assert.deepEqual(calls, [
    "rustup toolchain install stable --profile minimal --target wasm32-unknown-unknown --no-self-update",
    "rustup target list --installed --toolchain stable",
    "rustc -vV",
    "cargo --version",
  ]);
  const entry = read("./entry.mjs");
  assert(entry.includes("RUSTUP_TOOLCHAIN: toolchain"));
  const at = entry.indexOf("await prepareRust(run)");
  assert(at > 0 && at < entry.indexOf('await run("frontend"'));
});
for (const [label, value] of [
  ["rust-targets", "wasm32-unknown-unknown-extra\nx86_64-unknown-linux-gnu\n"],
  ["rust-targets", "x86_64-unknown-linux-gnu\n"],
  [
    "rust-version",
    stable["rust-version"].replace(
      "release: 1.99.0",
      "release: 1.99.0-nightly",
    ),
  ],
  ["rust-version", stable["rust-version"].replace("x86_64", "aarch64")],
  ["cargo-version", "cargo 1.99.0-nightly (test)"],
]) {
  test("reject " + label + " " + JSON.stringify(value), async () => {
    await assert.rejects(
      prepareRust(async (name) => (name === label ? value : stable[name])),
    );
  });
}
test("setup failure or supervisor timeout blocks all later commands", async () => {
  const calls = [];
  await assert.rejects(
    prepareRust(async (name) => {
      calls.push(name);
      throw Error("TIMEOUT");
    }),
    /TIMEOUT/,
  );
  assert.deepEqual(calls, ["rust-setup"]);
});
