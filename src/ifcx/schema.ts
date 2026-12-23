export const OPENAEC_SCHEMA = "2026.52.1";
export const MAX_IFCX_KOP = 16 * 1024;

export function geldigeSchemaversie(versie: unknown): versie is string {
  return typeof versie === "string" && /^\d{4}\.(?:[1-9]|[1-4]\d|5[0-3])\.(?:0|[1-9]\d*)$/.test(versie);
}

export function schemaUri(versie: string) {
  return `https://github.com/OpenAEC-Foundation/ifcx-schema/releases/download/v${versie}/openaec.ifcx`;
}

/** De versie uit `imports`; oudere bestanden hebben haar soms alleen in de kop. */
export function schemaversie({ header, imports }: { header?: unknown; imports?: unknown }): string | null {
  for (const verwijzing of Array.isArray(imports) ? imports : []) {
    const uri: unknown = verwijzing?.uri;
    const versie = typeof uri === "string" ? /\/v([\d.]+)\/openaec\.ifcx$/.exec(uri)?.[1] : undefined;
    if (geldigeSchemaversie(versie) && uri === schemaUri(versie)) return versie;
  }
  const versie = (header as { openaecSchema?: unknown } | null | undefined)?.openaecSchema;
  return geldigeSchemaversie(versie) ? versie : null;
}

/** Leest voor het openvenster alleen het begin; `header` en `imports` staan daar vóór de inhoud. */
export function leesSchemaversie(bytes: Uint8Array): string | null {
  const tekst = new TextDecoder().decode(bytes.subarray(0, MAX_IFCX_KOP));
  const velden: { header?: unknown; imports?: unknown } = {};
  let diepte = 0;
  let begin = 0;
  for (const { 0: teken, index } of tekst.matchAll(/"[^"\\]*(?:\\.[^"\\]*)*"|[{}[\],]/g)) {
    if (teken === "{" || teken === "[") {
      if (diepte++ === 0) begin = index + 1;
      continue;
    }
    if (teken === "}" || teken === "]") diepte--;
    // Alleen een compleet veld op het hoogste niveau telt.
    if (teken === "," ? diepte !== 1 : diepte !== 0) continue;
    const veld = tekst.slice(begin, index);
    begin = index + 1;
    if (!/^\s*"(?:header|imports)"/.test(veld)) continue;
    try {
      Object.assign(velden, JSON.parse(`{${veld}}`));
    } catch {
      return null;
    }
  }
  return schemaversie(velden);
}
