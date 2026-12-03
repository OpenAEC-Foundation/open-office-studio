# Gemiste fontwaarneming en nieuwe volledige reeks

Eén eigen native Linux x86_64/schema2/2026.45.52 zonder journaalfeature-proces,
bestaande private binary/oorspronkelijke worker/U-kern. Geen productwijziging,
nieuwe build of versoepelde SDK-toelating.

De ongewijzigde fontgeneratie-helper wordt vóór twee echte volledige syncs aan
dezelfde managed eigenaar en oorspronkelijke workerrequests gekoppeld. Request19
ververst de hostfonts van revisie8 naar17; request20 van17 naar26. Beide gebruiken
de volledige actuele hostlijst (acht entries, geen base), oorspronkelijke extras
en originele pendingentries. Beide replies zijn ok met3302679framebytes; de
bestaande client decodeert die normaal. De eigen caller voert geen aparte
renderercommit uit. Alle originele native fontaanroepen blijven ongewijzigd.

Bij request19 wordt uitsluitend de **laatste observer-eindmelding** overgeslagen,
nadat de oorspronkelijke managed methode normaal is teruggekeerd. Alle negen
native clear/register-aanroepen worden wel uitgevoerd. De helper heeft daardoor
nog een open vlucht en weigert de volledige reeks: generatie1→2, onbekend,
geen actuele lease. Dit is geen gedeeltelijke native registratie of geïnjecteerde
native fout. Bij de nieuwe volledige request20 worden alle negen observercalls
bevestigd; generatie3 wordt beperkt bekend en actueel. Stop roteert vervolgens
en maakt die lease ongeldig.

Alle18managed calls hebben dezelfde this-eigenaar/pointer en het bijbehorende
originele request19of20. Bron/vector blijven per native fontaanroep byte-exact.
Fontbytes zijn onafhankelijk uit base64 gehasht/bytevergeleken met de betreffende
hostlijst; substituties, volgorde en terugkeer-ID’s matchen. Twee exact opgeloste
producerpunten, opnieuw geactiveerde debugger en ijk3; oorspronkelijke managed
functieteksten matchen de gehashte worker. Descriptors en syncwaarnemers hersteld.

Functioneel:1110fysieke ASCII-tekens, Undo/Redo, acht selectieposities,
128XML-exacte tabellen, styles/settings, proefkopie en27eigen grepen behouden.
RGB-documentuitsnede exact aan U; eindbeeld handmatig bekeken. Statusbalk2tekens/
0woorden bij8bronposities blijft onjuist.208modeltests opnieuw groen. Geen
nieuwe fout/afkeuring in deze ronde; de afwijkende observermelding is vooraf
bedoelde testinvoer en wordt strikt als onbekend gecontroleerd.

Geen echte native registratiefout, werkelijk gedeeltelijke fontset, startup-,
delta-, rebootstrap-/load-/herstelrace, IME/glyphmatrix of langdurige belasting
getoetst. Geen volgende echte fontquery/layoutpass met het herstelde token,
volledige context-, payload- of framecommitcertificering. certified:false.
Oude raw-leases worden niet door dit herstel vernieuwd.31protocoltests,
14broncontracten/8opgeslagen herhalingen, volledige frontend-/Rust-suite,
TypeScript/builds/platform-/editie-/schema-/installer-/release-/CI-controles
niet herhaald. Geen algemene GUI- of snelheidsclaim.

```sh
python3 native/onderzoek/writer-fontgeneraties-herstel/controleren.py .local/integratiecontrole/native-fontgeneraties-herstel
```

Zie het [verslag](../../../docs/tests/2026-12-03-writer-native-fontherstel.json)
en bijbehorende bewijsarchief. De checker vereist de lokale gehashte binary/
worker en eerdere bronreferenties; het archief is geen zelfstandige bouwomgeving.
Volgende stap: echte volgende fontquery/layout met het herstelde token verbinden,
naast echte native fout-/gedeeltelijke registratiedekking. Ernstige Writer-lag,
selectieteller, overige contextassen en framecommit blijven open.
