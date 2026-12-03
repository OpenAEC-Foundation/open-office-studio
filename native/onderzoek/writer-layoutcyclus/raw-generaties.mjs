// Alleen geobserveerde native grenzen; geen detector voor ontbrekende hooks of framebewijs.
export function maakRawGeneraties() {
  const eigenaars = new WeakMap(), invoer = new WeakMap(), resets = new WeakMap(), vluchten = new WeakMap(), layouts = new WeakMap(), frames = new WeakMap();
  let volgend = 0;
  const object = x => x !== null && (typeof x === "object" || typeof x === "function");
  const lees = owner => object(owner) ? eigenaars.get(owner) : null;
  const veilig = s => !!s && !s.gestopt && !s.onbekend && !s.resetVlucht;
  const snapshot = s => s ? Object.freeze({ eigenaar: s.id, reset: s.resetNummer, layout: s.layoutNummer, frameBasis: s.frameNummer,
    fase: s.gestopt ? "gestopt" : s.onbekend ? "onbekend" : s.resetVlucht ? "reset" : s.vlucht ? "layout" : "gereed", certified: false }) : null;
  return Object.freeze({
    registreer(owner) {
      if (!object(owner)) return null;
      if (!eigenaars.has(owner)) eigenaars.set(owner, { id: ++volgend, reset: Symbol("raw-reset"), resetNummer: 0, layoutNummer: 0, frameNummer: 0, frame: Symbol("framebasis"),
        resetVlucht: null, vlucht: null, layout: null, onbekend: false, gestopt: false });
      return snapshot(lees(owner));
    },
    invoer(owner) {
      const s = lees(owner); if (!veilig(s)) return null;
      const token = Object.freeze({}); invoer.set(token, { s, reset: s.reset }); return token;
    },
    invoerActueel(token) {
      const r = object(token) && invoer.get(token);
      return !!r && veilig(r.s) && r.s.reset === r.reset;
    },
    beginReset(owner) {
      const s = lees(owner); if (!s || s.gestopt) return null;
      s.reset = Symbol("raw-reset"); s.resetNummer++; s.layout = null; s.vlucht = null;
      if (s.resetVlucht) s.onbekend = true;
      const token = Object.freeze({}); s.resetVlucht = token;
      resets.set(token, { s, reset: s.reset, verbruikt: false }); return token;
    },
    eindeReset(token) {
      const r = object(token) && resets.get(token);
      if (!r || r.verbruikt || r.s.gestopt || r.s.onbekend || r.s.resetVlucht !== token || r.s.reset !== r.reset) return false;
      r.verbruikt = true; r.s.resetVlucht = null; return true;
    },
    beginLayout(owner) {
      const s = lees(owner); if (!veilig(s)) return null;
      const token = Object.freeze({}); s.layout = null; s.vlucht = token; s.layoutNummer++;
      vluchten.set(token, { s, reset: s.reset, verbruikt: false }); return token;
    },
    eindeLayout(token) {
      const r = object(token) && vluchten.get(token);
      if (!r || r.verbruikt || !veilig(r.s) || r.s.vlucht !== token || r.s.reset !== r.reset) return null;
      r.verbruikt = true; r.s.vlucht = null;
      const lease = Object.freeze({}); r.s.layout = lease;
      layouts.set(lease, { s: r.s, reset: r.reset }); return lease;
    },
    layoutActueel(lease) {
      const r = object(lease) && layouts.get(lease);
      return !!r && veilig(r.s) && !r.s.vlucht && r.s.reset === r.reset && r.s.layout === lease;
    },
    frameBasisReset(owner) {
      const s = lees(owner); if (!s || s.gestopt || s.onbekend) return false;
      s.frame = Symbol("framebasis"); s.frameNummer++; return true;
    },
    frameContext(owner, lease) {
      const r = object(lease) && layouts.get(lease), s = lees(owner);
      if (!r || r.s !== s || !veilig(s) || s.vlucht || s.reset !== r.reset || s.layout !== lease) return null;
      const token = Object.freeze({}); frames.set(token, { s, lease, reset: r.reset, frame: s.frame }); return token;
    },
    frameActueel(token) {
      const r = object(token) && frames.get(token);
      return !!r && veilig(r.s) && !r.s.vlucht && r.s.reset === r.reset && r.s.frame === r.frame && r.s.layout === r.lease;
    },
    stop(owner) {
      const s = lees(owner); if (!s) return false;
      s.gestopt = true; s.reset = Symbol("raw-einde"); s.layout = null; s.vlucht = null; return true;
    },
    lees(owner) { return snapshot(lees(owner)); },
  });
}
