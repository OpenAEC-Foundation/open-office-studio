// Open an attachment through the host's session, edit it and independently reopen the confirmed private copy.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import http from "node:http";
import { chromium } from "playwright";
import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";
import { preview } from "vite";
import { nepTransport, voerProefUit } from "./yapp-opslagproef.mjs";

const site = process.env.YAPP_SITE_URL;
const source = await readFile(site ? "public/templates/nieuw.docx" : (process.argv[3] ?? "public/templates/nieuw.docx"));
const client = site ? JSON.parse(await readFile(process.env.YAPP_SITE_CLIENT, "utf8")) : { id: "bron", readonly: "lezen" };
if (site) assert.match(site, /^http:\/\/127\.0\.0\.1:\d+$/);
const reference = nepTransport(source);
const prefix = "/api/method/y_next.api.office.";
async function transport(path, init) {
  assert.ok(path.startsWith(prefix) || (site && /^\/api\/method\/(frappe\.client\.get_list|y_next\.api\.agenda\.agenda_collegas)\?/.test(path)));
  if (!site) return reference(path, init);
  const request = new Request(site + path, init);
  const body = request.body ? Buffer.from(await request.arrayBuffer()) : undefined;
  return new Promise((resolve, reject) => {
    const req = http.request(site + path, { method: request.method, headers: {
      ...Object.fromEntries(request.headers), host: "office.test", authorization: client.auth,
      ...(body && { "content-length": body.length }),
    } }, res => {
      const chunks = [];
      res.on("data", chunk => chunks.push(chunk));
      res.on("error", reject);
      res.on("end", () => resolve(new Response(Buffer.concat(chunks), { status: res.statusCode })));
    });
    req.on("error", reject);
    req.setTimeout(30000, () => req.destroy(new Error("Fixture site timeout")));
    req.end(body);
  });
}
const server = await preview({ configFile: false, build: { outDir: process.argv[2] }, preview: { host: "127.0.0.1", port: 0 } });
const origin = "http://127.0.0.1:" + server.httpServer.address().port;
const browser = await chromium.launch();
const marker = "Edited in Office and reopened from the private attachment";
let copyId;
async function open(id) {
  const page = await browser.newPage();
  await page.addInitScript(id => { window.openaecHost = { yapp: {
    initialFileId: id, list: async () => [], transport: (path, init) => fetch(path, init),
  } }; }, id);
  await page.route(origin + prefix + "**", async route => {
    const r = route.request();
    const path = r.url().slice(origin.length);
    const init = { method: r.method(), headers: {} };
    if (r.method() === "POST") {
      const form = await new Request(r.url(), { method: "POST", headers: r.headers(), body: r.postDataBuffer() }).formData();
      init.body = form;
    }
    const result = await transport(path, init);
    const bytes = Buffer.from(await result.arrayBuffer());
    if (!result.ok) console.error("Y-app", r.method(), path.split("?")[0], result.status);
    if (path === prefix + "save_file" && result.ok) copyId = JSON.parse(bytes).message.name;
    await route.fulfill({ status: result.status, body: bytes });
  });
  await page.goto(origin);
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    const ready = await page.evaluate(async () => {
      try { return (await window.__OPDS_APP__?.run("office_stand", {}))?.alineas > 0; }
      catch { return false; }
    });
    if (ready) return page;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error("Writer did not open the attachment: " + (await page.getByRole("alert").allTextContents()).join(" ").slice(0, 300));
}
try {
  const a = await open(client.id);
  await a.evaluate(tekst => window.__OPDS_APP__.run("office_tekst_invoegen", { tekst }), marker);
  const saved = a.waitForResponse(r => r.url() === origin + prefix + "save_file" && r.ok());
  await a.keyboard.press("Control+s");
  await saved;
  assert.ok(copyId && copyId !== client.id);
  await a.close();
  const b = await open(copyId);
  assert.equal(await b.evaluate(async zoek => (await window.__OPDS_APP__.run("office_zoeken", { zoek })).matches.length, marker), 1);
  await b.close();
  const content = async id => new Uint8Array(await (await transport(prefix + "file_content?file_name=" + encodeURIComponent(id), { method: "GET" })).arrayBuffer());
  const copy = await content(copyId);
  assert.ok(strFromU8(unzipSync(copy)["word/document.xml"]).includes(marker));
  assert.deepEqual(Buffer.from(await content(client.id)),source);
  // Use a distinct valid OOXML edit for the second save and its idempotent retry.
  const second = unzipSync(copy);
  second["word/document.xml"] = strToU8(strFromU8(second["word/document.xml"]).replace(marker, "Independent save and retry"));
  const report = await voerProefUit({ transport, bestand: client.id, gewijzigd: zipSync(second), alleenLezen: client.readonly });
  console.log(JSON.stringify({ environment: site ? "ephemeral-frappe-erpnext" : "local-contract", ...report }));
  assert.ok(report.geslaagd);
  if (site) {
    const calendar = await browser.newPage({ locale: "en-GB" });
    await calendar.addInitScript(() => { window.openaecHost = { yapp: {
      transport: (path, init) => fetch(path, init), ownEmail: "office-test@example.invalid", siteTimeZone: "UTC",
    } }; });
    await calendar.route(origin + "/api/method/**", async route => {
      const result = await transport(route.request().url().slice(origin.length), { method: "GET" });
      await route.fulfill({ status: result.status, body: Buffer.from(await result.arrayBuffer()) });
    });
    await calendar.goto(origin);
    await calendar.getByRole("button", { name: /^Email\b/ }).first().click();
    await calendar.getByRole("button", { name: /^Calendar\b/ }).first().click();
    for (const title of ["Office fixture appointment", "Office fixture task"]) {
      await calendar.getByRole("searchbox").fill(title);
      await calendar.locator(".agenda-zoek").getByRole("button", { name: new RegExp(title) }).waitFor();
    }
    await calendar.close();
    console.log("PASS genuine ERPNext Event and Task in the production Calendar");
  }
} finally {
  await browser.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
