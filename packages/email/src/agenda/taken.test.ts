import { describe, expect, it } from "vitest";
import { leesIcs, schrijfIcs } from "./ics";
import { openTaken, taakMet, voorkomens, zetAfgerond, type Afspraak } from "./model";
import { voegSamen } from "./opslag";

const taak = (deel: Partial<Afspraak>): Afspraak => ({
  id: "t@test",
  titel: "Offerte nakijken",
  heleDag: true,
  begin: "2026-12-04",
  eind: "2026-12-05",
  gewijzigd: "2026-12-01T00:00:00.000Z",
  taak: true,
  ...deel,
});
const nu = new Date("2026-12-03T09:00:00.000Z");

describe("taken", () => {
  it("het taakvenster: zonder datum geen einddatum, zonder tijd de hele dag", () => {
    const leeg = { titel: " Bellen ", datum: "", tijd: "", notitie: "", klaar: false };
    expect(taakMet(taak({ notitie: "oud" }), leeg, nu)).toEqual(taak({ titel: "Bellen", begin: "", eind: "" }));
    expect(taakMet(taak({}), { ...leeg, datum: "2026-12-10" }, nu)).toMatchObject({ heleDag: true, begin: "2026-12-10", eind: "2026-12-11" });
    expect(taakMet(taak({}), { ...leeg, datum: "2026-12-10", tijd: "14:30" }, nu)).toMatchObject({ heleDag: false, begin: "2026-12-10T14:30", eind: "2026-12-10T14:30" });
    expect(taakMet(taak({}), { ...leeg, klaar: true }, nu).afgerond).toBe(nu.toISOString());
    // Een taak die al af was, houdt haar eigen tijdstip.
    expect(taakMet(taak({ afgerond: "2026-12-02T08:00:00.000Z" }), { ...leeg, klaar: true }, nu).afgerond).toBe("2026-12-02T08:00:00.000Z");
  });

  it("afvinken en weer openzetten", () => {
    const af = zetAfgerond(taak({}), true, nu);
    expect(af).toMatchObject({ afgerond: nu.toISOString(), gewijzigd: nu.toISOString() });
    expect("afgerond" in zetAfgerond(af, false, nu)).toBe(false);
  });

  it("open taken op einddatum, zonder datum achteraan en zonder afspraken of afgeronde taken", () => {
    const lijst = [
      taak({ id: "geen", begin: "", eind: "" }),
      taak({ id: "laat", begin: "2026-12-20", eind: "2026-12-21" }),
      taak({ id: "klaar", afgerond: "2026-12-02T08:00:00.000Z" }),
      taak({ id: "vroeg", heleDag: false, begin: "2026-12-04T09:00", eind: "2026-12-04T09:00" }),
      taak({ id: "afspraak", taak: undefined }),
    ];
    expect(openTaken(lijst).map((a) => a.id)).toEqual(["vroeg", "laat", "geen"]);
  });

  it("een taak staat op de dag van haar einddatum; zonder datum nergens", () => {
    const lijst = [taak({ id: "dag" }), taak({ id: "tijd", heleDag: false, begin: "2026-12-04T23:45", eind: "2026-12-04T23:45" }), taak({ id: "geen", begin: "", eind: "" })];
    const op = (dag: number) => voorkomens(lijst, new Date(2026, 11, dag), new Date(2026, 11, dag + 1)).map((v) => v.afspraak.id);
    expect(op(4)).toEqual(["dag", "tijd"]);
    expect(op(5)).toEqual([]);
  });
});

describe("taken als VTODO", () => {
  const lijst = [
    taak({ id: "dag@test", notitie: "Regel 1\nRegel 2" }),
    taak({ id: "tijd@test", heleDag: false, begin: "2026-12-04T14:30", eind: "2026-12-04T14:30", afgerond: "2026-12-03T09:00:00.000Z" }),
    taak({ id: "geen@test", begin: "", eind: "" }),
  ];

  it("schrijft DUE, STATUS en COMPLETED", () => {
    const tekst = schrijfIcs(lijst, { zone: "Europe/Amsterdam", nu });
    expect(tekst).not.toContain("VEVENT");
    expect(tekst.match(/BEGIN:VTODO/g)).toHaveLength(3);
    expect(tekst).toContain("DUE;VALUE=DATE:20261204");
    // De lokale tijd wordt naar de gekozen zone omgerekend; het uur hangt dus af van de zone van de machine.
    expect(tekst).toMatch(/DUE;TZID=Europe\/Amsterdam:2026120[45]T\d{4}00/);
    expect(tekst).toContain("STATUS:COMPLETED\r\nCOMPLETED:20261203T090000Z");
    expect(tekst.match(/STATUS:NEEDS-ACTION/g)).toHaveLength(2);
    expect(tekst.match(/DUE/g)).toHaveLength(2);
  });

  it("komt ongewijzigd terug en telt bij opnieuw importeren als ongewijzigd", () => {
    const terug = leesIcs(schrijfIcs(lijst, { nu }));
    expect(terug.afspraken).toEqual(lijst);
    expect(voegSamen(lijst, terug.afspraken)).toMatchObject({ nieuw: 0, bijgewerkt: 0, ongewijzigd: 3 });
  });

  it("leest een taak naast een afspraak en bewaart onbekende regels", () => {
    const uit = leesIcs(
      ["BEGIN:VCALENDAR", "BEGIN:VEVENT", "UID:a@test", "DTSTART:20261204T100000", "DTEND:20261204T110000", "SUMMARY:Overleg", "END:VEVENT",
        "BEGIN:VTODO", "UID:t@test", "SUMMARY:Bellen", "DUE;VALUE=DATE:20261205", "PRIORITY:1", "COMPLETED:20261203T090000Z", "BEGIN:VALARM", "ACTION:DISPLAY", "END:VALARM", "END:VTODO", "END:VCALENDAR"].join("\r\n"),
    );
    expect(uit.afspraken.map((a) => [a.id, !!a.taak])).toEqual([["a@test", false], ["t@test", true]]);
    expect(uit.afspraken[1]).toMatchObject({ titel: "Bellen", heleDag: true, begin: "2026-12-05", eind: "2026-12-06", afgerond: "2026-12-03T09:00:00.000Z", extra: ["PRIORITY:1", "BEGIN:VALARM", "ACTION:DISPLAY", "END:VALARM"] });
    // STATUS beslist: een taak die weer open staat, is niet afgerond.
    const open = leesIcs(["BEGIN:VCALENDAR", "BEGIN:VTODO", "UID:t@test", "STATUS:NEEDS-ACTION", "COMPLETED:20261203T090000Z", "END:VTODO", "END:VCALENDAR"].join("\r\n"));
    expect(open.afspraken[0]).toMatchObject({ taak: true, begin: "", titel: "" });
    expect(open.afspraken[0].afgerond).toBeUndefined();
  });
});
