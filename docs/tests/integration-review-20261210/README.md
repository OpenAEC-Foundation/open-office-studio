# Review- en praktijktestronde — 10 december 2026

De applicatie is vastgezet op **ba7df995831e25f3cce9d7881062e13718dbddc3**, tree **a7c901fc4462c70667e40012f157b606eccea3c0**, versie **2026.50.1**. PR432-head 7fa6bc1b heeft exact die tree. De oudere publieke tag met hetzelfde versienummer wijst naar andere bronbytes. Latere wijzigingen worden niet stil in deze ronde opgenomen.

Deze branch voegt alleen regressietests en review-/testbewijs toe. Er is geen productfix, mainmerge, release, tag of publicatie uitgevoerd. De andere computer blijft releasebeheerder. Een groene testbuild betekent geen volledige native acceptatie.

| Onderdeel | Werkelijk resultaat | Grens |
|---|---|---|
| Browser, Windows/Linux/macOS | Run [48506255013](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/48506255013) geslaagd. 60 tab-/focus-/historycases en 24 Writer-issue/route-uitvoeringen; productie `/` én `/office/`. Bron-, buildreceipt- en subrapporthashes gecontroleerd. | Chromium op drie hostsystemen; geen drie native desktopacceptaties. Linux-extra's zijn afzonderlijke begrensde controles. |
| Aanvullende tests samen | 35 nieuwe regressies slagen; TypeScript slaagt. Veilig knippen, echte rijke tekstkopie, opslagfout/documentlevensduur, geneste DOCX-controls en bulkrijen/-kolommen. | Geen nieuwe productbytes. De afzonderlijke reviews bewaren ook hun oude/afgewezen testopstellingen. |
| Windows-praktijk | Grote DOCX: exact 8×7579 tekens, 15 pagina's, opgeslagen XML en normale procesheropening geslaagd. XLSX: 10.000 rijen, 40.001 cellen, 10.001 formules, bewerken/herberekenen/navigeren, opgeslagen XML en nieuw-procesheropening geslaagd. Writer↔Notepad-tekst, rijke plakcontrole en negen Spreadsheetcellen als Writer-tabel/save/heropen slagen. | Eén lokale operator; geen volledige module-/formaatmatrix, exacte snelheidsbenchmark of volledig geheugengebruik gemeten. [Eindrapport](windows-observations/TESTVERSLAG.md). |
| Linux native, bestaande producer | Huidige bron/pakket- en bewaarde beperkte edit/save/reopen-bewijzen gekwalificeerd. | Eén werkelijk DOCX-outputbestand bewaard; overige native batchoutputs/MCP-transcript en normale wait0/noSignal-exitbewijzen ontbreken. [Details](../linux-current-evidence-20261210/README.md). |
| macOS, bestaande producer | Bron/ARM64/Info/inventaris en beperkte open-/renderbewijzen gekwalificeerd. | **Strict codesign FAIL** op deze CI-app; linker-adhoc zonder gebonden resources. Geen actuele native edit/UndoRedo/save/normalquit-acceptatie. Dit kwalificeert de oudere publieke release niet. [Details](../../../qa/mac-platform-proof-20261210/handoff.json). |

## Bevindingen en open issues

- **Klembordfout bevestigd:** na CtrlShiftV maakt een gewone CtrlV binnen 1,5 seconde ook platte tekst. Echte productiecallback én Windows/DOCX tonen dit; een gewone rijke plakcontrole behoudt wel bold/italic. De gemeten toetsenreeks had 314 ms tussen de opdrachten. Dit is een bestaande fout uit oktober, niet veroorzaakt door PR424/425. [Bronreview](../../../qa/clipboard-review-20261210/README.md) en [native XML-bewijs](windows-observations/clipboard-rich-fast-xml-audit.json).
- **ODF-routeringsbevinding:** metadata boven 4 MiB wordt niet geïnspecteerd en toch als geen gedetecteerd verlies behandeld. De echte doelkeuze is met een gecontroleerde convertergrens gereproduceerd. Werkelijke Rust-conversie en bestandsover­schrijving zijn niet uitgevoerd; er blijft een algemene formaatwaarschuwing. [Afzonderlijke review](../../reviews/2026-12-10-odf-preservation/README.md).
- **Writer-weergavewaarneming:** na de derde volledige documentverdubbeling waren bij de observatie op 8,896 s alleen spellinglijnen zichtbaar; op 36,418 s was de tekst zonder verdere invoer volledig terug. Opgeslagen tekst en heropening kloppen. Dit is geen exacte latency en geen bewezen reproductie van de oorspronkelijke #366 met ontbrekende gebruikersfixture.
- **#403 blijft open:** herstel na geïnjecteerde opslagfouten en verouderde documentcallbacks wordt getest; de oorspronkelijke intermitterende serializertrap is niet verklaard of als opgelost aangetoond. [Review](../review-403-20261210/README.md).
- **#400 blijft gedeeltelijk:** echte huidige WASM weigert de diepe invoer gecontroleerd en kan daarna een nieuw document bewerken/opslaan/heropenen; de browserweigering plus vervolgdocument slagen op beide routes en alle drie hosts. De exacte oude fixture, native platformacceptatie en directe Rust-previewroute blijven open. [Review](../issue400-review-20261210/README.md).

[issue-coverage.json](issue-coverage.json) koppelt alle 18 bij intake openstaande issues aan het recente werk en resterende criteria. Geen issue is gesloten, heropend, heringedeeld of opnieuw toegewezen. #370 blijft bij de bestaande eigenaar JanAdriaan891. PR317 en PR116 blijven afzonderlijke oudere trajecten.

## Bewijs en hergebruik

[intake.json](intake.json) bewaart de gelezen issue-/PR-inhoud. [browser/qualification.json](browser/qualification.json) bindt de drie volledige originele proofZIPs, routes en rapporten aan de vaste bron. [combined-validation.json](combined-validation.json) beschrijft de gecombineerde gerichte controle. [findings.json](findings.json) onderscheidt bronreproductie, native bestandbewijs en waarnemingen. [index.json](index.json) inventariseert de centrale bewijsbytes.

De aanvullende [onafhankelijke browseraudit](../../reviews/2026-12-10-browser-run-48506255013/review.json) controleert ook zes bewaarde EPUB→DOCX-bestanden. De #400-browsercase controleerde de download tijdens de uitvoering, maar bewaart die downloadbytes niet; een tweede XML-audit daarvan is dus niet geclaimd. Frappe/room/agenda-extra's hebben geen afzonderlijke rawrapporten in deze artifacts. Linux-PDF/media-extra's blijven bewaarde rapportclaims, geen volledige layoutacceptatie.

De lokale [testbuildmanifestatie](windows-testbuild/manifest.json) en [LEESMIJ](windows-testbuild/LEESMIJ.txt) horen bij `.local/testbuild-ba7df995-20261210/Open Office Studio_2026.50.1_x64-setup.exe`: 74.175.925 bytes, SHA256 `309eddc69bf7c1054444155e46442a6c8b29d8e58b61408ac842f92d6b33f856`, **NotSigned**. Deze testkopie is geen publieke release.

Eigen test-Office en eigen Notepadvenster zijn gesloten en het proces is afwezig; de bedieningskernel is gereset. De bestaande gebruikerstab bleef ongewijzigd. Het verdwijnen van de gele rand is niet met een nieuwe opname gecontroleerd en wordt niet afzonderlijk geclaimd. Alle eigen CI-jobs van deze ronde zijn voltooid; er volgt geen automatische vervolgproef.

De nieuwe positieve tests zijn geschikt voor afzonderlijke review. De bewust rode ODF- en klembordreproducties zijn onderzoeksbewijs, geen groene productfix. Voor een volgende productronde moeten eerst afgebakende correcties, review en de daardoor relevante platformhercontroles worden vastgezet. Er is geen extra native build gestart alleen om dezelfde applicatie opnieuw te produceren.
