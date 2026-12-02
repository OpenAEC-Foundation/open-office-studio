import type { DocxPluginGeometry, DocxPluginRect } from "@betteroffice/docx-react";

type GreepGeometrie = {
  dom: Partial<Pick<DocxPluginGeometry["dom"], "getPageBounds">>;
  toOverlayRect: DocxPluginGeometry["toOverlayRect"];
};

/**
 * Eén synchrone render: pagina-eenheden naar overlaypixels. De facade schaalt
 * en verplaatst rechthoeken; een eenheidsvak levert oorsprong en beide schalen.
 * Maak bij iedere render een nieuwe lezer, ook bij scrollen, zoom en slepen.
 */
export function maakGreepProjectie(geometry: GreepGeometrie) {
  const paginas = new Map<number, DocxPluginRect | null>();
  return (pagina: number, x: number, y: number, breedte: number, hoogte: number): DocxPluginRect | null => {
    if (!paginas.has(pagina)) {
      const basis = geometry.dom.getPageBounds?.(pagina);
      const punt = basis && geometry.toOverlayRect({ x: basis.x, y: basis.y, width: 1, height: 1 });
      // De SDK mag zijn eigen antwoordobject hergebruiken: bewaar alleen waarden.
      paginas.set(pagina, punt ? { ...punt } : null);
    }
    const p = paginas.get(pagina);
    return p ? { x: p.x + x * p.width, y: p.y + y * p.height, width: breedte * p.width, height: hoogte * p.height } : null;
  };
}
