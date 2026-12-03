# #381 — vrijgegeven historische bewijsopname

Dit is een padgebonden documentatieoverdracht, geen product-/runtime-intake. Alleen integratie9635 neemt de gekozen inhoud over naar de door de gebruiker aangewezen integratiebranch; main en publicatie vallen buiten de opdracht.

## Exacte veilige snapshot

Broncommit: `40c01c7f5f0115b6206852859c85091dd6b51b6c` op `codex/fix-381-wq2-vlookup-index-20261124`.

Vrij voor historische bewijsopname: **uitsluitend `docs/tests/issue381-20261124/**` uit die snapshot**. Dit zijn178 historische documentatie-/bewijsbestanden ten opzichte van gelezen main55f303a1, inclusief oorspronkelijke fixtures/source-oracles, bronkwalificatie, vier oude FAILs, de echte private LinuxPASS en ongewijzigde officiële artifact-ZIPs/receipts. Libraries in de bewijs-ZIPs zijn testuitvoer; ze worden niet in appresources geplaatst of door een build geactiveerd. De oude gedeeltelijke resultaten blijven gelabeld met hun eigen oorspronkelijke scope.

Neem de padinhoud over zonder de oude branch/ancestry te mergen. De oude branch bevat ook productvoorstel en uitvoerbare QA die nog niet als productie-intake zijn vrijgegeven. `40c01c7f` is zelf alleen de laatste README-grenscorrectie en is dus niet zelfstandig het volledige bewijs. De laatste PASS-bestanden ontstonden in `ccde4eac9f6fd95929584738c26d734bdb78a56b`, gevolgd door `40c01c7f`; eerdere bron-/FAIL-bestanden zijn afhankelijke historische inhoud. De volledige pad-snapshot voorkomt ontbrekende bewijsafhankelijkheden.

Actieve directories en files die **niet** met deze historische toestemming worden overgenomen:

- `patches/libwps-wq2-vlookup.patch` en `.json` uit pure productcommit `b9233f3c61322cd1f2d27aca49138829c8b7bc9c`: blijven afzonderlijk productvoorstel.
- `qa/issue381/**` en `.github/workflows/issue381-private-runtime.yml`: blijven afzonderlijke historische/uitvoerbare QA; geen workflow, request/nonce of nieuwe runner wordt geactiveerd. Reproductie verwijst naar de oorspronkelijke QA-commit `3a8d209555e10709f13277ed1e1eb7b9c6762abf` en frozenSource `81d065aec275e0e74208f1a877446f4f9f8848d0`, niet naar een impliciete nieuwe mainpass.
- `assets/kantoorruntime.json`, `src-tauri/resources/kantoorruntime/**`, preparer/resolver, versie-/release-/catalogusbestanden: geen product-/pinwijziging met deze overdracht.

## Nieuwe planstukken

De nieuwe `docs/tests/issue381-20261130/**` zijn uitsluitend een reviewbaar productieplan, bronbindingsrecord en deze intakemap. De afrondende eigen commit wordt apart aan integratie geleverd en bevat alleen deze nieuwe directory. Die docs mogen als **voorstel** in de intake worden opgenomen, zonder dat compiler/runtime/platformallocation of een kandidaatpin ontstaat.

De onafhankelijke reviewer beheert zijn eigen aanvullende reviewreceipt (`work/oos-review-381-proof-20261130/.local/review-receipt.json`, SHA `dfa7b5752575d1a9e6f1ea7c2e90e7a933bc84bd024ab47d5f7c4248457c297e`). Deze intakemap verandert dat bestand niet en pretendeert geen afzonderlijke reviewcommit voor die eigenaar te leveren.

Alle bestaande bewijsbytes en sourceoracles blijven ongewijzigd. #381 blijft open tot beoordeelde productie-integratie, nieuwe bevroren kandidaat en toepasselijke echte platformacceptatie.
