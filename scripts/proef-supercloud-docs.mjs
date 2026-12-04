// Opaque frame with the Blueprint storage/worker shims and a synthetic, versioned Docs host.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { preview } from "vite";
import { unzipSync, strFromU8 } from "fflate";
import { chromium } from "playwright";

const dist = process.argv[2] ?? "dist-hosted";
const base = "/werkplek/app/office/";
const server = await preview({
  configFile: false,
  base,
  build: { outDir: dist },
  preview: {
    host: "127.0.0.1",
    port: 0,
    headers: { "Access-Control-Allow-Origin": "*" },
  },
});
const origin = "http://127.0.0.1:" + server.httpServer.address().port;
let activeFrame;
const browser = await chromium.launch(
  process.env.OOS_CHROMIUM ? { executablePath: process.env.OOS_CHROMIUM } : {},
);
try {
  const page = await browser.newPage({ locale: "en-US" });
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text());
  });
  page.on("requestfailed", (r) =>
    console.error(
      "Request failed",
      r.url().slice(0, 200),
      r.failure()?.errorText,
    ),
  );
  page.on("pageerror", (e) => {
    errors.push(String(e));
    console.error(e.message);
  });
  const template = [...(await readFile("public/templates/nieuw.docx"))];
  const files = new Map(
    ["first", "second"].map((id) => [
      id,
      {
        id,
        name: "Budget.docx",
        bytes: template,
        version: 1,
        readOnly: id === "second",
      },
    ]),
  );
  for (const ext of ["xlsx", "pptx", "md"]) {
    const bytes =
      ext === "md"
        ? [...Buffer.from("# Budget")]
        : [...(await readFile("public/templates/nieuw." + ext))];
    files.set(ext, { id: ext, name: "Budget." + ext, bytes, version: 1 });
  }
  const saves = [];
  await page.exposeFunction("docsOpen", (id) => files.get(id));
  await page.exposeFunction("docsList", () =>
    [...files.values()].map(({ id, name }) => ({
      id,
      name,
      modified: "2026-01-01",
    })),
  );
  await page.exposeFunction("docsSave", (bytes, options) => {
    const file = options.id
      ? files.get(options.id)
      : { name: options.name, version: 0, id: "copy" };
    assert.ok(!file.readOnly);
    if (options.id && options.expectedVersion !== file.version)
      throw Error("version conflict");
    const result = { id: file.id, name: file.name, version: file.version + 1 };
    files.set(file.id, { ...result, bytes });
    saves.push({ options, result });
    return result;
  });
  await page.addInitScript(() => {
    if (window.parent === window) return;
    for (const key of ["localStorage", "sessionStorage"]) {
      const data = new Map();
      Object.defineProperty(window, key, {
        value: {
          getItem: (k) => data.get(k) ?? null,
          setItem: (k, v) => data.set(k, String(v)),
          removeItem: (k) => data.delete(k),
          clear: () => data.clear(),
          key: (i) => [...data.keys()][i] ?? null,
          get length() {
            return data.size;
          },
        },
      });
    }
    const NativeWorker = window.Worker;
    window.Worker = class extends NativeWorker {
      constructor(url, options) {
        const path = new URL(url, location.href);
        if (path.protocol === "data:" || path.protocol === "blob:") {
          super(path, options);
          return;
        }
        const source = "import " + JSON.stringify(path.href);
        super(
          "data:text/javascript;charset=utf-8," + encodeURIComponent(source),
          { ...options, type: "module" },
        );
      }
    };
    window.openaecHost = {
      initialFileId: "first",
      list: window.docsList,
      open: async (id) => {
        const f = await window.docsOpen(id);
        return { ...f, bytes: Uint8Array.from(f.bytes) };
      },
      save: (bytes, options) => window.docsSave(Array.from(bytes), options),
    };
  });
  await page.route(origin + "/test-host", (route) =>
    route.fulfill({
      contentType: "text/html",
      body:
        '<iframe width="1200" height="750" sandbox="allow-scripts allow-modals" src="' +
        base +
        '"></iframe>',
    }),
  );
  await page.goto(origin + "/test-host");
  const frame = page.frames().find((f) => f.parentFrame());
  activeFrame = frame;
  const run = (tool, args) =>
    frame.evaluate(
      ([name, args]) => window.__OPDS_APP__.run(name, args),
      [tool, args],
    );
  async function waitFor(check) {
    const until = Date.now() + 90000;
    let last;
    while (Date.now() < until) {
      try {
        if (await check()) return;
      } catch (e) {
        last = e;
      }
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    throw last ?? Error("Timed out waiting for the Docs host or editor");
  }
  await waitFor(async () => (await run("office_stand")).alineas > 0);
  assert.equal(await frame.evaluate(() => self.origin), "null");
  const manifest = JSON.parse(await readFile(dist + "/mcp-tools.json", "utf8"));
  assert.deepEqual(
    await frame.evaluate(() => window.__OPDS_APP__.tools()),
    manifest.map((t) => t.name),
  );
  await run("office_tekst_invoegen", { tekst: "Cloud proof" });
  assert.match(JSON.stringify(await run("office_tekst_lezen")), /Cloud proof/);
  const shortcut = async (key) => {
    await frame.locator("body").click({ position: { x: 2, y: 2 } });
    await page.keyboard.press(key);
  };
  await shortcut("Control+s");
  await waitFor(() => files.get("first").version === 2);
  await frame.getByText("Docs · Budget.docx · v2", { exact: true }).waitFor();
  assert.deepEqual(saves[0].options, { id: "first", expectedVersion: 1 });
  const xml = strFromU8(
    unzipSync(Uint8Array.from(files.get("first").bytes))["word/document.xml"],
  );
  assert.match(xml, /Cloud proof/);
  await shortcut("Control+o");
  await frame
    .getByRole("dialog", { name: "Docs" })
    .getByRole("button", { name: "Budget.docx" })
    .nth(1)
    .click();
  await waitFor(async () => {
    const s = await run("office_stand");
    return s.alleenLezen && s.alineas > 0;
  });
  await assert.rejects(
    run("office_tekst_invoegen", { tekst: "refused" }),
    /alleen_lezen/,
  );
  assert.doesNotMatch(
    JSON.stringify(await run("office_tekst_lezen")),
    /Cloud proof/,
  );
  await shortcut("Control+s");
  const dialog = frame
    .locator(".opslaanals-dialoog, [role=dialog], dialog[open]")
    .filter({ has: frame.locator("input") })
    .last();
  await dialog
    .locator("input[type=text],input:not([type])")
    .first()
    .fill("Copy");
  await dialog.locator(".office-dialoogdoorgaan").click();
  await waitFor(() => files.has("copy"));
  assert.deepEqual(saves[1].options, { name: "Copy.docx" });
  assert.equal(files.get("second").version, 1);
  for (const [ext, tool, args] of [
    ["xlsx", "office_cellen_zetten", { cel: "B2", waarden: [["Cloud cells"]] }],
    ["pptx", "office_dia_toevoegen", { teksten: ["Cloud slide"] }],
    ["md", "office_tekst_invoegen", { tekst: "Cloud markdown" }],
  ]) {
    const name = "Budget." + ext;
    await shortcut("Control+o");
    await frame
      .getByRole("dialog", { name: "Docs" })
      .getByRole("button", { name, exact: true })
      .click();
    await waitFor(async () => {
      const s = await run("office_stand");
      return s.document === name && s.gereed !== false;
    });
    await run(tool, args);
    await shortcut("Control+s");
    await waitFor(() => files.get(ext).version === 2);
    const bytes = Uint8Array.from(files.get(ext).bytes);
    if (ext === "md")
      assert.match(new TextDecoder().decode(bytes), /Cloud markdown/);
    else {
      const parts = Object.entries(unzipSync(bytes))
        .filter(([n]) => n.endsWith(".xml"))
        .map(([, v]) => strFromU8(v))
        .join("");
      assert.match(parts, ext === "xlsx" ? /Cloud cells/ : /Cloud slide/);
    }
    console.log("PASS Docs open, edit and versioned save", ext);
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS opaque Docs iframe, assistant edits, persisted OOXML, duplicate names, read-only and Save As",
  );
} catch (error) {
  console.error(
    await activeFrame
      ?.locator("body")
      .innerText({ timeout: 3000 })
      .catch(() => ""),
  );
  throw error;
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
