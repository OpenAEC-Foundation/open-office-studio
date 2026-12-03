// Onderzoeksmodel: de native producent moet de bewijzen en generatietokens leveren.
// Dit model maakt zelf geen bron-, layout- of pixelcertificaat.
const eigenaren = ["document", "sessie", "worker"];
const generaties = [
  "load",
  "generatie",
  "bron",
  "omgeving",
  "fonts",
  "media",
  "preview",
  "reserveringen",
  "viewport",
];
const waarden = ["layoutInput", "extras"];
const velden = [...eigenaren, ...generaties, ...waarden];
const object = (x) =>
  x !== null && (typeof x === "object" || typeof x === "function");

export function maakLayoutcyclus({
  lees,
  controleerLayout,
  controleerFrame,
  controleerPayload,
}) {
  if (
    [lees, controleerLayout, controleerFrame, controleerPayload].some(
      (x) => typeof x !== "function",
    )
  )
    throw new TypeError(
      "Leesfunctie en alle drie bewijscontroles zijn verplicht",
    );
  let actief = null;
  const taken = new WeakMap();
  const capture = () => {
    try {
      const input = lees(),
        s = Object.fromEntries(velden.map((k) => [k, input?.[k]]));
      if (
        !eigenaren.every((k) => object(s[k])) ||
        !generaties.every((k) => typeof s[k] === "symbol") ||
        !waarden.every((k) => typeof s[k] === "string" && s[k].length > 0)
      )
        return null;
      return Object.freeze(s);
    } catch {
      return null;
    }
  };
  const einde = (t, reden) => {
    t.fase = "afgesloten";
    t.reden = reden;
    t.layout = null;
    t.frame = null;
    if (actief === t) actief = null;
  };
  const geldig = (token, fase) => {
    const t = object(token) ? taken.get(token) : null;
    if (!t || actief !== t || t.fase !== fase) return null;
    const nu = capture();
    if (!nu || !velden.every((k) => nu[k] === t.capture[k])) {
      einde(t, "binding-veranderd");
      return null;
    }
    return t;
  };
  const overgang = (token, van, naar, bewijs, controle, veld) => {
    const t = geldig(token, van);
    if (!t) return false;
    let aanvaard;
    try {
      aanvaard = controle(bewijs, t.capture, t.layout);
    } catch (fout) {
      einde(t, "bewijsfout");
      throw fout;
    }
    // Een verifier mag de cyclus herintreden; controleer ook daarna de binding.
    if (aanvaard !== true || geldig(token, van) !== t) {
      if (actief === t) einde(t, "bewijs-afgewezen");
      return false;
    }
    if (veld) t[veld] = bewijs;
    t.fase = naar;
    return true;
  };
  const bewijsActueel = (token, t) => {
    for (const controle of [
      () => controleerLayout(t.layout, t.capture),
      () => controleerFrame(t.frame, t.capture, t.layout),
    ]) {
      let aanvaard;
      try {
        aanvaard = controle();
      } catch (fout) {
        einde(t, "bewijsfout");
        throw fout;
      }
      if (aanvaard !== true || geldig(token, "frame-klaar") !== t) {
        if (actief === t) einde(t, "bewijs-afgewezen");
        return false;
      }
    }
    return true;
  };
  return Object.freeze({
    begin() {
      if (actief) einde(actief, "vervangen");
      const s = capture();
      if (!s) return null;
      const token = Object.freeze({});
      const t = {
        capture: s,
        fase: "font-wacht",
        reden: null,
        layout: null,
        frame: null,
      };
      taken.set(token, t);
      actief = t;
      return token;
    },
    fontKlaar(token) {
      const t = geldig(token, "font-wacht");
      if (!t) return false;
      t.fase = "font-klaar";
      return true;
    },
    startLayout(token) {
      const t = geldig(token, "font-klaar");
      if (!t) return false;
      t.fase = "layout-wacht";
      return true;
    },
    layoutKlaar(token, bewijs) {
      return overgang(
        token,
        "layout-wacht",
        "layout-klaar",
        bewijs,
        controleerLayout,
        "layout",
      );
    },
    startFrame(token) {
      const t = geldig(token, "layout-klaar");
      if (!t) return false;
      t.fase = "frame-wacht";
      return true;
    },
    frameKlaar(token, bewijs) {
      return overgang(
        token,
        "frame-wacht",
        "frame-klaar",
        bewijs,
        controleerFrame,
        "frame",
      );
    },
    publiceer(token, voorbereiden, commit) {
      const t = geldig(token, "frame-klaar");
      if (!t) return false;
      if (typeof voorbereiden !== "function" || typeof commit !== "function")
        throw new TypeError("Synchrone voorbereiding en commit zijn verplicht");
      if (!bewijsActueel(token, t)) return false;
      let payload;
      try {
        payload = voorbereiden(t.frame, t.capture);
        if (payload?.then !== undefined) {
          einde(t, "asynchrone-voorbereiding");
          return false;
        }
      } catch (fout) {
        einde(t, "voorbereidingsfout");
        throw fout;
      }
      if (geldig(token, "frame-klaar") !== t) return false;
      let payloadGeldig;
      try {
        payloadGeldig = controleerPayload(payload, t.capture, t.frame);
      } catch (fout) {
        einde(t, "payloadfout");
        throw fout;
      }
      if (payloadGeldig !== true) {
        einde(t, "payload-afgewezen");
        return false;
      }
      if (geldig(token, "frame-klaar") !== t || !bewijsActueel(token, t))
        return false;
      // Verbruik vóór de externe callback: ook herintreding kan niet dubbel publiceren.
      einde(t, "gepubliceerd");
      commit(payload);
      return true;
    },
    annuleer(reden = "geannuleerd") {
      if (actief) einde(actief, reden);
    },
    status(token) {
      const t = object(token) ? taken.get(token) : null;
      return t ? { fase: t.fase, reden: t.reden, actief: actief === t } : null;
    },
  });
}
