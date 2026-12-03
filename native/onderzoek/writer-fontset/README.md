# Volledige fontset op de bestaande workerfacade

Eén definitieve native ronde, eigen Linux x86_64/schema2/2026.45.52 zonder
journaalfeature, bestaande private binary met oorspronkelijke worker en U-kern.
Geen productwijziging, nieuwe build of gewijzigde SDK-toelating.

Na de eerdere font-/layoutproef wordt de volledige oorspronkelijke hostlijst
opgevraagd zonder bekende revisie. De eigen proef wist en registreert precies
dezelfde bytes en substituties opnieuw. De hostrevisie gaat van 8 naar 17:
één clear en acht registraties. Voor/na-lijst, bron/vector/versie/selectie blijven
gelijk. Dit is een expliciete eigen verversing na startup; geen bewijs van de
oorspronkelijke startupregistratie of een automatisch herstelpad.

De bestaande client voert daarna een expliciete sync uit met de volledige
snapshot en de bewaarde oorspronkelijke extras/overige syncargumenten. Echte
request/reply id19, revisie17, acht entries en afwezige base; oorspronkelijke
pendingentry blijft dezelfde. Origineel antwoord is ok met 3302679 framebytes.
De client decodeert die framedata normaal. De eigen caller voert geen aparte
renderercommit uit; latere gewone invoer blijft via de SDK verlopen.

Tijdelijke doorstuurmethoden op dezelfde workerfacade registreren één clear,
vier bytefontregistraties en vier substituties. De fontbytes worden zelfstandig
uit base64 teruggelezen/gehasht en byte-exact vergeleken met de volledige hostlijst.
Volgorde, substitutieverwijzingen en terugkeerwaarden zijn gelijk aan de host:
`0,1,0,1,2,2,3,3`. Dus acht lijstposities zijn geen acht unieke native font-ID’s.
Elke afzonderlijke fontaanroep behoudt bron/vector byte-exact in proces. De
methodedescriptors en oorspronkelijke globale syncwaarnemers zijn hersteld.

De waarnemingen gelden voor het eigen volledige-syncvenster. Iedere registrar
heeft nog geen apart request-id-/managed-owner-/generatietoken. Geen doorlopend
font-/glyphcertificaat, fout-/gedeeltelijke registratiedekking, onbekend/herstel-
acceptatie, delta-/rebootstrap-/loadracebewijs of native Rust-fontcounter.
De oude raw-leasebewijzen horen bij de eerste sync, niet automatisch bij deze
nieuwe verversing. Alle positieve layout-/frame-/payloadverifiers blijven uit.

Functioneel: 1110 fysieke ASCII-tekens, Undo/Redo, acht selectieposities,
128 XML-exacte tabellen, bytegelijke styles/settings, ongewijzigde proefkopie
en 27 zichtbare eigen grepen. RGB-documentuitsnede exact aan U; eindbeeld
handmatig bekeken. Statusbalk toont twee tekens en nul geselecteerde woorden
bij acht bronposities; onjuiste selectie-indicatie blijft open. Geen volledige
GUI-/65pagina-/IME-/glyph-/paint-/snelheids- of release-/platformacceptatie.

Twee eerdere ronden zijn afgekeurd als fontsetbewijs en blijven bewaard.
De eerste was functioneel groen maar zag na alleen markerverwijdering geen
workerfontaanroepen. De tweede eigen sync miste de oorspronkelijke extras en
faalde met undefined e.length. Bovendien retourneert client.sync gedecodeerde
framedata, geen ruwe ok/id-envelope. De definitieve proef bewaart de echte
argumenten en observeert de oorspronkelijke request/reply vóór SDK-dispatch.
Geen productfout afgeleid uit deze harnasgrenzen.

```sh
python3 native/onderzoek/writer-fontset/controleren.py .local/integratiecontrole/native-fontset
```

Zie het [verslag](../../../docs/tests/2026-12-03-writer-native-fontset.json) en
bijbehorend archief. De checker vereist de lokale gehashte binary/worker en
bronreferenties; het archief is geen zelfstandige bouwomgeving.

Volgende stap: iedere clear-/registergrens en terugkeerwaarde binden aan dezelfde
managed eigenaar, oorspronkelijke request-id en opaque fontgeneratie. Begin
onbekend; gedeeltelijke/foutieve/verloren reeksen mogen niet positief worden.
Toets vervolgens een echte fontquery/layoutpass met dat token, voordat enige
producttoelating verandert. Ernstige invoer-/selectielag blijft open.
