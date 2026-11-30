# #381 — disabled productie-inputrecipes ter review

Historische basis:aa493/287. De echte poging34403681 is FAIL en wordt niet hergebruikt. Het daaropvolgende **nog niet uitgevoerde** named-only DEF-voorstel staat in [named-def-strategy.md](named-def-strategy.md); dat vervangt uitsluitend de eerder beschreven quote-/ordinalrendering. De checks op287 blijven als oorspronkelijk receipt ongewijzigd; nieuwe voorbereiding heeft een apart receipt. De actieve COFF-policy is nog niet uitgebreid voor .debug$S.

Uitsluitend voorbereiding op opdracht9635. Geen compile/link/LIB, cachetransfer, nieuwe host, signing, app, runtimepin, main of publicatie vrijgegeven/uitgevoerd. Beide `*.disabled.json` hebben enabledfalse en null nonce/epochs/frozenSource; beide entrypoints stoppen daarmee vóór output/subprocess. De workflow staat **buiten .github/workflows** en heeft bovendien `jobs.restore-metadata.if:false`. Niets registreert/start automatisch CI. Linux40c/e9f… en de overige bestaande proofs blijven ongewijzigd. De drie niet-pilotarchitecturen blijven OPEN.

## Windows: afgeleide importlibrary, geen nieuwe revenge.dll

`revenge-export-contract.json` is statisch afgeleid uit de echte MSI-gebonden DLL uit proof99b296b2: oorspronkelijke SHA1dde32bf…,190 benoemde exports/ordinals1–190. De PE-secties kwalificeren **183 code- en7 data-exports** (vtables). Er is geen DLL geladen. Exacte namen, ordinal, RVA, code/data en sectieflags zijn behouden; onbekende machine/forwarder/ordinal-only/hole/alias of gewijzigde table/bronhash stopt.

Een toekomstige, afzonderlijk vrij te geven entry is `python windows_import.py <new-frozen-request>`. De nog niet uitgevoerde toolcommand is:

```text
<pinned lib.exe> /NOLOGO /MACHINE:X64 /DEF:<fresh-own-dir>/revenge.def /OUT:<fresh-own-dir>/revenge.lib
```

LIB wordt via eigen `run-lib.ps1` gestart (geen shellstring, CreateNoWindow). Alleen de eigen procesboom kan bij timeout worden gestopt. Lib.exe SHAfde148a2… én de bijpassende link.exe SHAa364af80… zijn hard gepind op de echte lokale metadata. PATH bevat alleen die tooldirectory en System32; geërfde CL/LINK/LIB/INCLUDE-opties worden verwijderd. Er is geen oorspronkelijke producerimportlib beschikbaar. Een eventuele uitvoer heet nadrukkelijk **AFGELEID**, niet origineel; de bestaande revenge.dll wordt niet herbouwd of vervangen. Geen .def/.lib/.exp is tijdens deze voorbereiding naar schijf gegenereerd: tests bouwen uitsluitend DEF-tekst in geheugen.

Microsoft documenteert [LIB /DEF](https://learn.microsoft.com/en-us/cpp/build/reference/building-an-import-library-and-export-file?view=msvc-170) en [DEF-exportnamen/ordinals](https://learn.microsoft.com/en-us/cpp/build/exporting-from-a-dll-using-def-files?view=msvc-170). De voorgestelde DEF behoudt alle decorated namen en gepubliceerde ordinals, met DATA voor de7 data-exports. Geen NONAME, alias of undecoration. De importobjectvalidator eist **named imports**; het hintveld wordt niet foutief als gepubliceerde ordinal geïnterpreteerd.

Fail-closed uitvoercontroles: uitsluitend de verwachte DEF/LIB/EXP/logs; COFF archive/linkerindices, x64, exact190 imports van revenge.dll, ongewijzigde namen, code/data-policy en beide globale symbol→memberindices. Descriptorobjecten mogen alleen verklaarde .idata-secties/scaffolds bevatten, geen implementatiecode. Onbekend formaat/symbool is FAIL, geen runtime-normalisatie of automatisch verruimde classifier. De echte Microsoft-LIB-uitvoer is **nog niet getest**; deze reader is geen volledige ABI- of consumer-linkpass. De komende allocation moet daadwerkelijke uitvoer en consumerlink/loader bewijzen voordat een componentpin mogelijk wordt.

De korte importobjectvelden en onderscheid tussen named-importhint en ordinal zijn getoetst aan Microsofts primaire [PE/COFF-formaatspecificatie](https://learn.microsoft.com/en-us/windows/win32/debug/pe-format). De parser gebruikt een expliciet metadataformaatmodel voor indexnegatieven; dat model is geen bruikbare Microsoft-library of runtimebewijs.

Voorgesteld apart budget voor alleen deze importarchive-stap:300s absoluut, verse startwindow60s, tooluiterlijk+120s met beperkte eigen-procescleanup, resterende180s bewaren/overdracht. Geen retry. Root moet dit nog toewijzen; de eerdere Windowsmetadata-allocation wordt niet hergebruikt.

De werkelijk vrijgegeven poging opaa493 stopte vóór LIB met `KeyError:'SystemRoot'`; oorspronkelijke FAILc32d045d en rawrequest/trace/DEF blijven behouden. De afzonderlijke voorbereidingscorrectie maakt de Windows-environmentkeys expliciet case-insensitief, behoudt waarden en verwijdert geërfde toolopties na canonicalisatie. Ontbrekende/relatieve/ambigue SystemRoot of niet-bestaande root/System32 stopt zonder fallback. PATH blijft uitsluitend de gepinde tooldirectory plus geverifieerd System32. Initialisatie ligt nu binnen de bestaande failure-receiptgrens; een dergelijke fout levert dus een oorspronkelijke FAIL-report op. Vier gerichte pure regressies gebruiken uppercase/mixed-case en negatieve dictionary/filesystemmodellen; er is geen tweede LIB-uitvoering gestart. Nieuwe exacte pinreview en verse allocation blijven vereist.

## Eigen nieuwe Windows-buildflags/configheader

`windows-build-proposal.json` en `windows_config.h` zijn een expliciet **eigen nieuw voorstel** op native `Library_wps`/LO9dea en productb923. Geen generieke Windows-autoconfroute. Ze leggen onder meer de bekende cl19.44.35229.0/SHAfe251ef5…, SDK10.0.26100.0, C++17, MD-release-CRT, RTTI/exceptions, iteratorlevel0 en WPS-export/revenge-importpolicy vast. De eigen geforceerde header controleert die contracten; een onbedoeld upstream HAVE_CONFIG_H/HAVE_LO_CONFIG_H wordt geweigerd. Geen oorspronkelijke config_host.mk/PCH geleend of verzonnen. PCH wordt in dit eigen voorstel niet gebruikt.

Dit is source/static kwalificatie, **geen uitgevoerde preprocessing of compilatie**. Oorspronkelijke officiële flags blijven onbekend. Root moet de concrete eigen flagkeuze, complete bron/header-/patchset en toolchainafhankelijkheden reviewen; daarna pas een echte preprocessor/control/patched-build, export-/ABI/loader-/61typed-test en officiële verpakking. De huidige fase bevat geen compilercommand of nieuwe revenge-implementatie. Een source/config-gap blijft een gap.

## Mac: gepinde restore-only bron en disabled adapter

Primaire `actions/cache@v4` is gelezen op immutable commit **0057852bfaa89a56745cba8c7296529d2fc39830** (package4.3.0). Acht bron/noticefiles,13434B, staan verbatim onder `docs/tests/issue381-20261130/next-input-preparation/actions-cache/`, met Gitblob/SHA256. `restore/action.yml` declareert alleen een main, geen save/post. `restoreOnly.ts` gebruikt NullStateProvider; primary/matched keys worden outputs. `restoreImpl.ts` geeft restore-keys/lookup-only/fail-on-cache-miss door, meldt een miss als failure bij de gekozen optie en publiceert cache-hit op basis van de matched key. Onze adapter vergelijkt keyoutputs bovendien **case-sensitive exact**.

De uitgevoerde actionentrypoint `dist/restore-only/index.js` is via dezelfde immutable tree gebonden aan blob07d19aba…/2754149B; die bundel is niet gedownload of onafhankelijk herbouwd. Dit is een source/immutable-releasecontractreview, geen volledige SDK/bundle-audit. Checkout/upload zijn ook op de vastgelegde primaire tagcommits gepind; hun volledige bron is hier niet opnieuw geaudit.

Een latere registratie moet afzonderlijk gereviewd worden op `.github/workflows/issue381-exact-mac-provider.yml`. Die nu ontbrekende actieve workflowpath zit verplicht in de toekomstige sourcehashmap; de adapter vergelijkt ook de werkelijke GITHUB_WORKFLOW_SHA-bytes. Alleen de QA-draft hashen is dus onvoldoende om te mogen restoren. De draft gebruikt beperkte checkoutpaden en depth2: de frozen bron moet in HEAD of de directe parent zitten. Een nieuwe executingrequest komt los na die bronfreeze; er wordt nu geen registratie of request geactiveerd.

De ongeregistreerde workflow bevat eerst een **lookup-only** stap, gevolgd door exacte-hit/keycontrole vóór cachetransfer. Daarna uitsluitend restore van de bekende key, zonder restore-keys, save of upstreamdownloadfallback. Een miss/afwijkend lookupresultaat stopt vóór transfer; een afwijkend restoreresultaat stopt vóór metadata. Service-/SDK-races of niet-geëxposeerde objectidentiteit worden niet als bewezen uitgesloten geclaimd: de daadwerkelijke restore moet opnieuw dezelfde key opleveren, en geen afwijkende cacheinhoud wordt toegelaten. Provider11046609433/refmain/versione9dd… blijft API-metadata; de action exposeert geen bewijs van exact die ID/version.

De cache moet op de eigen verse jobpath afwezig zijn vóór restore; bestaande caches worden niet verwijderd/overschreven. Na restore: uitsluitend het ene verwachte reguliere niet-symlink/hardlink-DMG in een volledig geïnspecteerde, contained cacheroot. Extra paden/links of andere bytes zijn FAIL. De **hele9f24fe83…DMG-SHA komt vóór metadata/xcrun/mount**. Geen oude SuiteDMG of ongereviewde download. Alleen de eigen nonce-proofpath wordt geüpload.

## Startwindow ter expliciete review — één klok vóór restore

Nieuw adaptercontract, zonder wijziging van de vijf oude metadatafiles:

| Fase | Uiterlijk t.o.v. dezelfde vooraf geregistreerde start |
| --- | --- |
| prepare: request/source/ARM64-host/verse queue vóór lookup/restore | +60s |
| exacte lookup-only-outputcheck, cache nog afwezig | +90s |
| restore-resultaat + containment/heleDMGhash | +300s |
| start van bestaande Mac-metadatachild | +360s |
| metadata-commandbudget / eigen cleanup / wrapper | +600s / +720s / +750s |
| finalegrens, inclusief behouden bewijs/upload | +900s |

De restoreaction heeft3min step-timeout, lookup1min; elke volgende fase toetst tevens de oorspronkelijke absolute klok en weigert late resultaten. Er is geen klokreset na queue/lookup/restore. De oude gate.py met zijn startwindow+120 wordt bewust niet opnieuw gestart; het onveranderde macos.py krijgt **de oorspronkelijke** request/deadlines en de na hele-hashcontrole gemaakte gate. Trage/missende restore kan dus uitsluitend FAIL opleveren. Workflowtime-outs zijn aanvullende plafonds, geen bewijs dat remote teardown/upload op elke milliseconde klaar is; de +900s-finishcontrole blijft bepalend en late uitvoering is niet groen.

Nog vereist vóór welke Macallocation ook: rootreview van deze nieuwe fase/startwindowkeuze, de immutable action/sourcecontracten en daadwerkelijke cachebeschikbaarheid, plus vrij Macslot na C1. Nog geen restore uitgevoerd. Eerste echte MachO-/sign-inputs kunnen daarna worden verzameld; er is geen #381-Mac-converter/nativepass.

## Uitgevoerde lokale controles en resterende grenzen

Zestien portable tests op echte behouden PE-bytes en expliciete metadata-/filesystemmodellen: disabled-before-process/output, originele table/7data/ordinals, gewijzigde naam/machine/kind/ordinal/importpolicy, onveilig DEF, malformed archive/verkeerde symbol→memberindex, absolute faseklok/geen reset, cachehash/extra-entry/linkafwijzing, Windows-environmentcase/directorygrenzen en ongeregistreerde workflow zonder live job/save/fallbackkeys. De importrecord-/COFF-modellen zijn **geen echte gegenereerde .lib**; de kleine cachetestbytes zijn **geen DMG**. PowerShell Parser.ParseFile en Python AST lezen alleen syntax; geen tool/host wordt daarmee geaccepteerd. Er is lokaal geen YAML-parser geïnstalleerd; de workflow krijgt statische contractchecks, geen geclaimde volledige YAML-/Actions-schema-pass.

Ongewijzigd OPEN: werkelijk gegenereerde importarchive/consumerlink, eigen configuratiepreprocessing/Windowscomponentbuild, transitive toolchainbinding, restore-/Macmetadatawerkelijkheid, officiële component/runtime-/noticeintegratie, frozen nieuwe kandidaat en echte Windows/Linux/macOS/native/IPC/browseracceptatie. Geen nieuwe architectuurclaim. Beide requests blijven disabled/null tot root een afzonderlijke concrete allocation vrijgeeft.

Na review van4ec12a04 is uitsluitend de beperkte opt-in-hook voorbereid; zie [descriptor-hook-review.md](descriptor-hook-review.md). De oorspronkelijke echte library blijft FAIL, de standaardchecker heeft geen debugfallback en nog geen nieuwe tooluitvoering is vrijgegeven. Oude receipts beschrijven hun eigen bronpunt, niet de huidige hookdelta.
