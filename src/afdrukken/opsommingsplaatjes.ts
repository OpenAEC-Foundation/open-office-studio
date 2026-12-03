import type { DocxEditorRef } from "@betteroffice/docx-react";
import type { DocxLayoutMap } from "@betteroffice/docx";
import { saveYrsDocx } from "@betteroffice/docx/yrs";
import { lijstVan } from "../tekst/lijst/model";
import {
  opsommingsplaatjes,
  plaatjePlek,
  plaatjeSleutel,
  type Opsommingsplaatje,
} from "../tekst/lijst/plaatjeWeergave";

/** Gebruik de eerste regel van de alinea, ook als het vervolg op een volgende pagina staat. */
export function eersteRegels(fragmenten: DocxLayoutMap["fragments"]) {
  const posities = new Map<
    string,
    { pagina: number; x: number; y: number; height: number }
  >();
  for (const f of fragmenten) {
    const a = f.anchor;
    if (
      f.continuedFromPrevious ||
      a.kind !== "range" ||
      a.story !== "body" ||
      a.start.offset !== 0
    )
      continue;
    const rect = f.geometry?.rects[0];
    if (!rect || rect.height <= 0 || posities.has(a.start.paraId)) continue;
    posities.set(a.start.paraId, {
      pagina: f.pageIndex,
      x: rect.x,
      y: rect.y,
      height: rect.height,
    });
  }
  return posities;
}

export async function tekenOpsommingsplaatjes(
  ref: DocxEditorRef,
  fragmenten: DocxLayoutMap["fragments"],
  canvassen: HTMLCanvasElement[],
  schaal: number,
) {
  const sessie = ref.getEditorRef()?.getYrsSession();
  if (!sessie || !fragmenten.length) return;
  const lijsten = sessie.paragraphs("body").flatMap((p) => {
    const l = lijstVan(p.properties as Record<string, unknown>);
    return l
      ? [{ id: p.paraId, sleutel: plaatjeSleutel(l.numId, l.ilvl) }]
      : [];
  });
  if (!lijsten.length) return;
  const plaatjes = opsommingsplaatjes((await saveYrsDocx(sessie)).bytes);
  if (!plaatjes.size) return;
  const regels = eersteRegels(fragmenten);
  const beelden = new Map<Opsommingsplaatje, ImageBitmap>();
  try {
    for (const { id, sleutel } of lijsten) {
      const regel = regels.get(id),
        plaatje = plaatjes.get(sleutel);
      if (!regel || !plaatje) continue;
      const ctx = canvassen[regel.pagina]?.getContext("2d");
      if (!ctx) continue;
      let beeld = beelden.get(plaatje);
      if (!beeld) {
        try {
          beeld = await createImageBitmap(
            new Blob([plaatje.bytes as BlobPart], { type: plaatje.type }),
          );
        } catch {
          // Bij een onleesbaar beeld blijft het door de editor getekende opsommingsteken staan.
          continue;
        }
        beelden.set(plaatje, beeld);
      }
      const plek = plaatjePlek(regel, plaatje, 1);
      ctx.save();
      try {
        ctx.setTransform(schaal, 0, 0, schaal, 0, 0);
        const x = Math.max(
          0,
          Math.min(ctx.canvas.width - 1, Math.round(plek.x * schaal) - 1),
        );
        const y = Math.max(
          0,
          Math.min(ctx.canvas.height - 1, Math.floor(plek.y * schaal)),
        );
        const [r, g, b, a] = ctx.getImageData(x, y, 1, 1).data;
        ctx.fillStyle = a ? `rgb(${r},${g},${b})` : "white";
        ctx.fillRect(plek.x, plek.y, plek.dekking, plek.hoogte);
        ctx.drawImage(beeld, plek.x, plek.y, plek.breedte, plek.hoogte);
      } finally {
        ctx.restore();
      }
    }
  } finally {
    for (const beeld of beelden.values()) beeld.close();
  }
}
