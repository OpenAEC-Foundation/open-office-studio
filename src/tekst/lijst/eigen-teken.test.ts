import { describe, expect, it } from "vitest";
import { abstractNumXml, leesNummering, sjabloon } from "./nummering";
import { planLijst } from "./plan";

describe("eigen opsommingsteken en inspringing per niveau (#46)", () => {
  it("maakt een opsomming van één eigen teken", () => {
    const s = sjabloon("teken:→")!;
    expect(s.soort).toBe("opsomming");
    expect(s.niveaus[0]).toEqual({ numFmt: "bullet", lvlText: "→", font: "Arial" });
    expect(s.niveaus[1].lvlText).toBe("○");
    expect(sjabloon("teken:😀")?.niveaus[0].lvlText).toBe("😀");
    expect(sjabloon("teken:ab")).toBeUndefined();
    expect(sjabloon("teken: ")).toBeUndefined();
    expect(sjabloon("teken:")).toBeUndefined();
    expect(abstractNumXml(sjabloon("teken:&")!, 0)).toContain('<w:lvlText w:val="&amp;"/>');
  });

  it("schrijft de inspringing per niveau, standaard 720 twips", () => {
    const s = sjabloon("num:1.")!;
    const links = (xml: string) => [...xml.matchAll(/w:left="(\d+)"/g)].map((m) => Number(m[1]));
    expect(links(abstractNumXml(s, 0)).slice(0, 3)).toEqual([720, 1440, 2160]);
    expect(links(abstractNumXml({ ...s, inspringing: 567 }, 0)).slice(0, 3)).toEqual([567, 1134, 1701]);
  });

  it("geeft teken en inspringing door in het plan", () => {
    const alle = [{ paraId: "a", properties: {} }];
    const plan = planLijst(alle, 0, 0, { sjabloon: "teken:→", inspringing: 567 }, leesNummering(null));
    expect(plan.pakket).toMatchObject({ soort: "sjabloon", sjabloon: { id: "teken:→", inspringing: 567 } });
    expect(planLijst(alle, 0, 0, { sjabloon: "teken:•" }, leesNummering(null)).pakket).not.toHaveProperty("sjabloon.inspringing");
  });
});
