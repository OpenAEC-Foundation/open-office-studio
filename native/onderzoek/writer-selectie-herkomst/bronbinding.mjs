// Koppel echte WebKit-regels en UTF-16-kolommen aan de door de proef gehashte scripts.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, basename } from "node:path";

const [map, basisDist, vensterDist] = process.argv.slice(2);
const lees = bestand => JSON.parse(readFileSync(bestand, "utf8"));
const bronnen = new Map();
const aanroepen = [];
const plekken = new Map();
for (const naam of readdirSync(map).sort()) {
  const d = join(map, naam);
  if (!existsSync(join(d, "rapport.json"))) continue;
  const r = lees(join(d, "rapport.json"));
  const events = lees(join(d, "spoor.json")).regels;
  for (const e of events.filter(e => e.stapel && ["sync", "buildPages", "fontRequirements"].includes(e.type))) {
    const frames = [];
    for (const regel of e.stapel.split("\n")) {
      const m = /^(.*?)@tauri:\/\/localhost\/(assets\/[\w.-]+):(\d+):(\d+)$/.exec(regel);
      if (!m) continue;
      const [, functie, pad, lijn, kolom] = m;
      const rol = basename(pad).startsWith("editors-") ? "editors" : "main";
      const hash = r[rol + "_runtime"].sha256;
      if (!bronnen.has(hash)) {
        const buf = readFileSync(join(naam.startsWith("basis") ? basisDist : vensterDist, pad));
        if (createHash("sha256").update(buf).digest("hex") !== hash) throw Error(pad);
        bronnen.set(hash, buf.toString("utf8").split("\n"));
      }
      const code = bronnen.get(hash)[Number(lijn) - 1], index = Number(kolom) - 1;
      if (!code || index < 0 || index >= code.length) throw Error(regel);
      const id = [hash, lijn, kolom].join(":");
      plekken.set(id, { pad, hash, lijn: +lijn, kolom: +kolom, functie,
        omgeving: code.slice(Math.max(0, index - 130), index + 150) });
      frames.push(id);
    }
    if (!frames.length) throw Error("Lege bronbinding");
    aanroepen.push({ ronde: naam, worker: e.nr, id: e.id, type: e.type, fase: e.fase, frames });
  }
}
console.log(JSON.stringify({ plekken: Object.fromEntries(plekken), aanroepen }, null, 2));
