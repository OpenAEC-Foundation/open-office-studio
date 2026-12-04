# Alineagrens buiten directe inputroute

Eén definitieve eigen native Linux x86_64/schema2/2026.45.52-proef zonder
journaalfeature op bestaande U-kern/private binary/oorspronkelijke worker.
Geen productwijziging, nieuwe build of gewijzigde SDK-toelating.

De voorgenomen selectiecursorproef met expliciete renderer-callback en tekst
\ny is afgekeurd: native apply_input weigert alineabreuken met
“apply_input requires non-empty paragraph-break-free text”. Console en foutscherm
zijn vastgelegd en bekeken; volledige mutator-/selectie-export kwam niet tot
stand. Dit is een grens van deze expliciete proefaanroep; geen bewijs dat gewone
fysieke Enter dezelfde fout geeft of dat gebruikersdocumenten beschadigd zijn.
Geen positieve selectiecursor- of algemene native-foutacceptatie uit afgeleid.

Tweede ronde afgekeurd door eigen toetscontrole: xdotool Return werd vergeleken
met browser return, terwijl DOM enter meldt. Derde opstart met SIGINT beëindigd
nadat een eigen patch-assertion faalde maar de shell toch vervolgde. Geen native
acceptatie; eigen tijdelijke app afgesloten. Exacte eerdere bronnen/log/opnamen/
beelden behouden. Definitieve proef corrigeert uitsluitend de toetsnaammapping.

In de definitieve ronde maakt fysieke Enter via applyUpdate25/
apply_update_with_inference een nieuwe bodyalinea:897→898, tekstinhoud gelijk,
nieuwe caret op0. Daarna expliciete oorspronkelijke renderer-callback met alleen
y: request30/applyInput → managed apply_input, caret0→1 in dezelfde nieuwe alinea.
Hostselectie/pending/reply behouden. Oorspronkelijke host-applyLocalUpdate-call
apart doorsturend geobserveerd: bytes/SHA exact aan reply, volle hostbron/vector
vóór/na exact aan native mutator. Descriptor en selectieobservatoren hersteld.
selectionCursor:null en nul resolveSelection/setSelection-calls: die tak blijft
ongetoetst. Geen alternatieve aanvraag/update/framecommit door proefcaller.

Vier verse raw-scopes rond delete23, vervolgens gewone Enter, directe input30,
Undo33 en Redo38 (beide applyUpdate). Eigen lease vóór native mutatie ingetrokken,
oude tokens ongeldig; lokale tellers geen globale native generatie.10unieke
native bron/vectorblokken (18114134bytes) volledig bewaard en onafhankelijk
gehasht, bronketens exact aan volgende load/eindexport. Fontlease actueel.
Twee fysieke Undo-acties na observerstop herstellen oorspronkelijke tekst én
volledige storySegments-structuur, inclusief oorspronkelijke alinea-indeling.

Daarna1110fysieke ASCII-tekens, Undo/Redo, acht selectieposities,128XML-exacte
tabellen, styles/settings, proefkopie en27grepen behouden. RGB-documentuitsnede
pixelgelijk aan U; eindbeeld handmatig bekeken. Statusbalk2characters bij8bronposities
blijft fout; geen volledige GUI-gelijkheid.208modeltests opnieuw groen.
31protocoltests,14broncontracten/8herhalingen, volledige frontend-/Rust-suite,
TypeScript, builds/platforms/edities/schema’s/installers/release/CI niet herhaald.
Geen snelheid-/duur-/IME-/glyph-/paint-/FPS- of volledige65pagina-acceptatie.
Alle132oude binaries, standaarddist529byte/mode/mtime, SDK/productbron en
vendorkern behouden. Geen bouw onder4GiBvloer of cache-/referentieopruiming.

```sh
python3 native/onderzoek/writer-alineagrens-afbakening/controleren.py .local/integratiecontrole/native-selectiecursor
```

Zie het [verslag](../../../docs/tests/2026-12-04-writer-native-alineagrens-afbakening.json)
en de [definitieve opname](../../../docs/tests/2026-12-04-writer-native-alineagrens-afbakening-opname.json.gz).
De opname staat apart/eenmaal opgeslagen; lokaal pad/bronnenarchief gebruiken
een relatieve link. Eerdere referenties/opnamen ongemoeid. Lokale gehashte binary/
worker blijven nodig; geen zelfstandige bouwomgeving. Volgende stap: een geldige
niet-ingeklapte selectie binnen één alinea onderzoeken als stimulus voor de
selectionCursor-tak. Geen productpromotie of issue/migratiegebied gesloten;
ernstige Writer-lag/selectieteller, native fouten, overige contextassen en
framecommit blijven open; certified:false.
