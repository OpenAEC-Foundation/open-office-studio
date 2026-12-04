/**
 * Klembord in Presentatie (#20), los van de engine te testen:
 *
 * - een celbereik (uit Rekenblad, een HTML-tabel of tabgescheiden tekst)
 *   herkennen om als nieuwe tabel op de dia te zetten;
 * - kopiëren met opmaak: naast platte tekst ook HTML met de lettertekens,
 *   grootte, kleur, nadruk en uitlijning die de engine voor de selectie geeft.
 */
import { isDiaKopie } from "./hergebruik";
import { leesTabelKlembord } from "./tabellen-klembord";
import type { TabelRooster } from "./tabelrooster";

/**
 * Het celbereik op het klembord als tabelrooster, of null als het geen
 * celbereik is: geen tabel en geen tabs, of maar één cel (dat blijft tekst).
 * Een te grote tabel geeft een TabelFout.
 */
export function celbereikUitKlembord(tekst: string, html = ""): TabelRooster | null {
  if (isDiaKopie(tekst)) return null;
  const tabel = /<table[\s>]/i.test(html);
  if (!tabel && !tekst.includes("\t")) return null;
  const rooster = leesTabelKlembord(tekst, tabel ? html : "");
  const cellen = rooster.cellen.length * (rooster.cellen[0]?.length ?? 0);
  return cellen > 1 ? rooster : null;
}

/** Opmaak van een stuk tekst op een dia, zoals de engine die kent. */
export interface DiaTekstOpmaak {
  vet?: boolean;
  cursief?: boolean;
  onderstreept?: boolean;
  lettertype?: string | null;
  /** Punten. */
  grootte?: number | null;
  /** `#rrggbb`. */
  kleur?: string | null;
}

export interface DiaHtmlAlinea {
  uitlijning?: string | null;
  stukken: { tekst: string; opmaak: DiaTekstOpmaak }[];
}

const ontsnap = (tekst: string) =>
  tekst.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** CSS van de tekenopmaak; onbekende of gemengde waarden laten we weg. */
export function opmaakCss(o: DiaTekstOpmaak): string {
  const regels: string[] = [];
  if (o.lettertype) regels.push(`font-family:'${o.lettertype.replace(/['"\\<>;]/g, "")}'`);
  if (o.grootte && Number.isFinite(o.grootte)) regels.push(`font-size:${Math.round(o.grootte * 10) / 10}pt`);
  if (o.kleur && /^#[0-9a-f]{6}$/i.test(o.kleur)) regels.push(`color:${o.kleur}`);
  if (o.vet) regels.push("font-weight:bold");
  if (o.cursief) regels.push("font-style:italic");
  if (o.onderstreept) regels.push("text-decoration:underline");
  return regels.join(";");
}

const UITLIJNING: Record<string, string> = {
  left: "left",
  center: "center",
  ctr: "center",
  right: "right",
  r: "right",
  justify: "justify",
  just: "justify",
};

/** HTML voor het klembord: per alinea een <p>, per stuk met gelijke opmaak een <span>. */
export function diaTekstNaarHtml(alineas: readonly DiaHtmlAlinea[]): string {
  const delen = alineas.map((alinea) => {
    const uit = alinea.uitlijning ? UITLIJNING[alinea.uitlijning] : undefined;
    const inhoud = alinea.stukken
      .filter((s) => s.tekst)
      .map((s) => {
        const css = opmaakCss(s.opmaak);
        const tekst = ontsnap(s.tekst).replace(/\n/g, "<br>");
        return css ? `<span style="${css}">${tekst}</span>` : tekst;
      })
      .join("");
    return `<p${uit ? ` style="text-align:${uit}"` : ""}>${inhoud || "<br>"}</p>`;
  });
  return `<html><body><!--StartFragment-->${delen.join("")}<!--EndFragment--></body></html>`;
}

/** Een geselecteerd tekststuk met één opmaak: elke regel een alinea. */
export function selectieNaarHtml(tekst: string, opmaak: DiaTekstOpmaak, uitlijning?: string | null) {
  return diaTekstNaarHtml(
    tekst.replace(/\r\n?/g, "\n").split("\n").map((regel) => ({ uitlijning, stukken: [{ tekst: regel, opmaak }] })),
  );
}

/** Tekst van een tekstvak uit de opmaakweergave van de engine. */
export interface TekstvakAlinea {
  align?: string;
  runs: readonly {
    text: string;
    fontFamily?: string;
    fontSizePt?: number;
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
    color?: string;
  }[];
}

/** Platte tekst en HTML van een heel tekstvak (een geselecteerde vorm). */
export function tekstvakNaarKlembord(alineas: readonly TekstvakAlinea[]) {
  const tekst = alineas.map((a) => a.runs.map((r) => r.text).join("")).join("\n");
  const html = diaTekstNaarHtml(
    alineas.map((a) => ({
      uitlijning: a.align,
      stukken: a.runs.map((r) => ({
        tekst: r.text,
        opmaak: {
          vet: r.bold,
          cursief: r.italic,
          onderstreept: r.underline,
          lettertype: r.fontFamily,
          grootte: r.fontSizePt,
          kleur: r.color && /^#?[0-9a-f]{6}$/i.test(r.color) ? `#${r.color.replace(/^#/, "")}` : null,
        },
      })),
    })),
  );
  return { tekst, html };
}

type Schrijver = Pick<Clipboard, "writeText"> & Partial<Pick<Clipboard, "write">>;

/**
 * De engine kopieert geselecteerde tekst met `clipboard.writeText`. Deze
 * functie vangt de eerstvolgende aanroep (binnen `duur` ms) en schrijft dan
 * ook HTML met de opmaak; daarna is alles weer zoals het was. Geeft een
 * functie om het vangen af te breken.
 */
export function vangTekstKopie(
  klembord: Schrijver,
  html: (tekst: string) => string,
  maakItem: ((data: Record<string, Blob>) => ClipboardItem) | null,
  duur = 3000,
): () => void {
  const eigen = Object.prototype.hasOwnProperty.call(klembord, "writeText");
  const origineel = klembord.writeText;
  let klaar = false;
  const herstel = () => {
    if (klaar) return;
    klaar = true;
    clearTimeout(wekker);
    if (eigen) klembord.writeText = origineel;
    else delete (klembord as Partial<Schrijver>).writeText;
  };
  klembord.writeText = async (tekst: string) => {
    herstel();
    if (maakItem && klembord.write) {
      try {
        await klembord.write([
          maakItem({
            "text/plain": new Blob([tekst], { type: "text/plain" }),
            "text/html": new Blob([html(tekst)], { type: "text/html" }),
          }),
        ]);
        return;
      } catch {
        // Geen HTML mogelijk: dan alleen de tekst, zoals de engine wilde.
      }
    }
    return origineel.call(klembord, tekst);
  };
  const wekker = setTimeout(herstel, duur);
  return herstel;
}
