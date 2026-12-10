# Windows-kandidaat d4ae9aeb — 10 december 2026

Vaste bron d4ae9aeb17d2790354eb8b9be82d47a86e98cd5c / tree90c6b16b8f63476bc761d431478e44e867229948. CI48520507938/a1, Windowsjob149061756748. Originele ZIP en pakketrapport op volledige SHA/CRC gecontroleerd; unieke NSIS en geïnstalleerde EXE afzonderlijk vastgelegd in de installermanifest. Versie2026.50.1, NotSigned. Nieuwe eigen installatiemap, oude baseline behouden.

## #433 — acceptatie geblokkeerd

De gewone rijke plakcontrole gaat al mis, vóór de snelle toetscombinatie. Een bron met zichtbaar vet/cursief is via echte Writer-selectie en Ctrl+C gekopieerd. In een nieuw leeg Writer-document is eerst CONTROL: getypt en werkelijk opgeslagen. Dat opgeslagen prefixcheckpoint is exact, zonder directe runopmaak.

Na gewone Ctrl+V en Ctrl+S is de tekst exact, maar de opgeslagen DOCX heeft één platte run: de verwachte vet/cursief-opmaak ontbreekt. De echte native Clipboard-HTML/MIME-inhoud is niet onafhankelijk gelezen. Daarom is dit een bewaarde falende controle, geen vastgestelde oorzaak of bewijs dat fix433 zelf een regressie veroorzaakt. Fastkeys/Undo/Redo blijven NOTRUN; de criteria zijn niet verlaagd.

## #434 — afgebakende native veiligheid geslaagd

De exacte ODS- en ODP-fixtures bevatten respectievelijk manifest/styles van4MiB+1. De echte app opent ze als ongetitelde XLSX/PPTX-kopie met expliciete melding dat het origineel behouden blijft. Ctrl+S opent SaveAs. Beide nieuwe uitvoerbestanden staan op eigen paden.

Onafhankelijke ZIP/XML-controle bevestigt XLSX A1=42 en PPTX-diatekst Preserve masters. De bronbestanden hebben ongewijzigde SHA256 én wijzigingstijd. Na normaal afsluiten van proces26168 zijn de uitvoerbestanden in nieuw proces21460 zichtbaar correct heropend. Dit bewijst de veilige bron/kopie-route; behoud van grafieken of diamodellen wordt hiermee niet geclaimd.

## Afsluiting

Beide eigen processen zijn normaal gesloten en afwezig gecontroleerd. De opnameruntime is gereset. Het verdwijnen van de gele rand is niet opnieuw met een opname gecontroleerd. Bewijs is lokaal bewaard en aan de integratiechat overgedragen. Geen mainmerge of publicatie uitgevoerd.
