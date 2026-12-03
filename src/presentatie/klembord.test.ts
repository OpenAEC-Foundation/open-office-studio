import { describe, expect, it, vi } from "vitest";
import {
  celbereikUitKlembord,
  diaTekstNaarHtml,
  opmaakCss,
  selectieNaarHtml,
  tekstvakNaarKlembord,
  vangTekstKopie,
} from "./klembord";
import { leesHtml } from "../tekst/bewerken/plakopties";
import { TabelFout } from "./tabelrooster";

describe("presentatie-klembord: celbereik als tabel", () => {
  it("maakt van tabgescheiden tekst een tabelrooster", () => {
    const rooster = celbereikUitKlembord("Naam\tWaarde\nA\t1\n");
    expect(rooster?.cellen.map((r) => r.map((c) => c.tekst))).toEqual([
      ["Naam", "Waarde"],
      ["A", "1"],
    ]);
  });

  it("herkent een kopie uit Rekenblad (HTML-tabel met tabgescheiden tekst)", () => {
    const rooster = celbereikUitKlembord("1\t2", "<table><tr><td>1</td><td>2</td></tr></table>");
    expect(rooster?.cellen[0].map((c) => c.tekst)).toEqual(["1", "2"]);
  });

  it("laat gewone tekst, één cel en een diakopie aan de engine", () => {
    expect(celbereikUitKlembord("Gewone tekst\nTweede regel")).toBeNull();
    expect(celbereikUitKlembord("x", "<table><tr><td>x</td></tr></table>")).toBeNull();
    expect(celbereikUitKlembord("")).toBeNull();
  });

  it("meldt een te grote tabel", () => {
    const groot = Array.from({ length: 2 }, () => Array.from({ length: 60 }, () => "x").join("\t")).join("\n");
    expect(() => celbereikUitKlembord(groot)).toThrow(TabelFout);
  });
});

describe("presentatie-klembord: kopiëren met opmaak", () => {
  it("zet tekenopmaak om in CSS en laat onbekende waarden weg", () => {
    expect(
      opmaakCss({ vet: true, cursief: true, onderstreept: true, lettertype: "Aptos", grootte: 24, kleur: "#C00000" }),
    ).toBe("font-family:'Aptos';font-size:24pt;color:#C00000;font-weight:bold;font-style:italic;text-decoration:underline");
    expect(opmaakCss({ lettertype: null, grootte: null, kleur: "rood" })).toBe("");
  });

  it("maakt HTML die het tekstdocument met opmaak en uitlijning terugleest", () => {
    const html = selectieNaarHtml("Een <b>\nTwee", { vet: true, grootte: 18, kleur: "#112233" }, "center");
    const gelezen = leesHtml(html);
    expect(gelezen.tekst).toBe("Een <b>\nTwee");
    expect(gelezen.opmaak[0]).toEqual({ bold: true, fontSize: 18, color: "112233" });
    expect(gelezen.alineas).toEqual([{ uitlijning: "center" }, { uitlijning: "center" }]);
  });

  it("neemt bij een geselecteerde vorm de opmaak per stuk tekst over", () => {
    const { tekst, html } = tekstvakNaarKlembord([
      {
        align: "right",
        runs: [
          { text: "Vet", bold: true, fontFamily: "Aptos", fontSizePt: 20, color: "#FF0000" },
          { text: " gewoon", fontFamily: "Aptos", fontSizePt: 20, color: "000000" },
        ],
      },
      { runs: [] },
    ]);
    expect(tekst).toBe("Vet gewoon\n");
    const gelezen = leesHtml(html);
    expect(gelezen.opmaak[0]).toMatchObject({ bold: true, color: "FF0000", fontFamily: "Aptos" });
    expect(gelezen.opmaak[4]).toMatchObject({ color: "000000" });
    expect(gelezen.opmaak[4].bold).toBeFalsy();
    expect(gelezen.alineas?.[0]).toEqual({ uitlijning: "right" });
  });

  it("geeft een lege alinea een regeleinde", () => {
    expect(diaTekstNaarHtml([{ stukken: [] }])).toContain("<p><br></p>");
  });
});

describe("presentatie-klembord: tekstkopie van de engine vangen", () => {
  it("schrijft bij de eerstvolgende writeText ook HTML en herstelt daarna", async () => {
    const write = vi.fn(async () => {});
    const writeText = vi.fn(async () => {});
    const klembord = { write, writeText } as unknown as Clipboard;
    const items: Record<string, Blob>[] = [];
    vangTekstKopie(klembord, (t) => `<p>${t}</p>`, (data) => (items.push(data), data as unknown as ClipboardItem));
    await klembord.writeText("Hallo");
    expect(write).toHaveBeenCalledTimes(1);
    expect(await items[0]["text/html"].text()).toBe("<p>Hallo</p>");
    expect(await items[0]["text/plain"].text()).toBe("Hallo");
    expect(writeText).not.toHaveBeenCalled();
    // Daarna weer de gewone functie.
    await klembord.writeText("Daarna");
    expect(writeText).toHaveBeenCalledWith("Daarna");
  });

  it("valt terug op platte tekst als HTML schrijven mislukt", async () => {
    const writeText = vi.fn(async () => {});
    const klembord = { write: vi.fn(async () => Promise.reject(new Error("nee"))), writeText } as unknown as Clipboard;
    vangTekstKopie(klembord, () => "<p/>", (data) => data as unknown as ClipboardItem);
    await klembord.writeText("Tekst");
    expect(writeText).toHaveBeenCalledWith("Tekst");
  });

  it("stopt na de wachttijd of bij afbreken", async () => {
    vi.useFakeTimers();
    try {
      const writeText = vi.fn(async () => {});
      const klembord = { write: vi.fn(), writeText } as unknown as Clipboard;
      vangTekstKopie(klembord, () => "", (d) => d as unknown as ClipboardItem, 100);
      vi.advanceTimersByTime(150);
      expect(klembord.writeText).toBe(writeText);
      const stop = vangTekstKopie(klembord, () => "", (d) => d as unknown as ClipboardItem);
      stop();
      expect(klembord.writeText).toBe(writeText);
    } finally {
      vi.useRealTimers();
    }
  });
});
