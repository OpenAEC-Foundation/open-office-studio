// Onderzoek: aangeleverde callwaarnemingen; geen native hookdetector of framecertificaat.
export function maakSelectieGeneraties() {
  const eigenaars = new WeakMap(), tickets = new WeakMap(), leases = new WeakMap();
  let volgend = 0;
  const object = x => x !== null && (typeof x === 'object' || typeof x === 'function');
  const lees = owner => object(owner) ? eigenaars.get(owner) : null;
  const veld = (o,k) => {
    const d = Object.getOwnPropertyDescriptor(o,k);
    if (!d) return undefined;
    if (!('value' in d)) throw new TypeError('Actieve contextvelden zijn onbekend');
    return d.value;
  };
  const aanvraag = r => {
    try {
      if (!object(r)) return null;
      const id = veld(r,'id'), type = veld(r,'type');
      return Number.isSafeInteger(id) && id >= 0 && typeof type === 'string' && type.length > 0 ? { id, type } : null;
    } catch { return null; }
  };
  const selectieUitArgs = args => {
    try {
      if (!Array.isArray(args) || veld(args,'length') !== 5) return null;
      for (let i=0;i<5;i++) veld(args,String(i));
      const [story, begin, beginOffset, eind, eindOffset] = args;
      if (![story, begin, eind].every(x => typeof x === 'string' && x.length > 0) ||
          ![beginOffset, eindOffset].every(x => Number.isSafeInteger(x) && x >= 0)) return null;
      return Object.freeze({ anchor: Object.freeze({ story, paraId: begin, offset: beginOffset }),
        head: Object.freeze({ story, paraId: eind, offset: eindOffset }) });
    } catch { return null; }
  };
  const gelijk = (a,b) => object(a) && object(b) && ['anchor','head'].every(k => {
    const p = veld(a,k), q = veld(b,k);
    return object(p) && object(q) && ['story','paraId','offset'].every(v => veld(p,v) === veld(q,v));
  });
  const setterContext = (r, a, selectie) => {
    try {
      if (!['sync','applyInput','applyDelete'].includes(a.type)) return null;
      const container = a.type === 'sync' ? veld(r,'snapshot') : r;
      if (!object(container) || a.type === 'sync' && veld(container,'workerAuthoritative') === true) return null;
      const bron = veld(container,'selection');
      if (!gelijk(bron, selectie)) return null;
      return { container, selectieBron: bron, anchorBron: veld(bron,'anchor'), headBron: veld(bron,'head') };
    } catch { return null; }
  };
  const contextGelijk = v => {
    const a = aanvraag(v.aanvraag);
    if (!a || a.id !== v.id || a.type !== v.type) return false;
    if (v.soort !== 'setter') return true;
    const c = setterContext(v.aanvraag, a, v.selectie);
    return !!c && ['container','selectieBron','anchorBron','headBron'].every(k => c[k] === v[k]);
  };
  const nativeGelijk = (tekst, verwacht) => {
    try { return typeof tekst === 'string' && gelijk(JSON.parse(tekst), verwacht); } catch { return false; }
  };
  const ontkoppel = v => {
    if (!v) return;
    for (const k of ['aanvraag','args','selectie','container','selectieBron','anchorBron','headBron']) delete v[k];
  };
  const intrekken = s => {
    // Vervallen leases hoeven de aanvraag en bijbehorende buffers niet te bewaren.
    if (s.lease) ontkoppel(leases.get(s.lease));
    s.generatie = Symbol('selectie'); s.nummer++; s.bekend = false; s.lease = null; s.selectie = null;
  };
  const vergrendel = s => {
    if (!s || s.gestopt) return;
    intrekken(s); if (s.vlucht) ontkoppel(tickets.get(s.vlucht)); s.vergrendeld = true; s.vlucht = null;
  };
  const gereed = s => !!s && !s.gestopt && !s.vergrendeld && !s.vlucht;
  const controleer = s => {
    if (!gereed(s) || !s.bekend) return false;
    const l = leases.get(s.lease);
    if (!l || !contextGelijk(l) || !gelijk(selectieUitArgs(l.args), l.selectie)) { intrekken(s); return false; }
    return true;
  };
  const begin = (owner, bericht, soort, args) => {
    const s = lees(owner);
    if (!s || s.gestopt || s.vergrendeld) return null;
    if (s.vlucht) { vergrendel(s); return null; }
    intrekken(s);
    const a = aanvraag(bericht), selectie = soort === 'setter' ? selectieUitArgs(args) : null;
    // Een geweigerde beginmelding kan een niet meer te volgen native vlucht betekenen.
    const c = a && soort === 'setter' && selectie ? setterContext(bericht, a, selectie) : null;
    if (!a || soort === 'setter' && !c) { vergrendel(s); return null; }
    const token = Object.freeze({}), v = { s, aanvraag: bericht, ...a, ...c, soort, args, selectie, gesloten: false };
    tickets.set(token, v); s.vlucht = token; return token;
  };
  const sluit = (token, owner, bericht, soort) => {
    const v = object(token) && tickets.get(token), s = lees(owner);
    if (!v) {
      if (s && !s.gestopt) { if (s.vlucht) vergrendel(s); else intrekken(s); }
      return null;
    }
    if (v.s.gestopt) { if (s !== v.s) vergrendel(s); return null; }
    if (v.gesloten || v.s.vergrendeld || s !== v.s || v.aanvraag !== bericht || v.soort !== soort ||
        v.s.vlucht !== token || !contextGelijk(v)) {
      vergrendel(v.s); if (s !== v.s) vergrendel(s); return null;
    }
    const gesloten = { ...v }; v.gesloten = true; v.s.vlucht = null; ontkoppel(v); return gesloten;
  };
  return Object.freeze({
    registreer(owner) {
      if (!object(owner)) return false;
      if (!eigenaars.has(owner)) eigenaars.set(owner, { id: ++volgend, nummer: 0, generatie: Symbol('selectie-onbekend'),
        bekend: false, selectie: null, lease: null, vlucht: null, gestopt: false, vergrendeld: false });
      const s = lees(owner); return !s.gestopt && !s.vergrendeld;
    },
    beginSetter(owner, bericht, args) { return begin(owner, bericht, 'setter', args); },
    eindeSetter(token, owner, bericht, resultaat, nativeSelectie, gelukt) {
      const v = sluit(token, owner, bericht, 'setter'); if (!v) return null;
      if (gelukt !== true || resultaat !== undefined || !gelijk(selectieUitArgs(v.args), v.selectie) ||
          !nativeGelijk(nativeSelectie, v.selectie)) return null;
      const lease = Object.freeze({});
      leases.set(lease, { ...v, generatie: v.s.generatie });
      v.s.bekend = true; v.s.selectie = v.selectie; v.s.lease = lease; return lease;
    },
    beginMutatie(owner, bericht) { return begin(owner, bericht, 'mutatie'); },
    eindeMutatie(token, owner, bericht) { return !!sluit(token, owner, bericht, 'mutatie'); },
    actueel(lease) {
      const l = object(lease) && leases.get(lease);
      return !!l && l.s.lease === lease && l.s.generatie === l.generatie && controleer(l.s);
    },
    onbekend(owner) {
      const s = lees(owner); if (!s || s.gestopt || s.vergrendeld) return false;
      if (s.vlucht) vergrendel(s); else intrekken(s); return true;
    },
    lees(owner) {
      const s = lees(owner); if (!s) return null;
      const bekend = controleer(s);
      return Object.freeze({ eigenaar: s.id, generatie: s.nummer, bekend, selectie: bekend ? s.selectie : null,
        aanroep: s.vlucht ? tickets.get(s.vlucht).soort : null, gestopt: s.gestopt, vergrendeld: s.vergrendeld, certified: false });
    },
    stop(owner) {
      const s = lees(owner); if (!s || s.gestopt) return false;
      intrekken(s); if (s.vlucht) ontkoppel(tickets.get(s.vlucht)); s.vlucht = null; s.gestopt = true; return true;
    },
  });
}
