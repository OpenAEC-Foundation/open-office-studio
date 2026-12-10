# Windows-praktijktest 10 december 2026

Getest: Open Office Studio 2026.50.1, applicatiebron ba7df995 / tree a7c901fc. CI-producer 48366380668, head 7fa6bc1b met exact dezelfde tree. Deze ontwikkelbuild bevat nieuwere code dan de openbare release met hetzelfde versienummer. De installer is NotSigned.

## Resultaten

- Writer: drie verdubbelingen van 7.579 naar 60.632 tekens, 8.664 woorden en 15 pagina’s. Opgeslagen DOCX bevat exact acht keer de oorspronkelijke tekst. Normaal afsluiten en heropenen in een nieuw proces geslaagd.
- Tijdens de derde plakactie waren na ongeveer 9 seconden wel spellingstreepjes maar geen letters zichtbaar. Bij de volgende observatie na ongeveer 36 seconden was alles vanzelf zichtbaar. Dit zijn observatiegrenzen, geen exacte prestatiemeting. De teller herstelde; de oorspronkelijke minutenlang vastgelopen gebruikerscasus is hiermee niet gereproduceerd.
- Spreadsheet: 10.000 rijen, 40.001 cellen en 10.001 formules geopend. Wijziging A1 naar 10 gaf C1=12 en som E1=150015009. Navigatie naar rij 10.000, opslaan, volledige XML-controle en zichtbaar heropenen in een nieuw proces geslaagd.
- Gewoon rijk plakken in Writer behield vet/cursief. Tekstuitwisseling Writer–Kladblok in beide richtingen geslaagd. Negen Spreadsheet-cellen werden correct als tabel in Writer geplakt en bleven na heropenen behouden.
- Bevestigde klembordfout: Ctrl+Shift+V gevolgd door gewone Ctrl+V na 314 ms maakt beide kopieën opmaakloos. De tweede plakactie hoort rijk te zijn. Vastgelegd in UI, invoertijden en DOCX XML; de integratiechat behoudt de bestaande issueclaim.

## Bewijs en grenzen

De JSON-audits in deze map bevatten hashes, tellingen, XML-controles en bronidentiteit. UI-waarnemingen en relevante screenshots zijn bewaard. Dit is afgebakende Windows-bediening, geen volledige acceptatie van alle apps, bestandsformaten en platformen. Linux/macOS/browser- en bronreviews staan in de aparte integratieoverdracht.

## Afsluiting

Eigen Office-documenten opgeslagen, Office normaal afgesloten en proces/venster afwezig gecontroleerd. Eigen Kladblokvenster gesloten; bestaande herstelde gebruikerstab bleef ongewijzigd en de inhoud is niet gelezen. Eigen bedieningskernel gereset om opnamebronnen vrij te geven. Het verdwijnen van de gele rand is niet opnieuw met een opname gecontroleerd en wordt niet als onafhankelijk bevestigd geclaimd.

Geen mainwijziging, tag of publicatie uitgevoerd. De andere computer blijft release-eigenaar.
