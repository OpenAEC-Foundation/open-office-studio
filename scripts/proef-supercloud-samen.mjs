// Two independent browser contexts run the production editors. A local relay uses the public SDK provider
// to request a complete state from the first session before the second session joins.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { preview } from "vite";
import { unzipSync, strFromU8 } from "fflate";
import { CollaborationProvider as Writer } from "@betteroffice/docx/collaboration";
import { CollaborationProvider as Sheet } from "@betteroffice/xlsx/collaboration";
import { CollaborationProvider as Slides } from "@betteroffice/pptx/collaboration";

const outDir = process.argv[2] ?? "dist-hosted";
const server = await preview({
  configFile: false,
  build: { outDir },
  preview: { host: "127.0.0.1", port: 0 },
});
const url = "http://127.0.0.1:" + server.httpServer.address().port;
const browser = await chromium.launch();
const wait = async (check, ms = 60000) => {
  const end = Date.now() + ms;
  let last;
  do {
    try {
      const r = await check();
      if (r) return r;
    } catch (e) {
      last = e;
    }
    await new Promise((r) => setTimeout(r, 50));
  } while (Date.now() < end);
  throw last ?? Error("Timed out");
};
try {
  for (const [ext, Provider] of Object.entries({
    docx: Writer,
    xlsx: Sheet,
    pptx: Slides,
  })) {
    const file = Array.from(await readFile("public/templates/nieuw." + ext)),
      peers = new Map(),
      listeners = new Map();
    let stored;
    function observer(id, receiveSnapshot = () => {}) {
      const replica = {
        clientId: 0x7ffffff0,
        encodeStateVector: () => Uint8Array.of(0),
        encodeStateAsUpdate: () => Uint8Array.of(0, 0),
        applyUpdate: update => {
          if (update.length > 2 && !provider.synced) receiveSnapshot(Array.from(update));
        },
        onUpdate: () => () => {},
      };
      const transport = {
        onEvent: (fn) => {
          listeners.set(id, fn);
          return () => listeners.delete(id);
        },
        connect: () => listeners.get(id)?.({ type: "open" }),
        disconnect() {},
        send: (data) => {
          void peers
            .get(id)
            ?.evaluate((bytes) => globalThis.receive?.(bytes), Array.from(data))
            .catch(() => {});
          return true;
        },
      };
      const provider = new Provider(replica, transport, {
        user: { name: "Relay" },
      });
      provider.connect();
      return provider;
    }
    async function client(id, stand, readOnly = false) {
      const page = await browser.newPage();
      peers.set(id, page);
      await page.exposeFunction("relay", (data) => {
        listeners.get(id)?.({ type: "message", data: Uint8Array.from(data) });
        for (const [key, p] of peers)
          if (key !== id)
            void p
              .evaluate((bytes) => globalThis.receive?.(bytes), data)
              .catch(() => {});
      });
      await page.exposeFunction("saveVersion", (bytes, options) => {
        assert.deepEqual(options, { id: "room", expectedVersion: 1 });
        stored = { bytes: Uint8Array.from(bytes), author: id };
        return { id: "room", name: "Shared." + ext, version: 2 };
      });
      let mirror;
      await page.exposeFunction("connected", () => {
        mirror?.destroy();
        mirror = observer(id);
      });
      await page.addInitScript(
        ({ ext, id, stand, file, readOnly }) => {
          const events = new Set(),
            transport = {
              connect() {
                for (const fn of events) fn({ type: "open" });
                void globalThis.connected();
              },
              disconnect() {},
              send(bytes) {
                void globalThis.relay(Array.from(bytes));
                return true;
              },
              onEvent(fn) {
                events.add(fn);
                return () => events.delete(fn);
              },
            };
          globalThis.receive = (data) => {
            for (const fn of events)
              fn({ type: "message", data: Uint8Array.from(data) });
          };
          globalThis.openaecHost = {
            initialFileId: "room",
            list: async () => [],
            open: async () => ({
              id: "room",
              name: "Shared." + ext,
              version: 1,
              bytes: Uint8Array.from(file),
            }),
            save: (bytes, options) =>
              window.saveVersion(Array.from(bytes), options),
            samen: {
              kom: async (_naam, doc) => ({
                engineVersion: doc.engineVersion,
                kamer: "room",
                recht: readOnly ? "lezen" : "schrijven",
                gebruiker: { naam: id },
                stand: stand ? Uint8Array.from(stand) : null,
                leden: 2,
                transport,
                opLeden: fn => { globalThis.setMembers = fn; return () => { delete globalThis.setMembers; }; },
                opVerbinding: fn => { globalThis.setConnection = fn; return () => { delete globalThis.setConnection; }; },
                stop() {},
              }),
            },
          };
        },
        { ext, id, stand, file, readOnly },
      );
      await page.goto(url);
      const run = (tool, args) =>
        page.evaluate(
          ([tool, args]) => window.__OPDS_APP__.run(tool, args),
          [tool, args],
        );
      await wait(async () => {
        const s = await run("office_stand");
        return s.document === "Shared." + ext && s.gereed !== false;
      }).catch(async error => {
        const diagnostics = await page.evaluate(async () => ({
          status: await window.__OPDS_APP__.run("office_stand", {}).catch(e => String(e)),
          alerts: [...document.querySelectorAll('[role=alert]')].map(e => e.textContent),
          room: document.querySelector(".office-samen")?.textContent,
          visible: document.body.innerText.slice(-1200),
        }));
        throw new Error(id + " " + ext + ": " + JSON.stringify(diagnostics), { cause: error });
      });
      return {
        page,
        run,
        snapshot: async () => {
          await wait(() => !!mirror);
          let snapshot;
          mirror.destroy();
          const source = observer(id, bytes => { snapshot = bytes; });
          mirror = source;
          // Only the chosen writer may answer this empty state vector. A frame
          // from a different peer or a reconnected observer is not a snapshot.
          return wait(() => source.synced && snapshot, 10000);
        },
        close: async () => {
          mirror?.destroy();
          peers.delete(id);
          await page.close();
        },
      };
    }
    const a = await client("alpha", null);
    const write = async (c, token) =>
      ext === "docx"
        ? c.run("office_tekst_invoegen", { tekst: token })
        : ext === "xlsx"
          ? c.run("office_cellen_zetten", {
              cel: token === "First" ? "B2" : "B3",
              waarden: [[token]],
            })
          : c.run("office_dia_toevoegen", { teksten: [token] });
    await write(a, "First");
    const b = await client("beta", await a.snapshot());
    const find = async (c, text) =>
      (await c.run("office_zoeken", { zoek: text })).matches.length;
    assert.equal(await wait(() => find(b, "First")), 1);
    const start = Date.now();
    await write(b, "Second");
    assert.equal(await wait(() => find(a, "Second"), 5000), 1);
    const elapsed = Date.now() - start;
    const author = ext === "xlsx" ? b : a;
    await author.page.keyboard.press("Control+s");
    await wait(() => !!stored);
    const documents = Object.entries(unzipSync(stored.bytes))
      .filter(([n]) => n.endsWith(".xml"))
      .map(([, v]) => strFromU8(v))
      .join("");
    assert.match(documents, /First/);
    assert.match(documents, /Second/);
    console.log(
      "PASS",
      ext,
      "late join and edit propagation",
      elapsed,
      "ms; merged version saved by",
      stored.author,
    );
    const reader = await client("observer", await a.snapshot(), true);
    assert.equal(await wait(() => find(reader, "Second"), 5000), 1);
    await b.page.evaluate(() => window.setConnection(false));
    await b.page.locator(".office-samen-weg").waitFor();
    await b.page.evaluate(() => window.setConnection(true));
    await b.page.locator(".office-samen:not(.office-samen-weg)").waitFor();
    await reader.page.evaluate(() => window.setMembers(3));
    await reader.page.locator(".office-samen").filter({ hasText: "3" }).waitFor();
    await assert.rejects(() => write(reader, "Blocked"), /alleen_lezen/);
    assert.equal(await find(a, "Blocked"), 0);
    const previousSave = stored;
    await reader.page.keyboard.press("Control+s");
    await reader.page.locator(".opslaanals-dialoog, dialog[open], [role=dialog]").last().waitFor();
    assert.equal(stored, previousSave, "a read-only relay participant must save into a separate file");
    await reader.page.keyboard.press("Escape");
    await reader.close();
    await b.close();
    await a.close();
  }
} finally {
  await browser.close();
  await new Promise((r) => server.httpServer.close(r));
}
