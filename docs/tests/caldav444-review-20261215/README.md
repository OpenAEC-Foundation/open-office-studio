# Onafhankelijke review #444 / PR445

**SOURCE_REVIEW_PASS_WITH_PLATFORM_LIMITS**, geen materiële bevinding.

Beoordeeld: `8f6632e0768b778eeb40e59e88f724445b03e695`, tree `3b5ebca63406e4df431eaa6c90906a6b6636b92d`, basis `e482327ef97da7eded8a8ae98698a02f729b9abe`. Alleen `packages/email/src/agenda/caldav.ts` en zijn bestaande testbestand verschillen. De productfile is bytegelijk aan de basis na precies de bedoelde vervanging: eerst bestaand adres oplossen en de slash toevoegen, daarna vergelijken met de reeds uitgegeven `href`.

De eerste geschikte kalender behoudt naam, kleur en componentmetadata. Niet-kalenders en alleen `VJOURNAL` consumeren de sleutel niet. Echte verschillende paden, hoofdletters en bovenliggende paden blijven afzonderlijk. De bestaande HTTPS-/zelfde-server-/componentfilters, XML-parser, redirectadapter en publieke PROPFIND-ontdekroute zijn ongewijzigd.

Zelf uitgevoerd op Windows: **59 tests geslaagd, 0 mislukt, 0 skips**: 43 bestaande CalDAV-tests, 8 kalenderopslagtests en 8 onafhankelijke semantiekcontroles. De extra controles behandelen ook relatieve/dot-segment/default-port-verwijzingen, metadata niet aanvullen vanuit een latere dubbel, ongewijzigde inputobjecten, verschillende echte paden en de volledige publieke `Stuur` → principal/home → multistatus → kalenderontdekking. Alleen synthetische callback-antwoorden; geen server, netwerkcredentials of Tauri-opdracht.

Herhalen met de bestaande, exact vastgelegde dependencyboom:

```powershell
node node_modules/vitest/vitest.mjs run --config docs/tests/caldav444-review-20261215/review.vitest.config.mjs
```

De reviewer gebruikte een eigen ignored `node_modules`-junction naar de bestaande dependencyboom van de auteur en een eigen Vite-cache. Geen installatie. De geïsoleerde Node-config laadt geen globale editor-/WASM-testopzet.

Baseline `ded1334d` heeft productbytes gelijk aan de oude basis. De gemelde 38-pass/4-fail-run is auteursbewijs, hier niet opnieuw uitgevoerd. De kandidaat versterkt die regressies door latere componentmetadata te veranderen en één ongeschikte-eerste-regelcontrole toe te voegen; er is geen verwachting versoepeld. De auteurs-TSC0 blijft afzonderlijk gemeld, niet als eigen herhaling gelabeld.

`receipt.json` bindt bronhashes, omgeving en oorspronkelijke Vitest-JSON. Dit is geen live-server-, browser-, native- of algemene CalDAV-acceptatie. Linux, macOS en browsercombinatiechecks blijven bij de coördinator. Geen productwijziging, issuewrite, PR-reviewcommentaar, mainmerge, tag of publicatie; geen GUI, clipboard of capture gestart. NVDA- en #403-werk zijn niet hervat.
