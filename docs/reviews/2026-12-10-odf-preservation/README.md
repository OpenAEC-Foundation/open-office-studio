# Onafhankelijke ODF-bronbehoudreview — 10 december 2026

**CHANGES REQUIRED — één P2-bevinding** op ba7df995 / 2026.50.1 (PR #426/#427).

`odfBronverlies` slaat manifest.xml/styles.xml boven 4 MiB over en geeft dezelfde lege lijst als bij geen verlies. De echte openroute gebruikt die lijst om bronbehoud en doel te kiezen. Twee XML-equivalente synthetische bronnen met grafiek/twee masters tonen het verschil: klein opent als zelfstandige kopie; 4 MiB+1 behoudt het originele ODF-token en kiest terugschrijven met de normale eerste-formaatbevestiging. De werkelijke exportblokkeerfunctie werpt voor de gekwalificeerde OOXML-converteruitvoer geen fout.

De converter is bewust een geslaagde grensstub die echte repositorysjablonen teruggeeft. Dit bewijst de routeringsregressie; daadwerkelijke Rust-acceptatie/conversie van deze bronbestanden en een echte overschrijving zijn niet uitgevoerd. De bron-XML is onafhankelijk welgevormd bevonden en inhoudelijk gelijk aan de kleine controle, afgezien van witruimte. Geen volledige ODF-schema-validatieclaim.

33 bestaande gerichte tests slagen. De twee nieuwe kleine controles slagen en de twee regressies falen op de huidige bron. TypeScriptcontrole slaagt. Productcode blijft intact; deze reviewbranch is geen groene fixbranch.

Zie review.json voor code-/bronbinding, bewaarde bronbestanden, daadwerkelijke bestemming en beperkingen. Een correctie kan onbekende inspectiestatus veilig laten uitkomen op een losse kopie of expliciete weigering, zonder de XML-leesgrens onbegrensd te verhogen. Geen issue aangemaakt of gewijzigd.
