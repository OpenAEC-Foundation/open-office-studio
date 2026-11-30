# #381 — uitgevoerde lokale Windows G2-metadata

**METADATA_WITH_GAPS, exit2. Geen compiler-, ABI-, runtime- of platformacceptatie.** Eén door integratie9635 vrijgegeven uitvoering op bestaande fysieke Windows x64-host `MSI`. Geen CI-run/job/attempt: dit was lokale metadata, geen runnerallocation of Mac-slot.

Bron: `d29cdf9e63956c45f88500a420522fce260f8d43`; alle vijf harnasbronfiles waren bytegelijk aan gereviewd `0ac0968dbb2f8d93aff432da83f6365943673c93`. Frozen request in de oorspronkelijke `.local/issue381/allocation-381-local-win-20261130-f0a53d04d626ec96/` is ongewijzigd bewaard in het bewijsarchief, inclusief exacte source/toolpins, rootallocationverwijzing en de door root gelezen primaire lessmsi-filterbronblob0976a391…. Geen committed disabled request is veranderd.

Start1796029499 / **10:04:59 CET op30november**. Metadata gereed1796029530 / **10:05:30 CET**,31s. Grenzen: metadata1796030099, wrapper1796030249, finaal1796030399 (**10:19:59 CET**). De verse queued-runs-waarneming was leeg en benoemt de fysieke host; er is geen CI-capaciteit opgeëist.

Werkelijk vastgesteld:

- Originele hele MSI375934976B/SHAff4b9114… gecontroleerd vóór en na; toolZIP740956B/SHA5b4e187e… en de volledige32-file toolmap eveneens ongewijzigd.
- Twee echte lessmsi-processen met elk één bestandsfilter, beide exit0. Exact één geselecteerd member per command. MSI File-rij/grootte/hash en lokale Authenticode-waarneming stemmen overeen: `wps.dll`3514712B/SHAc3603249… en `revenge.dll`482136B/SHA1dde32bf…. Hiermee is de eerder ontbrekende nieuwe geselecteerde-MSI-memberbinding geleverd. Er is geen DLL geladen.
- Werkelijke statische PE-gegevens: beide x64/PE32+, linkerheader14.44; wps3 benoemde WPSDocument-exports, revenge190. Volledige namen/importmodules en originele commandstdout/stderr zijn behouden.
- Bestaande lokale MSVC-toolset14.44.35207 en SDK10.0.26100.0 gevonden. FileVersionInfo/SHA/signatuur van onder meer cl19.44.35229.0, link/lib14.44.35229.0 en geselecteerde SDK-inputs vastgelegd. Compiler/linker/librarian zijn **niet uitgevoerd**. Deze lokale aanwezigheid identificeert niet de precieze compiler/flags van de upstream-DLL.

Open gebleven, zonder autofix of retry: oorspronkelijke LO-WNT-wrapper/compilerflaginputs niet geleverd; gepaarde librevenge-importlibrary niet geleverd en niet gesynthetiseerd. Daarom blijft het oorspronkelijke `report.json` **METADATA_WITH_GAPS** en is exit2 bewaard. De ongewijzigde algemene wrapper noemt exit2 `INPUT_OR_METADATA_FAILURE` in `finish.json`; dat wordt hier niet naar groen genormaliseerd of als nieuwe productfout gepresenteerd.

`retained-local-evidence.zip` is een **lokaal gemaakt bewijscontainer**, geen officieel CI- of runtimeartifact:1546101B/SHA `bece60b3545925a8e912c4825079762882a19a51dd7857a1d32f2f8512ac95c5`,21members. `members.json` bindt alle originele request/queue/start/command/report/selectedPE/finishbytes en de twee echte geselecteerde DLLs. De ZIP is na maken volledig per member vergeleken. Belangrijkste rapporten staan ook bytegelijk naast de ZIP. De oorspronkelijke MSI/toolZIP blijven in hun gedeelde cache; geen kopie van375MB in de proof.

Cleanup: alle drie eigen metadatacommands geëindigd, eigen PowerShell/gate/controller afgerond, MSI-COMobjecten vrijgegeven. Geen app, GUI, opname, server of watcher gestart; geen gedeelde processen aangeraakt. Geen download/install/compile/sign/main/pin/publicatie en geen automatische volgende #381-fase. Mac blijft geblokkeerd op een echte upstream-DMG-provider; de oude SuiteDMG is niet gebruikt. Linux40c blijft de apart beoordeelde private proof. Overige architecturen en echte productie/native/IPC/browseracceptatie blijven open.
