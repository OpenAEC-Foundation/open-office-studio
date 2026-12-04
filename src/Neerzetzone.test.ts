import { describe, expect, it } from "vitest";
import { isAgendabestand } from "../packages/email/src/kantoor";
import { neerzetMelding } from "./Neerzetzone";

describe("bestanden slepen", () => {
  it("opent kantoorbestanden en databases zonder melding", () => {
    for (const naam of ["a.docx", "B.XLSX", "c.pptx", "d.odt", "e.mdb", "f.accdb"])
      expect(neerzetMelding(naam)).toBeNull();
  });

  it("neemt agendabestanden aan voor de agenda", () => {
    expect(neerzetMelding("vergadering.ics")).toBeNull();
    expect(neerzetMelding("Uitnodiging.ICS")).toBeNull();
    expect(isAgendabestand("vergadering.ics")).toBe(true);
    expect(isAgendabestand("notulen.docx")).toBe(false);
    expect(isAgendabestand("ics")).toBe(false);
  });

  it("geeft een duidelijke melding bij afbeeldingen en onbekende formaten", () => {
    expect(neerzetMelding("foto.JPG")).toMatch(/Zet hem neer op een open, bewerkbaar/);
    expect(neerzetMelding("scan.TIFF")).toMatch(/TIFF-afbeeldingen worden niet ondersteund/);
    expect(neerzetMelding("setup.exe")).toMatch(/\.exe wordt niet ondersteund/);
    expect(neerzetMelding("LEESMIJ")).toMatch(/niet ondersteund/);
  });
});
