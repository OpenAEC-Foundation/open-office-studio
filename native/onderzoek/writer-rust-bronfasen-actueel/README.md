# Actuele Rust-bronfasen op bewaarde meetbinary

Geen nieuwe build of productwijziging. De behouden native bronfasen-binary
(d53eda4a…) heeft meetregels rond prepare_confirmed_clipboard_fragment_cached.
Alle184Rust-bronbestanden en Cargo.toml in haar kernkopie zijn exact gelijk aan
de huidige vendorkern na uitsluitend verwijderen van de vaste meetregels in
clipboard_batch.rs. Per bestand oorspronkelijke/kopie/genormaliseerde hashes
opgenomen en onafhankelijk opnieuw gecontroleerd. De oudere frontend is niet
gelijkgesteld aan de huidige U-desktop; geen huidige-frontend-/snelheidsacceptatie.

Eén eigen native Linux/schema2/2026.45.52-ronde zonder journaalopt-in. Bestaande
binary bevat de journaalfeature, maar deze proef gebruikt schema2.1052fysieke
ASCII-tekens:57gewone aanvragen, één koude reconstructie en56hergebruikte
voorstelreplica’s. Alle opvolgende aanvraagbytes exact aan vorige voorstel-delta,
basis/client/document/positie gekoppeld, aanvraaghash en antwoordbinding exact.
Bestaande invoermeting: alle57uitkomsten rust/één poging, nul overgeslagen.
Faselogregels hebben geen eigen request-id; eerste57regels in volgorde gekoppeld
via aantallen, voorbereidingsduur, byteketen en gewone invoerprefix. Geen algemener
parallel-requestcertificaat.

Warme fasen in deze ene ronde, milliseconden opgeteld:

| Fase | ms |
| --- | ---: |
| Validatie | 0,654 |
| Cachebinding | 178,693 |
| Import | 0,168 |
| Vector | 0,582 |
| Volledige snapshot | 2041,821 |
| Mutatie | 889,287 |
| Replicahash | 125,932 |

Koude import259,958ms, koude snapshot36,407ms. Hele Rust-binnenmeting3684ms;
alle fasen inclusief koud circa3571,920ms. Fasen zijn opvolgende verstreken
tijdsverschillen, geen exclusieve CPUtijd. Rust-binnenmeting omvat extra werk
buiten de gelogde helper. Geen optelling met de andere desktop-/transportmetingen
of snelheidsratio tussen verschillende frontends/processen. Herimport per batch
is in deze ronde niet de oorzaak; volledige serialisatie blijft de grootste warme
fase. Dit verandert geen bron-/basisdigest-/voorstelbyte-/vector-/pendingguards.

Functioneel eigen oude variant:bronexacte Undo/Redo,128XML-exacte tabellen,
styles/settings exact, eindtekst1052tekens plus gecontroleerde snelle vervanging,
Save vóór tekstantwoord en Niet opslaan met laat antwoord/nieuwe editor groen.
Drie beelden behouden, invoer-redo handmatig bekeken. Geen numerieke pixelgelijkheid
met huidige U of volledige GUI-/65pagina-acceptatie geclaimd. De telling van deze
oudere frontend wordt niet gebruikt om de huidige selectieteller gerepareerd te
verklaren. Alle132oude desktopbinaries, standaarddist529byte/mode/mtime,
SDK/productbron en vendorkern behouden; alleen eigen testkopie gewijzigd.

Geen249modeltests/25gerichte frontendtests/volledige Rust-suite/TypeScript/builds/
platforms/edities/installers/release/CI herhaald. Geen duur-/IME-/paint-/FPS- of
productacceptatie. Ernstige Writer-lag/selectieteller open; geen issue of
migratiegebied gesloten.

```sh
python3 native/onderzoek/writer-rust-bronfasen-actueel/controleren.py .local/integratiecontrole/native-rust-bronfasen
```

Zie het [verslag](../../../docs/tests/2026-12-05-writer-rust-bronfasen-actueel.json).
Volledig bewijs in gehasht archief, behouden native binary/SDK/systeemgereedschap
blijven gehashte lokale afhankelijkheden. Geen zelfstandige bouwomgeving.
Volgende stap: encodercache-alternatief afzonderlijk tegen actuele bron toetsen,
eerst bronbyte-/vector-/pending-/geheugencontroles, daarna pas desktopvergelijking.
Historische proeven/pinnen behouden; geen productpromotie op componenttijd alleen.
