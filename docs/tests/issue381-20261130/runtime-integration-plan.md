# #381 — voorstel voor productie-runtime-integratie

Status: **plan ter review, geen implementatie- of runtimeallocation**. Alleen deze documentatie is toegevoegd. Geen manifest/pin, productcode, main, versie, 48.1-assets of publicatie gewijzigd. #366/#388 vallen buiten deze claim. De onafhankelijke review van het werkelijke Linux-bewijs is afgerond:201 offlinecontroles, `PASS_BOUNDED_PRIVATE_LINUX_PROOF_ONLY`; canonieke receiptSHA `dfa7b5752575d1a9e6f1ea7c2e90e7a933bc84bd024ab47d5f7c4248457c297e`. Die review accepteert geen officiële runtime/full-ABI/native/IPC-pass.

## 1. Exact vertrekpunt en bewezen grens

- Gelezen main: `55f303a170221ff518917cf0129149d9de842b42`, tree `229acc7e2df25daa42396ffc53ed12774b18b4b9`, appversie `2026.48.2`. Dit is een bronsnapshot voor het plan, nog geen gerepareerde kandidaat. Root stelt main opnieuw vast vóór implementatie/freeze.
- Pure productpatch: `b9233f3c61322cd1f2d27aca49138829c8b7bc9c`; patchSHA `757d58527ad30a6126ebbfe0d3f3a335be0ec8d3494904e261ef53da84b13887`. Alleen WQ2/versie2 VLOOKUP derde operand, geen HLOOKUP/cachedecoder/andere Quattro-variant.
- Bewijs: `40c01c7f5f0115b6206852859c85091dd6b51b6c`, run45404556426/job138481622164/a1, QA `3a8d209555e10709f13277ed1e1eb7b9c6762abf`, oorspronkelijke ZIP14925097859/SHA `6ffd15ec37d659a0ecd62649ae2e4f0952d5f1cd30d556ab4c5aea13095bdd51`. De bestaande lokale ZIP wordt hergebruikt.
- Dit bewijst een private Linux-converter met werkelijke gepatchte libwps en P5-engine `b696ab86/e30879fd/48.1`. De vier eerdere FAILs blijven historisch behouden. De 61 typed-cellen/four-formula-oracle en originele TESTLU.WQ2/SHA5431c7f8… blijven ongewijzigd.
- Het werkboek in proces7601 is vóór heropening disposed; proces7851 opent de echte opgeslagen XLSX opnieuw. De parent blijft testcoördinator. Dit is **geen volledige native-appafsluiting, Tauri-IPC of browser-GUI-pass** en geen productie-runtimepin.

`runtime-integration-plan.json` bindt 21 daadwerkelijk gelezen Gitblobs op main, behouden bronnen, compilerinformatie en alle zes manifesttargets. Voor de hier gelezen runtime/preparer/resolver en spreadsheet-import/enginebestanden zijn de relevante P5-bronbytes gelijk; package/appversie is gewijzigd. Gehele app-/nativepassen worden daarom niet naar main overgeheveld.

## 2. Kleinste productiepad: een geverifieerde componentlaag

Behoud de vastgepinde originele LibreOffice26.8.2.2-archieven en hun hashes. Bouw/lever een eigen, expliciet gewijzigde **libwps-component** per doelplatform uit dezelfde bronrecipe. De apppreparer controleert eerst het originele archief, daarna het originele doelbestand en vervolgens het eigen componentartifact; alleen de vastgelegde component wordt vervangen in een nieuw stagingpad. Geen systeemconverter of losse DLL/dylib van de bouwmachine.

De zes QA-UUIDpins, observer en private-cacheharnas blijven QA. Ze worden niet als productpatch in de officiële runtime opgenomen. Test semantiek op afzonderlijke als DERIVED gelabelde kopieën; de te verpakken payload blijft apart en wordt vóór verpakking gecontroleerd. Bij native proeven worden de echte package-eigenschappen en eventuele concrete runtime-metadatawrites geregistreerd, zonder permissies of bestanden achteraf aan te passen om een audit groen te maken.

Een volledig LibreOffice- of zeven-appbuild is niet het eerste onderzoeksmiddel. Als een platformcomponent niet veilig afzonderlijk vervangbaar blijkt — bijvoorbeeld door statische linking of ontbrekende passende importlibraries/toolchain — wordt dat een concrete stopgrens en vraagt root een afzonderlijke zwaardere buildallocation. Er start geen stilzwijgende volledige bronbouw.

## 3. Bron-, compiler- en ABI-contract

Upstream blijft de bekende LibreOffice-tag `libreoffice-26.8.2.2`, corecommit `9dea406ab7695df6325b11b0e19fdca8db4b7276`, libwps0.4.14-tar719016B/SHA `365b968e270e85a8469c6b160aa6af5619a4e6c995dbb04c1ecc1b4dd13e80de`. Causale bron: `src/lib/QuattroDosSpreadsheet.cpp`, origineelSHA7fa6e302… en gepatchtSHAb21a1aab…. LibreOffice external-recipe en alle patchbytes staan behouden; volledige hashes staan in de JSON.

Recipe: `rpath.patch.0` indien gebundelde librevenge, `libtool.patch.0`, `enumarith.patch`, `0001-const-up-some-things.patch.1`, `tdf148749.patch.1`, en **uitsluitend buiten WNT/MACOSX** `libwps-bundled-soname.patch.0`; daarna de ongewijzigde #381-patch, zero fuzz. Voor Mac verlangt de oorspronkelijke recipe bovendien de install-name-stap via exact dezelfde corecommit:`solenv/bin/macosx-change-install-names.pl`; de daadwerkelijke helperbytes moeten nog worden aangeleverd en gehasht. De Linux-patchset wordt niet blind naar Windows/Mac gekopieerd.

| Doel | Beschikbaar | Voor officiële compiler/ABI-bindings nog nodig | Bouwklasse |
| --- | --- | --- | --- |
| Linux x64 | Ubuntu22.04/GCC11.4.0 (`11.4.0-1ubuntu1~22.04.3`), libwps0.4.14, librevenge0.0.6-headers SHA52a65e90…; werkelijke oude libSHAc6f5c5dc…, control00186a57…, patched e9f8123a… | Producer/toolchain-image of package-/compilerbinaryhashes, huidige canonical parent en volledige benodigde symbolen/versies bevestigen. Reviewed e9f… uitsluitend promoveren als root de bestaande provenance voldoende vindt; anders één kleine gerichte herbouw. | Kleine componentbuild; geen volledige LO/appbuild |
| Windows x64 | Exact origineel MSI in manifest; bestaande MSVC19.44-parserextractie was alleen een source-unitcontrole | Klein parent-entrymanifest plus echte libwps-PE/importlibrary en gepaarde librevenge/CRT-binding, machine/exports/dependencies/signature, volledige LO-buildwrapper/toolset/flags. De feitelijke DLLnaam en compiler zijn nog niet vastgesteld. | Eerst metadata/binarypreflight; componentbuild pas na aantoonbare recipe. LO-bootstrap eventueel zwaar/apart |
| macOS arm64 | Exact origineel DMG in manifest; LO-recipe noemt `libwps-0.4.4.dylib` | Werkelijk pad/symlinkketen, Mach-O-cputype, install-id/loadcommands, libc++/deploymenttarget, Clang/Xcode/SDK en install-name-helper vaststellen. Geen aanname dat een x64/Linuxbinary bruikbaar is. | Eerst kleine preflight; native component + herondertekening; zware LO-bootstrap alleen indien nodig |

Linux: behoud `libwps-0.4-lo.so.4`, vijf NEEDED-libraries en `$ORIGIN`; bind de echte geladen library aan de componenthash. De drie directe WPSDocument-exports en vier beperkte weak-std-extras zijn slechts een bounded contract. Statische herlezing van de behouden ELFbytes toont dezelfde maximale vereisten (GLIBC2.32/GLIBCXX3.4.29/CXXABI1.3.9); control/patched vragen daarnaast de oudere GLIBC2.3.4-versie. Dit is geen volledige ABI- of distroacceptatie. Vergelijk in de officiële producer ook vereiste symbolen, architectuur, afhankelijkheden en ondersteunde baseline.

Windows: gebruik de bij het exacte originele runtimearchief passende CRT/importlibraries, controleer PE-exports/architectuur en werkelijk geladen DLL. Mac: behoud relatieve install-names en symlinks, geen CI-hostpad; hoofdappminimum11.0 mag niet ongemerkt worden verhoogd. Een gewijzigde Mac-helper verliest zijn oorspronkelijke seal: nieuwe helper-/componentondertekening en notarisation/packagecontrole zijn nodig vóór nativeacceptatie. Voor Windows worden originele en nieuwe componenthandtekening vastgelegd; uiteindelijke ondertekende bytes krijgen hun eigen hashes.

## 4. Voorgestelde productdelta — nog niet uitgevoerd

| Bestand/onderdeel | Minimale verandering | Gerichte controles vóór intake |
| --- | --- | --- |
| Nieuwe componentproducer/recipe + eigen workflow | Bron/patchset/toolchain/target expliciet; kleine per-target artifact + sourcebundle/buildreceipt; geen appbuild/publiceren of automatische dispatch | Originele control fout, patched61typed-pass; ABI/dependency/loader; exact original-target/patch binding; verkeerde arch/source/hash afwijzen |
| `assets/kantoorruntime.json` | Afzonderlijke OOS-componentrevisie/per-target descriptor naast ongewijzigde upstreamarchivehash; immutable producerartifact-, recipe-, input/outputlibrary- en sourcebundlehashes | Ontbrekend/onvolledig target of componentdescriptor weigeren; upstreamhash nooit als gewijzigde payloadidentiteit gebruiken |
| `scripts/voorbereiden-kantoorruntime.mjs` | Nieuwe componentlaag na canonieke extractie; veilige copy/entrycontrole en atomische finalisatie. Cachehit en `--check` moeten ook nieuwe revisie/componenthashes controleren | Oude schema1/alleen bronhash mag geen patched runtimehit worden; verkeerde component, oude cache, symlinkescape, onbekende payloadmutatie en incomplete extractie falen |
| `src-tauri/src/kantoorruntime.rs` | Receipt/manifest voor componentrevisie/target/recipe en echte libraryhash valideren binnen de bestaande private root. Bestaande `ring` kan SHA256 leveren; geen nieuwe cryptoafhankelijkheid noodzakelijk | Originele library onder nieuwe receipt, andere architectuur/hash/producer en ontbrekende component weigeren; bestaande pad-/license-/CRT-tests behouden |
| Bestaande preparer-/Rust-/packagechecks | Bovenstaande negatieve cases en finale installed-library-/receiptbinding toevoegen; echte IPC/GUI-harnas aanvullen met #381-case | Verifieer de daadwerkelijk geïnstalleerde library, niet alleen staged of unsigned buildoutput |
| `sourceNotice()`/metadata | Bewaar oorspronkelijke LICENSE/NOTICE en sourcearchives; verklaar de eigen gewijzigde libwps, patch en exacte corresponderende bron/recipe | Huidige zin “does not modify LibreOffice source code” is bij een gewijzigde component niet meer juist; eigen bronartifact/locatie moet werkelijk bestaan en gehasht zijn vóór distributie |

Receiptvoorstel: schema2 met `target`, vendorversie26.8.2.2, originele archiefSHA, eigen revisie, recipe-/componentartifact-/library-/sourcebundlehashes en producentcommit/run/job/attempt. Een canonieke payloadinventaris en expliciete gegenereerde metadatabaseidingen worden apart gebonden; geen circulaire selfhash of blanket `meta`/cache-exclusie. Definitieve veldnamen/schema zijn onderdeel van de te reviewen implementatiedelta. Final signing-metadatawijzigingen op Mac/Windows moeten afzonderlijk en exact gedeclareerd zijn, niet als “alleen één binary gewijzigd” worden voorgesteld.

`conversie.rs` behoudt de bestaande veilige profielen en expliciete gebruikersoverrides. Standaardacceptatie gebruikt een schoon profiel, geen override, status `Bron::Meegeleverd` en de echte nieuwe component. De huidige resolver kan na afwijzing van een bundle extern zoeken; zo'n fallback is geen #381-pass en mag een onvolledige package niet verbergen. Een algemene wijziging van override/fallbackbeleid is geen onderdeel van dit plan.

## 5. Nieuwe kandidaatpin en doelarchitecturen

Er bestaat **nog geen nieuwe vaste gerepareerde kandidaat**. Het voorstel begint bij de gelezen55f303a1/tree229acc7e en pureb923, maar root verifieert actuelemain vóór de nieuwe intake. Na geaccepteerde implementatie legt root één exact appcommit/tree/versie plus per-target componentdescriptor/producercommit/run/job/attempt/archiefSHA/librarySHA/runtime-manifestSHA vast. Die combinatie is `C381`; naam is een planvariabele, geen bestaand SHA of PASS. P5, 55f303a1 en de private QA-overlay krijgen die identiteit niet.

Het manifest bevat zes targets. De huidige releaseworkflow heeft drie pilotplatforms: Windows x64, Linux x64 (DEB én AppImage), macOS arm64. `win32-arm64`, `linux-arm64` en `darwin-x64` zijn eveneens geconfigureerd maar nog niet gekwalificeerd voor deze patch. Root moet vóór freeze expliciet de acceptatietargets kiezen en de overige drie als open verklaren of passende component-/hostallocations geven. Geen verkeerde-arch-component hergebruiken, targets stil verwijderen of algemene gereedmelding over zes targets uit drie proeven afleiden.

## 6. Volgorde, eigenaars en allocationbesluiten

| Stap | Verantwoordelijk | Uitvoerder/allocation | Gereedcriterium |
| --- | --- | --- | --- |
| G0 onafhankelijke audit van45404556426 | Integratie9635 | Root-aangewezen reviewer, afgerond met201 offlinechecks en receipt hierboven | Oorspronkelijke ZIP/bron/55inventories/2FAIL+3PASS/procesgrens begrensd geaccepteerd; geen nieuwe runtime nodig |
| G1 productievoorstel en fileclaims | 9d3b, enige381-fixowner | Root reviewt overlap in gedeelde preparer/manifest/Rustbestanden vóór edits | Schema/targetset/signing/sourceoffer en producerbasis beoordeeld; exact werkpunt gereserveerd |
| G2 bestaande OS-inputinventaris | 9d3b bewaakt source/ABI-contract;9635 coördineert | OS-producer/operators nog TOE TE WIJZEN | Kleine reeds beschikbare descriptor/entrymanifest+geselecteerde PE/Mach-O/dependencybytes; geen volledige suite-ZIP per formaat |
| G3 componenten/materialisatie | 9d3b bronpatch/harnas; producent door9635 te benoemen | Alleen expliciet gealloceerde native componentbouw; Linuxhergebruik/herbouw na G0 | Geteste finale componentbytes, bijbehorende bron/recipe en volledige payloadmanifesten beschikbaar |
| G4 intake/freeze | Alleen integratie9635 | Nieuwe branch/kandidaat, geen main/tag/releasewrite | C381 met immutable app- én runtimebindings; geen latere losse edits |
| G5 platformproeven | 9d3b onafhankelijke381-inhoudsaudit;9635 wijst operators toe | Eén operator per OS/route/eigen profiel, start zodra eigen geldige bytes beschikbaar zijn | Onderstaande inhoud/IPC/native/browsergates op hetzelfde codepunt; geen andereOS-wachtrij zonder afhankelijkheid |
| G6 combinatie + beslissen over381 | Integratie9635 | Passende projectchecks/package/signature/nativeregressies op C381 | Alleen bewezen targets als PASS; issueclose pas na expliciete beoordeling van resterende gaps. Main/publicatie uitsluitend aparte gebruikersautorisatie |

Historische Windows750b/Mac6f92/Linuxwriter_362-rollen zijn geen nieuwe claims of startvrijgaven. Root stelt actuele runtimeproducer/platformoperators en budgetten bij de intake vast. De beschikbare Linuxprivatewitness mag niet als hun nieuwe native/app-pass worden doorgegeven.

## 7. Functionele platformgates op C381

1. Iedere converter: ongewijzigde echte4784B TESTLU.WQ2; originele61typed-oracle; indices2/3/4/5 en absolute refs;57 overige cellen behouden. Controle ongewijzigde converter moet oorspronkelijke fout aantonen vóór nieuwe bytes als hersteld gelden. Bestaande source-unitnegatieven blijven beschikbaar.
2. Werkelijke nieuwe package en standaard Tauri-IPC: import vanuit Suite-Spreadsheet én dedicated Spreadsheet via echte bediening; geen CLI-adapter als IPCbewijs. Selectie/loaded-library/receipt/hostarch/signatures uit de geïnstalleerde bytes vastleggen.
3. A15=4005→4007 met verwachte getypeerde vier resultaten, Undo/Redo, aparte tekstedit, aanbevolen XLSXsave naar daadwerkelijk gekozen bestand. App normaal volledig afsluiten, geen oude owner/processessie, nieuw PID en heropenen van exact opgeslagen bytes; onafhankelijke XML/source-oracle vóór/na. Geen parent-coördinatorproces verwarren met een gesloten nativeapp.
4. Linux: DEB en AppImage echte eigen installerroute, converter + native WebKit + IPC; canonieke vendorplaats onder `/usr/libexec/<productName>/kantoorruntime` blijft buiten linuxdeploy-mutaties. Windows: private app-local CRT/PE en echte filepicker/save/quit/reopen; Mac: actuele Mach-O/helper/outerappsignatures, notarisation/Gatekeeper en echte Cmd-invoer/save/fullquit/newPID.
5. Werkelijke browserroutes `/` en `/office/` op hetzelfde C381: `.wq2` zonder native runtime geeft de bestaande eerlijke export-/desktopaanwijzing en laat geopend document intact. Geen Node-/SSR-guard als browser-GUI-pass; geen browserconversie claimen wanneer runtime niet beschikbaar is.
6. Gedeelde runtime raakt ook Writer/Presentation/Email-bundels. Begin component/pilotacceptatie met Suite+Spreadsheet; root plant daarna de benodigde combinatie-/packagechecks voor alle runtimeconsumenten. Database/Notition krijgen geen verzonnen WQ2-route of automatische runtimeclaim. Geen volledige zeven-appbouw vóórdat G1–G3 een noodzakelijke concrete delta opleveren.

**Nu gevraagd:** planreview + shared-fileclaim; rootkeuze voor targetset en minimale OS-input-/compilerallocation. Geen build, downloadronde, nativehost of publieke wijziging is met dit document gestart of vrijgegeven.
