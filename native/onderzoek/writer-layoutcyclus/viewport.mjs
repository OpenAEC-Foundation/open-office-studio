// Onderzoek: geobserveerde venstergrenzen, geen layout- of framecertificaat.
export function maakViewportBinding({ lees, abonneer }) {
  if (typeof lees !== 'function' || typeof abonneer !== 'function')
    throw new TypeError('Viewportlezer en abonnement vereist');
  let gestopt = false, token = Symbol('viewport'), waarde = null, nummer = 0;
  const roteer = () => { token = Symbol('viewport'); nummer++; };
  const neem = () => {
    if (gestopt) return null;
    let nu;
    try {
      const x = lees();
      nu = { breedte: x.breedte, hoogte: x.hoogte, schaal: x.schaal };
      if (!Object.values(nu).every(v => typeof v === 'number' && Number.isFinite(v) && v > 0)) nu = null;
    } catch { nu = null; }
    if (!nu || !waarde || Object.keys(nu).some(k => nu[k] !== waarde[k])) roteer();
    waarde = nu && Object.freeze(nu);
    return waarde ? Object.freeze({ token, nummer, ...waarde, certified: false }) : null;
  };
  const gebeurtenis = () => {
    if (gestopt) return;
    // Ook A-B-A en een gelijke maat bij een echte melding mogen niet herleven.
    roteer(); neem();
  };
  neem();
  let afmelden;
  try { afmelden = abonneer(gebeurtenis); }
  catch (fout) { gestopt = true; waarde = null; roteer(); throw fout; }
  if (typeof afmelden !== 'function') {
    gestopt = true; waarde = null; roteer();
    throw new TypeError('Afmeldfunctie vereist');
  }
  neem();
  return Object.freeze({
    lees: neem,
    stop() {
      if (gestopt) return;
      gestopt = true; waarde = null; roteer(); afmelden();
    },
  });
}
