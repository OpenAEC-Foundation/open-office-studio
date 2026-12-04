/** Sheet/table references are rewritten outside strings and structured-reference labels. */
export function kopieFormule(
  formule: string,
  bron: string,
  naam: string,
  tabellen: ReadonlyMap<string, string> = new Map(),
): string {
  const zelf = (s: string) => s.toLowerCase() === bron.toLowerCase();
  const quote = (s: string) => `'${s.replace(/'/g, "''")}'`;
  let uit = "",
    i = 0;
  while (i < formule.length) {
    const begin = i,
      c = formule[i];
    if (c === '"') {
      i++;
      while (i < formule.length) {
        if (formule[i++] === '"') {
          if (formule[i] === '"') i++;
          else break;
        }
      }
      uit += formule.slice(begin, i);
      continue;
    }
    if (c === "'") {
      let tekst = "";
      i++;
      while (i < formule.length) {
        if (formule[i] === "'") {
          i++;
          if (formule[i] === "'") {
            tekst += "'";
            i++;
          } else break;
        } else tekst += formule[i++];
      }
      if (formule[i] === "!" && formule[begin - 1] !== ":" && zelf(tekst)) {
        uit += quote(naam) + "!";
        i++;
      } else uit += formule.slice(begin, i);
      continue;
    }
    if (c === "[") {
      let diepte = 0;
      do {
        if (formule[i] === "'") {
          i += 2;
          continue;
        }
        if (formule[i] === "[") diepte++;
        else if (formule[i] === "]") diepte--;
        i++;
      } while (i < formule.length && diepte > 0);
      uit += formule.slice(begin, i);
      continue;
    }
    if (/[\p{L}\p{N}_.\\]/u.test(c)) {
      while (i < formule.length && /[\p{L}\p{N}_.\\]/u.test(formule[i])) i++;
      const token = formule.slice(begin, i),
        vorig = formule[begin - 1];
      if (formule[i] === "!" && vorig !== "]" && vorig !== ":" && zelf(token)) {
        uit += quote(naam) + "!";
        i++;
      } else if (formule[i] === "[" && vorig !== "!" && vorig !== "]")
        uit += tabellen.get(token.toLowerCase()) ?? token;
      else uit += token;
      continue;
    }
    uit += c;
    i++;
  }
  return uit;
}
