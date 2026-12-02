# #381 — werkelijk gestopte Windows-importarchiveproef

**FAIL vóór LIB: harnasinitialisatie, geen product-/COFF-uitkomst.** Eén door9635 vrijgegeven lokale300s-uitvoering op fysieke Windows-hostMSI, source `aa493a1a064b7d9f39c6a3a21d8af6a11e6b8887`. Nonce381-import-win-20261130-9ef384c17b2f69a5. Verse queued-runswaarneming leeg; geen CI/Mac-slot.

Start/finish1796038220 (**12:30:20 CET op30november**, epochseconderesolutie). Tooldeadline1796038340, finale1796038520 (**12:35:20 CET**). De recipe eindigde exit1 vóór aanroep van de PowerShell/LIB-wrapper.

Werkelijke traceback: `KeyError: 'SystemRoot'` op windows_import.py:61, bij de lookup in de van os.environ gekopieerde gewone dict voor de beperkte PATH. Geen environmentwaarden of credentials zijn gedumpt. Dit is een QA-initialisatiegrens; de compiler-, LIB-/COFF- en consumeruitkomst zijn niet getest. Geen automatische correctie/retry en geen verruiming van de exportclassifier.

Originele DLL/machine/190exporten/7DATA-contract en frozen source/toolhashes waren vóór deze regel gecontroleerd. Het originele DEF-bestand12655B/SHA `e2decbfb5ffccb47e0b823cecf02f2098ceb71500118d536e8048cb2e2c2927f` staat ongewijzigd in het bewijs. De eigen uitvoerdirectory bevat exact request.json en revenge.def. Geen .lib/.exp of LIB/stdoutlogs zijn verzonnen; LIB/link/cl/consumerproces is niet gestart.

`retained-local-failure.zip`:6277B/SHA `07a754997e14a451913b1b32d36e68f487beefd92dcf471e18ff87dd3183dc32`,10members. Dit is een lokaal gemaakt bewijscontainer, geen officieel runtime/CIartifact. `members.json` bindt de oorspronkelijke allocation/request/queue/start/controller/traceback/DEFbytes; de ZIP is volledig per member gecontroleerd. De originele source-DLL en gepinde lib/link zijn ongewijzigd, actualrequest eveneens. Raw blijft ook onder de twee oorspronkelijke `.local/issue381/{allocation-,derived-import-}381-import-win-20261130-9ef384c17b2f69a5/`-directories.

Eigen recipe/controller zijn beëindigd; er zijn geen LIB/compilekindprocessen gestart en geen GUI/capture/server/watchers gebruikt. Geen gedeelde processen aangeraakt. Geen nieuwe .lib-, Macrestore-, componentbuild- of platformfase gestart. Stock disabledrequests blijven uitgeschakeld. Een broncorrectie en eventuele nieuwe uitvoering vereisen behoud van deze FAIL en afzonderlijke review/vrijgave; #381 en alle echte consumer-/ABI/runtime-/platformgaten blijven OPEN.
