# Encodercache tegen actuele bron

## Uitvoering op 7 december

De opstelling is hersteld zonder de kandidaatpatch te veranderen. De kern is nu
workspace-lid zodat Cargo de librarytests ervan kan uitvoeren. De eigen locks
worden offline opgelost vóór het vastzetten van bronhashes: alle 106 bestaande
pakketversies/checksums behouden, negen pakketten toegevoegd voor de uitgebreide
workspace-resolutie. Beide variantlocks zijn bytegelijk. Dit verandert geen
productlock of historische pin.

De kern-testbuild compileert ook niet-geselecteerde tests met include_bytes!.
Vier ontbrekende fixtures worden op de verwachte paden gekopieerd uit lokale
pakketbronnen van versie 0.5.1. Hun bytes zijn apart vergeleken met pakketarchieven
waarvan de checksums exact aan native/Cargo.lock zijn. De fixtures en hun bronnen
zijn gehasht; beide varianten bevatten dezelfde bestanden. Voorbereiden vereist
die lokale pakketbronnen. Een ontbrekende of dubbelzinnige bron stopt de proef.

Echte Linux x86_64-releaseproeven met --locked --offline zijn groen:
30 ongefilterde office-writer-plakken-librarytests in basis en 31 in kandidaat.
De kandidaat behoudt alle 30 testnamen en voegt precies de proef voor
cachegewicht/vrijgave na afgewezen vector toe. In beide varianten zijn alle
11 deterministic::tests groen; 973 andere kern-librarytests zijn uitgefilterd.
Geen volledige kernsuite uitgevoerd.

Beide protocolbinaries verwerken dezelfde 57 opgenomen native aanvragen met
samen 1052 ASCII-tekens. Delta, basis, vector en caret zijn exact aan de opname
en tussen varianten. De interne resultaatenvelop schema1 wordt uitgepakt en
naar native schema2 genormaliseerd; preparationMs wordt verwijderd. Dit is geen
bytegelijkheid van de volledige JSON-envelop of transportacceptatie. De
bewijsverzamelaar herhaalt de veldvergelijking zelfstandig.

De eerste offline poging miste encoding_rs 0.8.43; één locked fetch haalde die
versie op. De volgende beurt werd tijdens compilatie onderbroken. Daarna zijn
achtereenvolgens de ontbrekende workspace-inschrijving, lockresolutie en vier
fixtures vastgesteld. Alle negatieve logs en eerdere bronkopieën zijn behouden;
elke herstelstap gebruikte een nieuwe map. De uiteindelijke map is
.local/integratiecontrole/encodercache-actueel-werkruimte-v3. Afzonderlijke
basis/kandidaat-targets zijn via een lokale symlink hergebruikt, uitsluitend na
elkaar. Geen caches, referenties of gebruikersdocumenten verwijderd.

Drie Python-syntaxcontroles opnieuw groen; bestaande uitvoermap geweigerd met
ongewijzigd bronmanifest. De negen eerdere Python-tests zijn niet herhaald.
Bron-/fixturehashes en oorspronkelijke guards blijven exact gecontroleerd.
Alle 132 oude desktopbinaries, standaarddist 529 byte/mode/mtime, SDK/productbron
en vendorkern behouden. Nieuwe private CLI-binaries zijn geen desktopbuild.

Nog open: rechtstreekse cached-encodergevallen met pending updates/deletions,
collisies, herhaalde mutaties en cachetreffers; een harde RSS-grens of duurproef
is niet bewezen. De bestaande encoderselectie bewijst dit niet voor de cache.
Geen actuele Tauri-/frontend-/visuele-/snelheidsacceptatie, volledige Rust-suite,
frontendtests, TypeScript, Windows/macOS, andere edities of journaalfeature.
Geen productwijziging/promotie of issue/migratiegebied voltooid.

Zie het [uitvoeringsverslag](../../../docs/tests/2026-12-07-writer-encodercache-actueel-uitvoering.json).
Volgende stap: die directe cachegevallen in een nieuwe afzonderlijke kandidaat
toetsen; daarna pas een geïsoleerde desktopvergelijking. Ernstige Writer-lag en
selectieteller blijven open; Database laatst.

## Eerdere voorbereiding op 5 december (historisch)


Twee afzonderlijke kopieën van actuele docx-edit en office-writer-plakken,
zonder productwijziging. De historische zuivere transformatiefuncties worden
hergebruikt; historische bereid-/bouwscripts, pinnen en proeven blijven intact.
Alle oorspronkelijke bestanden en gedeelde Rust-afhankelijkheden zijn gehasht.
Bestaande uitvoermappen worden geweigerd, kopieën worden niet overschreven.

De kandidaat wijzigt vier Rust-bestanden: objectgebonden encoderwaarden-cache,
verhuizing met de bevestigde voorstelreplica, toegang vanuit EditingDoc en
meetellen van cachegewicht in BronSpiegel. De bestaande exacte client-/basisdigest-/
voorstelbytebinding, vector-/pending-/grootteguards en normale encoder blijven
behouden. Koud maximaal32MiB geteld cachegewicht, geen harde proces-RSS-grens.
Pending encodeert via de oorspronkelijke encoder. Eén historische Rust-proef
voor gewicht/vrijgeven na afgewezen vector wordt in de kandidaat toegevoegd.
Dit is kandidaatbron, geen bewezen gedrags- of veiligheidsacceptatie.

Uitgevoerd: voorbereiding van beide complete kopieën, exacte bron-/historische
pincontrole, wijzigingsomvang vier bestanden, behoud bestaande encoder-testmodule,
pending-terugval en cacheboekhouding als broncontrole. Beide Cargo-manifesten
met metadata --offline --locked --no-deps groen; geen dependencybouw of Rust-test.
Negen bestaande Python-tests voor encoder-/replicacache groen, drie nieuwe
Python-scripts syntactisch gecontroleerd. De broncontroles blijven nadrukkelijk
onderscheiden van daadwerkelijke byte-/vector-/pending-/geheugenproeven.

De uitvoerder is concreet voorbereid: alle office-writer-plakken-librarytests
ongefilterd in basis/kandidaat, testnamen vergelijken met precies één extra
cacheproef, daarna de bestaande deterministic::tests-selectie. Vervolgens beide
protocolbinaries op dezelfde57vastgelegde echte aanvragen/1052tekens; antwoorden,
delta's, basis, vector en caret exact aan vastgelegde native antwoorden, met
alleen gemeten tijden verwijderd. Dit deel is NIET uitgevoerd of geaccepteerd.
Aanvraagfixture en gedeelde yrs/docx-parse-bronnen zijn apart gehasht.

De werkelijke uitvoerpoging stopt vóór Cargo met code2: circa336MiB vrij,
bouwvloer4GiB. De grens is in toetsen.py vastgelegd en sluit aan op de behouden
bouwvloer in docs/voortgang-migratie.md. Geen compiler gestart, geen Rust-proeven
of benchmarks groen verklaard. Meer vrije ruimte is nodig voor vervolgstappen;
bestaande gebruikersdocumenten, referenties en bouwcaches worden niet opgeruimd.
Alle132bestaande desktopbinaries, standaarddist529byte/mode/mtime,
SDK/productbron en vendorkern exact behouden.

```sh
python3 native/onderzoek/writer-encodercache-actueel/voorbereiden.py .local/integratiecontrole/encodercache-actueel
python3 native/onderzoek/writer-encodercache-actueel/controleren.py .local/integratiecontrole/encodercache-actueel
# Na voldoende vrije ruimte, op de bestaande gecontroleerde kopie:
python3 native/onderzoek/writer-encodercache-actueel/toetsen.py .local/integratiecontrole/encodercache-actueel
```

De eerste opdracht is eenmaal uitgevoerd; bij herhaling wordt de bestaande map
behouden. Elke toetspoging krijgt een eigen verslag. De uitvoerder gebruikt een
eigen bouwslot en afzonderlijke targetmap per variant; geen gelijktijdige builds.
Cargo-metadata is geen compilerbewijs. Platformacceptatie alleen beoogd Linux;
Windows/macOS/andere edities/journaalfeature/frontend/GUI/IME/paint/FPS niet getoetst.
Ook249modeltests/25gerichte frontendtests/volledige Rust-suite niet herhaald.
Geen huidige-desktop- of snelheidsacceptatie, geen issue/migratiegebied gesloten.

Zie het [verslag](../../../docs/tests/2026-12-05-writer-encodercache-actueel-voorbereiding.json).
Patch, vier kandidaatbestanden, manifesten/locks, bronhashes en controlelogs staan
in het gehashte archief. Volledige bronkopieën en gehashte lokale afhankelijkheden
blijven nodig; geen zelfstandige bouwomgeving of nieuwe binary meegeleverd.
Volgende stap: ruimte vrijmaken en de voorbereide Rust-proeven uitvoeren;
pas na gegevens-/fout-/geheugenbewijs een desktopvergelijking overwegen.
