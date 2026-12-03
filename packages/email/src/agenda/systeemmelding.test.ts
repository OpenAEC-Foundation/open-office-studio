import { afterEach, describe, expect, it, vi } from "vitest";
import { toonSysteemmelding, vraagMeldingToestemming } from "./systeemmelding";

function nep(permission: NotificationPermission, antwoord: NotificationPermission = permission) {
  const getoond: [string, NotificationOptions | undefined][] = [];
  const Nep = function (this: unknown, titel: string, opties?: NotificationOptions) {
    getoond.push([titel, opties]);
  } as unknown as { permission: NotificationPermission; requestPermission: () => Promise<NotificationPermission> };
  Nep.permission = permission;
  Nep.requestPermission = vi.fn(async () => {
    Nep.permission = antwoord;
    return antwoord;
  });
  vi.stubGlobal("Notification", Nep);
  return { Nep, getoond };
}

describe("herinnering als systeemmelding (#97)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("toont een melding als dat mag, met een sleutel tegen dubbele meldingen", () => {
    const { getoond } = nep("granted");
    expect(toonSysteemmelding("Overleg", "Om 10:00", "a|2026-12-03T10:00")).toBe(true);
    expect(getoond).toEqual([["Overleg", { body: "Om 10:00", tag: "a|2026-12-03T10:00" }]]);
  });

  it("toont niets zonder toestemming of zonder meldingen", () => {
    const { getoond } = nep("denied");
    expect(toonSysteemmelding("Overleg", "Om 10:00")).toBe(false);
    expect(getoond).toEqual([]);
    vi.stubGlobal("Notification", undefined);
    expect(toonSysteemmelding("Overleg", "Om 10:00")).toBe(false);
  });

  it("vraagt alleen toestemming als er nog niet is gekozen", async () => {
    const eerst = nep("default", "granted");
    expect(await vraagMeldingToestemming()).toBe(true);
    expect(eerst.Nep.requestPermission).toHaveBeenCalledTimes(1);
    const geweigerd = nep("denied");
    expect(await vraagMeldingToestemming()).toBe(false);
    expect(geweigerd.Nep.requestPermission).not.toHaveBeenCalled();
  });
});
