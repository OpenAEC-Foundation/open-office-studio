/**
 * Documenten van meerdere reviewers combineren (#57). Elk nagekeken exemplaar
 * wordt met de bestaande vergelijking tegen het origineel gelegd; de
 * verschillen komen als bijgehouden wijzigingen op naam van die reviewer in
 * één document. Wijzigen twee reviewers dezelfde alinea, dan blijven beide
 * wijzigingen los van elkaar staan. Tekst die meerdere reviewers verwijderen
 * staat één keer als verwijderd, op naam van de eerste.
 */
import type { DocxCompareDiagnostic } from "@betteroffice/docx";
import { Pakket } from "../../grafieken/pakket";
import {
  attrNs,
  elementen,
  leesXml,
  namespaceVan,
  ontsnap,
  tekstVan,
  vervang,
  type Vervanging,
  type XmlElement,
} from "../../grafieken/xml";
import { voorbeeld } from "./opdrachten.ts";
import { deelPad } from "./tekenopmaak";
import { bevatRevisie, heeftWijzigingen, isRevisie, vergelijk } from "./vergelijken";

export interface Exemplaar {
  naam: string;
  /** Naam van de reviewer; leeg geeft de bestandsnaam zonder extensie. */
  auteur: string;
  bytes: Uint8Array;
}
export interface ExemplaarUitkomst {
  naam: string;
  /** Aantal verschillen met het origineel. */
  verschillen: number;
  /** De vergelijking weigerde dit exemplaar; er is niets van overgenomen. */
  overgeslagen: boolean;
  /** Alinea's waarin de wijzigingen niet naast die van een ander pasten. */
  botsingen: number;
  meldingen: DocxCompareDiagnostic[];
}
export interface Combinatie {
  /** Het origineel met alle wijzigingen, of null als er niets over te nemen was. */
  bytes: Uint8Array | null;
  exemplaren: ExemplaarUitkomst[];
}
export interface CombineerOpties {
  korrel: "word" | "char";
  eerstAccepteren: boolean;
  datum?: Date;
}

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const isW = (e: XmlElement, naam: string) => e.lokaal === naam && namespaceVan(e, e.voorvoegsel) === W;

/** Bestandsnaam zonder extensie: de voorgestelde naam van de reviewer. */
export const auteurUitBestand = (naam: string) => (naam.split(/[\\/]/).at(-1) ?? "").replace(/\.[^.]+$/, "");

/** Buitenste alinea's in documentvolgorde (ook in tabellen), niet die in een tekstvak. */
function alineas(el: XmlElement, uit: XmlElement[] = []) {
  for (const k of elementen(el)) {
    if (isW(k, "p")) uit.push(k);
    else alineas(k, uit);
  }
  return uit;
}

type Stuk =
  | { soort: "tekst"; tekst: string; kop: string; staart: string; del: { open: string; sluit: string } | null }
  | { soort: "ins" | "vast"; xml: string };

/** Begintag met een nieuw revisienummer. */
const metId = (open: string, id: () => string) =>
  open.replace(/(\s(?:[\w.-]+:)?id\s*=\s*)(["'])[^"']*\2/, (_, a: string, q: string) => a + q + id() + q);

/** Een reviewer behoudt dezelfde bereiknummers en verplaatsingsnamen in alle alinea's. */
function hernummering(xml: string, id: () => string, nieuweNaam: () => string) {
  const bereiken = new Map<string, string>();
  const namen = new Map<string, string>();
  const gedeeld = (map: Map<string, string>, sleutel: string, maak: () => string) => {
    let waarde = map.get(sleutel);
    if (!waarde) { waarde = maak(); map.set(sleutel, waarde); }
    return waarde;
  };
  return (el: XmlElement) => {
    const v: Vervanging[] = [];
    function bezoek(e: XmlElement) {
      const bereik = /^(moveFrom|moveTo|customXml(?:Ins|Del|MoveFrom|MoveTo))Range(Start|End)$/.exec(e.lokaal);
      if (namespaceVan(e, e.voorvoegsel) === W && (bereik || isRevisie(e))) {
        const oud = attrNs(e, W, "id");
        let open = metId(xml.slice(e.start, e.inhoudStart), bereik && oud !== undefined
          ? () => gedeeld(bereiken, bereik[1] + ":" + oud, id) : id);
        const naam = attrNs(e, W, "name");
        if (bereik && naam && (bereik[1] === "moveFrom" || bereik[1] === "moveTo")) {
          open = open.replace(/(\s(?:[\w.-]+:)?name\s*=\s*)(["'])[^"']*\2/,
            (_, begin, q) => begin + q + gedeeld(namen, naam, nieuweNaam) + q);
        }
        v.push({ start: e.start - el.start, eind: e.inhoudStart - el.start, tekst: open });
      }
      elementen(e).forEach(bezoek);
    }
    bezoek(el);
    return vervang(xml.slice(el.start, el.eind), v);
  };
}

/**
 * Een alinea van één reviewer als rij stukken langs de oorspronkelijke tekst:
 * behouden of verwijderde tekst, invoegingen en al het overige (ongewijzigd).
 */
function stukken(xml: string, p: XmlElement, hernummer: (e: XmlElement) => string): Stuk[] | null {
  const uit: Stuk[] = [];
  const run = (r: XmlElement, del: XmlElement | null) => {
    const k = elementen(r),
      pr = k.find((e) => isW(e, "rPr")),
      t = k.find((e) => isW(e, del ? "delText" : "t"));
    const ruimte = t?.attrs["xml:space"];
    if (!t || t.leeg || k.length !== (pr ? 2 : 1) || elementen(t).length || !tekstVan(t) || (ruimte && ruimte !== "preserve"))
      return false;
    uit.push({
      soort: "tekst",
      tekst: tekstVan(t),
      kop:
        xml.slice(r.start, r.inhoudStart) +
        (pr ? xml.slice(pr.start, pr.eind) : "") +
        xml.slice(t.start, t.inhoudStart - 1) +
        (ruimte ? ">" : ' xml:space="preserve">'),
      staart: `</${t.naam}></${r.naam}>`,
      del: del && { open: xml.slice(del.start, del.inhoudStart), sluit: `</${del.naam}>` },
    });
    return true;
  };
  for (const k of elementen(p)) {
    if (isW(k, "ins")) uit.push({ soort: "ins", xml: hernummer(k) });
    else if (isW(k, "del")) {
      const runs = elementen(k);
      if (!runs.length || !runs.every((r) => isW(r, "r") && run(r, k))) return null;
    } else if (!(isW(k, "r") && run(k, null))) {
      // Een revisie dieper in de alinea (bijvoorbeeld in een hyperlink) kunnen we niet uitlijnen.
      if (bevatRevisie(k)) return null;
      uit.push({ soort: "vast", xml: xml.slice(k.start, k.eind) });
    }
  }
  return uit;
}

/** Legt de alinea's van meerdere reviewers over elkaar; null als ze niet op dezelfde tekst uitkomen. */
function voegSamen(delen: Stuk[][], id: () => string): string | null {
  const wijzer = delen.map(() => ({ i: 0, van: 0 }));
  let uit = "";
  // De openstaande verwijdering: van welke reviewer, en haar eindtag.
  let openNr = -1,
    openSluit = "";
  const sluitDel = () => {
    uit += openSluit;
    openNr = -1;
    openSluit = "";
  };
  for (;;) {
    // Invoegingen op deze plek, per reviewer achter elkaar.
    delen.forEach((d, n) => {
      for (let s = d[wijzer[n].i]; s?.soort === "ins"; s = d[++wijzer[n].i]) {
        sluitDel();
        uit += s.xml;
      }
    });
    const nu = delen.map((d, n) => d[wijzer[n].i]);
    if (nu.every((s) => !s)) break;
    const eerste = nu[0];
    if (!eerste || nu.some((s) => s?.soort !== eerste.soort)) return null;
    if (eerste.soort !== "tekst") {
      if (nu.some((s) => s.soort === "tekst" || s.xml !== eerste.xml)) return null;
      sluitDel();
      uit += eerste.xml;
      wijzer.forEach((w) => w.i++);
      continue;
    }
    const teksten = nu as Extract<Stuk, { soort: "tekst" }>[];
    const lengte = Math.min(...teksten.map((s, n) => s.tekst.length - wijzer[n].van));
    const deel = (n: number) => teksten[n].tekst.slice(wijzer[n].van, wijzer[n].van + lengte);
    const tekst = deel(0);
    if (teksten.some((_, n) => deel(n) !== tekst)) return null;
    const nr = Math.max(0, teksten.findIndex((s) => s.del));
    const bron = teksten[nr];
    if (!bron.del) sluitDel();
    else if (openNr !== nr) {
      sluitDel();
      uit += metId(bron.del.open, id);
      openNr = nr;
      openSluit = bron.del.sluit;
    }
    uit += bron.kop + ontsnap(tekst) + bron.staart;
    wijzer.forEach((w, n) => {
      w.van += lengte;
      if (w.van === teksten[n].tekst.length) {
        w.i++;
        w.van = 0;
      }
    });
  }
  sluitDel();
  return uit;
}

export async function combineer(origineel: Uint8Array, exemplaren: readonly Exemplaar[], opties: CombineerOpties): Promise<Combinatie> {
  let basis = origineel;
  if (opties.eerstAccepteren && heeftWijzigingen(basis)) basis = (await voorbeeld(basis, "accepteren")).bytes;
  // Een onleesbaar origineel meldt de vergelijking zelf, per exemplaar.
  let pakket: Pakket | null = null,
    pad: string | null = null,
    basisXml = "",
    basisAlineas: XmlElement[] = [];
  const bezet = new Set<string>();
  const bezetteNamen = new Set<string>();
  try {
    pakket = new Pakket(basis);
    pad = deelPad(pakket);
    if (pad) {
      basisXml = pakket.lees(pad);
      const wortel = leesXml(basisXml);
      basisAlineas = alineas(wortel);
      (function ids(el: XmlElement) {
        const id = attrNs(el, W, "id");
        if (id) bezet.add(id);
        const naam = attrNs(el, W, "name");
        if (naam) bezetteNamen.add(naam);
        elementen(el).forEach(ids);
      })(wortel);
    }
  } catch {
    pad = null;
  }
  let volgend = 1;
  const id = () => {
    while (bezet.has(String(volgend))) volgend++;
    return String(volgend++);
  };

  let volgendeNaam = 1;
  const nieuweNaam = () => {
    while (bezetteNamen.has("OfficeReviewMove" + volgendeNaam)) volgendeNaam++;
    return "OfficeReviewMove" + volgendeNaam++;
  };
  const uitkomsten: ExemplaarUitkomst[] = [];
  const bronnen: { xml: string; alineas: XmlElement[]; uitkomst: ExemplaarUitkomst; hernummer: (e: XmlElement) => string }[] = [];
  for (const e of exemplaren) {
    let uit: Awaited<ReturnType<typeof vergelijk>>;
    try {
      uit = await vergelijk(basis, e.bytes, { ...opties, auteur: e.auteur.trim() || auteurUitBestand(e.naam) });
    } catch (fout) {
      uitkomsten.push({ naam: e.naam, verschillen: 0, overgeslagen: true, botsingen: 0,
        meldingen: [{ code: "batch-refused", severity: "error", message: String(fout), locations: [] }] });
      continue;
    }
    const uitkomst: ExemplaarUitkomst = {
      naam: e.naam,
      verschillen: uit.ok ? uit.verschillen : 0,
      overgeslagen: !uit.ok,
      botsingen: 0,
      meldingen: [...uit.meldingen],
    };
    uitkomsten.push(uitkomst);
    if (!uit.ok || !uit.verschillen) continue;
    let xml = "",
      eigen: XmlElement[] = [];
    try {
      if (pad) {
        xml = new Pakket(uit.bytes).lees(pad);
        eigen = alineas(leesXml(xml));
      }
    } catch {
      eigen = [];
    }
    // Zonder dezelfde alinea's als het origineel valt er niets naast elkaar te leggen.
    if (!pad || eigen.length !== basisAlineas.length) {
      uitkomst.overgeslagen = true;
      uitkomst.meldingen.push({ code: "structure-change", severity: "error", message: "", locations: [] });
    } else bronnen.push({ xml, alineas: eigen, uitkomst, hernummer: hernummering(xml, id, nieuweNaam) });
  }

  const vervangingen: Vervanging[] = [];
  basisAlineas.forEach((p, k) => {
    const betrokken = bronnen.filter((b) => bevatRevisie(b.alineas[k]));
    if (!betrokken.length) return;
    const [eerste, ...rest] = betrokken;
    let tekst: string | null = null;
    if (rest.length) {
      const delen = betrokken.map((b) => stukken(b.xml, b.alineas[k], b.hernummer));
      const inhoud = delen.every((d) => d !== null) ? voegSamen(delen as Stuk[][], id) : null;
      const eigen = eerste.alineas[k];
      if (inhoud !== null) tekst = eerste.xml.slice(eigen.start, eigen.inhoudStart) + inhoud + `</${eigen.naam}>`;
      else for (const b of rest) b.uitkomst.botsingen++;
    }
    vervangingen.push({ start: p.start, eind: p.eind, tekst: tekst ?? eerste.hernummer(eerste.alineas[k]) });
  });
  if (!pakket || !pad || !vervangingen.length) return { bytes: null, exemplaren: uitkomsten };
  pakket.schrijf(pad, vervang(basisXml, vervangingen));
  return { bytes: pakket.inpakken(), exemplaren: uitkomsten };
}
