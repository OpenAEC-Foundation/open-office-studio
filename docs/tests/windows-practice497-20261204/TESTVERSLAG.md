# Windows-praktijktest 2026.49.7 — 4 december 2026

De gewone testbuild is lokaal geïnstalleerd en daadwerkelijk via de Windows-UI getest. Dit is een begrensde praktijkcontrole, geen volledige vrijgave voor alle apps of platforms.

- **Writer:** tekstinvoer, Ctrl+Backspace, Undo en Redo werkten. De inhoud is onafhankelijk uit DOCX gelezen en na normaal afsluiten in een nieuw proces zichtbaar heropend.
- **Kopieerproef:** drie verdubbelingen brachten het document van 7.579 naar 60.632 tekens, 8.664 woorden en 15 pagina’s. De derde plakactie gaf tijdelijk een lege pagina en een verouderde teller van 8. Na nog 20 seconden niets bedienen was de tekst zichtbaar en de teller 15. De totale vertraging is niet nauwkeurig gemeten. De opgeslagen tekst is exact achtmaal de begintekst; heropening in een nieuw proces toont opnieuw 15 pagina’s.
- **Spreadsheet:** `=6*7` in A1 geeft 42. Formule en resultaat staan correct in XLSX en zijn na een volledige herstart zichtbaar aanwezig.
- **Presentation:** via Outline een diatitel aangepast, Ctrl+Backspace, Undo en Redo gebruikt. De uiteindelijke titel staat correct in PPTX en verschijnt na een volledige herstart op de dia.

## Grenzen en bevindingen

De Writer-vertraging blijft een relevante performancewaarneming. Het originele gebruikersdocument voor #366 ontbreekt; deze synthetische proef bewijst geen oplossing van dat oorspronkelijke probleem. De huidige-paginawaarde bleef tijdens eindweergaven op 1 staan; de daadwerkelijke positie is niet onafhankelijk bepaald, dus dit is geen vastgestelde afzonderlijke bug.

De helper had afwijkingen bij muisklikken en focusrapportage in het native opslagvenster. Gewone toetsenbordinvoer van het volledige pad en Enter werkten. Het eerste Writer-bestand kwam in de vorige opslagmap terecht; het werkelijke bestand is daar gecontroleerd en na afsluiten naar deze bewijsmap verplaatst. Geen gebruikersbestand overschreven.

Presentation is via Outline getest, niet via directe canvasinvoer. Deze Windows-proef sluit de intermittente Linux-opslagfout #403 niet. Feedback, Email, Notes, Database en zelfstandige installers zijn in deze sessie niet functioneel getest.

## Identiteit en cleanup

Versie 2026.49.7, CI-bron `4b96000b522774b41fc2f1c936ee9beac8a7fc71`, applicatiebytes gelijk aan main `c680282f` (alleen AGENTS.md verschilt). Installer ongetekend. Uitvoerbaar bestand SHA256 `56369302b0d770c021eefd0862e5ceb073e88c3dc336e847bafe726988158ab9`.

Normale app-processen 24188 → 12244 → 22228 → 14244; oude processen waren vóór herstart afwezig. Na afloop is de app normaal gesloten en afwezig bevestigd. De eigen node_repl-kernel is gereset om de opnameclient vrij te geven; het verdwijnen van de gele rand is niet opnieuw met een opname gecontroleerd.

Geen main-merge, nieuwe build of publicatie uitgevoerd. De aparte testinstallatie blijft beschikbaar.
