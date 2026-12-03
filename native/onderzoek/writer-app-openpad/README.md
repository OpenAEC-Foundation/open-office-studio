# Native app-openpad met een behouden gewijzigd tabblad

Onderzoek met bestaande private Linux-binaries; geen productwijziging,
nieuwe build, snelheidswinst of volledige GUI-acceptatie.

De proef start een tweede echt proces met een eigen bestandspad, binnen
het eigen geïsoleerde D-Bus-/Xvfb-/opslagprofiel. Rust verwerkt de argumenten
via single-instance en systeembestanden; de app claimt/leest het werkbestand
en opent het via de gewone import- en tabbladroute. Geen rechtstreekse
`loadDocumentBuffer`, mockevent of fysieke bestandskiezer.

Eerst wordt een eigen marker fysiek getypt. De proef wacht begrensd op de
volledige brontekst en `flushPendingInput` vóór de snapshot. Hetzelfde pad
opnieuw aanbieden behoudt de oorspronkelijke native sessie, bron, versie,
selectie en één documenttabblad. Het React-API-object zelf mag bij een
render veranderen; dat object is geen documentidentiteit.

Een tweede kopie met andere naam/pad opent een nieuwe sessie naast de oude.
De eigen onopgeslagen oude bron blijft bestaan. In de gehaakte ronden wordt
een echt ontvangen sync-MessageEvent met oorspronkelijke pendingentry
vastgehouden en pas na het openen door zijn oorspronkelijke dispatcher
afgeleverd. Bron/versie/selectie van beide documenten blijven na twee rAF
exact behouden; de oude bron blijft ook tot het einde van de proef gelijk.

Dit is geen vervanging van de oude editor zoals bij een directe SDK-load.
De oude ownerlease blijft actueel. De observerproof keurt het frame af
wegens ontbrekende/vervangen canvasbinding (`canvas-replaced`), niet wegens
een beëindigde client. De observer wijzigt geen SDK-berichtbeleid en geeft
altijd `certified:false`. Afkeuring door de observer bewijst geen blokkade
van framepublicatie in het product.

De nieuwe editor wordt vervolgens getoetst op 1110 fysieke ASCII-tekens,
bronexacte Undo/Redo, selectie van acht posities, 128 XML-exacte tabellen en
bytegelijke styles/settings. Twee gehaakte ronden en een controle zonder
de nieuwe ownerhooks staan afzonderlijk in het bewijs. De 27 zichtbare eigen
tabelgrepen zijn aanwezig; pixels worden ongewijzigd met de eerdere
opstartreferentie vergeleken. Afwijkingen tellen niet als pixelacceptatie.
Geen tussenfeedback-, IME-, volledige-interface-/65pagina- of platformdekking.

`controleren.py` controleert de behouden native uitvoer onafhankelijk:

```sh
python3 native/onderzoek/writer-app-openpad/controleren.py \
  .local/integratiecontrole/native-app-openpad
```

De proefbronnen, gescheiden ronden, afkeuringen, beelden, exports, logs en
manifesten staan in het [bewijsarchief en verslag](../../../docs/tests/2026-12-03-writer-native-app-openpad.json).
Bestaande ELF/WASM, SDK en systeemgereedschap zijn gehashte lokale
afhankelijkheden; dit is geen zelfstandige bouwomgeving.

Volgende stap: bind het cyclusmodel per echte client/ownerscope bij
begin/carry/post vóór fontdispatch. De verborgen behouden editor moet zijn
eigen antwoordbinding houden. Echte raw-layout/reset-, omgeving- en
commitbewijzen blijven nodig voordat frame-/painttoelating kan veranderen.
