# #74 — XLSX part size refusal

Base `ab7c5243ef3d053ee666ec4d729b873336e532d0`. The app already
forwards the message from `bereidOpenen` in `OfficeStudio.tsx`. Previously
the user saw the same Dutch text for all three ZIP resource limits.

A workbook is still rejected before unpacking the offending member.
The localized message uses its declared uncompressed byte count and the
64 MiB limit. Only standard worksheet basenames such as `sheet1.xml` are
shown. The number in that filename is not a sheet tab position. Unrecognized
parts are identified by their ordinal in the ZIP directory. No worksheet
title, cell contents or arbitrary archive path is required.

## Local verification

Windows, Node 24.24.0, Vitest 3.2.7. The initial assertion for the dedicated
message failed on the generic error. The final focused run passed 20
workbook size checks, 23 package checks and one replay of the exact R2
reference. Tests exercise one byte below the limit, exactly at it and one
byte over, as well as an invalid path, total size and other formats.
The small boundary fixtures alter only the ZIP directory's declared size.

The original 11,042,994-byte R2 workbook was regenerated using the
[earlier reference recipe](https://github.com/OpenAEC-Foundation/open-office-studio/blob/0c79ae79dc334bd94e7db46d2699d916e41ec4c6/docs/tests/perf74-r2-20261218/reproduce.py).
The [recorded output](result.json) confirms its SHA-256, unchanged low-level
error, and actual messages from the public importer. To repeat the replay
in a disposable checkout, copy `proof74.test.ts.txt` to `src/proof74.test.ts`
and set `R2` to the regenerated XLSX path. Ensure `.local` exists.

```sh
pnpm exec vitest run src/proof74.test.ts src/import/werkmapgrootte.test.ts src/pakketcontrole.test.ts --maxWorkers=1 --minWorkers=1
```

The full `pnpm exec tsc --noEmit` check passed.
All nine active locale files have both keys. The translation check passed
with 23 warnings for inactive directories. The existing lazy-loader glob
omits Lao, so the Lao selection currently displays the English fallback
with localized numbers. Eight selections return the matching translation.
No language-loader or security policy change is included.

No browser or native UI was run here. The refusal remains intentional.
Opening, scrolling and recalculating the three-million-cell workbook remain
outside this message change.
