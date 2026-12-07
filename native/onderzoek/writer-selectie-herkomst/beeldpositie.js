(() => {
  const root = document.querySelector(".office-tabpaneel:not([hidden]) .office-tekst");
  const vlak = root.querySelector(".docx-editor__scroll-container");
  const paginas = [...root.querySelectorAll(".canvas-pages__column > .canvas-page")];
  const laatste = paginas.at(-1);
  if (!vlak || !laatste) throw Error("Paginavlak ontbreekt");
  const rect = el => {
    const {x, y, width, height} = el.getBoundingClientRect();
    return {x, y, width, height};
  };
  return {
    top: vlak.scrollTop, maximaal: vlak.scrollHeight - vlak.clientHeight, vlak: rect(vlak),
    paginas: paginas.length, laatste: rect(laatste), versie: sessie().version(), selectie: sessie().selection()
  };
})()
