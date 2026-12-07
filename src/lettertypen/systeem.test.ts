import { afterEach, expect, it, vi } from "vitest";
import { CSS_TIJDSLIMIET } from "./catalogus";
import { systeemLettertypeBytes } from "./systeem";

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
  invoke.mockImplementationOnce(() => new Promise(() => {}));
  const traag = systeemLettertypeBytes("Delayed file", false, false);
  expect(systeemLettertypeBytes("Delayed file", false, false)).toBe(traag);
  await vi.advanceTimersByTimeAsync(CSS_TIJDSLIMIET);
  await expect(traag).resolves.toBeNull();

  const bytes = Uint8Array.of(0, 1, 0, 0).buffer;
  invoke.mockResolvedValueOnce(bytes);
  await expect(systeemLettertypeBytes("Delayed file", false, false)).resolves.toBe(bytes);
  await expect(systeemLettertypeBytes("Delayed file", false, false)).resolves.toBe(bytes);
  expect(invoke).toHaveBeenCalledTimes(2);
});
