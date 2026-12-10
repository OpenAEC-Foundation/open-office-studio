import { expect, it, vi } from "vitest";
import { maakKleurverdeler, metEigenKleuren, SAMEN_KLEUREN } from "./kleuren";

const paars = "#7D5260";
const deelnemer = (clientId: number, kleur = paars) => ({ clientId, kleur });

it("geeft deelnemers met dezelfde kleur ieder een eigen kleur", () => {
  const kleuren = maakKleurverdeler()([deelnemer(1), deelnemer(2), deelnemer(3)]);
  expect(new Set(kleuren.values()).size).toBe(3);
  expect(kleuren.get(1)).toBe(paars);
});

it("laat verschillende kleuren ongemoeid", () => {
  const kleuren = maakKleurverdeler()([deelnemer(1, "#0B57D0"), deelnemer(2, "#B3261E")]);
  expect([...kleuren.values()]).toEqual(["#0B57D0", "#B3261E"]);
});

it("verandert iemands kleur niet als er iemand bij komt, ook niet met een lagere client-id", () => {
  const verdeel = maakKleurverdeler();
  expect(verdeel([deelnemer(5)]).get(5)).toBe(paars);
  const kleuren = verdeel([deelnemer(2), deelnemer(5)]);
  expect(kleuren.get(5)).toBe(paars);
  expect(kleuren.get(2)).not.toBe(paars);
});

it("geeft de kleur van een vertrokken deelnemer weer vrij", () => {
  const verdeel = maakKleurverdeler();
  verdeel([deelnemer(1)]);
  expect(verdeel([deelnemer(2)]).get(2)).toBe(paars);
});

it("houdt zestien deelnemers uit elkaar en breekt niet bij meer", () => {
  const verdeel = maakKleurverdeler();
  const lijst = Array.from({ length: 16 }, (_, i) => deelnemer(i + 1));
  expect(new Set(verdeel(lijst).values()).size).toBe(SAMEN_KLEUREN.length);
  expect(verdeel([...lijst, deelnemer(17)]).get(17)).toBe(paars);
});

it("kleurt de peers van Excel en geeft cursor en afmelden door", () => {
  let meld!: (peers: never[]) => void;
  const stop = vi.fn();
  const peers = [1, 2].map(clientId => ({ clientId, user: { name: "x", color: paars }, cursor: null }));
  const bron = { peers, setCursor: vi.fn(), onAwareness: vi.fn((l: typeof meld) => { meld = l; return stop; }) };
  const gekleurd = metEigenKleuren(bron as never, "onAwareness") as unknown as typeof bron;
  expect(new Set(gekleurd.peers.map(p => p.user.color)).size).toBe(2);
  expect(gekleurd.peers).toBe(gekleurd.peers);
  expect(gekleurd.peers[0]).toMatchObject({ clientId: 1, user: { name: "x" } });
  const luisteraar = vi.fn();
  const afmelden = gekleurd.onAwareness(luisteraar);
  meld(peers as never[]);
  expect(luisteraar).toHaveBeenCalledWith(gekleurd.peers);
  gekleurd.setCursor(null);
  expect(bron.setCursor).toHaveBeenCalledWith(null);
  afmelden();
  expect(stop).toHaveBeenCalledOnce();
});

it("kleurt de peers van PowerPoint, waar de stand onder state zit", () => {
  const peers = [1, 2].map(clientId => ({ state: { clientId, user: { name: "x", color: paars } }, lastSeen: 3 }));
  const bron = { peers, setCursor: vi.fn(), onPresence: vi.fn(() => () => {}) };
  const gekleurd = metEigenKleuren(bron as never, "onPresence") as unknown as typeof bron;
  expect(new Set(gekleurd.peers.map(p => p.state.user.color)).size).toBe(2);
  expect(gekleurd.peers[1].lastSeen).toBe(3);
  expect(peers[1].state.user.color).toBe(paars);
});
