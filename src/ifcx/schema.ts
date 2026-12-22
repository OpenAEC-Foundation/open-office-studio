export const OPENAEC_SCHEMA = "2026.52.0";
export const MAX_IFCX_KOP = 16 * 1024;

export function geldigeSchemaversie(versie: unknown): versie is string {
  return typeof versie === "string" && /^\d{4}\.(?:[1-9]|[1-4]\d|5[0-3])\.(?:0|[1-9]\d*)$/.test(versie);
}

export function schemaUri(versie: string) {
  return `https://github.com/OpenAEC-Foundation/ifcx-schema/releases/download/v${versie}/openaec.ifcx`;
}

/** Het Office-profiel schrijft de kop vooraan. Lees alleen die kop voor het openvenster. */
export function leesSchemaversie(bytes: Uint8Array): string | null {
  const tekst = new TextDecoder().decode(bytes.subarray(0, MAX_IFCX_KOP));
  const start = /^\s*\{\s*"header"\s*:\s*\{/.exec(tekst);
  if (!start) return null;
  const begin = start[0].length - 1;
  let diepte = 1;
  let tekenreeks = false;
  for (let i = begin + 1; i < tekst.length; i++) {
    const teken = tekst[i];
    if (tekenreeks) {
      if (teken === "\\") i++;
      else if (teken === '"') tekenreeks = false;
      continue;
    }
    if (teken === '"') tekenreeks = true;
    else if (teken === "{") diepte++;
    else if (teken === "}" && --diepte === 0) {
      try {
        const versie: unknown = JSON.parse(tekst.slice(begin, i + 1)).openaecSchema;
        return geldigeSchemaversie(versie) ? versie : null;
      } catch {
        return null;
      }
    }
  }
  return null;
}
