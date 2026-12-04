# Private cyclus van fontvraag tot framepublicatie

Dit is een uitvoerbaar onderzoeksmodel met contractproeven. Het is niet op de
SDK/app aangesloten, wijzigt geen workerplanner en levert geen invoerwinst of
native/visuele acceptatie. De actieve productbasis blijft U/269db.

De eerdere host-fontpoort is eerst nagelezen: die bundelde alleen nog niet
verzonden vragen, maar slaagde niet voor de native/fontacceptatie. De bestaande
owner-/load-/canvaslease en volledige bronbindingsadapter blijven nodig.
Dit model vervangt die niet. Het voegt één expliciete levensduur toe vóór de
fontvraag en tot de synchrone publicatiegrens, met afzonderlijke producent-
en payloadbewijzen. Het is geen nieuwe timer, cache of verzoekplanner.

| Fase | Aanroep | Vereiste grens |
| --- | --- | --- |
| font-wacht | begin | Owner, sessie, worker en volledige context vastleggen vóór fontdispatch |
| font-klaar | fontKlaar | Dezelfde bron/context; bestaand fontantwoord blijft bij zijn oorspronkelijke verzoek |
| layout-wacht | startLayout | Alleen na actuele fontfase, vóór oorspronkelijke layoutdispatch |
| layout-klaar | layoutKlaar | Geverifieerde herkomst van de daadwerkelijk voltooide layout |
| frame-wacht | startFrame | Frame aan die layout en bron/context koppelen |
| frame-klaar | frameKlaar | Afzonderlijk framebewijs; een actuele broncapture alleen is onvoldoende |
| afgesloten | publiceer | Payload aan frame koppelen, vóór/na voorbereiding opnieuw toetsen, eenmaal consumeren |

`begin` vervangt een oude cyclus, maar annuleert geen toegelaten workerbericht.
Late resultaten kunnen hun oorspronkelijke Promise afmaken; oude tokens kunnen
geen fase doorlopen of opnieuw publiceren. Een ongeldig bewijs sluit de cyclus.
Primaire verificatie-/voorbereidings-/commitfouten blijven behouden. Een commit
consumeert het token vóór de callback, ook bij herintreding.

`lees` moet een zuivere synchrone capture opleveren. Document/sessie/worker zijn
exacte eigenaaridentiteiten. Load/generatie/bron/omgeving/fonts/media/preview/
reserveringen/viewport vereisen afzonderlijke gebeurtenistokens (`Symbol`).
De adapter moet ze bij iedere relevante wijziging vervangen, ook bij A-B-A
zonder tussentijdse lezing. Gelijke versietekst, statevector, objectidentiteit
of in-place veranderde fontmap is geen vervanging voor die gebeurtenisdekking.
Layoutinput en extras blijven exact aan de capture gebonden. Ontbrekende
velden vallen dicht terug. Het model ontdekt ontbrekende mutatiehooks niet.

Alle drie bewijscontroles zijn verplicht, strikt synchroon en leveren alleen
`true` voor geverifieerd bewijs. Ze moeten inhoud/herkomst lezen, niet een
mutable bewijsobject blind vertrouwen. Layout/frame worden vóór én na
payloadvoorbereiding opnieuw gecontroleerd. De payloadcontrole bindt het
werkelijk te publiceren object aan dat frame. `publiceer` vereist een zuivere,
synchrone voorbereiding en een synchrone commitfunctie. Het is geen certificaat
voor een later uitgevoerde React-commit, canvaspaint of asynchrone callback.
De bestaande frame-, query-, selectie- en paintguards blijven daarom intact.

## Componentcontroles

`node --test native/onderzoek/writer-layoutcyclus/cyclus.test.mjs` toetst de
fasen, alle contextvelden, annulering/vervanging, late/dubbele afleveringen,
verificatiefouten, herintreding en gewijzigde bron/frame/payload vóór commit.

`wasm-proef.mjs <wasm> <sha256> <label>` gebruikt echte bronupdates uit het
bestaande corpus. De proefadapter vervangt bij elke update expliciet het
brontoken. Een eigen bewijsregister accepteert alleen de bestaande expliciete
verse layout/frameproducent. Onbekende rauwe frames krijgen geen bewijs.
Dit is een gecontroleerde componentproducent; geen aangesloten native ontvanger.
De volledige staat/vectorhashes zijn bewijswerk in de proef, geen voorstel
voor extra volledige layout- of hashpasses tijdens gewone invoer.

De bewijzen worden hier in één bekende synchrone producent opgebouwd en door
de afzonderlijke modelgrenzen gevoerd. Dit bewijst niet de asynchrone native
layout-/frameherkomst of volledige fonts/media-/preview-/viewportdekking.
Een bestaande tegenproef bewijst juist dat een frame bij actuele bron nog
oude retained-layoutprimitives kan bevatten. Die grens blijft gelden.

## Vervolg naar een native kandidaat

1. Koppel alle mutatie-, raw-layout/reset-, owner/load-/worker- en omgevingsroutes
   aan echte monotone generaties. Onbekende interne herbouw moet bewijs intrekken.
2. Bind oorspronkelijke request-id/pendingreferentie, werkelijke layoutbron en
   framebytes aan de bestaande owner-/bronbewijzen, zonder extra layoutpass.
3. Bepaal afzonderlijk de toelating van nog niet verzonden werk. Dit model
   vervangt geen planner en verplaatst geen toegelaten fontvraag over bronupdates.
4. Bewaak ook de werkelijke renderer-/paintcommit; alleen een setter aanroepen
   maakt een later frame niet vanzelf actueel. Native late antwoorden,
   mutatie/UndoRedo/load/herstel, glyphs, bediening, pixels en tussenfeedback
   moeten slagen vóór overname of een snelheidsclaim.

Zie [het bewijsverslag](../../../docs/tests/2026-12-03-writer-layoutcyclus.json).

## Gecontroleerde uitkomst

100 modelcontracten en31bestaande protocoltests in vier bestanden zijn groen.
Op actieve269db en privatef18c elk48componentgevallen met lokale lowering aan:
twaalf corpusupdates onderbroken in vier fasen. Bron-/vectorparen tussen de
kernen zijn exact; delete-only behoudt de vector maar wijzigt de volle staat.
Geen frame-/pixelpariteit tussen kernen uit deze proef geclaimd.

Een eerdere proef met de standaard loweringvlag blijft apart bewaard. Twee
fixturefouten zijn eveneens bewaard: een numerieke payload kwam terecht niet
door de nieuwe payloadcontrole heen, en een rauwe framevraag miste een eerste
layout. De fouttest gebruikt nu een geldig frame; de bronfixture krijgt een
expliciete warmte-layout vóór het toetsen van retained frames. Dit zijn geen
productfouten of native acceptaties.

## Eerste native intrekkingskoppeling

`native-bron.mjs` abonneert zich via de bestaande `onUpdate`-API. Elke ontvangen
bronmutatie vervangt een gebeurtenistoken en trekt de gekoppelde cyclus in.
Opnieuw binden (ook A-B-A), stoppen en late callbacks zijn aan de eigen
inschrijving gebonden; andere abonnees of sessiemethoden worden niet gewijzigd.
Opruimen blijft gebeuren bij een intrekkingsfout en de primaire foutwaarde
blijft behouden. De caller moet sessie-/load-/ownerwissels expliciet aansluiten;
deze adapter ontdekt nog geen ontbrekende hook of stille raw-mutatie.

De native proef koppelt deze adapter aan een echte Tauri/SDK-sessie, maar gebruikt
alleen **eigen controlecycli in font-wacht**. Overige contextgeneraties zijn
testdubbels en alle layout-/frame-/payloadverifiers weigeren. Dit levert geen
native framecertificaat, gewijzigde SDK-toelating of snellere invoer op. De echte
workerberichten en bestaande bron-/frameguards blijven hun normale werk doen.
Zie [de intrekkingsproef](../../../docs/tests/2026-12-03-writer-native-intrekking.json)
voor bronhashes, daadwerkelijk uitgevoerde native controles en grenzen.

## Fontaanvraag vóór het versturen aan een eigen editor binden

`native-aanvraag.mjs` koppelt uitsluitend `fontRequirements` aan een cyclus,
per echte client en ownerscope. `bind` registreert de owner; `volgBron` moet
vervolgens expliciet de native sessie via `onUpdate` aansluiten. Zonder bekende
owner/bron ontstaat geen token. `begin` bewaart de oorspronkelijke aanvraag,
`carry` behoudt het token over een identieke clone en `post` bewaart de echte
pendingentry. De volger verwijdert nooit een entry uit `client.pending`.
`receive` verbruikt het eigen ontvangstbewijs eenmaal. Een oude afgewezen
ontvangst of dubbele post mag een nieuwere cyclus niet intrekken.

Source-, load-, client- en abonnementswissels trekken alleen de betrokken
cycli in. Een nieuw tabblad laat de verborgen, behouden editor bestaan.
De caller sluit de native grenzen aan; ontbrekende hooks of stille mutaties
worden hiermee niet vanzelf ontdekt. Stoppen verwijdert de eigen inschrijving.

De private native koppeling gebruikt bestaande begin/carry/post/receive- en
ownerhooks, zonder SDK-berichten of planning te veranderen. Twee echte
fontantwoorden zijn vóór hun oorspronkelijke dispatcher vastgehouden. Eén
fonttoken blijft actief over openen van een tweede document en bereikt bij
ontvangst `font-klaar`. In de andere ronde trekt een echte bronmelding het
token in; hetzelfde oorspronkelijke antwoord brengt het niet verder. Beide
documenten behouden bron/versie/selectie na twee rAF. Hooks en workerhandler
zijn na afloop hersteld. De constructorfase zonder bekend bronabonnement is
niet positief gevalideerd; clonecarry is in deze ronden niet doorlopen.

**De fontfase certificeert geen layoutInput uit de juiste bron.** De zes
omgevings-/font-/media-/preview-/reserverings-/viewportgeneraties zijn hier
controledubbels. `extras` is een onderzoeksplaceholder. Alle layout-, frame-
en payloadverifiers weigeren; elk verslag blijft `certified:false`. Echte
raw-layout/reset-, omgevings- en commitbewijzen en doorlopende binding naar de
volgende SDK-pass blijven nodig voordat producttoelating kan veranderen.

Achttien nieuwe contracttests en 110 bestaande model-/broncontracten zijn groen;
31 bestaande protocoltests eveneens. Beide native ronden behouden 1110 fysieke
ASCII-tekens, Undo/Redo, acht selectieposities, 128 tabellen en styles/settings.
De 27 eigen tabelgrepen zijn aanwezig; documentuitsneden verschillen 0/1 pixels
van de opstartreferentie. Geen volledige GUI-, snelheid-, IME- of platformclaim.
Zie [de fontaanvraagproef](../../../docs/tests/2026-12-03-writer-native-aanvraag.json)
voor bronhashes, uitvoerbare proefbronnen, beelden, controles en grenzen.

`startLayout(client, bericht)` brengt hetzelfde ontvangen, nog actuele
fonttoken eenmaal naar layout-wacht. Verkeerde owner, vroege start, mutatie,
workerwissel of vervangen aanvraag weigert. Het maakt geen nieuw token en
certificeert geen syncbericht of layout. De private meetadapter koppelt de
echte sync-pendingentry en vergelijkt bronkopieën vóór doorsturen; native
producentopnamen worden achteraf gecontroleerd. Ook bij broncontinuïteit is
een `loadState`-aanroep gezien. Raw reset-, omgeving- en framegeneraties zijn
daarmee nog niet bewezen. Zie [de font/layoutproef](../../../docs/tests/2026-12-03-writer-native-font-layout.json).

`rawReset(client)` roteert een eigen generatietoken en trekt de bekende
clientcyclus conservatief in, ook zonder bronmutatie. Het keurt nooit een
layout of frame goed. `raw-generaties.mjs` houdt daarnaast per geobserveerde
Wasm-instance aparte opaque invoer/reset/layouttokens bij. Dit zijn afgeleide
observergeneraties; ontbrekende hooks, bron-/omgevingswijziging en echte
Rust-/framegeneraties volgen daar niet automatisch uit.
Zie [de actieve raw-aanroepen](../../../docs/tests/2026-12-03-writer-native-raw-generaties.json).


`frameBasisReset(owner)` roteert alleen de afzonderlijke framebasis.
`frameContext(owner, layoutLease)` bindt een opaque context aan eigenaar,
reset, layout en framebasis; `frameActueel` weigert oude of vreemde contexten.
Invoer en layout blijven bij uitsluitend een framebasisreset geldig. Nieuwe
layout/raw reset en stop trekken de betrokken context in. Deze observerlease
certificeert geen encoded payload of commit. Vijf extra contractgevallen,
totaal 157; twee native controles en werkelijke managed layoutargumenten na
`R(w)` zijn vastgelegd in [de framebasisproef](../writer-framebasis-input/README.md).


`viewport.mjs` vervangt uitsluitend de viewport-controledubbel in een extra
onderzoeksvolger door een echte vensterlezer en resize-abonnement. Elke melding
roteert conservatief, ook bij A-B-A naar dezelfde eindmaten. Ontbrekende maten
weigeren; stoppen meldt af. Geen certificaat voor de andere contextassen.
Zie [de vensterproef](../writer-viewport/README.md) voor hetzelfde oorspronkelijke
fontantwoord na een echte vensterresize en de exacte native bewijsgrenzen.


`font-generaties.mjs` begint onbekend en toetst een aangeleverde volledige
clear-/registratiereeks per eigenaar, aanvraagobject en numeriek aanvraag-id.
Terugkeer-ID’s bepalen substitutiereferenties; aliassen blijven mogelijk.
Nieuwe/onvolledige/foutieve reeksen en onbekende mutaties trekken oude leases
in. Dit is een observercontract, geen zelfstandig bewijs van volledige native
fontstaat of glyphomgeving. Zie [contracten en opgeslagen herhaling](../writer-fontgeneraties/README.md).


`selectie-generaties.mjs` voegt uitsluitend een afzonderlijk onderzoeksmodel toe.
Eén aangeleverde setterwaarneming bindt eigenaar, aanvraagidentiteit/id/type,
selectiepayload, oorspronkelijke argumenten, void-retour en managed getter-JSON.
Iedere setter/mutatie trekt oude leases in; mutatievoltooiing geeft geen lease.
Overlap/onvolgbaar begin vergrendelt; stop is onomkeerbaar. Dit is geen detector
voor ontbrekende native hooks en verandert geen productguard.41nieuwe contracten,
249modeltests totaal, plus herhaling van opgeslagen native setter-/mutatorgegevens;
geen nieuwe native/visuele proef of live helperbinding. Zie het
[selectiegeneratiemodel](../writer-selectiegeneraties/README.md).
