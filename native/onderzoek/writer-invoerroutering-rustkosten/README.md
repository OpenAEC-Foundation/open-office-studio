# Fysieke invoerroutering en Rust-kosten

Twee geslaagde eigen native Linux x86_64/schema2/2026.45.52-proeven zonder
journaalfeature op bestaande U/private binary/vier oorspronkelijke bundels.
Geen productwijziging, nieuwe build of versoepeling van guards/cachetoelating.

Eerste proef: vijf brongebonden autoContinue-meetpunten in oorspronkelijke
editorsbundel. Werkelijke debuggerlocaties gecontroleerd tegen unieke bronpunten,
verplaatsingen maximaal12UTF16-kolommen en opgenomen.1110fysieke ASCII-tekens,
141invoerbatchwaarnemingen met samen1110tekens. Alle buitenvoorwaarden groen:
geen mutatiebatch, geen bereikselectie, body, geen wijzigingsregistratie of
hangende opmaak, ASCII en beide callbacks functies. Geen waargenomen resident-
call, renderer-invoercallback of buitenste gewone terugval. De1110insertText-
waarnemingen staan naast1110waarnemingen zonder inputType; dit zijn geen2220
tekens of bewijs van dubbele tekstmutatie. Bron/eindexport blijven exact1110.

Broncode en25gerichte tests bevestigen de bedoelde volgorde: desktop-Rustprovider
vóór worker; true rondt af, false kan bij actuele editor terugvallen. De provider
wordt via de context aan gewone tekst gekoppeld, rustTekst gebruikt rustPlakken.
Dat verklaart als broninferentie waarom de expliciete residentcallback uit de
voorgaande proef een andere route is. Geen zelfstandig live identiteits- of
retourcertificaat van de callback; directe live retourwaarneming blijft open.

Vier uitgebreidere debuggerproeven strandden in de eigen testeditor op
SyntaxError: Unexpected token '['; daarna api().flushPendingInput niet bereikbaar.
Een ervan las alleen callbackbron op het werkende gatepunt, een andere had extra
await-meetpunten zonder bronlezing. Oorzaak niet vastgesteld; geen normale
productfout gereproduceerd of foutinjectiecertificaat. Alle vier code1, scripts,
rapporten en foutbeelden bewaard als negatief bewijs. Geen positieve acceptatie
uit die proeven. Geen gebruikersdocumenten of productbestanden gewijzigd.

Vervolgens bestaande optionele __OPENAEC_WRITER_INVOERMETING__ gestart/gestopt,
zonder debuggermeetpunten of callbackbronlezing.64monsters, nul overgeslagen,
alle uitkomst rust en één poging. Binnenmeting Rust samen3423ms (46–145ms per
monster), transportstappen samen3834ms, gemeten adapterduur samen4665ms.
Andere stap-sommen: cursor57, bron108, hash191, aanvraag6, binding25, mutatie173,
selectie269ms. Binnenmeting zit binnen transport; niet optellen als exclusieve
CPUtijd. Transport/hash bevatten hoofdthread-/planningswachten en klokafronding.
Geen prestatieratio met eerdere processen of volledige verklaring van alle lag.
De bestaande bron markeert rust na delta-binding/toepassing en vóór return true;
de meting is wel bewijs van Rust-uitkomsten, geen onafhankelijke callbackretour.

Beide geslaagde proeven:1110bronexacte tekens, Undo/Redo, acht selectieposities,
128XML-exacte tabellen, styles/settings en27grepen behouden. Documentcrop RGB-
pixelgelijk aan U; eindbeeld van Rust-meting handmatig bekeken. Statusbalk2characters
bij8bronposities blijft fout; geen volledige GUI-/65pagina-acceptatie. Alle132oude
binaries, standaarddist529byte/mode/mtime, SDK/productbron en vendorkern exact.
25tests in tekstInvoerRoute/rustTekst/rustTekst-meting opnieuw groen.249modeltests,
31protocoltests,14broncontracten/8herhalingen, volledige frontend-/Rust-suite/
TypeScript/builds/platforms/edities/schema’s/installers/release/CI niet herhaald.
Geen snelheid-/duur-/IME-/paint-/FPS- of productacceptatie; ernstige Writer-lag
blijft open, geen issue/migratiegebied gesloten.

```sh
python3 native/onderzoek/writer-invoerroutering-rustkosten/controleren.py .local/integratiecontrole/native-rust-invoermeting
```

Zie het [verslag](../../../docs/tests/2026-12-05-writer-invoerroutering-rustkosten.json).
Volledige nieuwe scripts, events, rapporten, logs en beelden van alle zes proeven
in gehasht archief. Bestaande ELF/WASM/SDK blijven gehashte lokale afhankelijkheden;
geen zelfstandige bouwomgeving. Volgende stap: Rust-voorbereiding in schema2
uitsplitsen rond prepare_confirmed_clipboard_fragment_cached en cachehergebruik,
met bestaande meetvoorzieningen; bron-, levensduur- en selectieguards behouden.
