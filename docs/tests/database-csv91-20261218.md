# Database · CSV-codes en veilig vernieuwen (#91, deelcontrole)

Op Windows met Node 24.24.0, Vitest 3.2.7 en sql.js 1.14.2 zijn de productieparser, de koppeling en de lokale SQLite-werkkopie gebruikt. Alle gegevens zijn synthetisch.

## Import

Op 75cf4eaf werden 9007199254740992 en 9007199254740993 na import en heropenen allebei het getal 9007199254740992. Beide nieuwe tests faalden. De grens van 15 cijfers sluit aan bij de rekenbladimport. Ook een exact voorstelbaar geheel getal van 16 cijfers en de kortere codes in dezelfde kolom worden tekst. Een eventuele plus of min telt niet als cijfer. De lokale bestandsproef bewaart beide ID’s, een negatief lang ID, 00123 en gemengde tekst exact. Aantallen en prijzen blijven numeriek.

## Verversen

Bij beide runs is dezelfde oorspronkelijke werkkopie per variant opnieuw geladen. De tabel Artikelen had de rij (42, 1), de index idxCode op Code en een relatie van Groep naar Groepen.ID. De test liep met en zonder afgedwongen integriteit. De uitkomsten na export en opnieuw openen waren voor beide relatievarianten gelijk.

| Nieuwe CSV-code | 75cf4eaf | bdc2ee09 | Met bescherming |
| --- | --- | --- | --- |
| 1234567890123456 | Geheel getal, index en relatie behouden | Exacte tekst, index en relatie weg | Geweigerd, eerdere staat behouden |
| 9007199254740993 | Afgerond naar 9007199254740992, index en relatie weg | Exacte tekst, index en relatie weg | Geweigerd, eerdere staat behouden |

De oorspronkelijke acht metingen en de acht controlemetingen vergelijken telkens de basis met één variant. De beschermde versie behoudt de oorspronkelijke rij, index, relatie, gekoppelde bron met verversdatum 2026-12-17 en de groepsrij. De vijf nieuwe afwijzingstests faalden eerst op bdc2ee09. De definitieve tests controleren ook de definitie uit sqlite_master, een losse SQLite-verwijzing, veilige verversing zonder afhankelijkheden en verversen bij ongewijzigd tekstschema.

## Controle en grenzen

- pnpm exec vitest run packages/database/src/ui/csv-import.test.ts packages/database/src/ui/koppeling-logica.test.ts packages/database/src/werkkopie/structuur.test.ts packages/database/src/werkkopie/werkkopie.test.ts
- 63 geslaagd, drie bestaande gevallen overgeslagen wegens ontbrekende Access- en VBA-bestanden.
- pnpm exec tsc --noEmit en pnpm run i18n:check --ns database geslaagd. Negen interfacetalen, 23 waarschuwingen voor overige taalmappen.
- De beveiliging geldt bij een CSV-koppeling met een gelijknamig numeriek veld dat door een lange gehele code tekst of memo wordt. Geen algemene schemamigratie of herstel van eerder afgeronde waarden. Geen bediening van de interface, native pakketten, Linux, macOS of browser getest. WSL is hier niet geïnstalleerd.
