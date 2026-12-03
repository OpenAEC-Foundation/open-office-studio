/**
 * Relatiediagram: tabellen als blokken met hun velden, lijnen tussen gerelateerde
 * velden met 1 en ∞ aan de einden. Blokken zijn te verslepen (positie per database
 * onthouden), de achtergrond schuift het beeld, Ctrl + muiswiel zoomt. Het diagram
 * is SVG met kleuren als attributen, zodat de export dezelfde opmaak is.
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { ImageDown, Maximize2, ZoomIn, ZoomOut } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { RelatieSchema, TabelSchema } from "../werkkopie/contract.ts";
import {
  BLOK_BREEDTE,
  KOP_HOOGTE,
  RIJ_HOOGTE,
  blokHoogte,
  kardinaliteit,
  leesPosities,
  lijnEinden,
  omvang,
  positieSleutel,
  rasterPlaatsing,
  type Posities,
  type Punt,
} from "./relatie-diagram-logica.ts";

interface Beeld {
  x: number;
  y: number;
  schaal: number;
}
type Sleep = { naam: string | null; start: Punt; begin: Punt };

const MIN_SCHAAL = 0.2;
const MAX_SCHAAL = 3;
const MAX_TEKENS = 26;
const kort = (tekst: string) => (tekst.length > MAX_TEKENS ? `${tekst.slice(0, MAX_TEKENS - 1)}…` : tekst);

function leesOpslag(sleutel: string): Posities {
  try {
    return leesPosities(localStorage.getItem(sleutel));
  } catch {
    return {};
  }
}

export function RelatieDiagram({
  tabellen,
  relaties,
  bron,
  onExporteer,
}: {
  tabellen: TabelSchema[];
  relaties: RelatieSchema[];
  bron: { naam: string; sha256: string };
  onExporteer: (naam: string, svg: string) => void;
}) {
  const { t } = useTranslation("database");
  const sleutel = positieSleutel(bron);
  const svg = useRef<SVGSVGElement>(null);
  const sleep = useRef<Sleep | null>(null);
  // Alleen versleepte blokken worden bewaard; de rest volgt het raster.
  const [versleept, setVersleept] = useState<Posities>(() => leesOpslag(sleutel));
  const laatste = useRef(versleept);
  const [beeld, setBeeld] = useState<Beeld>({ x: 20, y: 20, schaal: 1 });
  const posities = useMemo(() => rasterPlaatsing(tabellen, versleept), [tabellen, versleept]);

  function zoom(factor: number, rond?: Punt) {
    setBeeld((b) => {
      const vak = svg.current?.getBoundingClientRect();
      const p = rond ?? { x: (vak?.width ?? 0) / 2, y: (vak?.height ?? 0) / 2 };
      const schaal = Math.min(MAX_SCHAAL, Math.max(MIN_SCHAAL, b.schaal * factor));
      const f = schaal / b.schaal;
      return { schaal, x: p.x - (p.x - b.x) * f, y: p.y - (p.y - b.y) * f };
    });
  }

  function passend() {
    const vak = svg.current?.getBoundingClientRect();
    if (!vak?.width) return;
    const o = omvang(tabellen, posities);
    const schaal = Math.min(1, Math.max(MIN_SCHAAL, Math.min(vak.width / o.breedte, vak.height / o.hoogte)));
    setBeeld({ schaal, x: -o.x * schaal, y: -o.y * schaal });
  }

  // Ctrl + muiswiel zoomt rond de aanwijzer; React luistert passief, dus een eigen luisteraar.
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const wiel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const vak = el.getBoundingClientRect();
      zoom(e.deltaY < 0 ? 1.1 : 1 / 1.1, { x: e.clientX - vak.left, y: e.clientY - vak.top });
    };
    el.addEventListener("wheel", wiel, { passive: false });
    return () => el.removeEventListener("wheel", wiel);
  }, []);

  function pak(e: ReactPointerEvent, naam: string | null) {
    if (e.button !== 0) return;
    e.stopPropagation();
    svg.current?.setPointerCapture(e.pointerId);
    sleep.current = { naam, start: { x: e.clientX, y: e.clientY }, begin: naam ? posities[naam] : beeld };
  }

  function beweeg(e: ReactPointerEvent) {
    const s = sleep.current;
    if (!s) return;
    const dx = e.clientX - s.start.x;
    const dy = e.clientY - s.start.y;
    if (s.naam === null) setBeeld((b) => ({ ...b, x: s.begin.x + dx, y: s.begin.y + dy }));
    else {
      laatste.current = { ...laatste.current, [s.naam]: { x: s.begin.x + dx / beeld.schaal, y: s.begin.y + dy / beeld.schaal } };
      setVersleept(laatste.current);
    }
  }

  function laatLos() {
    const s = sleep.current;
    sleep.current = null;
    if (!s?.naam) return;
    try {
      localStorage.setItem(sleutel, JSON.stringify(laatste.current));
    } catch {
      // Opslag vol of geblokkeerd: de positie geldt dan alleen voor deze sessie.
    }
  }

  function exporteer() {
    if (!svg.current) return;
    const kopie = svg.current.cloneNode(true) as SVGSVGElement;
    const o = omvang(tabellen, posities);
    kopie.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    kopie.setAttribute("viewBox", `${o.x} ${o.y} ${o.breedte} ${o.hoogte}`);
    kopie.setAttribute("width", String(o.breedte));
    kopie.setAttribute("height", String(o.hoogte));
    for (const naam of ["class", "role", "aria-label"]) kopie.removeAttribute(naam);
    kopie.firstElementChild?.removeAttribute("transform");
    onExporteer(`${bron.naam.replace(/\.[^.]+$/, "") || "database"}-relaties.svg`, new XMLSerializer().serializeToString(kopie));
  }

  return (
    <div className="database-relatiediagram">
      <div className="database-werkbalk" role="toolbar" aria-label={t("relationships.diagram.label")}>
        <button type="button" title={t("relationships.diagram.zoomOut")} aria-label={t("relationships.diagram.zoomOut")} onClick={() => zoom(1 / 1.25)}>
          <ZoomOut size={16} />
        </button>
        <span className="muted">{Math.round(beeld.schaal * 100)}%</span>
        <button type="button" title={t("relationships.diagram.zoomIn")} aria-label={t("relationships.diagram.zoomIn")} onClick={() => zoom(1.25)}>
          <ZoomIn size={16} />
        </button>
        <button type="button" onClick={passend}>
          <Maximize2 size={16} /> {t("relationships.diagram.fit")}
        </button>
        <button type="button" onClick={exporteer}>
          <ImageDown size={16} /> {t("relationships.diagram.export")}
        </button>
      </div>
      <svg
        ref={svg}
        className="database-relatiediagram-vlak"
        role="img"
        aria-label={t("relationships.diagram.label")}
        fontFamily="system-ui, sans-serif"
        fontSize={12}
        style={{ background: "#ffffff" }}
        onPointerDown={(e) => pak(e, null)}
        onPointerMove={beweeg}
        onPointerUp={laatLos}
        onPointerCancel={laatLos}
      >
        <g transform={`translate(${beeld.x} ${beeld.y}) scale(${beeld.schaal})`}>
          {relaties.map((r) => {
            const lijn = lijnEinden(r, tabellen, posities);
            if (!lijn) return null;
            const kant = kardinaliteit(r, tabellen);
            const teken = (a: Punt, b: Punt, tekst: string) => (
              <text x={(a.x + b.x) / 2} y={a.y - 5} textAnchor="middle" fontSize={tekst === "1" ? 12 : 16} fontWeight={600} fill="#1c1917">
                {tekst}
              </text>
            );
            return (
              <g key={r.naam}>
                <title>{r.naam}</title>
                <polyline
                  points={[lijn.van, lijn.vanUit, lijn.naarUit, lijn.naar].map((p) => `${p.x},${p.y}`).join(" ")}
                  fill="none"
                  stroke="#57534e"
                  strokeWidth={r.integriteit ? 1.6 : 1.2}
                  strokeDasharray={r.integriteit ? undefined : "5 4"}
                />
                {teken(lijn.van, lijn.vanUit, kant.van)}
                {teken(lijn.naar, lijn.naarUit, kant.naar)}
              </g>
            );
          })}
          {tabellen.map((tabel) => {
            const p = posities[tabel.naam];
            return (
              <g key={tabel.naam} transform={`translate(${p.x} ${p.y})`} cursor="move" onPointerDown={(e) => pak(e, tabel.naam)}>
                <rect width={BLOK_BREEDTE} height={blokHoogte(tabel)} rx={6} fill="#ffffff" stroke="#78716c" />
                <path d={`M0 ${KOP_HOOGTE}V6a6 6 0 0 1 6-6H${BLOK_BREEDTE - 6}a6 6 0 0 1 6 6V${KOP_HOOGTE}Z`} fill="#fde68a" stroke="#78716c" />
                <text x={10} y={KOP_HOOGTE / 2 + 4} fontWeight={700} fill="#1c1917">
                  <title>{tabel.naam}</title>
                  {kort(tabel.naam)}
                </text>
                {tabel.velden.map((v, i) => (
                  <text
                    key={v.naam}
                    x={10}
                    y={KOP_HOOGTE + i * RIJ_HOOGTE + RIJ_HOOGTE / 2 + 4}
                    fontWeight={v.primair ? 700 : 400}
                    textDecoration={v.primair ? "underline" : undefined}
                    fill="#1c1917"
                  >
                    <title>{v.primair ? `${v.naam} ${t("relationships.keySuffix")}` : v.naam}</title>
                    {kort(v.naam)}
                  </text>
                ))}
              </g>
            );
          })}
        </g>
      </svg>
      <p className="muted">{t("relationships.diagram.hint")}</p>
    </div>
  );
}
