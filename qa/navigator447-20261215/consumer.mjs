// Import-only; never launches a browser/server and never builds an application.
import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { join, resolve, relative, isAbsolute } from "node:path";
import { verifyBuildReceipt } from "../../scripts/writer-proefbuild.mjs";
import { readDocx } from "./oracle.mjs";

const fixtureSpec = JSON.parse(
  readFileSync(new URL("ui-fixture.json", import.meta.url)),
);
const sourceSpec = JSON.parse(
  readFileSync(new URL("preparation.json", import.meta.url)),
);
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const HARD_STOP = Date.parse("2026-12-15T14:00:00Z");
export function validateRequest(
  { url, fixture, output, budget, allocation },
  now = Date.now(),
) {
  assert.equal(allocation?.runNavigator447, true, "Navigator447 is disabled");
  const target = new URL(url);
  assert.equal(target.protocol, "http:");
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(target.hostname));
  assert.ok(
    ["/", "/office/"].includes(target.pathname) &&
      !target.search &&
      !target.hash,
  );
  assert.equal(fixture?.sha256, fixtureSpec.sha256);
  assert.match(
    fixtureSpec.marker,
    /^[A-Z]$/,
    "One real key keeps the Undo preflight unambiguous",
  );
  assert.ok(typeof fixture.path === "string" && typeof output === "string");
  assert.notEqual(resolve(fixture.path), resolve(output));
  assert.ok(
    Number.isFinite(budget?.workUntil) && budget.workUntil > now,
    "Parent work clock expired",
  );
  assert.ok(
    Number.isFinite(budget.cleanupUntil) &&
      budget.cleanupUntil >= budget.workUntil,
    "Missing parent cleanup clock",
  );
  assert.ok(
    budget.cleanupUntil <= HARD_STOP,
    "Parent clock exceeds 15 December 15:00 CET stop",
  );
  assert.match(allocation.build?.source ?? "", /^[a-f0-9]{40}$/);
  assert.match(allocation.build?.tree ?? "", /^[a-f0-9]{40}$/);
  for (const key of ["cwd", "outDir", "receiptPath"])
    assert.ok(typeof allocation.build[key] === "string");
  const inside = (a, b) => {
    const rel = relative(a, b);
    return !rel || (!rel.startsWith("..") && !isAbsolute(rel));
  };
  const builtOutput = resolve(allocation.build.cwd, allocation.build.outDir);
  assert.ok(
    !inside(builtOutput, resolve(output)) &&
      !inside(resolve(output), builtOutput),
    "Proof output must not overlap built output",
  );
  return target;
}

/** Caller owns browser, frontend server, source/build receipt and absolute clock. */
export async function runNavigator447(options = {}) {
  if (options.allocation?.runNavigator447 !== true)
    return { status: "DISABLED", browserStarted: false };
  const target = validateRequest(options);
  const { browser, fixture, output, budget, allocation } = options;
  await mkdir(output); // New leaf only: never replace an older proof directory.
  const report = {
    issue: 447,
    status: "NOTRUN",
    route: target.pathname,
    viewport: fixtureSpec.viewport,
    phases: [],
    networkAttempts: [],
    webSocketAttempts: [],
    errors: [],
    contexts: [],
    limits: [
      "Browser-only functional case; no native or whole-app performance acceptance",
      "Arbitrary Wheel/viewport-point acceptance NOTQUALIFIED",
      "Screenshots retained; automatic canvas-glyph pixel/OCR acceptance NOTQUALIFIED",
    ],
  };
  const retain = () =>
    writeFile(
      join(output, "report.json"),
      JSON.stringify(report, null, 2) + "\n",
    );
  const timeout = () => {
    const ms = Math.floor(budget.workUntil - Date.now());
    assert.ok(ms > 0, "Parent work clock expired");
    return ms;
  };
  async function bounded(promise, deadline = budget.workUntil) {
    let timer;
    try {
      return await Promise.race([
        promise,
        new Promise((_, reject) => {
          timer = setTimeout(
            () => reject(new Error("Parent clock expired")),
            Math.max(0, deadline - Date.now()),
          );
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }
  await retain(); // Retain an initial result before source checks or browser calls.
  const contexts = [];
  let verifiedFiles;
  let cleanupStarted = false;
  let page;
  async function passive() {
    return bounded(
      page.evaluate(() => {
        const a = document.activeElement,
          nav = document.querySelector(".tw-navigator");
        return {
          time: Date.now(),
          inputFocused:
            !!a?.classList.contains("paged-editor__yrs-input") &&
            !!a.closest(".office-tekst"),
          current: Array.from(
            nav?.querySelectorAll(".nav-rij.is-huidig > .nav-label") ?? [],
          ).map((n) => n.textContent),
          chosen: Array.from(
            nav?.querySelectorAll(".nav-rij.is-gekozen > .nav-label") ?? [],
          ).map((n) => n.textContent),
          labels: Array.from(nav?.querySelectorAll(".nav-label") ?? []).map(
            (n) => n.textContent,
          ),
          activeTabs: Array.from(
            document.querySelectorAll('.office-tab[aria-selected="true"]'),
          ).map((n) => ({
            text: n.textContent,
            dirty: n.classList.contains("is-gewijzigd"),
          })),
          modal: Array.from(document.querySelectorAll('[role="dialog"]')).some(
            (n) => n.getClientRects().length && !n.closest("[hidden], [inert]"),
          ),
        };
      }),
    );
  }
  async function milestone(name) {
    report.phases.push({ name, ...(await passive()) });
    await retain();
  }
  async function waitCurrent(text, labels) {
    await page.waitForFunction(
      ({ text, labels }) => {
        const nav = document.querySelector(".tw-navigator");
        const current = Array.from(
          nav?.querySelectorAll(".nav-rij.is-huidig > .nav-label") ?? [],
        ).map((n) => n.textContent);
        const actual = Array.from(
          nav?.querySelectorAll(".nav-label") ?? [],
        ).map((n) => n.textContent);
        return (
          current.length === 1 &&
          current[0] === text &&
          JSON.stringify(actual) === JSON.stringify(labels)
        );
      },
      { text, labels },
      { timeout: timeout() },
    );
  }
  async function bodyKey(key) {
    const state = await passive();
    assert.ok(
      state.inputFocused && !state.modal,
      "Real document input must have focus",
    );
    report.phases.push({ name: "before-key", key, ...state });
    await retain();
    timeout();
    await bounded(page.keyboard.press(key));
    await milestone("after-key:" + key);
  }
  async function open(bytes, name, labels) {
    timeout();
    const receipt = {
      attempted: true,
      pending: true,
      created: false,
      closed: false,
    };
    report.contexts.push(receipt);
    await retain();
    const creation = Promise.resolve()
      .then(() => {
        timeout();
        return browser.newContext({
          viewport: fixtureSpec.viewport,
          acceptDownloads: true,
        });
      })
      .then(
        async (context) => {
          receipt.pending = false;
          receipt.created = true;
          contexts.push({ context, receipt });
          if (cleanupStarted) {
            try {
              await bounded(context.close(), budget.cleanupUntil);
              receipt.closed = true;
            } catch (error) {
              receipt.error = { message: String(error), stack: error.stack };
            }
            await retain();
          }
          return context;
        },
        (error) => {
          receipt.pending = false;
          receipt.error = { message: String(error), stack: error.stack };
          throw error;
        },
      );
    const context = await bounded(creation);
    await bounded(
      context.route("**/*", (route) => {
        const address = route.request().url();
        report.networkAttempts.push({
          url: address,
          allowed: new URL(address).origin === target.origin,
        });
        return new URL(address).origin === target.origin
          ? route.continue()
          : route.abort();
      }),
    );
    await bounded(
      context.routeWebSocket("**/*", (socket) => {
        report.webSocketAttempts.push(socket.url());
        socket.close();
      }),
    );
    await bounded(
      context.addInitScript(() =>
        localStorage.setItem(
          "openaec-office-instellingen",
          JSON.stringify({
            taal: "en",
            thema: "light",
            updates: { automatisch: false },
          }),
        ),
      ),
    );
    page = await bounded(context.newPage());
    page.on("pageerror", (error) =>
      report.errors.push({ message: error.message, stack: error.stack }),
    );
    const navigation = await page.goto(target.href, { timeout: timeout() });
    assert.ok(
      navigation?.ok() && navigation.url() === target.href,
      "Exact allocated page must load",
    );
    assert.equal(
      sha(await bounded(navigation.body())),
      verifiedFiles["index.html"],
      "Served entry differs from frozen build",
    );
    await page.locator(".office > input[type=file]").setInputFiles(
      {
        name,
        mimeType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        buffer: bytes,
      },
      { timeout: timeout() },
    );
    await page
      .locator(".office-tekst .canvas-page canvas")
      .first()
      .waitFor({ state: "visible", timeout: timeout() });
    await page
      .getByRole("tab", { name: "View", exact: true })
      .click({ timeout: timeout() });
    await page
      .getByRole("button", { name: "Navigator", exact: true })
      .click({ timeout: timeout() });
    await page.waitForFunction(
      (labels) =>
        JSON.stringify(
          Array.from(document.querySelectorAll(".tw-navigator .nav-label")).map(
            (n) => n.textContent,
          ),
        ) === JSON.stringify(labels),
      labels,
      { timeout: timeout() },
    );
    await milestone("opened:" + name);
  }
  async function choose(label, labels) {
    const button = page
      .locator(".tw-navigator")
      .getByRole("button", { name: label, exact: true });
    assert.equal(
      await bounded(button.count()),
      1,
      "Heading label must be unique",
    );
    await button.click({ timeout: timeout() });
    assert.equal(
      await bounded(button.evaluate((n) => document.activeElement === n)),
      true,
      "Actual Navigator button focus required",
    );
    await milestone("chosen:" + label);
    timeout();
    await bounded(page.keyboard.press("Enter"));
    await page.waitForFunction(
      () =>
        !!document.activeElement?.classList.contains(
          "paged-editor__yrs-input",
        ) && !!document.activeElement.closest(".office-tekst"),
      null,
      { timeout: timeout() },
    );
    await waitCurrent(label, labels);
    await milestone("entered-body:" + label);
  }
  async function save(name, expected) {
    let download;
    let downloadCount = 0;
    const listener = (value) => {
      downloadCount++;
      download ??= value;
    };
    page.on("download", listener);
    try {
      await bodyKey("ControlOrMeta+s");
      const dialog = page.getByRole("dialog", { name: "Save as", exact: true });
      let submitted = false;
      while (!download) {
        timeout();
        if (!submitted && (await bounded(dialog.isVisible()))) {
          await dialog
            .getByLabel(/^File name/)
            .fill(name.replace(/\.docx$/, ""), { timeout: timeout() });
          await dialog
            .getByRole("button", { name: "Save", exact: true })
            .click({ timeout: timeout() });
          submitted = true;
        }
        await bounded(new Promise((resolve) => setTimeout(resolve, 50)));
      }
      await bounded(download.saveAs(join(output, name)));
      assert.equal(await bounded(download.failure()), null);
      assert.equal(downloadCount, 1, "Unexpected extra download");
      const bytes = await readFile(join(output, name));
      const actual = readDocx(bytes);
      assert.deepEqual(
        actual,
        expected,
        "Independent saved text/heading oracle",
      );
      report.phases.push({
        name: "saved:" + name,
        sha256: sha(bytes),
        exact: true,
      });
      await retain();
      return bytes;
    } finally {
      page.off("download", listener);
    }
  }
  try {
    const build = await verifyBuildReceipt({
      ...allocation.build,
      route: target.pathname,
    });
    assert.equal(build.source, allocation.build.source);
    assert.equal(build.tree, allocation.build.tree);
    for (const source of sourceSpec.sourceFiles) {
      const bytes = execFileSync(
        "git",
        [
          "-c",
          `safe.directory=${allocation.build.cwd}`,
          "show",
          `${build.source}:${source.path}`,
        ],
        { cwd: allocation.build.cwd },
      );
      assert.equal(sha(bytes), source.sha256, source.path);
    }
    const rawReceipt = await readFile(
      resolve(allocation.build.cwd, allocation.build.receiptPath),
    );
    assert.deepEqual(
      JSON.parse(rawReceipt),
      build,
      "Receipt changed after verification",
    );
    await writeFile(join(output, "build-receipt.json"), rawReceipt, {
      flag: "wx",
    });
    verifiedFiles = build.files;
    report.build = {
      source: build.source,
      tree: build.tree,
      route: build.route,
      receiptSha256: sha(rawReceipt),
    };
    report.fixtureSha256 = fixtureSpec.sha256;
    const bytes = await readFile(fixture.path);
    assert.equal(sha(bytes), fixtureSpec.sha256);
    const initial = {
      paragraphs: fixtureSpec.paragraphs,
      headings: fixtureSpec.headingIndices.map((index, i) => ({
        index,
        text: fixtureSpec.headings[i],
        level: 0,
      })),
    };
    assert.deepEqual(readDocx(bytes), initial);
    await writeFile(join(output, "source.docx"), bytes, { flag: "wx" });
    await retain();
    await open(bytes, fixtureSpec.name, fixtureSpec.headings);
    await choose(fixtureSpec.headings[1], fixtureSpec.headings);
    const baseline = await passive();
    assert.equal(
      baseline.activeTabs.length,
      1,
      "One active document tab required",
    );
    assert.equal(
      baseline.activeTabs[0].dirty,
      false,
      "Do not replace an already-dirty baseline",
    );
    await milestone("clean-before-edit");
    await bounded(page.screenshot({ path: join(output, "before-edit.png") }));
    const edited = structuredClone(initial);
    edited.paragraphs[fixtureSpec.headingIndices[1]] =
      fixtureSpec.marker + edited.paragraphs[fixtureSpec.headingIndices[1]];
    edited.headings[1].text = edited.paragraphs[fixtureSpec.headingIndices[1]];
    const labels = edited.headings.map((h) => h.text);
    await bodyKey(fixtureSpec.marker);
    await waitCurrent(labels[1], labels);
    await milestone("heading-edited");
    await bodyKey("ControlOrMeta+z");
    await waitCurrent(fixtureSpec.headings[1], fixtureSpec.headings);
    await milestone("undo");
    await bodyKey("ControlOrMeta+y");
    await waitCurrent(labels[1], labels);
    await milestone("redo");
    const apple = await bounded(
      page.evaluate(() => /Mac|iPod|iPhone|iPad/.test(navigator.platform)),
    );
    await bodyKey(apple ? "Meta+ArrowUp" : "Control+Home");
    await waitCurrent(labels[0], labels);
    await milestone("document-start");
    await bodyKey(apple ? "Meta+ArrowDown" : "Control+End");
    await waitCurrent(labels[2], labels);
    await milestone("document-end");
    await bounded(page.screenshot({ path: join(output, "edited.png") }));
    const saved = await save("saved.docx", edited);
    await bounded(contexts[0].context.close());
    contexts[0].receipt.closed = true;
    await retain();
    await open(saved, "reopened.docx", labels);
    await choose(labels[1], labels);
    await bounded(page.screenshot({ path: join(output, "reopened.png") }));
    await save("reopened-saved.docx", edited);
    assert.equal(
      sha(await readFile(fixture.path)),
      fixtureSpec.sha256,
      "Original fixture unchanged",
    );
    assert.deepEqual(report.errors, []);
    assert.ok(report.networkAttempts.every((n) => n.allowed));
    assert.deepEqual(report.webSocketAttempts, []);
    report.status = "PASS_BOUNDED_BROWSER_CASE";
  } catch (error) {
    report.status = "FAIL_OR_DRIVER_BLOCKED";
    report.failure = { message: String(error), stack: error.stack };
  } finally {
    cleanupStarted = true;
    for (const { context, receipt } of contexts)
      if (!receipt.closed) {
        try {
          await bounded(context.close(), budget.cleanupUntil);
          receipt.closed = true;
        } catch (error) {
          receipt.error = { message: String(error), stack: error.stack };
        }
      }
    report.cleanup = report.contexts.every(
      (c) => !c.pending && (!c.created || c.closed),
    );
    if (!report.cleanup) report.status = "FAIL_CLEANUP";
    await retain();
  }
  return report;
}
