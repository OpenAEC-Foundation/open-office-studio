const formatters = new Map<string, Intl.DateTimeFormat | null>();
export function formatter(zone: string) {
  if (!formatters.has(zone)) {
    try {
      formatters.set(
        zone,
        new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }),
      );
    } catch {
      formatters.set(zone, null);
    }
  }
  return formatters.get(zone)!;
}

/** Verschil tussen de wandklok in `zone` en UTC op tijdstip `ms`, in milliseconden. */
export function verschuiving(ms: number, f: Intl.DateTimeFormat) {
  const delen = Object.fromEntries(f.formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  const alsUtc = Date.UTC(+delen.year, +delen.month - 1, +delen.day, +delen.hour % 24, +delen.minute, +delen.second);
  return alsUtc - Math.floor(ms / 1000) * 1000;
}

/** RFC 5545: kies bij overlap het eerste tijdstip en bij een gat de verschuiving van vóór de sprong. */
export function tijdstipVoorWandklok(doel: number, f: Intl.DateTimeFormat): number {
  const marge = 36 * 3600_000;
  const voor = verschuiving(doel - marge, f);
  const na = verschuiving(doel + marge, f);
  const eerste = doel - voor;
  if (voor === na || verschuiving(eerste, f) === voor) return eerste;
  const tweede = doel - na;
  return verschuiving(tweede, f) === na ? tweede : eerste;
}
