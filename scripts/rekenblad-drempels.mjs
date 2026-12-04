/**
 * Bewaakwaarden voor grote werkmappen (#74). Dit zijn ruime CI-grenzen die een
 * terugval zichtbaar maken; het zijn geen toezeggingen aan gebruikers.
 * Lokale meting van 2026-12-03 (Windows x64, Node 24): openen 75.875 tot 112.527 ms met een
 * piek van 1.871 MiB, herberekenen 119 ms. Elke grens ligt minstens driemaal hoger.
 */
export const OPEN_100K_MAX_MS = 360_000;
export const PIEK_100K_MAX_MIB = 6_000;
export const HERBEREKEN_50K_MAX_MS = 2_000;

export const DREMPELS = {
  "100k-rijen-30-kolommen": {
    openMs: OPEN_100K_MAX_MS,
    piekRssMiB: PIEK_100K_MAX_MIB,
  },
  "50k-afhankelijke-formules": { herberekenMs: HERBEREKEN_50K_MAX_MS },
};

const EENHEID = { openMs: "ms", herberekenMs: "ms", piekRssMiB: "MiB" };
const OMSCHRIJVING = {
  openMs: "open",
  herberekenMs: "recalculation",
  piekRssMiB: "peak memory",
};

/** Geeft per overschreden grens één duidelijke melding; leeg wanneer alles past. */
export function toetsDrempels(gemeten) {
  const meldingen = [];
  for (const [veld, grens] of Object.entries(DREMPELS[gemeten.naam] ?? {})) {
    const waarde = gemeten[veld];
    if (!Number.isFinite(waarde) || waarde < 0)
      meldingen.push(
        `${gemeten.naam}: ${OMSCHRIJVING[veld]} was not measured, guard is ${grens} ${EENHEID[veld]}`,
      );
    else if (waarde > grens)
      meldingen.push(
        `${gemeten.naam}: ${OMSCHRIJVING[veld]} measured ${waarde} ${EENHEID[veld]}, guard is ${grens} ${EENHEID[veld]}`,
      );
  }
  return meldingen;
}

/** Markdown-tabel met gemeten waarden en grenzen voor de samenvatting van de CI-taak. */
export function maakSamenvatting(rapport) {
  const regels = [
    "### Large workbook guard values",
    "",
    "| Reference | Measure | Measured | Guard | Result |",
    "| --- | --- | ---: | ---: | --- |",
  ];
  const fouten = [];
  for (const gemeten of rapport) {
    for (const [veld, grens] of Object.entries(DREMPELS[gemeten.naam] ?? {})) {
      const waarde = gemeten[veld];
      const gemetenWaarde = Number.isFinite(waarde) && waarde >= 0;
      const past = gemetenWaarde && waarde <= grens;
      regels.push(
        `| ${gemeten.naam} | ${OMSCHRIJVING[veld]} | ${gemetenWaarde ? `${waarde} ${EENHEID[veld]}` : "not measured"} | ${grens} ${EENHEID[veld]} | ${past ? "ok" : "exceeded"} |`,
      );
    }
    if (gemeten.fout) fouten.push(`- ${gemeten.naam}: ${gemeten.fout}`);
  }
  if (fouten.length) regels.push("", ...fouten);
  return regels.join("\n") + "\n";
}
