import { afterEach, expect, it, vi } from "vitest";
import { verbindKamer, KOM_WACHTTIJD_MS, volgKamer } from "./samen";
import type { HostSamenKamer } from "../host";
import { dependencies } from "../../package.json";

afterEach(() => vi.useRealTimers());

it.each(["ander", undefined])("weigert een afwijkende of ontbrekende engineversie voor de juiste Docs-identiteit", async versie => {
  const meld = vi.fn();
  const kamer = { engineVersion: versie, stop: vi.fn() } as unknown as HostSamenKamer;
  const kom = vi.fn(async () => kamer);
  verbindKamer({ kom }, "bestand.xlsx", "xlsx", "doc-2", meld);
  await vi.waitFor(() => expect(meld).toHaveBeenCalledWith({ status: "geweigerd", reden: "version" }));
  expect(kom).toHaveBeenCalledWith("bestand.xlsx", { id: "doc-2", soort: "xlsx", engineVersion: dependencies["@betteroffice/xlsx"] });
  expect(kamer.stop).toHaveBeenCalledOnce();
});

it("laat een geweigerde sessie gesloten en opent lokaal bij expliciet ontbreken van een kamer", async () => {
  const meld = vi.fn();
  verbindKamer({ kom: async () => { throw Error("offline"); } }, "A", "docx", "1", meld);
  await vi.waitFor(() => expect(meld).toHaveBeenCalledWith({ status: "geweigerd", reden: "unavailable" }));
  verbindKamer({ kom: async () => null }, "A", "docx", "1", meld);
  await vi.waitFor(() => expect(meld).toHaveBeenCalledWith({ status: "alleen" }));
});

it("meldt een vertraagde kamer na de deadline af", async () => {
  vi.useFakeTimers();
  let vrij!: (kamer: HostSamenKamer) => void;
  const kamer = { stop: vi.fn() } as unknown as HostSamenKamer;
  const meld = vi.fn();
  verbindKamer({ kom: () => new Promise(klaar => { vrij = klaar; }) }, "A", "pptx", "1", meld);
  await vi.advanceTimersByTimeAsync(KOM_WACHTTIJD_MS);
  vrij(kamer);
  await vi.advanceTimersByTimeAsync(1);
  expect(kamer.stop).toHaveBeenCalledOnce();
  expect(meld.mock.calls).toEqual([[{ status: "geweigerd", reden: "unavailable" }]]);
});


it("weigert een werkplekkamer met een onbekend toegangsrecht", async () => {
  const meld = vi.fn();
  const kamer = {
    engineVersion: dependencies["@betteroffice/docx"], recht: "onbekend", stop: vi.fn(),
  } as unknown as HostSamenKamer;
  verbindKamer({ kom: async () => kamer }, "bestand.docx", "docx", "doc-3", meld);
  await vi.waitFor(() => expect(meld).toHaveBeenCalledWith({ status: "geweigerd", reden: "unavailable" }));
  expect(kamer.stop).toHaveBeenCalledOnce();
});

it("negeert late meldingen van een verlaten werkplekkamer", () => {
  let leden!: (aantal: number) => void;
  let verbinding!: (verbonden: boolean) => void;
  const afgemeld = vi.fn();
  const kamer = {
    opLeden: (volg: typeof leden) => { leden = volg; return afgemeld; },
    opVerbinding: (volg: typeof verbinding) => { verbinding = volg; return afgemeld; },
  };
  const aantal = vi.fn();
  const reconnect = vi.fn();
  const stop = volgKamer(kamer, aantal, reconnect);
  leden(4);
  verbinding(false);
  stop();
  leden(6);
  verbinding(true);
  expect(aantal.mock.calls).toEqual([[4]]);
  expect(reconnect.mock.calls).toEqual([[false]]);
  expect(afgemeld).toHaveBeenCalledTimes(2);
});
