# Rapportkwalificatie CalDAV #444 / PR445

Officiële run [49496635775, attempt 1](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/49496635775) is **SUCCESS** op alle drie jobs. De werkelijke checkout is op ieder platform `8f6632e0768b778eeb40e59e88f724445b03e695`, tree `3b5ebca63406e4df431eaa6c90906a6b6636b92d`, versie `2026.50.2`. Dit is rapportkwalificatie op die bron, geen volledige native CalDAV-acceptatie of acceptatie van combinatie PR446/b214.

| Platform | Gekwalificeerd bewijs | Resterende grens |
| --- | --- | --- |
| Windows, job152376208095 | Officieel structureel NSIS-/PE-/icoonrapport | Installatie/native bediening expliciet niet gecontroleerd; reviewer las geen installerbytes |
| Linux, job152376208089 | DEB/AppImage-structuur; native DEB Writer toetsenbord/save/nieuw proces/Find; beperkte editorbatch | Virtuele X11, softwaregrafiek; geen native AppImage- of CalDAV-server/UI-test; geen onafhankelijke beeldreview of per-proces normale exit0-receipts |
| macOS, job152376207702 | Plist/MachO/inventarisbinding, LaunchServices/open/readiness-rapporten | **codesign verify FAIL, exit1**; ad-hoc/linker-signed, TeamIdentifier ontbreekt. Geen notarization/stapler-acceptatie, geen edit/save-CalDAV-test |

De macOS-collector is compleet, maar `codesign --verify --deep --strict --verbose=2` meldt: `code has no resources but signature indicates they must be present`. Dat resultaat blijft FAIL. De vier oorspronkelijke Writer-opnames waren eerst onleesbaar en werden volgens de producer-OCR na 7,06–8,68 seconden leesbaar; beëindiging omvat ook SIGTERM. Dit is geen volledige normale lifecycle- of eerste-paint-goedkeuring.

Vier kleine originele rapport-ZIPs zijn één keer succesvol naar bestand opgehaald; volledige officiële digest, grootte en alle 58 CRC/memberhashes zijn gecontroleerd. Totale ZIP-grootte: 2.496.113 bytes. IDs: Windows16860060820, Linux16858684101, macOS16858987989, native Linux16860695126. API-snapshots en begrensde oorspronkelijke checkout-logprefixen zijn behouden. Geen Officeinstaller, DMG, DEB of AppImage gedownload of uitgevoerd. Aantal transport-GETs/redirects en volledigheid van de joblogs worden niet geclaimd.

Een oorspronkelijke lokale extractiepoging raakte Windows' lange-padgrens bij een profielbestand; daarna zijn dezelfde ZIP en alle members opnieuw offline gelezen/gehasht, zonder nieuwe download. De originele ZIP bewaart die profielbestanden. Een eerste GH-CLI-logopvraag weigerde terminalescapes; de gecorrigeerde file-only-opvraag en beide transportreceipts blijven afzonderlijk behouden. Dit zijn lokale collectorgrenzen, geen producerfouten.

De Linux opgeslagen DOCX is zelfstandig uit de originele ZIP gelezen: de SHA klopt met het rapport en de XML bevat exact één `NATIVE_LINUX_SAVED_MARKER` naast de oorspronkelijke synthetische tekst. De eigen eerdere bronreview op commit `e568bae4` blijft geldig: 59 gerichte tests, 0 fouten/skips. Productbestanden zijn ongewijzigd.

`receipt.json` bindt alle claims, officiële bronnen, oorspronkelijke rapportbytes en beperkingen; `members.json` bevat alle ZIP-memberhashes. Offline hercontrole:

```powershell
python -B docs/tests/caldav444-run49496635775/audit.py
```

Geen nieuw build-/host-/GUI-/live-accountwerk, issuewijziging, mainmerge, tag of publicatie. Geen #403- of NVDA-werk hervat. Andere pc behoudt release-eigenaarschap.
