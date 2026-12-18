import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path/posix";

export const sha = (b) => createHash("sha256").update(b).digest("hex");
export const read = (path) => JSON.parse(readFileSync(path, "utf8"));
export function available(load = (path) => readFileSync(path, "utf8")) {
  const memory = load("/proc/meminfo");
  const match = /^MemAvailable:\s+(\d+) kB$/m.exec(memory);
  assert(match, "Missing Linux MemAvailable");
  let free = Number(match[1]);
  const groups = load("/proc/self/cgroup").trim().split("\n");
  const v1 = groups.find((line) =>
    line.split(":")[1]?.split(",").includes("memory"),
  );
  const group = v1 ?? groups.find((line) => line.startsWith("0::"));
  assert(group, "Missing memory cgroup");
  const base = v1 ? "/sys/fs/cgroup/memory" : "/sys/fs/cgroup";
  const path = group.slice(group.indexOf(":", group.indexOf(":") + 1) + 1);
  assert(path.startsWith("/") && !path.split("/").includes(".."));
  for (let dir = resolve(base, "." + path); ; dir = dirname(dir)) {
    const root = resolve(base);
    let limit;
    try {
      limit = load(
        dir + (v1 ? "/memory.limit_in_bytes" : "/memory.max"),
      ).trim();
    } catch (error) {
      // True v2 host root lacks memory.max, namespaced roots may have a limit.
      if (!v1 && dir === root && error.code === "ENOENT") break;
      throw error;
    }
    if (limit !== "max") {
      const current = load(
        dir + (v1 ? "/memory.usage_in_bytes" : "/memory.current"),
      ).trim();
      assert(/^\d+$/.test(limit) && /^\d+$/.test(current));
      free = Math.min(
        free,
        Math.floor((Number(limit) - Number(current)) / 1024),
      );
    }
    if (dir === root) break;
  }
  assert(
    free >= 8 * 1024 ** 2,
    "Require at least 8 GiB available on host and in cgroup",
  );
  return free;
}
export function fixture(manifest, bytes) {
  const [book] = manifest;
  assert.equal(book.bestand, "100k-rijen-30-kolommen.xlsx");
  assert.equal(book.rijen, 100000);
  assert.equal(book.kolommen, 30);
  assert.equal(book.cellen, 3000000);
  assert.equal(book.formules, 0);
  assert.equal(bytes.length, book.bytes);
  assert.equal(sha(bytes), book.sha256);
  return book;
}
export function validateEdit(edit, value) {
  assert.equal(edit.typed, value);
  assert.equal(edit.changed, true);
  assert.equal(edit.away, "A2");
  assert.equal(edit.back, "A1");
  assert.equal(edit.readback, value);
  assert(
    edit.typedMs >= 0 &&
      edit.dirtyMs >= edit.typedMs &&
      edit.readbackMs >= edit.dirtyMs,
  );
}
export function summarize(scroll) {
  assert.equal(scroll.steps.length, 12);
  for (const [i, step] of scroll.steps.entries()) {
    const sign = i % 2 ? -1 : 1;
    assert.equal(step.from, i ? scroll.steps[i - 1].to : 0);
    assert(
      (step.to - step.from) * sign > 0 && (step.last - step.first) * sign > 0,
    );
    assert(step.ms > 0);
  }
  assert.equal(scroll.steps.at(-1).to, 0);
  const frames = [...scroll.frames].sort((a, b) => a - b);
  assert(
    frames.length >= 12 && frames.every((ms) => Number.isFinite(ms) && ms > 0),
  );
  return {
    count: frames.length,
    p95Ms: frames[Math.ceil(frames.length * 0.95) - 1],
    maxMs: frames.at(-1),
    over50ms: frames.filter((ms) => ms > 50).length,
  };
}

// Same stable target as office-tab-focus.yml, using the existing deadline and
// supervisor. Record actual rustc version, cargo and installed target in stdout.
export const toolchain = "stable";
export async function prepareRust(run) {
  const target = "wasm32-unknown-unknown";
  await run("rust-setup", "rustup", [
    "toolchain",
    "install",
    toolchain,
    "--profile",
    "minimal",
    "--target",
    target,
    "--no-self-update",
  ]);
  const installed = await run("rust-targets", "rustup", [
    "target",
    "list",
    "--installed",
    "--toolchain",
    toolchain,
  ]);
  assert(
    installed.split(/\r?\n/).includes(target),
    "Missing spelling WASM target",
  );
  const compiler = await run("rust-version", "rustc", ["-vV"]);
  assert.match(compiler, /^release: \d+\.\d+\.\d+$/m, "Stable rustc required");
  assert.match(
    compiler,
    /^host: x86_64-unknown-linux-gnu$/m,
    "Unexpected rustc host",
  );
  const cargo = await run("cargo-version", "cargo", ["--version"]);
  assert.match(cargo, /^cargo \d+\.\d+\.\d+ /, "Stable cargo required");
}
