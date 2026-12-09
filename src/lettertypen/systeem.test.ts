import { afterEach, expect, it, vi } from "vitest";
import { CSS_TIJDSLIMIET } from "./catalogus";
import { bekendeSysteemLettertypen, laadSysteemLettertypen, systeemLettertypeBytes } from "./systeem";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  invoke.mockReset();
});

it("laat de editor verdergaan na een verlate lettertypebron en kan opnieuw proberen", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("window", { __TAURI_INTERNALS__: {} });
  let markeerAanroep!: () => void;
  const aangeroepen = new Promise<void>(resolve => { markeerAanroep = resolve; });
  invoke.mockImplementationOnce(() => {
    markeerAanroep();
    return new Promise(() => {});
  });
  const traag = systeemLettertypeBytes("Delayed file", false, false);
  expect(systeemLettertypeBytes("Delayed file", false, false)).toBe(traag);
  await aangeroepen;
  await vi.advanceTimersByTimeAsync(CSS_TIJDSLIMIET);
  await expect(traag).resolves.toBeNull();

  const bytes = Uint8Array.of(0, 1, 0, 0).buffer;
  invoke.mockResolvedValueOnce(bytes);
  await expect(systeemLettertypeBytes("Delayed file", false, false)).resolves.toBe(bytes);
  await expect(systeemLettertypeBytes("Delayed file", false, false)).resolves.toBe(bytes);
  expect(invoke).toHaveBeenCalledTimes(2);
});


it("kan na een vastgelopen desktopinventarisatie de families alsnog ophalen", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("window", { __TAURI_INTERNALS__: {} });
  let laat!: (namen: string[]) => void;
  let markeerAanroep!: () => void;
  const aangeroepen = new Promise<void>(resolve => { markeerAanroep = resolve; });
  invoke.mockImplementationOnce(() => new Promise(resolve => {
    laat = resolve;
    markeerAanroep();
  }));
  const eerste = laadSysteemLettertypen();
  expect(laadSysteemLettertypen()).toBe(eerste);
  // De dynamische import van Tauri kan op een bezette runner langer duren.
  await aangeroepen;
  await vi.advanceTimersByTimeAsync(CSS_TIJDSLIMIET);
  await expect(eerste).resolves.toEqual([]);
  invoke.mockResolvedValueOnce(["Fresh Family"]);
  await expect(laadSysteemLettertypen()).resolves.toEqual(["Fresh Family"]);
  laat(["Stale Family"]);
  await Promise.resolve();
  expect(bekendeSysteemLettertypen()).toEqual(["Fresh Family"]);
  expect(invoke).toHaveBeenCalledTimes(2);
});
