# Private Writer-lettertypemomentopname

Niet gepromoveerd. De actieve productkern blijft 269db en de SDK blijft U.
De private kandidaat versnelt de gemeten componentketen, maar twee native
proeven tonen geen tussenfeedback tijdens invoer. Dit is onderzoeksbron,
geen productpatch of afgerond migratiegebied.

`momentopname.patch` bevat de drie nieuwe Rust-bestandswijzigingen ten
opzichte van de eerdere private e53dc-fontcorrectie. `volledige-private-kandidaat.patch`
bevat de gehele kandidaat ten opzichte van het 4418-bestandenrecept van de
actieve kern: vijf gewijzigde en drie toegevoegde bestanden. Deze omvat ook
eerdere niet-gepromoveerde bijdragecontrole en diagnostiek. Cargo.lock blijft gelijk.
De volledige patch is met `patch --dry-run --batch -p1` op dat recept gecontroleerd.
De lokale recepten, SDK en bouwgereedschappen zijn nodig voor herbouwen;
het bewijsarchief is geen zelfstandige distributie van al die afhankelijkheden.

De snapshot bezit eigen bewerkbare breedtecellen; bron, resident-rendercache,
volgorde en bestaande versie-/omgeving-/preview-/mediagrenzen blijven bewaakt.
Volledige paragraafbijdrage bepaalt hergebruik. Bij nieuw schrift, limiet of
ongeldig bewijs volgt een volledige query. Grenzen: 2048 blokken/seeds,
131072 spans, 16384 diffs per chunk, 4 MiB initiële tekst, 128 stappen en
1 MiB toegevoegde tekst. Dit zijn geen volledige geheugengaranties.

Acht gerichte Rust-tests, dertig corpusgevallen met 43 updates in drie modi,
tien levensduurgevallen en een component-ABBA zijn gecontroleerd. De latere
blokopbouw/layout/framekosten zijn bij de vergelijking inbegrepen. Drie native
Linux-processen controleren documentbehoud, Undo/Redo, selectie en eindbeeld.
Geen algemene snelheids-, fysieke paint-/FPS-, IME- of platformacceptatie.

Zie [het bewijsverslag](../../../docs/tests/2026-12-03-writer-fontmomentopname.json)
en de nieuwste ingang in docs/voortgang-migratie.md voor resultaten en grenzen.
Volgende stap: verklaar de publicatiegrens van tussenframes met bron-/worker-/
publicatie-/pass-identiteit. De waargenomen hostversiewissel tijdens sync bewijst
niet zelfstandig welke guard een frame weigert. Versheidsbewaking behouden.
