/** Receipt-only loopback server and consumer context guards; no external HTTP/WS. */
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { sha256 } from "./authority.mjs";
export function assetKey(raw, route, files) {
  const u = new URL(raw, "http://127.0.0.1"), decoded = decodeURIComponent(u.pathname);
  assert(u.origin === "http://127.0.0.1" && !/(^|\/)\.\.(\/|$)/.test(raw));
  assert(["/", "/office/"].includes(route) && decoded.startsWith(route));
  assert(!u.username && !u.password && !decoded.includes("\\") && !decoded.includes("\0") && !decoded.split("/").includes(".."));
  const key = decoded.slice(route.length) || "index.html";
  assert(Object.hasOwn(files, key), "Only a receipt-listed asset may be served"); return key;
}
export function allowedRequest(raw, origin) {
  try { const u = new URL(raw); return ["http:", "https:"].includes(u.protocol) && u.origin === origin && !u.username && !u.password; } catch { return false; }
}
export async function guardContext(context, origin, denied) {
  const originalRoute = context.route.bind(context), originalUnroute = context.unroute.bind(context);
  const httpGate = async route => {
    const url = route.request().url();
    if (allowedRequest(url, origin)) await route.continue();
    else { denied.push({ protocol: "HTTP", url }); await route.abort("blockedbyclient"); }
  };
  await originalRoute("**/*", httpGate);
  // The consumer also adds guards. Reinstall this hard gate last, because Playwright uses LIFO handlers.
  context.route = async (...args) => { await originalRoute(...args); await originalUnroute("**/*", httpGate); await originalRoute("**/*", httpGate); };
  context.unroute = async (...args) => { await originalUnroute(...args); await originalUnroute("**/*", httpGate); await originalRoute("**/*", httpGate); };
  assert.equal(typeof context.routeWebSocket, "function", "Hard WS guard must exist before a page");
  const originalSocket = context.routeWebSocket.bind(context);
  const wsGate = socket => { denied.push({ protocol: "WS", url: socket.url() }); socket.close(); };
  await originalSocket("**/*", wsGate);
  context.routeWebSocket = async (...args) => { await originalSocket(...args); await originalSocket("**/*", wsGate); };
}
export async function staticServer(dist, receipt, route) {
  const sockets = new Set(), served = [], denied = [];
  const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".ttf": "font/ttf" };
  const server = http.createServer(async (req, res) => {
    try {
      assert(["GET", "HEAD"].includes(req.method));
      const key = assetKey(req.url, route, receipt.files), bytes = await fs.readFile(path.join(dist, key));
      assert.equal(sha256(bytes), receipt.files[key]); served.push({ key, bytes: bytes.length, sha256: sha256(bytes) });
      res.writeHead(200, { "Content-Type": mime[path.extname(key)] ?? "application/octet-stream", "Cache-Control": "no-store" });
      res.end(req.method === "HEAD" ? undefined : bytes);
    } catch (e) { denied.push({ url: req.url, error: String(e) }); res.writeHead(403); res.end(); }
  });
  server.on("connection", s => { sockets.add(s); s.on("close", () => sockets.delete(s)); });
  await new Promise((ok, no) => { server.once("error", no); server.listen(0, "127.0.0.1", ok); });
  return { served, denied, url: `http://127.0.0.1:${server.address().port}${route}`,
    close: async () => { for (const s of sockets) s.destroy(); await new Promise((ok, no) => server.close(e => e ? no(e) : ok())); } };
}
