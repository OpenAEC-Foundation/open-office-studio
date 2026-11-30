# #381 G2 metadata-only hostvoorstel — UITGESCHAKELD

Dit is uitsluitend een reviewbaar voorstel binnen de door9635 toegewezen #381-scope. Beide requests hebben `enabled:false`; nonces, epochs, bronhashes, hostpaths en allocation ontbreken. Er is geen nieuwe workflow, executingpush, dispatch, runner, compileractie, appstart of download. Deze bestanden zijn niet onderdeel van de bevroren documentatie-intake70ba499b en wijzigen geen product-/runtimepin.

## Voorgestelde allocation en budget

Na review door integratie: maximaal één standaard Windows x64 metadatahost en één standaard arm64-Mac metadatahost, afzonderlijk vrij te geven; Mac-onderzoeksbuild heeft voorrang. Geen wachtende extra host of automatische retry. Bestaande geverifieerde caches/sources zijn inputs. Cachemiss is harde STOP vóór toolchaininspectie, mount of extractie; geen fallback/download/installactie.

Per vrijgegeven host: **900s absoluut**, vanaf vooraf geregistreerde epoch. Metadata loopt uiterlijk tot start+600s; nieuwe losse commands stoppen uiterlijk60s daarvoor. Eigen cleanup mag tot start+720s, de wrapper kapt uiterlijkstart+750s af; minimaal150s blijven voor het bewaren/uploaden van kleine receipts. Geen budgetverlenging. Een door de wrapper afgebroken Mac-child geeft geen cleanup-pass; de laatst vastgelegde eigen mountownership blijft zichtbaar voor de toegewezen hostoperator. De rootjob moet dezelfde15min-grens plus behoud van `always`-bewijs hanteren; er is hier nog geen job aangemaakt.

Root bevestigt vóór vrijgave dat geen kritieke job voor dit OS wordt verdrongen. Een feitelijke queuecontrole van maximaal60s vóór de start wordt in het nieuwe request vastgelegd; dit harnas voert geen Actions-API of dispatch uit. Een request is geen onafhankelijke queuewaarneming. Root levert de allocationreferentie, nieuwe nonce, absolute epochs, frozen harnesscommit en SHA256 van `gate.py`, `windows.ps1`, `macos.py`, `pe_reader.py`, deze README. Requests worden los daarvan vastgezet; oorspronkelijke Linuxrequests/FAILs/PASS blijven ongewijzigd.

De handmatig vrij te geven opdracht is uitsluitend:

```text
OOS_381_METADATA_NONCE=<exact frozen request nonce>
python qa/issue381/platform-metadata/gate.py <new frozen per-OS request.json>
```

Nooit de disabled request activeren zonder review/allocation. De gate stopt eerst bij `enabled:false`, vóór een outputdir, cacheinspectie of subprocess. Daarna: juiste hostarchitectuur/nonce/epochs, exacte sourcebytes tegen de frozen Gitblobs, hele oorspronkelijke archivehash. Output krijgt een verse `.local/issue381/metadata-<nonce>-<target>/` die nog niet mag bestaan. Geen shellinterpolatie van requestcommands, geen converter of gewijzigde library wordt geladen. Linuxcomponent40c/e9f8123a… wordt hier helemaal niet uitgevoerd of veranderd.

## Windows: exacte commands en inputs

Input: reeds geverifieerde oorspronkelijke MSI SHAff4b9114…, bestaande volledig gepinde lessmsi-directory, vooraf gekozen LO-WNT-sourcefiles met upstream-path/SHA, eventuele gepaarde importlibraries met SHA. Zonder die aanvullende bronnen rapporteert de job expliciete gaten; dat wordt geen compiler/ABI-pass. De MSI wordt met Windows Installer `OpenDatabase(path,0)` gelezen; alleen File-rijen wps/revenge worden vastgelegd. Geen `msiexec`/installatie.

- Bestaand `%ProgramFiles(x86)%/Microsoft Visual Studio/Installer/vswhere.exe -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -format json`.
- Alleen FileVersionInfo/SHA/Authenticode van geselecteerde cl/link/lib/c1xx/c2-files; **geen aanroep van cl/link/lib**. Selectie van nieuwste geïnstalleerde toolset wordt gelogd en bewijst niet dat die de upstream-DLL heeft gebouwd.
- SDK uit Installed Roots-registry: geselecteerde Windows.h/sdkddkver.h/corecrt.h/kernel32.lib/ucrt.lib met hashes. Geen SDK-installatie.
- Bestaande lessmsi-executable, DLLs/config/locale-inputs moeten exact overeenkomen met de volledige requestfilemap; onbekend/missend bestand stopt. Twee vaste commands, telkens één filter:

```text
lessmsi.exe x <verified-original.msi> <fresh-own-msi-wps.dll-dir/> wps.dll
lessmsi.exe x <verified-original.msi> <fresh-own-msi-revenge.dll-dir/> revenge.dll
```

De reviewer moet de enkel-bestandsfiltersemantiek tegen de daadwerkelijk gepinde lessmsi-versie controleren vóór allocation. Er is lokaal geen extractor gestart om dit vooruit te bewijzen. Per call moet exact één gelijknamig bestand verschijnen; onverwachte extra's zijn FAIL, geen brede herhaling of normalisatie. De groottes moeten overeenkomen met MSI File-rijen en SHA met de bestaande waarneming: wps c3603249…, revenge1dde32bf…. Volledige relevante hashes staan in de code en eerdere G2-JSON. Statische PE-reader bewaart headers/importmodules/exports; geen PE-load. De readerfuncties zijn ongewijzigd overgenomen uit de f96e66 inventaris, niet opnieuw als compiler-ABI-oracle uitgevonden.

PowerShell gebruikt CreateNoWindow, ArgumentList en eigen subprocess-timeouts met Kill(tree) bij timeout, geen shellcommands. COMobjecten worden vrijgegeven; er zijn geen app-, GUI- of opnameprocessen. Read-only trustwaarnemingen zijn geen nieuwe ondertekening of installeracceptatie. Een ontbrekende importlibrary mag niet tijdens deze job worden gesynthetiseerd.

## Mac arm64: exacte commands en inputs

Input: bestaande oorspronkelijke upstream-DMG SHA9f24fe83…, LO-Mac-wrapper/install-name-script op core9dea406a met vooraf vastgezette bronhashes. Cachemiss stopt vóór `xcrun`/`hdiutil`; de historische SuiteDMG wordt niet als upstreamcomponentbron gebruikt.

Alleen deze commandfamilies:

```text
/usr/bin/xcode-select -p
/usr/bin/xcodebuild -version
/usr/bin/xcrun --find <clang++|ld|otool|nm|lipo>
/usr/bin/xcrun --show-sdk-path
/usr/bin/xcrun --show-sdk-version
/usr/bin/xcrun clang++ --version
/usr/bin/hdiutil attach -readonly -nobrowse -noautoopen -mountpoint <own-new-mount> -plist <verified-cache.dmg>
/usr/bin/codesign --display --verbose=4 <original-app-or-selected-dylib>
/usr/bin/lipo -archs <selected-dylib>
/usr/bin/otool -L|-D|-l <selected-dylib>
/usr/bin/nm -gU <selected-dylib>
/usr/bin/hdiutil info -plist
/usr/bin/hdiutil detach <own-new-mount>
```

Compiler/linker/SDK-identiteit komt uit versiemetadata en daadwerkelijke toolfile-/SDKSettings-hashes. Er is geen compile/link, codesign-signactie, keychaingebruik, notarization, spctl-launch of appstart. Selectie beperkt tot libwps/librevenge-dylibs; symlinks moeten binnen de oorspronkelijke app blijven. Maximaal32MiB per geselecteerd bestand/64MiB totaal. Gekopieerde samples zijn expliciet gematerialiseerde metadatafiles, geen gewijzigde runtime. Alle namen/modes/hash/links/architecturen/dependencies/install-names/rpaths/minOS/SDK/exports/sign-inputs blijven als originele observatie bewaard; ontbreken betekent OPEN/FAIL.

Cleanup gebruikt uitsluitend het eigen unieke mountpoint. `hdiutil info` moet bovendien de exacte oorspronkelijke image-path koppelen voordat detach mag. Geen force-detach, globale mountzoekactie, gok op disk-ID of bediening van bestaande volumes. Achteraf moet dit eigen mountpoint afwezig zijn in dezelfde read-only inventaris. Onzekere cleanup is FAIL en blijft gemeld; geen extra retry. Het oorspronkelijke archief wordt na afloop opnieuw gehasht.

## Lokale voorbereidingstoetsen en resterende grens

`python -m unittest discover -s qa/issue381/platform-metadata -p test_policy.py -v` toetst uitsluitend disabled-stop/nonce/epochs/architectuur en eigen-versus-vreemde mountownership met gesimuleerde metadata. PowerShell Parser.ParseFile leest alleen de syntax. Python AST leest de bronnen; er start geen OS-harnas, mount/extractor/compiler of converter. Een fake request in een unittest is nooit een echte allocation.

Nog niet bewezen: daadwerkelijke lessmsi-filterwerking op de gekozen host, actuele Windows/Mac-toolchainbeschikbaarheid, de ontbrekende upstreamwrapper/importlibs, echte componentbuild/ABI/loader, signatures van een gewijzigde helper, nieuwe kandidaat en converter/native/IPC/browseracceptatie. `win32-arm64`, `linux-arm64`, `darwin-x64` blijven OPEN. Root beoordeelt deze concrete commands/budget en kent pas daarna eventueel één host toe; geen automatische uitvoering bij ontvangst van dit voorstel.
