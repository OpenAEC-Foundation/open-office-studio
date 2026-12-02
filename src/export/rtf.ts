/**
 * Eenvoudige, eigen RTF-schrijver (RTF 1.x) voor opslaan zonder runtime.
 * Tegenhanger van de lezer in ../import/rtfbestand.ts, op hetzelfde tekstmodel.
 *
 * Wel: alinea’s met uitlijning, koppen (stijl "heading N" en \outlinelevel),
 * vet, cursief, onderstreept, doorgehaald, super- en subschrift, lettertype,
 * lettergrootte, tekstkleur, koppelingen (HYPERLINK-velden), regeleinden,
 * tabs, pagina-einden, eenvoudige tabellen en PNG/JPEG-afbeeldingen (\pict).
 *
 * Niet: echte lijstnummering (lijsten worden ingesprongen alinea’s met het
 * nummer of opsommingsteken als tekst), geneste tabellen (rijen worden
 * alinea’s met tabs) en GIF-afbeeldingen (RTF kent die niet; ze worden geteld).
 */
import {
  afbeeldingsmaat,
  type Blok,
  type Inline,
  type Tekstdocument,
  type Uitlijning,
} from "../import/tekstmodel";

export interface RtfExport {
  bytes: Uint8Array;
  /** Afbeeldingen die RTF niet kan bevatten en dus zijn weggelaten. */
  afbeeldingenOvergeslagen: number;
}

const UITLIJNING: Record<Uitlijning, string> = {
  links: "\\ql",
  midden: "\\qc",
  rechts: "\\qr",
  uitvullen: "\\qj",
};
/** Lettergrootte van kop 1 t/m 6 in halve punten. */
const KOPGROOTTE = [32, 28, 26, 24, 22, 22];
const LINKKLEUR = "0563C1";
/** Bruikbare breedte van een tabel in twips (ongeveer 16 cm). */
const TABELBREEDTE = 9000;
const PAGINA = "\\page";

/** Tekst als RTF: alles buiten ASCII als \uN? en besturingstekens ontsnapt. */
export function rtfTekst(tekst: string) {
  let uit = "";
  for (let i = 0; i < tekst.length; i++) {
    const code = tekst.charCodeAt(i);
    if (code === 0x5c || code === 0x7b || code === 0x7d)
      uit += "\\" + tekst[i];
    else if (code === 0x09) uit += "\\tab ";
    else if (code === 0x0a) uit += "\\line ";
    else if (code < 0x20 || code === 0x7f) continue;
    else if (code < 0x80) uit += tekst[i];
    // \uN is een 16-bits getal met teken; het vraagteken is de terugval (\uc1).
    else uit += `\\u${code > 32767 ? code - 65536 : code}?`;
  }
  return uit;
}

const HEX = Array.from({ length: 256 }, (_, b) =>
  b.toString(16).padStart(2, "0"),
);
function hex(data: Uint8Array) {
  const regels: string[] = [];
  for (let i = 0; i < data.length; i += 64) {
    let regel = "";
    for (let j = i; j < Math.min(i + 64, data.length); j++)
      regel += HEX[data[j]];
    regels.push(regel);
  }
  return regels.join("\n");
}

interface Context {
  /** Linkerinspringing in twips. */
  inspring: number;
  inTabel: boolean;
  vet?: boolean;
  /** Nummer of opsommingsteken voor de eerstvolgende alinea (al als RTF). */
  voorvoegsel?: string;
}

export function modelNaarRtf(document: Tekstdocument): RtfExport {
  const fonts = ["Arial", "Courier New"];
  const kleuren: string[] = [];
  let afbeeldingenOvergeslagen = 0;

  const font = (naam: string) => {
    const index = fonts.findIndex((f) => f.toLowerCase() === naam.toLowerCase());
    return index >= 0 ? index : fonts.push(naam) - 1;
  };
  const kleur = (waarde: string) => {
    const hexkleur = waarde.replace(/^#/, "").toUpperCase();
    if (!/^[0-9A-F]{6}$/.test(hexkleur)) return 0;
    const index = kleuren.indexOf(hexkleur);
    // Kleur 0 is "automatisch"; de eigen kleuren beginnen bij 1.
    return (index >= 0 ? index : kleuren.push(hexkleur) - 1) + 1;
  };

  const inline = (inhoud: Inline[]) => {
    let uit = "";
    for (const deel of inhoud) {
      if (deel.soort === "regeleinde") uit += "\\line ";
      else if (deel.soort === "tab") uit += "\\tab ";
      else if (deel.soort === "afbeelding") {
        if (deel.type === "gif") {
          afbeeldingenOvergeslagen++;
          uit += rtfTekst(deel.alt ?? "");
          continue;
        }
        const maat = afbeeldingsmaat(deel.data);
        const breedte = deel.breedte ?? maat?.breedte ?? 96;
        const hoogte = deel.hoogte ?? maat?.hoogte ?? 96;
        // \picwgoal is in twips; 15 twips = 1 pixel bij 96 dpi.
        uit +=
          `{\\pict\\${deel.type}blip\\picw${maat?.breedte ?? breedte}\\pich${maat?.hoogte ?? hoogte}` +
          `\\picwgoal${Math.round(breedte * 15)}\\pichgoal${Math.round(hoogte * 15)}\n${hex(deel.data)}}`;
      } else {
        let opmaak = "";
        if (deel.vet) opmaak += "\\b";
        if (deel.cursief) opmaak += "\\i";
        if (deel.onderstreept || deel.link) opmaak += "\\ul";
        if (deel.doorgehaald) opmaak += "\\strike";
        if (deel.superschrift) opmaak += "\\super";
        else if (deel.subschrift) opmaak += "\\sub";
        if (deel.code) opmaak += "\\f1";
        else if (deel.lettertype) opmaak += `\\f${font(deel.lettertype)}`;
        if (deel.grootte) opmaak += `\\fs${Math.round(deel.grootte * 2)}`;
        const tekstkleur = deel.kleur ?? (deel.link ? LINKKLEUR : undefined);
        if (tekstkleur && kleur(tekstkleur)) opmaak += `\\cf${kleur(tekstkleur)}`;
        const tekst = rtfTekst(deel.tekst);
        const run = opmaak ? `{${opmaak} ${tekst}}` : tekst;
        uit += deel.link
          ? `{\\field{\\*\\fldinst HYPERLINK "${rtfTekst(deel.link.replace(/"/g, "%22"))}"}{\\fldrslt ${run}}}`
          : run;
      }
    }
    return uit;
  };

  /** Eén alinea zonder afsluiting; de aanroeper zet er \par of \cell achter. */
  const alinea = (ctx: Context, eigenschappen: string, inhoud: string) => {
    const voorvoegsel = ctx.voorvoegsel;
    ctx.voorvoegsel = undefined;
    const marge = ctx.inspring
      ? (voorvoegsel ? "\\fi-360" : "") + `\\li${ctx.inspring}`
      : "";
    const tekst = (voorvoegsel ?? "") + inhoud;
    return (
      `\\pard${ctx.inTabel ? "\\intbl" : ""}${marge}${eigenschappen} ` +
      (ctx.vet && tekst ? `{\\b ${tekst}}` : tekst)
    );
  };

  /** Blokken als losse alinea’s; een pagina-einde komt als PAGINA terug. */
  const alineas = (blokken: Blok[], ctx: Context): string[] => {
    const uit: string[] = [];
    for (const blok of blokken) {
      switch (blok.soort) {
        case "alinea":
          uit.push(
            alinea(
              ctx,
              blok.uitlijning ? UITLIJNING[blok.uitlijning] : "",
              inline(blok.inhoud),
            ),
          );
          break;
        case "kop":
          uit.push(
            alinea(
              ctx,
              `\\s${blok.niveau}\\outlinelevel${blok.niveau - 1}\\sb240\\sa120`,
              `{\\b\\fs${KOPGROOTTE[blok.niveau - 1]} ${inline(blok.inhoud)}}`,
            ),
          );
          break;
        case "lijst":
          // Een lijst als eerste onderdeel van een lijstitem: het teken van het
          // omvattende item krijgt een eigen regel.
          if (ctx.voorvoegsel) uit.push(alinea(ctx, "", ""));
          blok.items.forEach((item, i) => {
            const binnen: Context = {
              ...ctx,
              inspring: ctx.inspring + 360,
              voorvoegsel: blok.geordend
                ? `${(blok.start ?? 1) + i}.\\tab `
                : "\\bullet\\tab ",
            };
            const regels = alineas(item, binnen);
            if (binnen.voorvoegsel) regels.unshift(alinea(binnen, "", ""));
            uit.push(...regels);
          });
          break;
        case "code":
          uit.push(alinea(ctx, "", `{\\f1\\fs20 ${rtfTekst(blok.tekst)}}`));
          break;
        case "citaat":
          uit.push(
            ...alineas(blok.blokken, { ...ctx, inspring: ctx.inspring + 720 }),
          );
          break;
        case "tabel":
          // Alleen op het hoogste niveau een echte tabel (zie `tabel`).
          for (const rij of blok.rijen)
            uit.push(
              alinea(
                ctx,
                "",
                rij
                  .map((cel) =>
                    alineas(cel, { inspring: 0, inTabel: false })
                      .filter((regel) => regel !== PAGINA)
                      .map((regel) => regel.replace(/^\\pard\S* /, ""))
                      .join(" "),
                  )
                  .join("\\tab "),
              ),
            );
          break;
        case "lijn":
          uit.push(alinea(ctx, "\\brdrb\\brdrs\\brdrw10\\brsp20", ""));
          break;
        case "pagina-einde":
          uit.push(PAGINA);
          break;
      }
    }
    return uit;
  };

  const tabel = (blok: Extract<Blok, { soort: "tabel" }>) => {
    const kolommen = Math.max(1, ...blok.rijen.map((rij) => rij.length));
    const breedte = Math.floor(TABELBREEDTE / kolommen);
    const rand = (kant: string) => `\\clbrdr${kant}\\brdrs\\brdrw10`;
    let definitie = "";
    for (let k = 1; k <= kolommen; k++)
      definitie += `${rand("t")}${rand("l")}${rand("b")}${rand("r")}\\cellx${k * breedte}`;
    return blok.rijen
      .map((rij, r) => {
        const kop = blok.kop && r === 0;
        let cellen = "";
        for (let k = 0; k < kolommen; k++) {
          const regels = alineas(rij[k] ?? [], {
            inspring: 0,
            inTabel: true,
            vet: kop,
          }).filter((regel) => regel !== PAGINA);
          cellen += `${regels.join("\\par\n") || "\\pard\\intbl "}\\cell\n`;
        }
        return `\\trowd\\trgaph100${kop ? "\\trhdr" : ""}${definitie}\n${cellen}\\row\n`;
      })
      .join("");
  };

  let inhoud = "";
  let naTabel = false;
  for (const blok of document.blokken) {
    if (blok.soort === "tabel") {
      // Een lege alinea houdt twee opeenvolgende tabellen uit elkaar.
      if (naTabel) inhoud += "\\pard \\par\n";
      inhoud += tabel(blok);
      naTabel = true;
      continue;
    }
    naTabel = false;
    for (const regel of alineas([blok], { inspring: 0, inTabel: false }))
      inhoud += regel === PAGINA ? `${PAGINA}\n` : `${regel}\\par\n`;
  }

  const fonttabel = fonts
    .map(
      (naam, i) =>
        `{\\f${i}${i === 0 ? "\\fswiss" : i === 1 ? "\\fmodern" : "\\fnil"}\\fcharset0 ${rtfTekst(naam.replace(/;/g, ""))};}`,
    )
    .join("");
  const kleurtabel = kleuren
    .map(
      (k) =>
        `\\red${parseInt(k.slice(0, 2), 16)}\\green${parseInt(k.slice(2, 4), 16)}\\blue${parseInt(k.slice(4), 16)};`,
    )
    .join("");
  const stijlen =
    "{\\s0 Normal;}" +
    KOPGROOTTE.map(
      (grootte, i) =>
        `{\\s${i + 1}\\outlinelevel${i}\\sb240\\sa120\\b\\fs${grootte} heading ${i + 1};}`,
    ).join("");
  const titel = document.titel
    ? `{\\info{\\title ${rtfTekst(document.titel)}}}\n`
    : "";
  const rtf =
    `{\\rtf1\\ansi\\ansicpg1252\\deff0\\uc1\n` +
    `{\\fonttbl${fonttabel}}\n{\\colortbl;${kleurtabel}}\n{\\stylesheet${stijlen}}\n` +
    `${titel}${inhoud}}\n`;
  // Alles buiten ASCII is ontsnapt, dus UTF-8 levert hier zuiver ASCII op.
  return { bytes: new TextEncoder().encode(rtf), afbeeldingenOvergeslagen };
}
