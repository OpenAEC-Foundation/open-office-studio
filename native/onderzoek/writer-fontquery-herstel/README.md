# Echte fontquery na herstel van observerdekking

Eén eigen native Linux x86_64/schema2/2026.45.52 zonder journaalfeature-proef,
bestaande private binary/oorspronkelijke worker/U-kern. Geen productwijziging,
nieuwe build of gewijzigde SDK-toelating.

De eerdere gecontroleerde observerafwijking en herstel worden opnieuw uitgevoerd:
request19 mist uitsluitend de laatste model-eindmelding en blijft onbekend;
de nieuwe volledige request20 herstelt een actuele fontlease. Alle18native
clear-/registercalls blijven ongewijzigd. De oorspronkelijke pendingentries en
volledige actuele hostlijsten/revisies17/26 blijven behouden.

Daarna doet de bestaande client een echte fontRequirements-query, request21,
met de layoutInput uit de actuele hostsnapshot. Geen hostcacheantwoord: de
oorspronkelijke post en reply zijn waargenomen met dezelfde pendingentry.
Twee exacte punten vóór/na de echte workerquery dragen het oorspronkelijke
berichtobject over. Eén oorspronkelijke managed layout_font_requirements_json
wordt rechtstreeks doorsturend waargenomen; dus ook geen workercacheantwoord.
Dezelfde managed eigenaar/pointer gebruikt het herstelde token uit set20.
Token vóór, tijdens en na de query actueel; native resultaat exact aan de
workerreply en de door de client geretourneerde string. Bron/vector en lokale
workerversie blijven bij de query gelijk. Stop trekt de lease daarna in.

De werkelijke managed invoer ná Ro en het oorspronkelijke resultaat zijn
opgenomen. Geen algemene passthroughclaim voor het hostargument. Ro/omgeving,
reserveringen en overige contextassen zijn niet hiermee volledig gecertificeerd.
De fontlease is een APIobservergeneratie, geen Rust-fontcounter/glyphcertificaat.
Alle managed descriptors en tijdelijke sync-/querywaarnemers zijn hersteld.
De eigen caller voert geen aparte renderercommit uit; SDK-/paintguards ongewijzigd.

Functioneel:1110fysieke ASCII-tekens, Undo/Redo, acht selectieposities,
128XML-exacte tabellen, styles/settings, proefkopie en27eigen grepen behouden.
RGB-documentuitsnede exact aan U; eindbeeld handmatig bekeken. Statusbalk2tekens/
0woorden bij8bronposities blijft onjuist.208modeltests opnieuw groen. Geen echte
native registratiefout, gedeeltelijke native fontset, startup/delta/rebootstrap/
loadrace, volgende layoutpass met dit token, payload of framecommit bewezen.
certified:false.31protocoltests,14broncontracten/8herhalingen, volledige frontend-/
Rust-suite, TypeScript, builds/platforms/edities/schema’s/installers/release/CI
niet herhaald. Geen volledige GUI-, IME-/glyphmatrix-, duur- of snelheidsclaim.

Om extra schijfgebruik te beperken is uitsluitend deze nieuwe opname direct
naar rapport.json.gz geschreven. Geen oudere opname of referentie gewijzigd.
De checker leest zowel gewone als gecomprimeerde opnamen. Bronnen/uitvoer/logs/
beelden en onafhankelijke inhoud-SHA’s staan in het bewijsarchief.

```sh
python3 native/onderzoek/writer-fontquery-herstel/controleren.py .local/integratiecontrole/native-fontquery-herstel
```

Zie het [verslag](../../../docs/tests/2026-12-03-writer-native-fontquery-herstel.json)
en bijbehorende archief. De checker vereist de lokale gehashte binary/worker en
eerdere bronreferenties; het archief is geen zelfstandige bouwomgeving.
Volgende stap: volgende echte sync/layout aan de actuele fontlease plus eigen
raw reset-/layoutgeneratie koppelen, zonder oude raw-leases te vernieuwen op
alleen fontbewijs. Echte native fouten en overige contextassen/framecommit
blijven open, evenals de ernstige Writer-invoer-/selectievertraging.
