// Alleen intrekking op native brongebeurtenissen; geen layout-/framecertificering.
export function maakNativeBronvolger({ annuleer, gewijzigd = () => {} }) {
  if (typeof annuleer !== "function" || typeof gewijzigd !== "function")
    throw new TypeError("Callbacks vereist");
  let actief = null,
    bron = null,
    aanvraag = 0;
  const los = (reden) => {
    const oud = actief;
    actief = null;
    bron = null;
    if (!oud) return;
    let fout,
      mislukt = false;
    try {
      annuleer(reden);
    } catch (e) {
      fout = e;
      mislukt = true;
    }
    try {
      oud.stop();
    } catch (e) {
      if (!mislukt) {
        fout = e;
        mislukt = true;
      }
    }
    if (mislukt) throw fout;
  };
  return Object.freeze({
    bind(sessie) {
      const nummer = ++aanvraag;
      los("sessie-vervangen");
      if (nummer !== aanvraag) return false;
      if (!sessie || typeof sessie.onUpdate !== "function") {
        annuleer("onbekende-mutatiebron");
        return false;
      }
      const slot = { sessie, stop: () => {} };
      actief = slot;
      bron = Symbol("native-bron");
      let stop;
      try {
        stop = sessie.onUpdate((update, oorsprong) => {
          if (actief !== slot) return;
          bron = Symbol("native-mutatie");
          annuleer("native-bronmutatie");
          // Een annuleercallback mag een andere bron binden.
          if (actief === slot) gewijzigd({ sessie, oorsprong, bron });
        });
      } catch (fout) {
        if (actief === slot) {
          actief = null;
          bron = null;
          try {
            annuleer("abonnement-mislukt");
          } catch {
            /* De oorspronkelijke abonnementsfout blijft leidend. */
          }
        }
        throw fout;
      }
      if (typeof stop !== "function") {
        if (actief === slot) {
          actief = null;
          bron = null;
          annuleer("abonnement-zonder-opruiming");
        }
        throw new TypeError("Native onUpdate moet een opruimfunctie leveren");
      }
      slot.stop = stop;
      if (actief !== slot) {
        stop();
        return false;
      }
      return true;
    },
    stop() {
      ++aanvraag;
      los("bronvolger-gestopt");
    },
    lees() {
      return actief ? Object.freeze({ sessie: actief.sessie, bron }) : null;
    },
  });
}
