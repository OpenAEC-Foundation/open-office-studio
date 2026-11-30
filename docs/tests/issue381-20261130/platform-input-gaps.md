# #381 — G2 bestaande inputs en kleinste ontbrekende hostopdracht

Status30november: G1-planrichting en exclusieve runtimefileclaim zijn door integratie9635 goedgekeurd **voor voorbereiding**. Alleen de drie bestaande releasepilots worden eerst gekwalificeerd. Dit verslag en `platform-input-inventory.json` activeren geen component, manifest, kandidaat, CI of platformpass. Andere architecturen blijven OPEN.

## Linux x64: bestaande component hergebruiken

De integratiechat staat hergebruik van gepatchte libSHA `e9f8123ab66523071efcef37790c29cd6cb19201d258df7d937e644bb6f03932` toe mits de volledige bestaande binding behouden blijft. De sectie `linuxReuseReceipt` in de JSON bindt daarom proof40c, pure productpatchb923, QA3a8d/frozen81d0, producer45404556426/job138481622164/a1, officiële artifact14925097859 met de oorspronkelijke ZIP-SHA, de oorspronkelijke runtime/canonicalmanifest, source-archives, LO-patchvolgorde, compiler/configureflags, drie werkelijke ELFhashes, het volledige build-/ABI-/ldd-record en de onafhankelijk geaccepteerde reviewreceipt dfa7b575…. Alle10 retained-sourcebindings en alle drie ELFhashes zijn opnieuw uitsluitend als metadata gecontroleerd; converter en engine zijn niet herhaald.

Dit is een hergebruikreceipt voor een **bestaande private testcomponent**, geen officiële runtimepin. Observer/UUIDs/private fontcaches komen niet in de productiecomponent. Een nieuwe componentproducer hoeft de aantoonbaar identieke Linux-library niet opnieuw te compileren; wel moeten de componentverpakking, bronaanbod, manifest/receiptcontrole en latere app-/packagebinding worden beoordeeld. De echte native IPC/full-appquit/newPID- en browseracceptatie blijven open.

## Windows x64: concrete lokale bytes beschikbaar

- Originele MSI is aanwezig in `work/oos-formats-30/.local/kantoorruntime-cache/LibreOffice_26.8.2_Win_x86-64.msi`; hele SHA `ff4b911403b67ee9e6249f820f9782c44bb32c94fdaa45b0da53a8e419e5307a` is nu gecontroleerd tegen het gelezen manifest55f303a1.
- Bestaande uitgepakte `program/wps.dll`:3514712B/SHA `c3603249b805dc8476d4a233adccd1bcf944d6bbd242fb8ee862e08dbb28acd4`. Twee andere onafhankelijke cachepaden bevatten exact dezelfde bytes. `revenge.dll`:482136B/SHA `1dde32bfcba3223295a71e337b86d649dfd2fb30e7a917cbb400e8314e973b83`.
- Statische PE-inventaris: beide machine0x8664/PE32+/DLL, linkerheader14.44; wps heeft precies de drie benoemde WPSDocument-exports en importeert revenge, MSVCP140, VCRUNTIME140/140_1, KERNEL32 en de vastgelegde CRT-APIsets. Geen delay-importdirectory. Revenge heeft190 benoemde exports. De JSON bewaart de volledige namen/modulelijst, geen volledige ABI-claim.
- Windows Installer-database is met `OpenDatabase(...,0)` uitsluitend gelezen. File-rijen bevestigen de twee bestandsnamen, exacte groottes en versie26.8.2.2. Er is geen installatie of nieuwe cabinetextractie uitgevoerd; bytegelijkheid met het MSI-member is daarom nog geen zelfstandig nieuw bewijs.
- De lokale Authenticode-waarneming voor wps/revenge en acht meegeleverde CRT-DLLs is `Valid`; alle bytes, certificaat- en timestampthumbprints zijn vastgelegd. CRT-fileversion14.44.35211.0 en PE-linker14.44 zijn **geen identificatie van de exacte gebruikte C++-compiler/flags**. Het is evenmin een nieuwe installeracceptatie.

Ontbrekend: oorspronkelijke MSVC/SDK/compilerbinary/flags/buildwrapper, passende librevenge-importlibrary of aantoonbaar gereviewde methode om die uit de juiste exports te maken, en onafhankelijke geselecteerde MSI-memberbinding. Een bestaande MSVC19.44-parserunitcheck bewijst geen complete libwps-buildrecipe.

Kleinste volgende hostbehoefte: **één standaard Windows metadatajob, zonder compile/link/sign/appstart**, pas na allocation. Hergebruik de bestaande geverifieerde MSI/cache of maak alleen de kleine geselecteerde binaries beschikbaar; geen zeven-app/installerdownload. Verzamel `vswhere`, geselecteerde `cl`/`link`/`lib`/SDK-paden, versies en hashes, de exacte upstream WNT-buildwrapper/flags op LO-core9dea406a en beschikbare importlibraries/headers. Bind een eventuele geselecteerde cabinetextractie aan de oorspronkelijke hele MSI-SHA. Retourneer alleen manifest/tekst + de geselecteerde PE/dependency-/importlibrarybytes waar nodig. Als de passende inputs ontbreken: STOP met exacte ontbrekende files; geen automatische toolchain-/volledige-LO-download of proefcompilatie. Een latere componentbuild vergt aparte toestemming.

## macOS arm64: pakketketen beschikbaar, component nog niet

Retained descriptor en producerreceipt zijn lokaal gelezen en gehasht. Ze koppelen appP5b696/e308/48.1 aan producer2af94cdcefa3e88e4980b631d16a88d7d7de5ae8, run45195055147/job137763371873/a1, parentartifact14836145077/SHA45a88b40… en SuiteDMG1d0cb79f…. Dat zijn historische app-/transferbindings; zij leveren geen afzonderlijke libwps- of compileridentiteit en worden niet als nieuwe kandidaat gebruikt.

In de geïnspecteerde workspace is geen originele LibreOffice26.8.2-macOS-DMG of gekwalificeerde libwps-MachO gevonden. De oudere lokaal aanwezige appDMGs2026.46.2 zijn niet gebruikt. Het gelezen manifest verwacht voor darwin-arm64 de upstream-DMG-SHA `9f24fe83ab1ed5c95eb3df580119f32932f713e577feeac02bf619fb00749b55`. De retained LO-recipe noemt vóór install-name-aanpassing `src/lib/.libs/libwps-0.4.4.dylib`; de werkelijke verpakte naam/pad/install-name is nog niet vastgesteld.

Kleinste volgende hostbehoefte: **één standaard arm64-Mac metadatajob of een door root toegewezen reeds bestaande vrije host, zonder compile/sign/appstart**. Eerst alleen cachebeschikbaarheid + upstream-DMGhash controleren. Geen ontbrekende DMG of volledige parent downloaden zonder gerichte allocation. Wanneer de juiste cache bestaat: private read-only inspectie van de oorspronkelijke runtime; lijst alle libwps/librevenge-symlinks en geselecteerde bestanden met modes/groottes/hashes, MachO-architecturen, exports, `otool -L/-D/-l` (rpaths/minOS/SDK), ondertekeningsidentiteiten en resource-sealgrenzen. Leg `xcodebuild -version`, `xcrun --find/--show-sdk-path`, compiler/linker/SDK-versies en hashes vast. Lever ook de exacte `9dea406a:solenv/bin/macosx-change-install-names.pl`-bytes/hash en de toepasselijke LO-Mac-buildwrapper/configureflags. Retourneer kleine metadata + uitsluitend geselecteerde component/dependencybytes. Een cachemiss of onbekende toolchain stopt de opdracht; geen appbouw, ondertekening of volledige LO-bootstrap.

De reeds beschikbare Developer-ID/notary-appbewijzen zeggen niet dat een gewijzigde helper geldig blijft. Nieuwe component-/helper-/outerbundle-signing en notarization horen pas bij de later toegewezen producer en kandidaat.

## Behoud van grenzen en eigenaars

9d3b blijft enige #381-productowner en heeft de toegewezen manifest/preparer/resolver/test/noticeclaim; er zijn nog geen productfiles gewijzigd. Integratie9635 reserveert metadatahosts en component-/signingoperators en bevriest later de echte kandidaat. Bestaande platformoperators worden niet automatisch hervat. `win32-arm64`, `linux-arm64`, `darwin-x64` blijven expliciet OPEN, inclusief de beslissing hoe hun oorspronkelijke runtime op een toekomstige kandidaat eerlijk gelabeld blijft.

Uitgevoerd: lokale statische inventaris, SHA-/bronbindingscontrole, read-only MSI-Filequery en Authenticode-observatie. Niet uitgevoerd: downloads, nieuwe builds/CI, libraryload/converter, appbediening, signing, pin/main/releasewrites. Geen lokale opname-/GUI-/serverresources gestart; de MSI-COMobjecten zijn vrijgegeven en de eigen queryprocessessie is afgesloten.

Reproduceer de inventaris vanaf de eigen issuebranch met de bestaande inputs:

```powershell
python docs/tests/issue381-20261130/inventory-existing-inputs.py WORKSPACE_ROOT docs/tests/issue381-20261130/windows-existing-sign-inputs-20261130.json OUTPUT.json
```

De twee bewaarde Windows-waarnemingsbestanden zijn oorspronkelijke lokale observaties; hergebruik daarvan is geen verse trust- of MSI-query. Het script controleert de bijbehorende actuele filebytes en retained bron-/reviewbindings, laadt geen component en sluit expliciet geen open platformcriterium.
