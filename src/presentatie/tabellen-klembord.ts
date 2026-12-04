import { attrTekst, ontsnap } from "../grafieken/xml";
import { cssKleur } from "../tekst/bewerken/plakopties";
import { tekstvakAlineas } from "./plakTekstvak";
import { ontleedCsv } from "../import/csvimport";
import {
  eigenaars,
  nieuwRooster,
  plakCellen,
  TabelFout,
  voegCellenSamen,
  wijzigRooster,
  type CelStijl,
  type TabelRooster,
} from "./tabelrooster";

/** Bouw alleen gevalideerde DrawingML uit de gelezen tekstopmaak. */
function rijkeCel(tekst: string, bron: HTMLTableCellElement) {
  const alineas = tekstvakAlineas(tekst, bron.outerHTML);
  if (!alineas) return undefined;
  const inhoud = alineas.map(p => {
    const runs = p.runs.map(run => {
      const o = run.style;
      const attrs: Record<string, string> = {};
      if (o?.bold) attrs.b = "1";
      if (o?.italic) attrs.i = "1";
      if (o?.underline) attrs.u = "sng";
      if (o?.fontSizePt && o.fontSizePt >= 1 && o.fontSizePt <= 4000) attrs.sz = String(Math.round(o.fontSizePt * 100));
      if (o?.baselinePct) attrs.baseline = String(Math.round(o.baselinePct * 1000));
      const rgb = o?.color && cssKleur(o.color);
      const kleur = rgb ? `<a:solidFill><a:srgbClr val="${rgb}"/></a:solidFill>` : "";
      const font = o?.fontFamily ? `<a:latin typeface="${ontsnap(o.fontFamily)}"/>` : "";
      return `<a:r><a:rPr${attrTekst(attrs)}>${kleur}${font}</a:rPr><a:t xml:space="preserve">${ontsnap(run.text)}</a:t></a:r>`;
    }).join("");
    return `<a:p>${p.alignment ? `<a:pPr algn="${p.alignment}"/>` : ""}${runs}</a:p>`;
  }).join("");
  return `<a:tc xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:txBody><a:bodyPr/><a:lstStyle/>${inhoud}</a:txBody><a:tcPr/></a:tc>`;
}

/** Importeer waarden, opmaak en samenvoegingen zonder bron-HTML aan de pagina toe te voegen. */
export function leesTabelKlembord(tekst: string, html = ""): TabelRooster {
  if (tekst.length + html.length > 2 * 1024 * 1024)
    throw new TabelFout("tooLarge");
  if (html && typeof DOMParser !== "undefined") {
    const doc = new DOMParser().parseFromString(html, "text/html"),
      table = doc.querySelector("table");
    if (table) {
      const rows = Array.from(table.rows).filter(
        (r) => r.closest("table") === table,
      );
      if (rows.length > 200) throw new TabelFout("tooLarge");
      const grid: (
        | { text: string; rs: number; cs: number; bedekt: boolean; xml?: string; stijl?: CelStijl }
        | undefined
      )[][] = [];
      rows.forEach((row, r) => {
        grid[r] ??= [];
        let c = 0;
        for (const cel of Array.from(row.cells)) {
          while (grid[r][c]) c++;
          const rs = cel.rowSpan === 0 ? rows.length - r : cel.rowSpan,
            cs = cel.colSpan;
          if (
            !Number.isInteger(rs) ||
            rs < 1 ||
            r + rs > rows.length ||
            cs < 1 ||
            c + cs > 50
          )
            throw new TabelFout("invalid");
          const kopie = cel.cloneNode(true) as HTMLElement;
          kopie.querySelectorAll("script,style").forEach((e) => e.remove());
          kopie
            .querySelectorAll("br")
            .forEach((e) => e.replaceWith(doc.createTextNode("\n")));
          const blocks = Array.from(kopie.querySelectorAll("p,div")).filter(
            (e) => !e.querySelector("p,div"),
          );
          blocks.forEach((e) => e.append(doc.createTextNode("\n")));
          const text = (kopie.textContent ?? "").replace(
            blocks.length ? /\n$/ : /$^/,
            "",
          );
          const xml = rijkeCel(text, cel);
          const kleur = cssKleur(cel.style.backgroundColor || cel.getAttribute("bgcolor") || "");
          const stijl = kleur ? { vulling: "#" + kleur } : undefined;
          for (let y = r; y < r + rs; y++)
            for (let x = c; x < c + cs; x++) {
              grid[y] ??= [];
              if (grid[y][x]) throw new TabelFout("invalid");
              grid[y][x] = {
                text: y === r && x === c ? text : "",
                rs: y === r && x === c ? rs : 1,
                cs: y === r && x === c ? cs : 1,
                bedekt: y !== r || x !== c,
                ...(y === r && x === c ? { xml, stijl } : {}),
              };
            }
          c += cs;
        }
      });
      const cols = Math.max(0, ...grid.map((r) => r.length)),
        t = nieuwRooster(rows.length, cols);
      grid.forEach((row, r) =>
        row.forEach((c, k) => {
          if (c)
            t.cellen[r][k] = {
              tekst: c.text,
              rijSpan: c.rs,
              kolomSpan: c.cs,
              bedekt: c.bedekt,
              tekstGewijzigd: !c.xml,
              xml: c.xml,
              stijl: c.stijl,
            };
        }),
      );
      eigenaars(t);
      return t;
    }
  }
  const data = ontleedCsv(tekst, "\t", '"', 201);
  if (!tekst || !data.length) throw new TabelFout("invalid");
  // Een afsluitende regeleinde is geen extra lege tabelrij.
  if (data.length > 1 && data.at(-1)!.every((c) => !c) && /\r?\n$/.test(tekst))
    data.pop();
  const cols = Math.max(...data.map((r) => r.length));
  return plakCellen(
    nieuwRooster(data.length, cols),
    0,
    0,
    data.map((row) => Array.from({ length: cols }, (_, i) => row[i] ?? "")),
  );
}
export function plakRooster(
  t: TabelRooster,
  r: number,
  c: number,
  bron: TabelRooster,
): TabelRooster {
  eigenaars(bron);
  let n = t;
  while (n.cellen.length < r + bron.cellen.length)
    n = wijzigRooster(n, "rij", n.cellen.length);
  while (n.breedtes.length < c + bron.breedtes.length)
    n = wijzigRooster(n, "kolom", n.breedtes.length);
  n = plakCellen(
    n,
    r,
    c,
    bron.cellen.map((row) => row.map((c) => c.tekst)),
  );
  bron.cellen.forEach((row, y) =>
    row.forEach((cell, x) => {
      if (!cell.bedekt && (cell.rijSpan > 1 || cell.kolomSpan > 1))
        n = voegCellenSamen(n, {
          r0: r + y,
          c0: c + x,
          r1: r + y + cell.rijSpan - 1,
          c1: c + x + cell.kolomSpan - 1,
        });
    }),
  );
  return n;
}
