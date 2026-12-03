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
import { Rows2 } from "lucide-react";
import type { GridMeta } from "@betteroffice/xlsx";
import type { XlsxEditorApi } from "@betteroffice/xlsx-react";
import { Actie } from "../Ribbon";
import type { RekenbladLaag } from "../lint/rekenblad-laag";
import {
  SPLITS_MIN,
  begrensHoogte,
  bereikRechthoek,
  celOpPunt,
  splitsStand,
  sporen,
  volgSplitsing,
  zetSplitsing,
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

/** De wisselknop in Beeld, naast Titels blokkeren. */
export function SplitsKnop({ sleutel, uit }: { sleutel: string; uit: boolean }) {
  const { t } = useTranslation("spreadsheet");
  const stand = useSplitsStand(sleutel);
  return (
    <Actie
      naam={t("splitView.toggle")}
      icoon={Rows2}
      groot
      disabled={uit}
      actief={stand.aan}
      title={t("splitView.hint")}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => zetSplitsing(sleutel, { aan: !stand.aan })}
    />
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
  const schuif = useRef<HTMLDivElement>(null);
  const doek = useRef<HTMLCanvasElement>(null);
  const raster = useRef<GridMeta | undefined>(undefined);
  const [boven, setBoven] = useState<number | null>(null);
  const [beeld, setBeeld] = useState<{
    kolommen: Spoor[];
    rijen: Spoor[];
    zoom: number;
    breedte: number;
    hoogte: number;
  } | null>(null);

  // Het raster maakt onderaan plaats; het venster ligt in die vrije strook.
  useLayoutEffect(() => {
    const werkruimte = host.current?.querySelector<HTMLElement>('[data-testid="xlsx-workspace"]');
    if (!aan || !werkruimte || !host.current) return;
    const buiten = host.current;
    werkruimte.style.marginBottom = `${stand.hoogte}px`;
    const meet = () => {
      const ruimte = werkruimte.offsetHeight + stand.hoogte;
      const past = begrensHoogte(stand.hoogte, ruimte);
      // Een kleiner venster: het onderste deel krimpt mee.
      if (past !== stand.hoogte && ruimte > 2 * SPLITS_MIN) zetSplitsing(sleutel, { hoogte: past });
      setBoven(werkruimte.getBoundingClientRect().bottom - buiten.getBoundingClientRect().top);
    };
    const grootte = new ResizeObserver(meet);
    grootte.observe(werkruimte);
    grootte.observe(buiten);
    meet();
    return () => {
      grootte.disconnect();
      werkruimte.style.marginBottom = "";
    };
  }, [aan, api, host, sleutel, stand.hoogte]);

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

  const ruimte = () =>
    (host.current?.querySelector<HTMLElement>('[data-testid="xlsx-workspace"]')?.offsetHeight ?? 0) + stand.hoogte;
  const zetHoogte = (hoogte: number) => zetSplitsing(sleutel, { hoogte: begrensHoogte(hoogte, ruimte()) });
  const sleep = (e: ReactMouseEvent) => {
    e.preventDefault();
    const start = e.clientY;
    const begin = stand.hoogte;
    const verplaats = (ev: MouseEvent) => zetHoogte(begin - (ev.clientY - start));
    const los = () => {
      window.removeEventListener("mousemove", verplaats);
      window.removeEventListener("mouseup", los);
    };
    window.addEventListener("mousemove", verplaats);
    window.addEventListener("mouseup", los);
  };
  const toets = (e: KeyboardEvent) => {
    const stap = e.key === "ArrowUp" ? 16 : e.key === "ArrowDown" ? -16 : 0;
    if (!stap) return;
    e.preventDefault();
    zetHoogte(stand.hoogte + stap);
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

  return (
    <div
      className="rekenblad-splitsing"
      role="region"
      aria-label={t("splitView.pane")}
      style={{ top: boven, height: stand.hoogte }}
    >
      <div
        className="rekenblad-splitsgreep"
        role="separator"
        aria-orientation="horizontal"
        aria-label={t("splitView.divider")}
        aria-valuenow={stand.hoogte}
        aria-valuemin={SPLITS_MIN}
        tabIndex={0}
        title={t("splitView.divider")}
        style={{ height: GREEP }}
        onMouseDown={sleep}
        onKeyDown={toets}
        onDoubleClick={() => zetSplitsing(sleutel, { aan: false })}
      />
      <div className="rekenblad-kolomkoppen" aria-hidden="true" style={{ top: GREEP, left: 38, right: 0 }}>
        {beeld?.kolommen.map((k) => (
          <span key={k.nummer} style={{ left: k.positie * zoom, width: k.grootte * zoom }}>
            {k.grootte * zoom >= 12 ? kolomnaam(k.nummer) : ""}
          </span>
        ))}
      </div>
      <div className="rekenblad-rijkoppen" aria-hidden="true" style={{ top: GREEP + KOPHOOGTE, left: 0, bottom: 0 }}>
        {beeld?.rijen.map((r) => (
          <span key={r.nummer} style={{ top: r.positie * zoom, height: r.grootte * zoom }}>
            {r.grootte * zoom >= 10 ? r.nummer + 1 : ""}
          </span>
        ))}
      </div>
      <div className="rekenblad-splitsschuif" ref={schuif} style={{ top: GREEP + KOPHOOGTE }} onMouseDown={kies}>
        <div style={{ width: beeld?.breedte, height: beeld?.hoogte, minWidth: "100%", minHeight: "100%" }}>
          <canvas ref={doek} />
        </div>
      </div>
    </div>
  );
}
