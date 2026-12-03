export interface XmlToken {
  begin: number;
  eind: number;
  naam: string;
  lokaal: string;
  sluit: boolean;
  leeg: boolean;
}
/** A streaming tag walk: strings, comments, CDATA and quoted '>' remain untouched. */
export function* xmlTags(xml: string): Generator<XmlToken> {
  let i = 0;
  while ((i = xml.indexOf("<", i)) >= 0) {
    if (
      xml.startsWith("<!--", i) ||
      xml.startsWith("<![CDATA[", i) ||
      xml.startsWith("<?", i)
    ) {
      const slot = xml.startsWith("<!--", i)
        ? "-->"
        : xml.startsWith("<?", i)
          ? "?>"
          : "]]>";
      const einde = xml.indexOf(slot, i + 2);
      if (einde < 0) throw Error("Unclosed XML token");
      i = einde + slot.length;
      continue;
    }
    const begin = i;
    let quote = "";
    i++;
    while (i < xml.length) {
      const c = xml[i++];
      if (quote) {
        if (c === quote) quote = "";
      } else if (c === '"' || c === "'") quote = c;
      else if (c === ">") break;
    }
    if (xml[i - 1] !== ">") throw Error("Unclosed XML tag");
    const text = xml.slice(begin, i),
      m = /^<\/?([^\s/>]+)/.exec(text);
    if (!m) continue;
    const naam = m[1];
    yield {
      begin,
      eind: i,
      naam,
      lokaal: naam.slice(naam.indexOf(":") + 1),
      sluit: text.startsWith("</"),
      leeg: /\/\s*>$/.test(text),
    };
  }
}
