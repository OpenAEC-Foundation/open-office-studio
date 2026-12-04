# Afzonderlijke selectiegeneratie

`selectie-generaties.mjs` is een onderzoeksmodel voor aangeleverde callwaarnemingen.
De bestaande raw-, font-, aanvraag- en productguards gebruiken het nog niet.
De native setterproef laat zien dat een setter de selectie kan veranderen zonder
andere documentstate/vector of raw-reset/layoutcounters. Daarom zijn die counters
geen selectiecertificaat. Zie de [native grondslag](../../../docs/tests/2026-12-04-writer-native-selectiesetter.json).

Een eigenaar begint onbekend. Iedere setter of mutatie trekt de oude opaque lease
vóór uitvoering in, ook bij identieke eindwaarden. Alleen een afgesloten setter
kan een nieuwe beperkte lease geven: hetzelfde eigenaar-/aanvraagobject, stabiel
numeriek id/type, vijf oorspronkelijke argumenten, normale undefined-return,
expliciet gelukt en managed getter-JSON exact aan de aangevraagde selectie.
Selectie wordt gekopieerd en diep bevroren; een lease is alleen bij deze volger
bekend. `certified:false` blijft gelden.

Ondersteunde settercontexten zijn niet-authoritative `sync` met snapshotselectie
en `applyInput`/`applyDelete` met requestselectie. Snapshot-/selectie-/positieobjecten
en hun relevante passieve eigen datavelden blijven gekoppeld; actieve getters weigeren; id-, type-, payload-, argument- of
vlagwijziging trekt in. Overige settercontexten zijn niet positief toegelaten.
Voorwaartse/achterwaartse tekstselecties en verschillende alinea-id’s behouden hun
oriëntatie; dit is geen live bewijs van alle native selectiesoorten of offseteenheden.

`beginMutatie` trekt in en houdt een vlucht open. `eindeMutatie` sluit uitsluitend
die waarneming; true maakt selectie niet bekend, ook niet als selectie gelijk bleef.
Een verse volledig waargenomen setter kan na een gesloten fout/mutatie opnieuw
beperkt bekend worden. Ontbrekende eindmelding blijft onbekend. Overlap, onvolgbaar
begin of verkeerde completion vergrendelt conservatief: geen herstel met dezelfde
volger/eigenaar, ook niet door herregistratie of late callbacks. Een nieuwe volger
begint weer onbekend en herkent oude tokens niet. `stop` is onomkeerbaar.
`onbekend` na een gesloten call trekt in; tijdens een vlucht vergrendelt het.

41nieuwe contractgevallen en208bestaande modeltests zijn groen (249totaal).
De opgeslagen native trace wordt onafhankelijk gelezen/gehasht en zeven
modelstappen worden herhaald: setter25, mutatie26, setter28, load30, setter30,
mutatie31 en stop. Native bron/vector vóór/na de drie setters worden uit de
opname opnieuw gedecodeerd en vergeleken. Aanvraagobjecten en eigenaar zijn voor
die herhaling gereconstrueerde controledubbels. De modelgeneraties1…7 zijn geen
native Rust-counters. Dit is geen nieuwe native of visuele proef en geen live
koppeling van het model aan managed aanroepen.

```sh
mkdir -p .local/integratiecontrole/selectie-generatiemodel
node --test native/onderzoek/writer-layoutcyclus/*.test.mjs > .local/integratiecontrole/selectie-generatiemodel/model.log 2>&1
node native/onderzoek/writer-selectiegeneraties/controleren.mjs
```

[Verslag](../../../docs/tests/2026-12-04-writer-selectiegeneratiemodel.json).
Volledige frontend-/Rust-suite, TypeScript, builds/platforms/edities/schema’s/
installers/release/CI en31protocoltests/14broncontracten/8herhalingen niet herhaald.
Geen nieuwe GUI-/IME-/glyph-/paint-/FPS-, snelheid-/duur-/platformacceptatie.
Geen productwijziging, issue/migratiegebied gesloten of producttoelating versoepeld.
Beperkte schijfruimte is niet gebruikt voor een nieuwe build of native ronde;
geen documenten/referenties/caches opgeruimd.

De helper voert geen native call uit en kan ontbrekende hooks, verzonnen
waarnemingen, onopgemerkte A-B-A-mutaties, worker-/pointerwissels of andere
contextassen niet detecteren. De lease is geen bron-, layout-, glyph-, payload-
of framecommitcertificaat. Volgende stap: helper live binden aan oorspronkelijke
managed setter en geobserveerde mutators, met echte owner/requestidentiteit en
intrekking. Ernstige Writer-lag/selectieteller blijven open.
