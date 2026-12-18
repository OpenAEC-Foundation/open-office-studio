import { afterEach, expect, it, vi } from "vitest";
import { dependencies } from "../../package.json";
import { docsHost } from "../docsHost";
import { officeHost, type HostSamenKamer } from "../host";
import { verbindKamer, type SamenStand } from "./samen";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// Een late deelnemer zou bij toelating meteen de gedeelde stand kunnen lezen.
function bezetteKamer(engineVersion?: string) {
  const leesStand = vi.fn(() => new Uint8Array([1, 2, 3]));
  const leesTransport = vi.fn(() => ({
    connect: vi.fn(), disconnect: vi.fn(), send: () => true, onEvent: () => () => {},
  }));
  const kamer: HostSamenKamer = {
    ...(engineVersion === undefined ? {} : { engineVersion }),
    kamer: "gedeeld", recht: "schrijven", leden: 2, gebruiker: { naam: "Test" },
    get stand() { return leesStand(); },
    get transport() { return leesTransport(); },
    opLeden: vi.fn(() => () => {}), opVerbinding: vi.fn(() => () => {}), stop: vi.fn(),
  };
  return { kamer, leesStand, leesTransport };
}

for (const soort of ["docx", "xlsx", "pptx"] as const) {
  it.each(["Docs", "Office"])("weigert bij %s een afwijkende " + soort + "-versie vóór vrijgave van updates (#395)", async route => {
    vi.useFakeTimers();
    const { kamer, leesStand, leesTransport } = bezetteKamer("999.0.0");
    const kom = vi.fn(async () => kamer);
    const docs = route === "Docs";
    const id = docs ? "doc-1" : undefined;
    vi.stubGlobal("window", { openaecHost: {
      save: vi.fn(), samen: { kom },
      ...(docs ? { list: vi.fn(), open: vi.fn() } : {}),
    } });
    const host = docsHost();
    expect(!!host).toBe(docs);
    const samen = host ? host.samen : officeHost()?.samen;
    expect(samen).toBeDefined();
    const meld = vi.fn<(stand: SamenStand) => void>();
    const naam = "gedeeld." + soort;
    const stop = verbindKamer(samen!, naam, soort, id, meld);
    await vi.advanceTimersByTimeAsync(0);
    expect(kom.mock.calls).toEqual([[naam, { id, soort, engineVersion: dependencies[`@betteroffice/${soort}`] }]]);
    expect(meld.mock.calls).toEqual([[{ status: "geweigerd", reden: "version" }]]);
    expect(kamer.stop).toHaveBeenCalledOnce();
    expect(leesStand).not.toHaveBeenCalled();
    expect(leesTransport).not.toHaveBeenCalled();
    expect(kamer.opLeden).not.toHaveBeenCalled();
    expect(kamer.opVerbinding).not.toHaveBeenCalled();
    stop();
    expect(kamer.stop).toHaveBeenCalledOnce();
  });
}

it.each([dependencies["@betteroffice/docx"], undefined])("behoudt zonder Docs-id de compatibele hostkamer met versie %s", async versie => {
  vi.useFakeTimers();
  const { kamer } = bezetteKamer(versie);
  const meld = vi.fn<(stand: SamenStand) => void>();
  const stop = verbindKamer({ kom: async () => kamer }, "test.docx", "docx", undefined, meld);
  await vi.advanceTimersByTimeAsync(0);
  expect(meld).toHaveBeenCalledOnce();
  const stand = meld.mock.calls[0][0];
  expect(stand.status).toBe("samen");
  if (stand.status === "samen") expect(stand.kamer).toBe(kamer);
  expect(kamer.stop).not.toHaveBeenCalled();
  stop();
  expect(kamer.stop).toHaveBeenCalledOnce();
});

it("laat een laat antwoord van de vorige kamer de versieweigering niet overschrijven (#395)", async () => {
  vi.useFakeTimers();
  const oud = bezetteKamer(dependencies["@betteroffice/docx"]);
  const nieuw = bezetteKamer("999.0.0");
  let antwoord!: (kamer: HostSamenKamer) => void;
  const wacht = new Promise<HostSamenKamer>(klaar => { antwoord = klaar; });
  const kom = vi.fn().mockReturnValueOnce(wacht).mockResolvedValueOnce(nieuw.kamer);
  const meld = vi.fn<(stand: SamenStand) => void>();
  const verlaat = verbindKamer({ kom }, "test.docx", "docx", "oud", meld);
  await vi.advanceTimersByTimeAsync(0);
  expect(kom).toHaveBeenCalledOnce();
  verlaat();
  const stop = verbindKamer({ kom }, "test.docx", "docx", "nieuw", meld);
  await vi.advanceTimersByTimeAsync(0);
  expect(meld.mock.calls).toEqual([[{ status: "geweigerd", reden: "version" }]]);
  antwoord(oud.kamer);
  await vi.runAllTimersAsync();
  stop();
  expect(meld).toHaveBeenCalledOnce();
  for (const { kamer, leesStand, leesTransport } of [oud, nieuw]) {
    expect(kamer.stop).toHaveBeenCalledOnce();
    expect(leesStand).not.toHaveBeenCalled();
    expect(leesTransport).not.toHaveBeenCalled();
  }
});

it("geeft een specifieke versiemelding met hersteladvies, ook bij Engelse terugval (#395)", async () => {
  const { default: i18n, laadTaal } = await import("../i18n/config");
  await Promise.all([laadTaal("nl"), laadTaal("ar")]);
  const tekst = (lng: string) => i18n.t("collaboration.version", { ns: "shell", lng });
  expect(tekst("nl")).toMatch(/verschillende editorversies.*Werk Office bij/i);
  expect(tekst("en")).toMatch(/different editor versions.*Update Office/i);
  expect(tekst("ar")).not.toBe("collaboration.version");
  expect(tekst("ar").trim()).not.toBe("");
  if (!i18n.getResource("ar", "shell", "collaboration.version")) {
    expect(tekst("ar")).toBe(tekst("en"));
  }
});
