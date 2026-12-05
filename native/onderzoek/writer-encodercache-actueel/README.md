# Encodercache tegen actuele bron: voorbereiding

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
