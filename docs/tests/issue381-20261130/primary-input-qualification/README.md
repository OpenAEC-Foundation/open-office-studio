# #381 — primaire Windows-buildroute en Mac-cacheprovider

**Bron-/providerkwalificatie, geen bouw- of restorevrijgave.** Integratie9635 gaf alleen kleine primaire bronlezingen op LO-core `9dea406ab7695df6325b11b0e19fdca8db4b7276` vrij. Geen importlibrary gemaakt, compiler/linker/app gestart, MSI/DMG gedownload, cache hersteld of CI gestart. Deze nieuwe docsdelta valt buiten bevroren intake70ba499b.

`source-pins.json` bindt22 corefiles met oorspronkelijke Gitblob/SHA256/size en twee APIheaders uit de eerder gehashte bronarchives. Nieuw via primaire GitHub Git-API gelezen:211136B. Inclusief eerder behouden recipes/headers:221014B; plus28270B bestaande app-manifest/preparer/workflowbronnen: **249284B <256KiB**, exclusief de afzonderlijk toegestane verbatim MPL-notice16726B en metadata/sourcepins. Alle upstreambestanden staan ongewijzigd met hun oorspronkelijke notices; niets is uitgevoerd. De aanvankelijk gezochte naam WNT_X86_64.mk bestaat niet in die tree; de echte naam WNT_X86_64_MSC.mk is vervolgens uit de exacte directorymetadata gekwalificeerd.

## Windows: native Library_wps, niet de autoconf-route

De ontbrekende route is nu concreet uit primaire bron vastgesteld:

- `external/libwps/Module_libwps.mk` selecteert bij `COM=MSC` **Library_wps**; alleen de andere tak selecteert ExternalPackage/ExternalProject. De generieke autoconfrecipe mag daarom niet als Windows-recipe worden overgenomen.
- `external/libwps/Library_wps.mk` bevat de werkelijke exception-objectlijst, revenge-dependency, includepaden, PCH en `BUILD_WPS`, `DLL_EXPORT`, `NDEBUG`. `QuattroDosSpreadsheet.cpp` zit in die lijst; de bestaande pure b923-patch blijft de enige inhoudelijke #381-delta.
- `external/librevenge/Module_librevenge.mk` en `Library_revenge.mk` selecteren overeenkomstig de native revenge-library. De recipe bevat acht implementatie-units, waaronder MemoryStream en SVGDrawingGenerator, met DLL_EXPORT/LIBREVENGE_BUILD/LIBREVENGE_STREAM_BUILD/NDEBUG en boost_headers. De autoconfopties `--disable-streams/--disable-generators` vormen dus geen beschrijving van deze Windows-targetlijst.
- `RepositoryExternal.mk` verbindt de MSC-targets met de native `wps`/`revenge`-libraries. `com_MSC_class.mk` geeft het librarylinkpad met `-implib:$(ILIBTARGET)` en weigert een ontbrekende importlibrary. Dit verklaart de **bouwoutput**, niet dat een bepaald origineel revenge.lib al beschikbaar is.
- De behouden `WPSDocument.h` gebruikt bij DLL_EXPORT+BUILD_WPS dllexport; `librevenge-api.h` gebruikt bij DLL_EXPORT zonder LIBREVENGE_BUILD dllimport. Dat is de concrete import/exportpolicy waarop de bestaande drie WPSDocument- en190 revenge-exportnamen aansluiten. Sourcepolicy alleen bewijst geen complete ABI.
- `com_MSC_defs.mk`, WNT_X86_64_MSC.mk en windows.mk kwalificeren de compiler/platformregels, waaronder de MD/MDd-conditie, CXXFLAGS_CXX11 en exceptionflags. `config_host.mk.in` is slechts de template: de daadwerkelijk ingevulde oorspronkelijke officiële config_host.mk/compilerflags zijn **nog niet verkregen**. De lokale cl19.44.35229.0/SDK10.0.26100.0 uit99b296b2 zijn bekende beschikbare inputs, geen bewijs van het oorspronkelijke compilerproces.

De meegelezen gcc/g++-wrappers horen bij de autoconfklasse; zij worden hier niet alsnog als noodzakelijke Windows-wps-bouwstap geclaimd. De volgende productieproposal moet expliciet de MSC-targetrecipe gebruiken. Er is geen gbuild of wrapper uitgevoerd.

## Hoe de importlibrary verkrijgen — nog een reviewbeslissing

Voorkeur als die bestaat: de originele gepaarde importlibrary plus ingevulde buildconfig uit de bij dezelfde officiële revenge.dll behorende **buildwerkruimte/producer**, met bytes/hash/compiler/bronbinding. De primaire recipe noemt dit als linkoutput, maar een download- of artifactprovider is hier niet gevonden. De bestaande MSI-cache levert wél de nu onafhankelijk aan de MSI gebonden revenge.dll/SHA1dde32bf…, geen reeds gekwalificeerd revenge.lib.

Klein alternatief voor een volgende afzonderlijke review/allocation: een expliciet **AFGELEIDE importlibrary** uit de exact behouden oorspronkelijke PE-exportnamen en gepinde bestaande Microsoft-libtool. Dat zou geen vervanging/herbouw van de revenge-implementatie of productpatch zijn. Het is hier alleen een voorstel: geen .def/.lib gegenereerd, geen commando uitgevoerd, geen werkende link aangenomen. Voor vrijgave moeten de concrete Microsoft-toolrecipe, exacte naam/ordinal-/importsymbolpolicy en uitvoerhashes worden beoordeeld. Daarna zijn een echte consumerlink, originele-control versus patched-test, werkelijk geladen originele revenge.dll en de bekende ABI/typed-oracles nodig. Een synthetische .lib mag nooit als de originele produceroutput worden gelabeld.

Er is dus geen reden nu blind een volledige LO-build of nieuwe revenge.dll te starten. Eerst beslist root over originele producerinput versus deze kleinste afzonderlijk aantoonbare derivatie en over de eigen expliciete releaseflags/gegenereerde headers. De bestaande b923-patch en Linux40c-bewijzen blijven ongewijzigd; een Windows-compilatie is nog niet vrijgegeven.

## Mac: concrete provider, inhoud nog onbewezen

Een eigen eenmalige read-only Actions-cache-APIlezing bevestigt de door root gevonden metadata:

- ID **11046609433**, ref `refs/heads/main`,292438950B.
- Key `kantoorruntime-macOS-ARM64-b2de58664e856e4f8c1aaa5709e40d7fddeb3118f87e49a2563b1249193cd565`.
- Version `e9dd1cce1ff3bfd286d9135b5919c84cd3a2306968ba53d2f1859b6275803d36`; created2026-11-24T16:35:47.775083Z, last-access2026-11-30T05:00:45.158336Z.

De originele APIbytes staan in `mac-cache-provider-api.json`. `desktop-55f.yml` bindt het cachepad `.local/kantoorruntime-cache` en de os/arch/hashFiles-keyrecipe; `manifest-55f.json` heeft SHA c37bfd9a…. De single-file gecombineerde digest daarvan is exact b2de5866…, gelijk aan de providerkey. `preparer-55f.mjs` gebruikt de letterlijke asset-archiefnaam in dat cachepad en controleert de hele SHA bij een bestaand bestand. Dit is een bron-/keyrelatie op historische bron55f, geen nieuwe appkandidaat en **geen inhoudsaudit van de cache**.

Verwacht bestand na een later toegewezen restore:

`.local/kantoorruntime-cache/LibreOffice_26.8.2_MacOS_aarch64.dmg`

Vereiste hele DMG-SHA: `9f24fe83ab1ed5c95eb3df580119f32932f713e577feeac02bf619fb00749b55`. De292438950B is de cachegrootte; de oorspronkelijke DMG-grootte/inhoud is hier nog niet waargenomen. De oude P5-SuiteDMG is geen vervangende bron. De exacte LO-install-name-helper is nu wel behouden: `solenv/bin/macosx-change-install-names.pl`, blob3d393a01…/SHA2b62fbe6…; geen Perl uitgevoerd.

## Reviewbaar restorevoorstel, nog niet geïmplementeerd/toegewezen

`mac-restore-proposal.json` legt de provider, key, verwachte asset en harde grenzen vast. Root kan na de kritieke Macproeven één bestaande vrije of standaard arm64-Mac-host kiezen. Alleen restore van de exacte key met de oorspronkelijke cachepathrecipe, **restore-only**, geen save en geen restore-keys/prefixfallback. Een cachemiss is STOP; geen preparer/defaultdownload, SDK-installatie of tweede provider. De normale desktopworkflow heeft wel brede restore-keys en de preparer kan zonder offlineflag downloaden; die normale bouwroute wordt hier dus niet aangeroepen.

Vóór een allocation moet root de immutable restore-actionpin en daadwerkelijke restore-only/miss-contracten reviewen. De huidige metadata-gate gaat uit van een reeds aanwezige cache; hij implementeert nog geen restore en geen extra containment-preflight voor de gerestorde archiefpath. Een eventuele adapter moet eerst frozen request/source/host/queue controleren, restore en metadata onder **één vooraf vastgelegde absolute tijdgrens** houden en na restore de bestaande startwindowcontrole eerlijk handhaven of gericht opnieuw laten reviewen. Geen epochs na een langzame transfer stil opnieuw starten.

Na restore: matched-key en providerwaarneming vastleggen, volledige cache-entryinventaris en verwacht regulier niet-symlink-DMG onder de eigen cacheroot controleren, vervolgens de **hele9f24-DMGhash vóór xcrun/aankoppelen**. Een restore-action die geen cache-ID/version exposeert levert niet op zichzelf bewijs dat juist object11046609433 is gebruikt; die beperking blijft expliciet en de inhoudshash is leidend. Daarna pas het gereviewde metadata-harnas voor oorspronkelijke MachO/sign-inputs, eigen read-only mountownership en normale cleanup. Geen componentbuild, signing of appstart in deze G2-fase.

Er is geen host, cachetransfer of workflow gestart. Root behoudt de dispatcherrol en geeft de volgende concrete allocation pas na de benodigde harnas-/commandreview. Windows-importlib-/configvragen, Mac-cacheinhoud, officiële componentproducer/candidate en echte converter/native/IPC/browseracceptatie blijven OPEN.
