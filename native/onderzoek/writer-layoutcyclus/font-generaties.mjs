// Onderzoek: geobserveerde fontaanroepen; geen glyph-, layout- of framecertificaat.
export function maakFontGeneraties() {
  const eigenaars = new WeakMap(), sets = new WeakMap(), vluchten = new WeakMap(), leases = new WeakMap();
  const object = x => x !== null && (typeof x === 'object' || typeof x === 'function');
  const aanvraagId = r => { try { return object(r) && Number.isSafeInteger(r.id) && r.id >= 0 ? r.id : null; } catch { return null; } };
  const aanvraagGelijk = set => aanvraagId(set.aanvraag) === set.id;
  const lees = owner => object(owner) ? eigenaars.get(owner) : null;
  const intrekken = s => {
    s.generatie = Symbol('fonts'); s.nummer++; s.bekend = false;
    if (s.set) s.set.actief = false;
    s.set = null; s.vlucht = null;
  };
  const bytesGelijk = (a,b) => a instanceof Uint8Array && b instanceof Uint8Array && a.length === b.length && a.every((v,i) => v === b[i]);
  const kopie = f => {
    if (f instanceof Uint8Array && f.length > 0) return f.slice();
    if (object(f) && Number.isSafeInteger(f.substituteOf) && f.substituteOf >= 0 && typeof f.family === 'string' && f.family.length > 0)
      return Object.freeze({ substituteOf: f.substituteOf, family: f.family });
    throw new TypeError('Onbekende fontbeschrijving');
  };
  return Object.freeze({
    registreer(owner) {
      if (!object(owner)) return false;
      if (!eigenaars.has(owner)) eigenaars.set(owner, { generatie: Symbol('fonts-onbekend'), nummer: 0, bekend: false, gestopt: false, set: null, vlucht: null });
      return !lees(owner).gestopt;
    },
    beginVolledig(owner, aanvraag, fonts) {
      const s = lees(owner); if (!s || s.gestopt) return null;
      const bezig = !!s.vlucht; intrekken(s);
      const id = aanvraagId(aanvraag);
      if (bezig || id === null || !Array.isArray(fonts)) return null;
      let verwacht;
      try { verwacht = fonts.map(kopie); } catch { return null; }
      const token = Object.freeze({}), set = { s, aanvraag, id, verwacht, positie: -1, ids: [], actief: true, token };
      sets.set(token, set); s.set = set; return token;
    },
    beginAanroep(owner, aanvraag, methode, args) {
      const s = lees(owner); if (!s || s.gestopt) return null;
      const set = s.set;
      if (!set?.actief || s.vlucht || aanvraag !== set.aanvraag || !aanvraagGelijk(set) || !Array.isArray(args)) { intrekken(s); return null; }
      const f = set.verwacht[set.positie];
      const klopt = set.positie === -1 ? methode === 'clearFonts' && args.length === 0 :
        f instanceof Uint8Array ? methode === 'registerFont' && args.length === 1 && bytesGelijk(args[0],f) :
        !!f && methode === 'registerSubstituteFont' && args.length === 2 && args[0] === f.substituteOf && args[1] === f.family && set.ids.includes(f.substituteOf);
      if (!klopt) { intrekken(s); return null; }
      const token = Object.freeze({}); vluchten.set(token, { s, set, methode }); s.vlucht = token; return token;
    },
    eindeAanroep(token, resultaat, gelukt) {
      const v = object(token) && vluchten.get(token); if (!v) return false;
      const { s, set, methode } = v;
      if (s.gestopt) return false;
      if (!set.actief || !aanvraagGelijk(set) || s.set !== set || s.vlucht !== token || gelukt !== true ||
          (methode === 'clearFonts' ? resultaat !== undefined : !Number.isSafeInteger(resultaat) || resultaat < 0)) {
        intrekken(s); return false;
      }
      s.vlucht = null;
      if (methode !== 'clearFonts') set.ids.push(resultaat);
      set.positie++; return true;
    },
    eindeVolledig(token) {
      const set = object(token) && sets.get(token); if (!set) return null;
      const s = set.s;
      if (s.gestopt) return null;
      if (!set.actief || !aanvraagGelijk(set) || s.set !== set || s.vlucht || set.positie !== set.verwacht.length) { intrekken(s); return null; }
      set.actief = false; s.set = null; s.bekend = true;
      const lease = Object.freeze({}); leases.set(lease, { s, set, generatie: s.generatie }); return lease;
    },
    actueel(lease) {
      const l = object(lease) && leases.get(lease);
      if (!l || l.s.gestopt || !l.s.bekend || l.s.set || l.s.vlucht || l.s.generatie !== l.generatie) return false;
      if (!aanvraagGelijk(l.set)) { intrekken(l.s); return false; }
      return true;
    },
    onbekend(owner) { const s = lees(owner); if (!s || s.gestopt) return false; intrekken(s); return true; },
    lees(owner) { const s = lees(owner); return s ? Object.freeze({ bekend: s.bekend, gestopt: s.gestopt, generatie: s.nummer, reeks: !!s.set, aanroep: !!s.vlucht, certified: false }) : null; },
    stop(owner) { const s = lees(owner); if (!s || s.gestopt) return false; intrekken(s); s.gestopt = true; return true; },
  });
}
