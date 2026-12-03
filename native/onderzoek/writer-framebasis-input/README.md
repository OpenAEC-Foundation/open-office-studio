# Framebasis en werkelijk layoutargument

Onderzoek naast het product; geen gewijzigde SDK-toelating of snelheidsclaim.
`raw-generaties.mjs` onderscheidt reset, layout en framebasis per object.
`frameBasisReset` behoudt invoer- en layoutlease, maar trekt oude framecontexten
in. Een nieuwe context vereist dezelfde actuele layoutlease. Nieuwe layout,
raw reset, andere eigenaar en stop blijven afwijzingsgrenzen. Vijf nieuwe
contractgevallen; totaal 157 modelcontracten groen.

Twee eigen native Linux x86_64/schema2/2026.45.52-processen gebruiken de bestaande
private binary en oorspronkelijke worker. Acht opgeloste inspectorpunten,
ijkwaarde drie en nul onverwachte pauzes. Een tijdelijke doorstuurmethode op de
werkelijke managed Wasm-instance neemt het argument van
`layout_document_with_regions_retained_json` na `R(w)` vóór de oorspronkelijke
managed aanroep op en herstelt de descriptor. UTF-8 is afgeleid uit dat argument,
geen onafhankelijk vóór Rust gelezen lineair geheugen. In deze fixture is het
argument gelijk aan het facade-argument; geen algemene passthroughclaim.

De expliciete eigen `reset_frame_base`-interventie behoudt volle bron/vector en
845950 bytes retained layout. Een doorstuurmethode registreert één echte reset;
de controleronde nul. Oude framecontext vervalt uitsluitend in de resetronde,
invoer/layout blijven geldig. Het echte FDV1-pakket wordt dan volledig
(2230159 bytes, baseEpoch 0); controle geeft delta (65198 bytes, baseEpoch 8).
Dit controleert header/context, geen volledige payload of framecommit.
Observergeneraties zijn geen native Rust-tellers; `certified:false` blijft gelden.

Beide ronden behouden 1110 fysieke ASCII-tekens, Undo/Redo, acht selectieposities,
128 XML-exacte tabellen, styles/settings en 27 eigen grepen. RGB-documentuitsneden
zijn exact aan U; het reset-eindbeeld is handmatig bekeken. Teller 2 bij acht
bronposities blijft open. Geen volledige GUI-, IME-, glyph-, snelheid-, release-
of platformacceptatie. Productbron/SDK en alle 132 oude referenties zijn behouden.

Eerdere afgekeurde metingen blijven verliesloos bewaard: een na de aanroep
opgelost breakpoint met scopefout, onbetrouwbare geheugenbytes na native terugkeer,
en een niet opnieuw afgaand debuggerpunt tijdens eigen debugger-evaluatie.
De definitieve methode gebruikt directe doorstuurregistratie. Zie het
[verslag](../../../docs/tests/2026-12-03-writer-native-framebasis-input.json)
en het bijbehorende bewijsarchief voor bronnen, hashes, beelden en grenzen.

Controle vanuit de repository, met de lokale bewijsmappen beschikbaar:

```sh
python3 native/onderzoek/writer-framebasis-input/controleren.py .local/integratiecontrole/native-framebasis-input
```

Omgeving/fonts/media/preview/reserveringen/viewport en daadwerkelijke framecommit
blijven volgende bewijsgrenzen. Geen producer-/paintguard versoepelen.
