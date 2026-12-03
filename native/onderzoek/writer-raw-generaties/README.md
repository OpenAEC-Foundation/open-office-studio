# Afgeleide generaties bij actieve Wasm-aanroepen

Onderzoek, geen productwijziging. `raw-generaties.mjs` geeft onforgeerbare
invoer-, reset- en layouttokens per werkelijk waargenomen engineobject.
Een resetbegin trekt oude invoer/layout direct in. Ontbrekend of genest einde,
oudere vlucht, dubbele voltooiing, onbekend token en gestopte eigenaar weigeren.
Gelijke pointergetallen maken verschillende objecten niet dezelfde eigenaar.
De tellers beginnen bij de eerste waarneming; het zijn geen uitgelezen
Rust-tellers en geen detector voor ontbrekende/silent hooks.

De native proef volgt de actieve facadefuncties, met zeven op de originele
workerbron opgeloste autoContinue-punten. De daadwerkelijke Wasm-instance is
bij font-, load- en layoutaanroep hetzelfde object. Een eerste meetplan stond
op een ongebruikte facade: zijn lege rawmetingen zijn behouden als afgekeurde
meetdekking, ondanks een groen functioneel harnas. Ontbrekende treffers zijn
nu een harde afkeuring; de actieve functiebronnen worden mee vastgelegd.

In twee definitieve processen heeft de font-invoerbinding generatie 0.
Bij de werkelijke `r.load` roteert de observer naar 1 en vervalt die binding,
ook bij gelijkblijvende volle bron. Na terugkeer wordt een afzonderlijke
layoutbinding op generatie 1 gemaakt bij de echte Wasm-layoutaanroep.
Die lease is alleen voor de geobserveerde grenzen actueel. Bron, omgeving,
`reset_frame_base`, onbekende raw-mutaties en framecommit zijn niet gecertificeerd.
De actieve layoutfacade gebruikt bovendien `R(w)` vóór de Wasm-aanroep:
het eerdere facade-argument is daarmee geen apart bewezen eindargument in Rust.

Het echte sync-MessageEvent wordt vóór de oorspronkelijke SDK-dispatcher
vastgehouden. Na inspectie van de rawmeting trekt `rawReset(client)` het eigen
hostmodel in. Daarna wordt hetzelfde event normaal afgeleverd. Bron/vector/
versie/selectie blijven bij die intrekking gelijk. Dit is een private
inspectornotice, geen live in-band werkerbewijs. Workerpaint kan al hebben
plaatsgevonden; SDK-beleid en guards veranderen niet. `certified:false` blijft.

Negentien nieuwe contractgevallen, totaal 152, plus 31 bestaande protocoltests
zijn groen. Beide definitieve native processen behouden 1110 fysieke
ASCII-tekens, Undo/Redo, acht selectieposities, 128 tabellen, styles/settings en
27 eigen tabelgrepen. Beide documentuitsneden zijn RGB-exact aan de eerdere
referentie. Geen volledige GUI-/65pagina-/IME-, snelheids- of platformclaim.

```sh
python3 native/onderzoek/writer-raw-generaties/controleren.py \
  .local/integratiecontrole/native-raw-generaties
```

[Metingen, tokens, bronkopieën en de afgekeurde meetdekking](../../../docs/tests/2026-12-03-writer-native-raw-generaties.json).
Bestaande ELF/WASM, SDK en systeemgereedschap blijven gehashte lokale
afhankelijkheden; het bewijsarchief is geen zelfstandige bouwomgeving.
