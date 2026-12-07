// Uitvoeren na de bestaande wachtrijwaarnemer in de private Writer-proef.
(() => {
  const descriptor = Object.getOwnPropertyDescriptor(window, "fetch");
  if (!descriptor?.configurable || typeof descriptor.value !== "function") {
    throw Error("fetch kan niet worden waargenomen");
  }
  const doel = window.__TAURI_INTERNALS__.convertFileSrc("writer_tekst_voorbereiden", "ipc");
  const einde = window.__wachtrijFaseEinde;
  const herstel = window.__wachtrijHerstel;
  let batches = [];
  let overloop = 0;
  let bezig = 0;

  function waarnemen(url, opties) {
    const start = performance.now();
    const belofte = Reflect.apply(descriptor.value, this, arguments);
    if (String(url) !== doel) return belofte;
    if (batches.length >= 1024) {
      overloop++;
      return belofte;
    }
    const { aanvraag } = JSON.parse(opties.body);
    const batch = {
      start, id: aanvraag.requestId, schema: aanvraag.schema,
      lengte: aanvraag.text.length, positie: aanvraag.position.offset,
      ascii: /^[\x00-\x7f]+$/.test(aanvraag.text),
    };
    batches.push(batch);
    bezig++;
    // Dezelfde Promise en Response blijven bij de aanroeper. Alleen headers gereed.
    belofte.then(response => {
      batch.antwoord = performance.now();
      batch.status = response.status;
      bezig--;
    }, () => {
      batch.mislukt = true;
      bezig--;
    });
    return belofte;
  }

  Object.defineProperty(window, "fetch", { ...descriptor, value: waarnemen });
  window.__wachtrijFaseEinde = () => {
    const fase = einde();
    if (bezig || overloop) throw Error("Onvolledige IPC-waarneming");
    fase.batches = batches;
    batches = [];
    return fase;
  };
  window.__wachtrijHerstel = () => {
    if (window.fetch !== waarnemen) throw Error("fetch is intussen vervangen");
    Object.defineProperty(window, "fetch", descriptor);
    window.__wachtrijFaseEinde = einde;
    window.__wachtrijHerstel = herstel;
    return { ...herstel(), fetch_hersteld: window.fetch === descriptor.value };
  };
})()
