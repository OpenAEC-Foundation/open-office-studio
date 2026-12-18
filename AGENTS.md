# Werken aan Open Office Studio

## Samenwerken via pull requests

- De ontwikkelaar en de agents leveren wijzigingen via een PR naar `main`. Controleer vóór de start wie het issue behandelt en welke PR's er al zijn. Wijs het issue toe of vermeld de eigenaar in het issue als meerdere mensen hetzelfde account gebruiken.
- Haal bij iedere nieuwe taak eerst de actuele `origin/main` op en maak daarvan een eigen taakbranch, bijvoorbeeld `codex/issue-403-pptx-save`. Sla bestaand werk vooraf veilig op in de eigen branch; overschrijf of reset geen bestaand werk. Werk een lokale `main` alleen met een fast-forward bij. Houd lopende taakbranches intact en neem nieuwe `main`-wijzigingen daarin alleen gecontroleerd op, met de relevante hercontroles.
- De Tauri-agent bundelt waar zinvol ongeveer tien samenhangende issues per PR. Een kleine zelfstandige fix kan een eigen PR krijgen. Het parallelle native Rust-traject volgt zijn eigen planning.
- Test de wijzigingen eerst lokaal op Linux. Maak de PR reviewklaar als de bundel is getest. Beschrijf de wijzigingen, het testbewijs en wat nog openstaat. Gebruik `Closes #…` voor afgeronde issues en `Refs #…` voor deelwerk.
- De agent beoordeelt PR's van de ontwikkelaar en verwerkt reviewfeedback op eigen PR's. Merge zodra de review is afgerond, de PR correct op de actuele `main` kan worden gemergd en de toepasselijke checks op de laatste PR-commit groen zijn.
- GitHub verwijdert de bronbranch van een gemergde PR in deze repository. Controleer bij achtergebleven branches de actuele tip, nieuw werk sinds de merge, open PR's die de branch gebruiken en actieve worktrees. Breng benodigde vervolgwijzigingen via een eigen, geteste PR naar `main`. Ruim een branch op wanneer het werk aantoonbaar is opgenomen of met de eigenaar is vastgesteld dat het kan vervallen. Gebruik bij handmatig opruimen de gecontroleerde commit als lease.

## Tokenzuinig samenwerken

- Houd één integratiechat voor taakverdeling en samenvoegen. Geef bij toegestaan parallelwerk elke uitvoerder één afgebakende taak met issue, doel, bestanden, commit, acceptatiecriteria en grenzen. Gebruik een korte aparte context voor onafhankelijk deelwerk.
- Hervat vanuit de laatste overdracht en controleer wat is veranderd. Lees gericht relevante regels en verschillen. Bewaar lange logs en bewijs in bestanden.
- Laat één chat per run de voortgang volgen en bewijs ophalen. Hergebruik geldige resultaten op dezelfde commit en deel de bestanden voor onafhankelijke controle. Alle verplichte controles en toestemmingen blijven gelden.
- Stem gericht af bij taakverdeling, overlap of blokkades. Bundel reviewpunten. Sluit af met één korte overdracht aan de integratiechat met issue, branch, commit, testresultaten, bewijslink en open risico's. Vermijd wachtchats en ongevraagde statusrondes.

## Vaste releases van de Tauri-apps

- De releaseagent verzorgt op dinsdag en vrijdag om 12.00 uur in `Europe/Amsterdam` één gezamenlijke release van de suite en de afzonderlijke apps. Sla een ronde zonder nieuwe productwijzigingen over. Een PR-merge start op zichzelf geen release.
- Haal vóór het vastzetten van iedere release de nieuwste `origin/main` op. Vergelijk de sinds de vorige stabiele release gemergde product-PR's en de verwachte fixes van beide computers met de gekozen releasecommit. Controleer opname via de uiteindelijke merge-, squash- of rebasecommits en hun wijzigingen; alleen een branchnaam of een bestaande PR is geen bewijs van opname. Ontbreekt een verwachte gemergde fix of een vereiste groene controle, rond de release dan niet af voordat dit is opgehelderd.
- Kies een geteste groene commit op `main` en leg deze vast voor de release. Neem alle gemergde productwijzigingen sinds de vorige stabiele release mee. Wijzigingen die daarna op `main` komen, gaan mee in de volgende ronde. Controleer vooraf of dezelfde uitgave al loopt.
- Vermeld de vastgelegde broncommit en alle opgenomen PR-nummers met een korte omschrijving in de releasenotities of een gelinkt overzicht. Benoem verwachte fixes die nog niet gemergd zijn of pas na de releasefreeze zijn samengevoegd als niet opgenomen in deze ronde; deze blijven voor een volgende release.
- Gebruik de bestaande weekversie en releaseworkflow. Schrijf releasenotities en downloadnamen in het Engels. Controleer de Windows x64-installers, de ondertekende en genotariseerde DMG's voor Apple Silicon, en de Linux x64-AppImages en DEB-pakketten met hun handtekeningen.
- Publiceer de stabiele release zodra alle platformen, bestanden en ondertekende checksums zijn gecontroleerd. Verifieer vervolgens dat de downloadlinks voor elke app publiek werken.

## Issues aanmaken en bijwerken

Kies één issue per zelfstandig te reproduceren, op te lossen en te testen
probleem. Combineer varianten alleen wanneer ze dezelfde afgebakende fout en
acceptatiecriteria betreffen. Bundel niet uitsluitend op een gedeeld onderwerp
zoals donkere modus. Verdeel groter werk in concrete issues en koppel die
waar nuttig aan een bestaand overkoepelend issue of als sub-issues; maak geen
extra verzamelissue wanneer een passend overzicht al bestaat.

Zoek vóór het aanmaken naar open én gesloten duplicaten en lees hun inhoud.
Vul een passende bestaande melding aan. Onderscheid bugs, verbeterwensen en
onderzoek. Vermeld de relevante omgeving en
versie, reproductiestappen, werkelijk en verwacht gedrag, toetsbare
acceptatiecriteria en relevant bewijs. Maak duidelijk welk gedrag door de
gebruiker is gemeld, op screenshots zichtbaar is of zelfstandig gereproduceerd
werd. Stem bij meerdere actieve chats af wie de melding aanmaakt en oplost.
Richt bestaande issues niet zonder afzonderlijke opdracht massaal opnieuw in.

Schrijf titels en beschrijvingen van issues in het Engels. Behoud technische
identificatoren en exacte oorspronkelijke proeftekst wanneer die nodig zijn
om een fout te reproduceren. Laat bestaande labels en statussen bij een
vertaling ongewijzigd.

Deze regels gelden voor iedere AI-agent, op iedere computer. Lees vóór het
maken van een issue [de labelafspraken](docs/issue-labels.md), de beschikbare
repositorylabels en mogelijke duplicaten.

- Lees titel én beschrijving. Kies ten minste één onderdeel en één soort werk.
- Gebruik bestaande labels; maak geen alternatieve namen zoals `writer`,
  `excel` of `bugfix`. `notities` is uitsluitend de Notition-module, niet een
  celnotitie of presentatornotitie.
- Voeg `ui` toe wanneer bediening of interfaceweergave centraal staat, en
  `formaten` wanneer openen, opslaan, import, export of bestandsbehoud centraal staat.
- Een fout in bestaande functionaliteit krijgt `bug`; een nieuwe functie of
  verbeterwens krijgt `enhancement`. Noem een gemelde fout niet onafhankelijk
  bevestigd wanneer je die niet zelf hebt gereproduceerd.
- Geef labels direct mee bij het aanmaken, ook via CLI/API. Bijvoorbeeld:
  `gh issue create --repo OpenAEC-Foundation/open-office-studio --title 'Writer: ...' --body-file issue.md --label tekst --label bug --label ui`.
- Behoud relevante labels bij updates. Stel prioriteit, status of toewijzing
  niet op eigen initiatief opnieuw vast bij uitsluitend categoriseren.
- Ontbreken rechten om labels toe te passen, meld dat expliciet; beweer niet
  dat een issue is gecategoriseerd als die wijziging is geweigerd.

De workflow `Issue-labels controleren` controleert nieuwe en gewijzigde issues.
Het issueformulier kan de gekozen labels automatisch laten toepassen. Bij
vrije tekst moet de maker de labels meegeven; ontbrekende categorieën leveren
een mislukte workflowrun met een concrete melding op.
