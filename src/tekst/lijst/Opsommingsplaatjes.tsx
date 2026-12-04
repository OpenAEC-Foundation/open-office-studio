/**
 * Afbeelding als opsommingsteken in de editor (#46).
 *
 * De engine tekent bij een `w:lvlPicBulletId` alleen het terugvalteken uit
 * `lvlText`. Deze laag legt de afbeelding uit numbering.xml over dat teken,
 * op de plek die de engine voor het begin van de alinea opgeeft.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { defineDocxPlugin, type DocxEditorRef, type DocxPluginContext, type DocxPluginGeometry } from "@betteroffice/docx-react";
import { saveYrsDocx } from "@betteroffice/docx/yrs";
import { lijstVan } from "./model";
import { opsommingsplaatjes, plaatjePlek, plaatjeSleutel, type Opsommingsplaatje } from "./plaatjeWeergave";
import "./opsommingsplaatjes.css";

function Laag({
  lees,
  context,
  geometry,
}: {
  lees: () => DocxEditorRef | null;
  context: DocxPluginContext<Record<string, never>>;
  geometry: DocxPluginGeometry;
}) {
  const ref = lees(),
    ed = ref?.getEditorRef(),
    s = ed?.getYrsSession();
  const laag = useRef<HTMLDivElement>(null);
  const [tik, verhoog] = useState(0);

  // Alinea's in een lijst; de afbeeldingen zelf staan alleen in het pakket.
  const lijsten = useMemo(() => {
    if (!s) return [];
    try {
      return s
        .paragraphs("body")
        .map((p) => ({ paraId: p.paraId, lijst: lijstVan(p.properties as Record<string, unknown>) }))
        .filter((p): p is { paraId: string; lijst: NonNullable<typeof p.lijst> } => !!p.lijst);
    } catch {
      return [];
    }
  }, [s, context.snapshot.version]);
  // Alleen opnieuw in het pakket kijken als er andere lijsten in gebruik zijn.
  const numIds = useMemo(() => [...new Set(lijsten.map((p) => p.lijst.numId))].sort((a, b) => a - b).join(","), [lijsten]);
  const [plaatjes, setPlaatjes] = useState<Map<string, Opsommingsplaatje & { url: string }>>(new Map());
  useEffect(() => {
    if (!s || !numIds) {
      setPlaatjes(new Map());
      return;
    }
    let actief = true;
    const urls: string[] = [];
    void saveYrsDocx(s)
      .then(({ bytes }) => {
        if (!actief) return;
        const uit = new Map<string, Opsommingsplaatje & { url: string }>();
        for (const [sleutel, p] of opsommingsplaatjes(bytes)) {
          const url = URL.createObjectURL(new Blob([p.bytes as BlobPart], { type: p.type }));
          urls.push(url);
          uit.set(sleutel, { ...p, url });
        }
        setPlaatjes(uit);
      })
      .catch(() => {
        // Zonder pakket blijft het terugvalteken van de engine staan.
      });
    return () => {
      actief = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [s, numIds]);

  // Bij scrollen en een andere venstermaat opnieuw plaatsen.
  const heeftPlaatjes = plaatjes.size > 0;
  useEffect(() => {
    if (!heeftPlaatjes) return;
    const vlak = laag.current?.closest<HTMLElement>(".docx-editor__scroll-container, .docx-editor__viewport");
    let frame = 0;
    const plan = () => {
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          verhoog((n) => n + 1);
        });
    };
    vlak?.addEventListener("scroll", plan, { passive: true });
    window.addEventListener("resize", plan);
    plan();
    return () => {
      cancelAnimationFrame(frame);
      vlak?.removeEventListener("scroll", plan);
      window.removeEventListener("resize", plan);
    };
  }, [heeftPlaatjes]);

  const tekens = useMemo(() => {
    if (!heeftPlaatjes || !ed || !context.snapshot.layout) return [];
    const uit: { id: string; url: string; x: number; y: number; breedte: number; hoogte: number; dekking: number }[] = [];
    for (const { paraId, lijst } of lijsten) {
      const p = plaatjes.get(plaatjeSleutel(lijst.numId, lijst.ilvl));
      if (!p) continue;
      try {
        const pos = ed.yrsLocToDisplayPosition({ story: "body", paraId, offset: 0 });
        if (pos === null || pos === undefined) continue;
        const coords = geometry.dom.getCoordinatesForPosition(pos);
        const g = coords && geometry.toOverlayRect({ ...coords, width: 0 });
        if (!g) continue;
        uit.push({ id: paraId, url: p.url, ...plaatjePlek({ x: g.x, y: g.y, height: g.height }, p, geometry.layout.zoom) });
      } catch {
        // Een alinea die (nog) niet getekend is, slaan we over.
      }
    }
    return uit;
  }, [heeftPlaatjes, ed, context.snapshot.layout, context.snapshot.version, geometry, lijsten, plaatjes, tik]);

  return (
    <div ref={laag} className="writer-opsommingsplaatjes" aria-hidden="true">
      {tekens.map((t) => (
        <span key={t.id} className="writer-opsommingsplaatje" style={{ left: t.x, top: t.y, width: t.dekking, height: t.hoogte }}>
          <img src={t.url} alt="" draggable={false} style={{ width: t.breedte, height: t.hoogte }} />
        </span>
      ))}
    </div>
  );
}

export function maakOpsommingsplaatjesPlugin(lees: () => DocxEditorRef | null) {
  return defineDocxPlugin<Record<string, never>>({
    id: "openaec-opsommingsplaatjes",
    createState: () => ({}),
    overlay: ({ context, geometry }) => <Laag lees={lees} context={context} geometry={geometry} />,
  });
}
