# #74 — Windows reproduction of the large-workbook package refusal

The hosted browser run [50276700348](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/50276700348)
used app `5ceb85f2fd47604a039a185e25b055bbbde6c130`, QA
`932fc9c3f70c8e04dee069e7fd7a4680a43197af`, and the ordinary `/office/`
build. The tiny preflight edited, saved and reopened A1 as 743. After the
large upload the driver timed out waiting 360,000 ms for a visible
`xlsx-scroll`. This was a wait limit. No first usable cell, scroll,
large-sheet edit, save, reopen or representative loaded-sheet memory
measurement was obtained. No dialog text was captured in the browser.

## Reproduction on identical bytes

The original streaming generator on Windows Python 3.12.14 (zlib 1.3.2)
produced SHA-256 `5455b5b1390a68536dac7ab5be4b55123f6f9c145100112463438b226dea0f6b`.
Only the nine central-directory ZIP platform bytes differed from Linux
(0 instead of 3). Setting those bytes to the Linux metadata value left the
compressed member payloads untouched. The result matched the runner manifest
and report exactly, 11,042,994 bytes with SHA-256
`73ca1c568aca5cca41ff71870c75502a3474abcba4d7d33af484583049849df8`.

On the same app source, the real `werkbladBytes` and `beoordeelWerkmap`
return 85,826,012 sheet bytes and decision `open`. Both `controleerPakket`
and the ordinary `bereidOpenen` entry point reject the bytes with the same
size error recorded in [result.json](result.json). No large-file prompt or
conversion was invoked. Of the 9 parts totaling 85,841,989 uncompressed bytes,
only `xl/worksheets/sheet1.xml` exceeds the per-member limit of 67,108,864
bytes in `src/pakketcontrole.ts`. This is a deterministic blocker before the
editor opens. The browser test did not directly capture this error. No safety
limit was changed. The passing Vitest assertion documents the refusal.

## Repeat from a disposable checkout of this proof commit

Run the following PowerShell commands with the project dependencies installed.
The test source is archived as text to avoid collecting it in routine suites.
The tested code in `src/`, the generator and template match the app commit.

```powershell
$proof = 'docs/tests/perf74-r2-20261218'
python "$proof/reproduce.py"
if ($LASTEXITCODE) { throw 'Input did not match R2' }
if (Test-Path 'src/proof74.test.ts') { throw 'Existing test file' }
Copy-Item "$proof/proof74.test.ts.txt" 'src/proof74.test.ts'
pnpm exec vitest run src/proof74.test.ts --maxWorkers=1 --minWorkers=1
```

[Vitest output](vitest.txt) omits the local workstation path. The earlier
standalone inventory timing bypassed the entire user-facing open pipeline
and cannot serve as evidence of browser opening time.
