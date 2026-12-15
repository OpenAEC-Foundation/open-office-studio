// Import-only; never launches a browser/server and never builds an application.
import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { join, resolve, relative, isAbsolute } from "node:path";
import { readDocx } from "./oracle.mjs";

const fixtureSpec = JSON.parse(
  readFileSync(new URL("ui-fixture.json", import.meta.url)),
);
const sourceSpec = JSON.parse(
  readFileSync(new URL("preparation.json", import.meta.url)),
);
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const HARD_STOP = Date.parse("2026-12-15T14:00:00Z");
export async function withinParentDeadline(operation, deadline) {
  const ms = Math.floor(deadline - Date.now());
  assert.ok(Number.isFinite(ms) && ms > 0, "Parent clock expired");
  let timer;
  try {
    const work =
      typeof operation === "function"
        ? Promise.resolve().then(() => {
            assert.ok(Date.now() < deadline, "Parent clock expired");
            return operation();
          })
        : operation;
    return await Promise.race([
      work,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("Parent clock expired")), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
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

/** Read-only public-DOM observer. SDK0.5.1 portals its textarea to document.body.
 * Ownership is deliberately limited to this one-document/one-Writer context;
 * neither a class alone nor an input nested under a guessed wrapper qualifies.
 * This function is serialized by Playwright and must not capture module state.
 */
export function observeNavigator447({ documentName, waitForFocus = false } = {}) {
  const visible = (n) => !!n?.isConnected && n.ownerDocument === document &&
    n.getClientRects().length > 0 && !n.closest("[hidden], [inert]") &&
    getComputedStyle(n).display !== "none" && getComputedStyle(n).visibility === "visible";
  const a = document.activeElement;
  const navs = Array.from(document.querySelectorAll(".tw-navigator")).filter(visible);
  const writers = Array.from(document.querySelectorAll(".office-tekst")).filter(visible);
  const tabs = Array.from(document.querySelectorAll('.office-tab[aria-selected="true"]'));
  const tabNames = tabs.length === 1 ? Array.from(tabs[0].querySelectorAll(":scope > .office-tabnaam")) : [];
  const tabName = tabNames.length === 1 ? tabNames[0] : null;
  const inputs = Array.from(document.querySelectorAll('.paged-editor__yrs-input'));
  const input = inputs.length === 1 ? inputs[0] : null;
  const nav = navs.length === 1 ? navs[0] : null;
  const canvases = writers.length === 1 ? Array.from(writers[0].querySelectorAll(".canvas-page canvas")).filter(visible) : [];
  const modal = Array.from(document.querySelectorAll('[role="dialog"]')).some(visible);
  const focus = {
    contract: "SINGLE_WRITER_BODY_PORTAL_FILENAME_V2",
    inputCount: inputs.length, writerCount: writers.length, navigatorCount: navs.length,
    canvasCount: canvases.length, activeTabCount: tabs.length,
    expectedDocument: documentName,
    activeDocument: tabName?.textContent ?? null,
    activeTabRawText: tabs.length === 1 ? tabs[0].textContent : null,
    filenameCount: tabNames.length,
    filenameVisible: visible(tabName),
    filenameSpan: tabName?.tagName === "SPAN",
    actualActiveInput: a === input && input !== null,
    bodyPortal: !!input && input.parentElement === document.body,
    textarea: input?.tagName === "TEXTAREA",
    testId: input?.getAttribute("data-testid") ?? null,
    story: input?.getAttribute("data-yrs-story") ?? null,
    ariaLabel: input?.getAttribute("aria-label") ?? null,
    writable: !!input && !input.readOnly && !input.disabled,
    visible: visible(input),
  };
  const inputFocused = focus.actualActiveInput && focus.bodyPortal && focus.textarea &&
    focus.testId === "yrs-input" && focus.story === "body" && focus.ariaLabel === "Document input" &&
    focus.writable && focus.visible && focus.writerCount === 1 && focus.navigatorCount === 1 &&
    focus.canvasCount > 0 && focus.activeTabCount === 1 && visible(tabs[0]) &&
    focus.filenameCount === 1 && focus.filenameVisible && focus.filenameSpan &&
    typeof documentName === "string" && documentName.length > 0 && focus.activeDocument === documentName && !modal;
  const state = {
    time: Date.now(), inputFocused, focus,
    current: Array.from(nav?.querySelectorAll(".nav-rij.is-huidig > .nav-label") ?? []).map(n => n.textContent),
    chosen: Array.from(nav?.querySelectorAll(".nav-rij.is-gekozen > .nav-label") ?? []).map(n => n.textContent),
    labels: Array.from(nav?.querySelectorAll(".nav-label") ?? []).map(n => n.textContent),
    activeTabs: tabs.map(n => ({ text: n.textContent, dirty: n.classList.contains("is-gewijzigd") })), modal,
  };
  return waitForFocus ? inputFocused : state;
}

/** Caller owns browser, frontend server, source/build receipt and absolute clock. */
export async function runNavigator447(options = {}) {
  if (options.allocation?.runNavigator447 !== true)
    return { status: "DISABLED", browserStarted: false };
  const target = validateRequest(options);
  const { browser, fixture, output, budget, allocation } = options;
  const bounded = (operation, deadline = budget.workUntil) =>
    withinParentDeadline(operation, deadline);
  await bounded(() => mkdir(output)); // New leaf only; no replacement.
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
  const retain = (deadline = budget.workUntil) =>
    bounded(
      () =>
        writeFile(
          join(output, "report.json"),
          JSON.stringify(report, null, 2) + "\n",
        ),
      deadline,
    );
  const timeout = () => {
    const ms = Math.floor(budget.workUntil - Date.now());
    assert.ok(ms > 0, "Parent work clock expired");
    return ms;
  };
  const contexts = [];
  let verifiedFiles;
  let cleanupStarted = false;
  let page;
  let documentName;
  async function passive() {
    return bounded(page.evaluate(observeNavigator447, { documentName }));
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
    documentName = name;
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
      observeNavigator447,
      { documentName, waitForFocus: true },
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
    await retain(); // First result precedes dependency loading and browser calls.
    const helperPin = sourceSpec.sourceFiles.find(
      (f) => f.path === "scripts/writer-proefbuild.mjs",
    );
    assert.ok(helperPin, "Canonical validator pin missing");
    const helperSourcePath = resolve(allocation.build.cwd, helperPin.path);
    const helperBytes = await bounded(() => readFile(helperSourcePath));
    const canonicalHelper = Buffer.from(
      helperBytes.toString("utf8").replaceAll("\r\n", "\n"),
    );
    assert.equal(
      sha(canonicalHelper),
      helperPin.sha256,
      "Actually loaded validator bytes differ",
    );
    const workerBytes = await bounded(() =>
      readFile(new URL("qualification-worker.mjs", import.meta.url)),
    );
    assert.equal(
      sha(workerBytes),
      sourceSpec.qualificationWorkerSha256,
      "Qualification worker bytes differ",
    );
    const helperPath = resolve(output, "qualified-validator.mjs");
    const workerPath = resolve(output, "qualified-worker.mjs");
    await bounded(() => writeFile(helperPath, helperBytes, { flag: "wx" }));
    await bounded(() => writeFile(workerPath, workerBytes, { flag: "wx" }));
    const job = {
      kind: "NAVIGATOR447_READ_ONLY_QUALIFICATION",
      workUntil: budget.workUntil,
      build: allocation.build,
      route: target.pathname,
      sourceFiles: sourceSpec.sourceFiles,
      helperPath,
      helperSha256: sha(helperBytes),
      canonicalHelperSha256: helperPin.sha256,
      workerSha256: sourceSpec.qualificationWorkerSha256,
    };
    const jobPath = resolve(output, "qualification-job.json");
    const jobBytes = Buffer.from(JSON.stringify(job));
    await bounded(() => writeFile(jobPath, jobBytes, { flag: "wx" }));
    report.qualification = {
      helperSourcePath,
      helperSha256: job.helperSha256,
      canonicalHelperSha256: helperPin.sha256,
      workerSha256: job.workerSha256,
      workUntil: budget.workUntil,
      syncCommandMarginMs: 100,
      jobSha256: sha(jobBytes),
      attempted: true,
      closed: false,
    };
    await retain();
    const remaining = timeout();
    const qualified = await new Promise((resolveResult, reject) => {
      const child = execFile(
        process.execPath,
        [workerPath, jobPath, sha(jobBytes)],
        {
          timeout: remaining,
          killSignal: "SIGKILL",
          windowsHide: true,
          maxBuffer: 8 * 1024 * 1024,
        },
        (error, stdout, stderr) => {
          report.qualification.closed = true;
          report.qualification.exitCode = child.exitCode;
          report.qualification.signal = child.signalCode;
          report.qualification.stdout = stdout;
          report.qualification.stderr = stderr;
          if (error) {
            report.qualification.originalError = {
              message: String(error),
              stack: error.stack,
              code: error.code,
              killed: error.killed,
            };
            try {
              report.qualification.workerFailure = JSON.parse(stderr.trim());
            } catch {
              /* Raw streams remain retained. */
            }
            if (error.killed && Date.now() >= budget.workUntil) {
              const expired = new Error(
                "Parent work clock expired during read-only qualification",
                { cause: error },
              );
              expired.code = "PARENT_CLOCK_EXPIRED";
              reject(expired);
            } else if (report.qualification.workerFailure) {
              const failure = new Error(
                report.qualification.workerFailure.message,
                { cause: error },
              );
              failure.workerStack = report.qualification.workerFailure.stack;
              reject(failure);
            } else reject(error);
            return;
          }
          try {
            resolveResult(JSON.parse(stdout));
          } catch (failure) {
            reject(failure);
          }
        },
      );
      report.qualification.pid = child.pid;
    });
    timeout();
    const build = qualified.build;
    assert.equal(qualified.helperSha256, job.helperSha256);
    assert.equal(qualified.workerSha256, job.workerSha256);
    assert.equal(qualified.sourceFilesVerified, sourceSpec.sourceFiles.length);
    const rawReceipt = Buffer.from(qualified.rawReceiptBase64, "base64");
    assert.deepEqual(JSON.parse(rawReceipt), build);
    await bounded(() =>
      writeFile(join(output, "build-receipt.json"), rawReceipt, { flag: "wx" }),
    );
    verifiedFiles = build.files;
    report.build = {
      source: build.source,
      tree: build.tree,
      route: build.route,
      receiptSha256: sha(rawReceipt),
    };
    report.fixtureSha256 = fixtureSpec.sha256;
    const bytes = await bounded(() => readFile(fixture.path));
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
    await bounded(() =>
      writeFile(join(output, "source.docx"), bytes, { flag: "wx" }),
    );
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
    report.cleanup =
      (!report.qualification?.attempted || report.qualification.closed) &&
      report.contexts.every((c) => !c.pending && (!c.created || c.closed));
    if (!report.cleanup) report.status = "FAIL_CLEANUP";
    await bounded(
      () =>
        writeFile(
          join(output, "final-report.json"),
          JSON.stringify(report, null, 2) + "\n",
          { flag: "wx" },
        ),
      budget.cleanupUntil,
    );
    await retain(budget.cleanupUntil);
  }
  return report;
}
