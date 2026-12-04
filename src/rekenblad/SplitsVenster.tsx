/**
 * Gesplitste weergave (#60): een tweede venster op het actieve blad, onder het
 * raster. Het schuift los van het raster en tekent dezelfde cellen via de
 * tekenlijst van de rekenkern. Klikken selecteert de cel in het raster zelf;
 * bewerken gebeurt daar.
 */
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type RefObject,
} from "react";
import { useTranslation } from "react-i18next";
import { Columns2, Rows2 } from "lucide-react";
import type { GridMeta } from "@betteroffice/xlsx";
import type { XlsxEditorApi } from "@betteroffice/xlsx-react";
import { Actie } from "../Ribbon";
import type { RekenbladLaag } from "../lint/rekenblad-laag";
import {
  SPLITS_MIN,
  begrensHoogte,
  bereikRechthoek,
  celOpPunt,
  meetRuimte,
  splitsStand,
  sporen,
  tweedeGrootte,
  volgSplitsing,
  zetSplitsing,
  type SplitsRichting,
  type Spoor,
} from "./splitsing";
import "./splitsing.css";

const GREEP = 6;
const KOPHOOGTE = 23;
// Browsers begrenzen de hoogte van een element; verder schuiven kan toch niet.
const MAX_SCHUIF = 30_000_000;

function useSplitsStand(sleutel: string) {
  return useSyncExternalStore(
    volgSplitsing,
    () => splitsStand(sleutel),
    () => splitsStand(sleutel),
  );
}

function kolomnaam(nummer: number) {
  let naam = "";
  for (let w = nummer + 1; w > 0; w = Math.floor((w - 1) / 26))
    naam = String.fromCharCode(65 + ((w - 1) % 26)) + naam;
  return naam;
}

/** De wisselknoppen in Beeld, naast Titels blokkeren: splitsen onder of rechts. */
export function SplitsKnop({ sleutel, uit }: { sleutel: string; uit: boolean }) {
  const { t } = useTranslation("spreadsheet");
  const stand = useSplitsStand(sleutel);
  const knop = (richting: SplitsRichting) => {
    const actief = stand.aan && stand.richting === richting;
    const onder = richting === "onder";
    return (
      <Actie
        key={richting}
        naam={t(onder ? "splitView.toggle" : "splitView.toggleRight")}
        icoon={onder ? Rows2 : Columns2}
        groot
        disabled={uit}
        actief={actief}
        title={t(onder ? "splitView.hint" : "splitView.hintRight")}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => zetSplitsing(sleutel, actief ? { aan: false } : { aan: true, richting, eersteUitBestand: undefined })}
      />
    );
  };
  return (
    <>
      {knop("onder")}
      {knop("rechts")}
    </>
  );
}

export function SplitsVenster({
  host,
  api,
  laag,
  sleutel,
}: {
  host: RefObject<HTMLDivElement | null>;
  api: XlsxEditorApi | null;
  laag: RekenbladLaag;
  sleutel: string;
}) {
  const { t } = useTranslation("spreadsheet");
  const stand = useSplitsStand(sleutel);
  const aan = stand.aan && !!api;
  const rechts = stand.richting === "rechts";
  const grootte = tweedeGrootte(stand);
  const schuif = useRef<HTMLDivElement>(null);
  const doek = useRef<HTMLCanvasElement>(null);
  const raster = useRef<GridMeta | undefined>(undefined);
  // Plek van het venster in de host: onder het raster of rechts ernaast.
  const [plek, setPlek] = useState<{ top: number; left: number; hoogte: number } | null>(null);
  const boven = plek?.top ?? null;
  const [beeld, setBeeld] = useState<{
    kolommen: Spoor[];
    rijen: Spoor[];
    zoom: number;
    breedte: number;
    hoogte: number;
  } | null>(null);

  // Het raster maakt onderaan (of rechts) plaats; het venster ligt in die vrije strook.
  useLayoutEffect(() => {
    const werkruimte = host.current?.querySelector<HTMLElement>('[data-testid="xlsx-workspace"]');
    if (!aan || !werkruimte || !host.current) return;
    const buiten = host.current;
    const marge = rechts ? "marginRight" : "marginBottom";
    werkruimte.style[marge] = `${grootte}px`;
    const meet = () => {
      const ruimte = (rechts ? werkruimte.offsetWidth : werkruimte.offsetHeight) + grootte;
      meetRuimte(sleutel, ruimte);
      const nu = splitsStand(sleutel);
      // Een splitsing uit het bestand geeft de grootte van het eerste venster.
      const gewenst = nu.eersteUitBestand !== undefined && ruimte > 2 * SPLITS_MIN ? ruimte - nu.eersteUitBestand : grootte;
      const past = begrensHoogte(gewenst, ruimte);
      // Een kleiner venster: het tweede deel krimpt mee.
      if ((past !== grootte || nu.eersteUitBestand !== undefined) && ruimte > 2 * SPLITS_MIN)
        zetSplitsing(sleutel, { [rechts ? "breedte" : "hoogte"]: past, eersteUitBestand: undefined });
      const vak = werkruimte.getBoundingClientRect();
      const host = buiten.getBoundingClientRect();
      setPlek(
        rechts
          ? { top: vak.top - host.top, left: vak.right - host.left, hoogte: vak.height }
          : { top: vak.bottom - host.top, left: 0, hoogte: grootte },
      );
    };
    const waarnemer = new ResizeObserver(meet);
    waarnemer.observe(werkruimte);
    waarnemer.observe(buiten);
    meet();
    return () => {
      waarnemer.disconnect();
      werkruimte.style[marge] = "";
    };
  }, [aan, api, host, sleutel, grootte, rechts]);

  useEffect(() => {
    const vlak = schuif.current;
    const canvas = doek.current;
    if (!aan || !api || !vlak || !canvas || boven === null) return;
    let frame = 0;
    let gestopt = false;
    let schilder: typeof import("@betteroffice/xlsx").paintDisplayList | null = null;
    const teken = () => {
      frame = 0;
      const ctx = canvas.getContext("2d");
      const breedte = vlak.clientWidth;
      const hoogte = vlak.clientHeight;
      if (gestopt || !schilder || !ctx || !breedte || !hoogte) return;
      try {
        const zoom = api.commands.getState("zoom").value ?? 1;
        const info = api.handle.sheetInfo();
        // Niet `displayList`: die lezing volgt het raster voor de koppen erboven.
        const lijst = api.handle.displayListProfiled({
          x: vlak.scrollLeft / zoom,
          y: vlak.scrollTop / zoom,
          width: breedte / zoom,
          height: hoogte / zoom,
        }).displayList;
        raster.current = lijst.grid;
        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.round(breedte * dpr);
        canvas.height = Math.round(hoogte * dpr);
        canvas.style.width = `${breedte}px`;
        canvas.style.height = `${hoogte}px`;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        schilder(ctx, lijst, dpr * zoom);
        // De selectie van het raster, zodat te zien is waar een klik terechtkwam.
        const s = laag.selectie();
        if (s?.cells && s.sheetIndex === info.activeSheet) {
          const { anchor, focus, range } = s.cells;
          const r = bereikRechthoek(
            lijst.grid,
            range ?? {
              top: Math.min(anchor.row, focus.row),
              bottom: Math.max(anchor.row, focus.row),
              left: Math.min(anchor.col, focus.col),
              right: Math.max(anchor.col, focus.col),
            },
          );
          if (r) {
            ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, 0, 0);
            ctx.strokeStyle = "#2f7d57";
            ctx.lineWidth = 2 / zoom;
            ctx.strokeRect(r.x, r.y, r.w, r.h);
          }
        }
        const g = lijst.grid;
        setBeeld({
          kolommen: g ? sporen(g.colOffsets, g.startCol, g.colIndices) : [],
          rijen: g ? sporen(g.rowOffsets, g.startRow, g.rowIndices) : [],
          zoom,
          breedte: Math.min(info.contentWidth * zoom, MAX_SCHUIF),
          hoogte: Math.min(info.contentHeight * zoom, MAX_SCHUIF),
        });
      } catch {
        // Tijdens het vervangen van de werkmap is er even niets te tekenen.
      }
    };
    const plannen = () => {
      if (!frame && !gestopt) frame = requestAnimationFrame(teken);
    };
    void import("@betteroffice/xlsx").then((m) => {
      schilder = m.paintDisplayList;
      plannen();
    });
    const grootte = new ResizeObserver(plannen);
    grootte.observe(vlak);
    vlak.addEventListener("scroll", plannen, { passive: true });
    const stop = [api.commands.subscribe(plannen), api.handle.onUpdate(plannen), laag.abonneer(plannen)];
    return () => {
      gestopt = true;
      cancelAnimationFrame(frame);
      grootte.disconnect();
      vlak.removeEventListener("scroll", plannen);
      stop.forEach((s) => s());
    };
  }, [aan, api, laag, boven]);

  if (!aan || !api || boven === null) return null;

  const ruimte = () => {
    const werkruimte = host.current?.querySelector<HTMLElement>('[data-testid="xlsx-workspace"]');
    return (rechts ? werkruimte?.offsetWidth : werkruimte?.offsetHeight) ?? 0;
  };
  const zetHoogte = (maat: number) =>
    zetSplitsing(sleutel, { [rechts ? "breedte" : "hoogte"]: begrensHoogte(maat, ruimte() + grootte) });
  const sleep = (e: ReactMouseEvent) => {
    e.preventDefault();
    const start = rechts ? e.clientX : e.clientY;
    const begin = grootte;
    const verplaats = (ev: MouseEvent) => zetHoogte(begin - ((rechts ? ev.clientX : ev.clientY) - start));
    const los = () => {
      window.removeEventListener("mousemove", verplaats);
      window.removeEventListener("mouseup", los);
    };
    window.addEventListener("mousemove", verplaats);
    window.addEventListener("mouseup", los);
  };
  const toets = (e: KeyboardEvent) => {
    const [groter, kleiner] = rechts ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
    const stap = e.key === groter ? 16 : e.key === kleiner ? -16 : 0;
    if (!stap) return;
    e.preventDefault();
    zetHoogte(grootte + stap);
  };
  const kies = (e: ReactMouseEvent) => {
    if (e.button !== 0 || !doek.current) return;
    const vak = doek.current.getBoundingClientRect();
    const zoom = beeld?.zoom ?? 1;
    const x = e.clientX - vak.left;
    const y = e.clientY - vak.top;
    // Op een schuifbalk valt de klik buiten het getekende vlak.
    if (x < 0 || y < 0 || x >= vak.width || y >= vak.height) return;
    const cel = celOpPunt(raster.current, x / zoom, y / zoom);
    if (!cel) return;
    // De invoer blijft in het raster; dit venster kijkt alleen mee.
    e.preventDefault();
    api.selectCells(api.handle.sheetInfo().activeSheet, { anchor: cel, focus: cel });
    api.focus();
  };
  const zoom = beeld?.zoom ?? 1;
  // De greep ligt boven (onder-splitsing) of links (rechts-splitsing) van de inhoud.
  const dx = rechts ? GREEP : 0;
  const dy = rechts ? 0 : GREEP;

  return (
    <div
      className="rekenblad-splitsing"
      role="region"
      aria-label={t("splitView.pane")}
      style={
        rechts
          ? { top: boven, left: plek!.left, right: "auto", width: grootte, height: plek!.hoogte }
          : { top: boven, height: grootte }
      }
    >
      <div
        className={rechts ? "rekenblad-splitsgreep rekenblad-splitsgreep-rechts" : "rekenblad-splitsgreep"}
        role="separator"
        aria-orientation={rechts ? "vertical" : "horizontal"}
        aria-label={t(rechts ? "splitView.dividerRight" : "splitView.divider")}
        aria-valuenow={grootte}
        aria-valuemin={SPLITS_MIN}
        tabIndex={0}
        title={t(rechts ? "splitView.dividerRight" : "splitView.divider")}
        style={rechts ? { width: GREEP } : { height: GREEP }}
        onMouseDown={sleep}
        onKeyDown={toets}
        onDoubleClick={() => zetSplitsing(sleutel, { aan: false })}
      />
      <div className="rekenblad-kolomkoppen" aria-hidden="true" style={{ top: dy, left: dx + 38, right: 0 }}>
        {beeld?.kolommen.map((k) => (
          <span key={k.nummer} style={{ left: k.positie * zoom, width: k.grootte * zoom }}>
            {k.grootte * zoom >= 12 ? kolomnaam(k.nummer) : ""}
          </span>
        ))}
      </div>
      <div className="rekenblad-rijkoppen" aria-hidden="true" style={{ top: dy + KOPHOOGTE, left: dx, bottom: 0 }}>
        {beeld?.rijen.map((r) => (
          <span key={r.nummer} style={{ top: r.positie * zoom, height: r.grootte * zoom }}>
            {r.grootte * zoom >= 10 ? r.nummer + 1 : ""}
          </span>
        ))}
      </div>
      <div className="rekenblad-splitsschuif" ref={schuif} style={{ top: dy + KOPHOOGTE, left: dx + 38 }} onMouseDown={kies}>
        <div style={{ width: beeld?.breedte, height: beeld?.hoogte, minWidth: "100%", minHeight: "100%" }}>
          <canvas ref={doek} />
        </div>
      </div>
    </div>
  );
}
