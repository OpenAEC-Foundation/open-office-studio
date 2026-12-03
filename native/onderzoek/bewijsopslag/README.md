# Verliesloze opslag van afgekeurde eigen opnamen

Op 4 december was nog circa92MiB vrij op het projectvolume. Drie expliciet
**afgekeurde eigen** onderzoeksopnamen hadden samen128058408 ongecomprimeerde
bytes. De originele JSON is eerst bytegelijk bevonden aan de reeds gepushte,
SHA-gecontroleerde bewijsarchieven. Daarna is iedere werkkopie gecomprimeerd,
volledig teruggelezen en opnieuw gehasht/vergeleken. Pas daarna is uitsluitend
de redundante ongecomprimeerde werkkopie verwijderd.

De nieuwe gzip-kopieën gebruiken14259215bytes:113799193bytes minder (circa109MiB).
De oorspronkelijke JSON-leden in de bewijsarchieven blijven ongewijzigd.
Origineel pad, oorspronkelijke bytegrootte/SHA, gzip-pad/grootte/SHA en archief/
SHA staan in het [behoudsverslag](../../../docs/tests/2026-12-04-writer-afgekeurde-opnamen-compressie.json).
De oorspronkelijke lokale JSON-paden bestaan dus niet meer totdat ze worden
teruggezet; de volledige inhoud blijft via gzip én het bestaande archief behouden.

Alleen deze cases zijn behandeld: fontset-volledig (geen geobserveerde
workerregistraties), fontset-sync (afgekeurde eigen syncaanroep) en
fontgeneraties-gereed (ontbrekende producercontext). Hun afkeuring is vóór de
handeling gecontroleerd in de bestaande eerdere-ronden/eerste-afkeuring-verslagen.
Geen geldige opname, native binary/referentie, bron/SDK/dist, gebruikersdocument,
cache, andere checkout of geïnstalleerde app gewijzigd. Dit is geen functionele
Writer-verbetering en levert geen nieuwe native/visuele acceptatie op.

```sh
python3 native/onderzoek/bewijsopslag/controleren.py
```

Deze leescontrole vergelijkt alle teruggelezen bytes met de oorspronkelijke
archiefleden en hashes. De gzip-bestanden zijn lokale onderzoeksafhankelijkheden;
de oude archieven staan al in de repository. Zo nodig kan een originele werkkopie
zonder overschrijven worden teruggezet, bijvoorbeeld na de controle:

```python
import gzip
import json
from pathlib import Path
v = json.loads(Path('docs/tests/2026-12-04-writer-afgekeurde-opnamen-compressie.json').read_text())
for x in v['opnamen']:
    with Path(x['oorspronkelijk_pad']).open('xb') as f:
        f.write(gzip.decompress(Path(x['gzip_pad']).read_bytes()))
```

Geldige proefcheckers lezen hun eigen geldige cases; die bestanden blijven intact.
Eerdere model-/protocol-/native-/visuele controles zijn hierbij niet herhaald.
De vrije ruimte blijft ruim onder de eigen4GiBbouwvloer. De volgende ontwikkelstap
blijft de echte sync/layout na de herstelde fontquery, gekoppeld aan afzonderlijk
raw reset-/layoutbewijs. Ernstige invoer-/selectielag blijft open.
