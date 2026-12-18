# Onafhankelijke CSV #91 review

`SOURCEPASS_WITH_LIMITS` op `4d742cd1e52b5415359b283d5419e1f5488043a6`, geheel vanaf `75cf4eaf` (inclusief bdc2ee09). Geen productwijzigingen door deze reviewer.

27 actuele producttests en 15 onafhankelijke tests slagen. De opslag is echte sql.js/SQLite, niet een SQLite-mock. Negen beschermde varianten weigeren vóór iedere mutatie; alle hele SQLite-bytes blijven gelijk na heropening. Python sqlite3 heeft de 24 echte opgeslagen bestanden daarnaast onafhankelijk, alleen-lezen gecontroleerd. De negen interfacetalen bevatten beide benodigde foutparameters.

`review.json` bevat de bronconclusie en grenzen; `source-binding.json` bindt alle 14 gewijzigde bronbestanden en relevante callers/SQLite-contracten aan de Gitbytes. `sqljs-evidence.json`, `python-sqlite-audit.json` en `sqlite/` bewaren de echte opslagresultaten. `raw/` bewaart ook de eerste overstrikte rollback-assertie en diagnose: de bestaande transactieroute verandert twee SQLite-headerbytes, terwijl schema/data/meta intact blijven. De gewone niet-CSV-rollback reproduceert dezelfde wijziging. Dit wordt niet als productfout of bytegelijkheid gemeld.

Herhalen vanuit deze reviewwerkboom met de reeds aanwezige Vitest/sql.js-versies:

```powershell
node C:/Users/alper/.codex/worktrees/csv91-20261218/open-office-studio/node_modules/vitest/vitest.mjs run docs/tests/2026-12-18-csv91-independent-review/independent.test.ts --config docs/tests/2026-12-18-csv91-independent-review/vitest.config.mjs --configLoader runner
& 'C:/Users/alper/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe' -B docs/tests/2026-12-18-csv91-independent-review/audit-sqlite.py
```

Geen interface-, native-, pakket-, browser- of Linux/macOS-uitvoering. TSC en de bredere 63/3-SKIP-uitkomst zijn alleen de apart genoemde auteursresultaten. Geen garantie voor algemene schemamigraties of herstel van eerder afgeronde codes. Geen download/installatie, gedeelde dependencywijziging, CI, mainwijziging of publicatie. Eigen tests zijn afgelopen; geen GUI-/opnamesessie gestart.
