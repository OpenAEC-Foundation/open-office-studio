# Beoordeling van de rekenbladvoorstellen (#376)

De [voorstellen](https://github.com/OpenAEC-Foundation/open-office-studio/issues/376)
vragen om een werkblad dat overzichtelijk blijft bij groei en om kortere routes
voor terugkerende handelingen. Het werkbladmodel en de formules blijven in
standaard XLSX. Daardoor blijven bestanden in andere kantoorsoftware bruikbaar.

| Voorstel | Besluit in Rekenblad |
| --- | --- |
| Begrensd raster, groeien met plusknoppen en export | Het [begrensde raster](begrensd-raster.md) groeit per werkblad. De plusstroken vergroten het zichtbare gebied. De werkmap blijft een gewoon XLSX-bestand. |
| Relatieve rijverwijzingen, de laatste rij en benoemde gegevensgebieden | Gebruik gewone celverwijzingen, benoemde bereiken en tabelverwijzingen. In **Doorvoeren tot cel** kan `K(last)` de laatste zichtbare rij van een begrensd raster kiezen. Eigen formulesyntaxis zoals `A@row`, `grid.dr` en `C(footer-1)` past niet binnen deze bestandsafspraak. |
| Koppen, voetregels, vastzetten, gegevensvalidatie, filteren en sorteren | Gebruik tabellen, filters, validatieregels en vastgezette vensters. Automatisch vastzetten bij een bepaalde schuifpositie, een aparte ongenummerde filterrij en sorteren met verplaatsbare rijnummers vallen buiten het werkbladmodel. |
| Meerdere rijen en kolommen in één keer invoegen | Het contextmenu opent een venster met het aantal en de positie. De maximumwaarde volgt het invoegpunt. Een invoeging gebeurt als één ongedaan-maakstap. |
| Een formule over meerdere regels bewerken | **Formule bewerken in venster** biedt een grotere editor met regeleinden. De werkmap bewaart de formule in standaardnotatie. |
| Samengevoegde cellen directioneel vergroten of verkleinen | Gebruik samenvoegen en samenvoegen opheffen. Een aparte bewerking die bij uitrekken aangrenzende cellen overneemt is niet opgenomen. |
| Formules en waarden doortrekken zonder slepen tot het doel | **Doorvoeren tot cel** accepteert een celadres, rijnummer of kolomletter en gebruikt het gedrag van de vulgreep. |
| Zoekbare en meegroeiende keuzelijsten | De zoeklijst werkt met vaste waarden, directe bereiken en benoemde bereiken. Bij een direct bereik kan de gebruiker de lijst bewust uitbreiden met aaneengesloten waarden. Gedeelde namen worden beheerd via Naambeheer. Hiërarchische categorieën en een eigen `.type`-verwijzing zijn niet opgenomen. |
| Klikacties in cellen | Gebruik hyperlinks voor navigatie. Cellen krijgen geen mechanisme om willekeurige code uit te voeren. |
| Een werkmap als verzameling apart geladen bladen | Bladtabs en bladnavigatie houden het bestaande werkmapmodel. Apart geladen bladen met een eigen bewerkingsgeschiedenis en onafhankelijke formuleberekening zijn niet opgenomen. |
| Gerelateerde kolommen, selecteren uit gekoppelde rijen en SQL | Gebruik standaard zoekformules voor waarden uit andere tabellen. Relationele bewerkingen horen bij Database Studio. Er komt geen aparte SQL-taal in werkbladformules. |

De kernproeven staan in [ideeen376.test.ts](../../src/rekenblad/ideeen376.test.ts).
Ze controleren onder meer de grenzen van het werkblad, het meeschuiven van
formules en het bewaren van formules en validatiebronnen na heropenen.
