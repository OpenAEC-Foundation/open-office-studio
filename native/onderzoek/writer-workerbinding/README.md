# Private native owner-/worker-/pendingbinding

Geen productwijziging. De bestaande, twintigmaal getoetste ownerleasehelper is
op de actuele U-client/renderer aangesloten met zestien private waarnemingshooks.
De oorspronkelijke requestobjecten, structuredClone-overdracht, request-id en
`client.pending`-entry blijven behouden. De helper observeert vóór dispatch van
het oorspronkelijke antwoord; hij certificeert geen layout-, frame- of pixels.

De nieuwe hooks zijn byte-exact omkeerbaar naar de vorige private U-bundel.
De extra brug meldt echte ownerwissels en iedere loadgebeurtenis, maar geen
herhaalde publicatie van dezelfde source-identiteit. De actieve bron blijft269db,
met oorspronkelijke worker en bestaande19diagnosepunten. Alleen private main-
en editorassets veranderen. De helper verandert geen workerberichtbeleid.

Twee native laadproeven houden een echt sync-MessageEvent vast vóór zijn normale
dispatcher. De oorspronkelijke pendingentry bestaat aantoonbaar. Een eigen
controletoken is vlak vóór de load actief; de laad-/ownerhooks trekken het in.
Daarna wordt dezelfde eigen fixture via `loadDocumentBuffer` opnieuw geladen.
Het echte oude event wordt door zijn oorspronkelijke dispatcher afgeleverd:
ownercheck `client-ended`, bron/versie/selectie ook na twee rAF exact behouden.
De nieuwe client verschilt van de oude. Dit is geen koppeling van het modeltoken
bij de oorspronkelijke fontdispatch: die integratie en frameherkomst blijven open.
Overige contextgeneraties in deze controletest zijn testdubbels; alle producer-
en payloadverifiers weigeren. Geen SDK-pass of framepublicatie wordt hiermee
nieuw toegelaten.

De gewone1110ASCII-invoer, bronexacte Undo/Redo, selectie8,128tabellen en
styles/settings blijven behouden. **Volledige GUIpariteit is niet aangetoond.**
Na de directe SDK-load zijn er12SDK-grepen in plaats van27eigen grepen. Een
controle zonder nieuwe ownerhooks laat dezelfde12grepen en een afwijkende pixel
zien. Eén gehaakte uitsnede wijkt één pixel af, de andere is RGB-exact. Niet
maskeren of als volledige bedienings-/pixelacceptatie tellen. Deze API-proef
bewijst niet het gewone app-openpad; geen productbug uit alleen die route afgeleid.

`voorbereiden.py` verwacht behouden lokale basisbundels/helper en maakt een
nieuwe distmap. `contract.cjs` toetst syntax, exacte omkeerbaarheid en owner-/
loadmeldingen. De lokale scripts/native outputs, afkeuringen en buildmanifesten
staan in het bewijsarchief. Bestaande ELF/WASM, SDK en systeemgereedschap zijn
gehashte lokale afhankelijkheden; het archief is geen zelfstandige bouwomgeving.

Volgende stap: toets het gewone app-openpad en sluit de werkelijke begin/carry/
postrequest aan het cyclus-token vóór dispatch. Houd actual owner/load/worker-
nonce en pendingreferentie vast; onbekende raw-layout/reset en omgevingswijziging
moeten bewijs intrekken. Geen planning of producer-/paintadmissie versoepelen.

[Bewijs en negatieve GUIgrenzen](../../../docs/tests/2026-12-03-writer-native-workerbinding.json).
