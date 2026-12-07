(() => {
  const sess = sessie();
  const proto = Worker.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, "postMessage");
  const werkers = new Map();
  const regels = [];
  let fase = "installatie";
  let gemist = 0;
  function voeg(soort, velden) {
    if (regels.length >= 8000) { gemist++; return; }
    regels.push({ soort, fase, t: performance.now(), versie: String(sess.version()), ...velden });
  }
  function metadata(object) {
    if (!object || typeof object !== "object") return {};
    return Object.fromEntries(Object.entries(object).filter(([k, v]) =>
      /version|epoch|revision|^background$|^paintCaret$|^layoutReply$|^reason$|sequence|generation/i.test(k)
      && ["string", "number", "boolean"].includes(typeof v) && String(v).length < 160));
  }
  function luister(w) {
    if (werkers.has(w)) return werkers.get(w).nr;
    const nr = werkers.size + 1;
    const antwoord = ({data}) => voeg("antwoord", { nr, id: data?.id ?? null,
      ok: data?.ok ?? null, frame: !!data?.frame, info: metadata(data), frameInfo: metadata(data?.frame) });
    w.addEventListener("message", antwoord);
    werkers.set(w, { nr, antwoord });
    return nr;
  }
  function post(bericht) {
    const type = bericht?.type;
    const layout = type === "sync" || type === "buildPages" || type === "fontRequirements";
    voeg("verzoek", { nr: luister(this), id: bericht?.id ?? null, type: type ?? null,
      info: metadata(bericht), snapshot: metadata(bericht?.snapshot),
      pagina: Array.isArray(bericht?.pages) ? bericht.pages.slice(0, 100) : null,
      sleutels: layout ? Object.keys(bericht) : null,
      stapel: layout && fase !== "typen" ? new Error().stack?.slice(0, 2200) : null });
    return Reflect.apply(descriptor.value, this, arguments);
  }
  Object.defineProperty(proto, "postMessage", { ...descriptor, value: post });
  const toets = e => {
    if (fase !== "typen") voeg(e.type, { toets: e.key, shift: e.shiftKey, ctrl: e.ctrlKey });
  };
  window.addEventListener("keydown", toets, true);
  window.addEventListener("keyup", toets, true);
  window.__selectieFase = naam => {
    fase = naam;
    voeg("grens", { selectie: sess.selection() });
    return true;
  };
  window.__selectieEinde = () => {
    if (proto.postMessage !== post || gemist) throw Error("Onvolledige workeropname");
    Object.defineProperty(proto, "postMessage", descriptor);
    for (const [w, v] of werkers) w.removeEventListener("message", v.antwoord);
    window.removeEventListener("keydown", toets, true);
    window.removeEventListener("keyup", toets, true);
    delete window.__selectieFase;
    delete window.__selectieEinde;
    return { regels, gemist, hersteld: proto.postMessage === descriptor.value };
  };
  return true;
})()
