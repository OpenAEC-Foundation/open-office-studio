# Onafhankelijke review Navigator #447

**SOURCE_REVIEW_PASS_WITH_PLATFORM_LIMITS**; geen materiële bevinding.

Product `f8687bf94a09c60413b452e642af52d51a36728a`, tree `063b2e3a0223754f97e611b572496f2b0a2bbdc3`, vanaf `e482327e`. Documentatiepunt `90a4be4b` verandert uitsluitend de tien eigen bewijsbestanden. De productfile is na exact de bedoelde vervanging bytegelijk aan de basis: `paragraphs("body")` wordt `paragraphSpans("body")`, plus toelichting. De map, kopvolgordelus, ref/session-toegang, selectie-/scrollcallbacks en timers zijn ongewijzigd.

De functie gebruikt alleen alinea-ID en arrayvolgorde; tekst, offset, lengte en geschilderde posities hebben geen rol in het rangschikken. De SDK-methoden parsen rechtstreeks hun eigen native reader, zonder extra JS-sortering/filter. De huidige echte enginecontroles vergelijken de ID-volgorde en antwoorden met de oude volledige reader, inclusief tabellen, Unicode, revisies, lokale split/delete/Undo/Redo, peer-insert/delete en refwissels. Onbekende doel-ID geeft null, verwijderde koppen worden overgeslagen en de bestaande opgegeven-lijstvolgorde blijft behouden.

Zelf uitgevoerd: **16/16 tests, 0 fouten, 0 skips**: zes bestaande modeltests, zes auteurs-enginegevallen en vier onafhankelijke controles. Die laatste kwalificeren echte native heading-ID's en selectie, peer-verwijdering met verouderde koplijst, exact één verse span-read zonder tekst-read en het ongewijzigd doorgeven van een reader-foutobject. Selectie en sessieversie blijven gelijk. De synthetisch geïnjecteerde fout is geen claim van een werkelijk opgetreden WASM-fout.

De bestaande A–B–B–A-probe is zelfstandig uitgevoerd. Productfuncties, daadwerkelijke vendor edit-WASM, SDK-entry en beide fixturehashes zijn exact gelijk aan het auteursbewijs. Alle **240** getimede antwoorden kloppen, alle sessieversies blijven gelijk. Iedere A-fase doet 30 echte full-text reads; iedere B-fase 0 full-text en 30 verse native span-reads. Alleen de engine/ref-adapter is geïsoleerd, niet de native lezers.

| Alinea's | A1 p50/p95 ms | B1 p50/p95 ms | B2 p50/p95 ms | A2 p50/p95 ms |
| ---: | ---: | ---: | ---: | ---: |
| 600 | 23,63 / 27,91 | 3,09 / 3,97 | 4,17 / 6,13 | 22,82 / 26,76 |
| 3000 | 114,25 / 139,79 | 21,08 / 26,28 | 22,03 / 29,49 | 106,83 / 130,37 |

Dit is een geïsoleerde lookup op Windows Node/current WASM. De gedeelde hostbelasting is niet gecontroleerd en de reden voor verschillen met auteurstijden is niet gemeten. Bij 3000 alinea's ligt ook de nieuwe p95 hier boven 16,7 ms. Er blijft een O(n)-metadataread/map per aanroep; geen algemene app-, toetsenbord-, FPS-, geheugen- of zwakke-pc-garantie.

De auteurs-TSC met `--incremental false` op exact deze productbytes is als gerapporteerd bewijs hergebruikt, niet opnieuw als eigen uitvoering gelabeld. Eigen tests gebruiken een ignored dependency-junction naar de onafhankelijke frozen installatie van de auteur en een eigen cache; geen install/download of gedeelde dependencywijziging.

Herhalen vanaf de repositoryroot:

```powershell
node node_modules/vitest/vitest.mjs run --config docs/tests/navigator447-review-20261215/review.vitest.config.ts --configLoader runner src/tekst/navigator/koppositie-engine.test.ts src/tekst/navigator/navigator.test.ts docs/tests/navigator447-review-20261215/independent.test.ts --maxWorkers 1 --testTimeout 30000 --hookTimeout 30000
node docs/tests/performance-audit-20261215/probe.mjs
```

`receipt.json` bevat resultaten/grenzen; `source-bindings.json` de bron-/config-/WASM-hashes. Ruwe Vitest- en benchmark-JSON zijn behouden. Geen appbuild, browser-UI op `/` of `/office/`, native platformbediening, installer of save/heropenacceptatie. Die controles blijven open voor een latere vastgelegde kandidaat. Geen productedit, CI/host, GUI/capture, #403/NVDA-herstart, main/tag/publicatie of nieuwe release-intake. Alle expliciete enginesessies en eigen consoleprocessen zijn afgerond.
