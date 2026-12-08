type Plek = { story: string; paraId: string; offset: number };
type Sessie = { version(): string };
type Meting = { scroller: HTMLElement; scrollTop: number; toetskop?: Plek };
type Venster = { top: number; bottom: number; zoom: number };

/** Volgt een toetsenbordselectie nog één keer als de doelpagina voorlopig was. */
export class Toetskop {
  private wacht: { meting: Meting; sessie: Sessie; versie: string; stop: AbortController } | null = null;

  stop() {
    this.wacht?.stop.abort();
    this.wacht = null;
  }

  toon(nieuw: Meting | null, sessie: Sessie, kop: Plek | undefined, vlak: HTMLElement,
    invoer: HTMLElement | null, behouden: boolean, voorlopig: boolean, boven: number, onder: number,
    meet: (vlak: HTMLElement) => Venster) {
    if (nieuw || behouden) this.stop();
    const wacht = this.wacht;
    const meting = nieuw ?? wacht?.meting;
    const doel = meting?.toetskop;
    if (!doel) return false;
    if (behouden || !kop || kop.story !== doel.story || kop.paraId !== doel.paraId || kop.offset !== doel.offset ||
      vlak !== meting.scroller || vlak.scrollTop !== meting.scrollTop || !invoer || vlak.ownerDocument.activeElement !== invoer ||
      (wacht && (wacht.sessie !== sessie || wacht.versie !== sessie.version()))) {
      this.stop();
      return false;
    }

    const venster = meet(vlak);
    if (boven < venster.top) vlak.scrollTop += (boven - venster.top) / venster.zoom - 24;
    else if (onder > venster.bottom) vlak.scrollTop += (onder - venster.bottom) / venster.zoom + 24;

    if (voorlopig) {
      meting.scrollTop = vlak.scrollTop;
      if (!wacht) {
        const stop = new AbortController();
        this.wacht = { meting, sessie, versie: sessie.version(), stop };
        for (const naam of ["keydown", "wheel", "pointerdown", "touchstart", "focusout"])
          vlak.ownerDocument.addEventListener(naam, () => this.stop(), { capture: true, passive: true, signal: stop.signal });
      }
    } else this.stop();
    return true;
  }
}
