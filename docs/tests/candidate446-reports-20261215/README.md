# PR446: onafhankelijke Windows/macOS-rapportkwalificatie

**OFFICIAL_CACHED_WINDOWS_MAC_REPORTS_QUALIFIED_WITH_EXPLICIT_SIGNATURE_AND_SCOPE_LIMITS**.

[Run49503134467, attempt1](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/49503134467): bron `b214cc9fb7554954a385b8e69cdcb694eea51b2a`, tree `fa11de220d3207aaaaea4d999ade62932101f1d6`, versie `2026.50.2`. Windowsjob152398390326 en Macjob152398391142 zijn SUCCESS. De bewaarde run-API is nog in_progress; hier wordt geen volledige run-/Linux-goedkeuring afgeleid.

De reviewer heeft uitsluitend de reeds door root opgehaalde cache gelezen, geen GET/API/logs/installerdownload uitgevoerd. Beide originele kleine ZIPs zijn opnieuw volledig gehasht, alle 27 CRC/memberhashes en uitgelezen kopieën gecontroleerd. Metadata bindt bron/run/attempt; beide artifactcreatietijden vallen binnen de succesvolle eigen uploadstap en job.

| Artifact | Bytes | SHA256 |
| --- | ---: | --- |
| Windows16860439798 | 541 | bd23a98814bf581fec88cc8e31e3112f2d780181f2fd5b4cf73a202a343848c2 |
| macOS16861504348 | 1194612 | 535b88225a0479d902b6bd809ee041b8547dca7a008a9574ca969127839d878b |

Windows bevat uitsluitend het structurele NSIS-/PE-/icoonrapport; `installatie_en_native_bediening` is expliciet `niet_gecontroleerd`. Gemelde installer:74.181.546 bytes, SHA `f6d046e386cfa8808aa7581cc529dc7efda4e8636e19a6f78e343fcb1fa12959`. De reviewer las geen installerbytes. Bronbinding berust hier op officiële run/job/artifactmetadata en de bytegelijke workflow die expliciet de PR-head checkout voorschrijft; geen afzonderlijk nieuw Windows-checkoutlog is aangeleverd/opgehaald, oud8f-checkoutbewijs is niet geleend.

macOS bevat een echte read-only bronwitness van `HEAD=b214...` en `tree=fa11...`; raw stdout/stderr/base64/bytes/SHA zijn zelfstandig gecontroleerd, evenals collector-/config-Githashes, raw plistidentiteit/versie en de vóór/na gelijke bundelinventaris. `GITHUB_SHA=751ba859...` blijft afzonderlijk als PR-mergecontext staan. Dit is geen foutieve vervanging voor de feitelijke checkout.

**macOS codesign verify blijft FAIL/exit1:** `code has no resources but signature indicates they must be present`. De output vermeldt ad-hoc/linker-signed, TeamIdentifier `not set`, geen Sealed Resources. CollectorSUCCESS betekent alleen complete bewijsverzameling; geen geldige releasehandtekening, notarization, stapler of Gatekeeper-acceptatie. De gemelde huidige MachO-SHA is `2cf954d4c1babaecafd5a08c72dd80cfb07c268b1e2353e69717519ca3823717`; geen nieuwe onafhankelijke binary/signature-executie door reviewer.

De twee LaunchServices-opengevallen slagen volgens het rapport. Alle vier oorspronkelijke finale Writer-PNGs zijn rechtstreeks bekeken: DOCX toont leesbaar `Winter morning / Silver lantern / Garden window`, ODT `Spring garden / Open window / Morning light`; de lintweergave is zichtbaar. Fontsubstitutie- en DOCX-conversiewaarschuwingen blijven genoteerd. Dit is beperkte leesbaarheid, geen edit/save-/opmaak-/CalDAV- of native layoutacceptatie. Alle vier eerste opnamen waren volgens de producer onleesbaar; latere leesbaarheid na8,77/11,41/9,81/11,42 seconden. Beëindiging omvat SIGTERM, dus geen volledige normale lifecycleacceptatie.

Reproduceer uitsluitend offline:

```powershell
python -B docs/tests/candidate446-reports-20261215/audit.py
```

`receipt.json`, `source-bindings.json`, ruwe rapporten/API's en originele ZIPs bewaren scope en bestandidentiteit. Auditlogica van review61a969 is alleen hergebruikt waar workflow/collectors/config bytegelijk zijn; nieuwe b214-resultaten zijn daadwerkelijk opnieuw geverifieerd. Geen nieuwe product-/testhost-/GUI-/server-/issue-/main-/tag-/publicatiehandeling, geen #403/NVDA-hervatting. Andere pc behoudt release-eigenaarschap.


## Linuxdelta na voltooiing van dezelfde run

De nieuwe bewaarde officiële snapshots melden nu run49503134467/a1 en alle drie jobs **SUCCESS**. De eerdere pending-snapshot en Windows/Mac-receipt blijven bytegelijk behouden; `linux-delta-receipt.json` vult uitsluitend Linux aan. De Mac codesignFAIL en Windows native-niet-gecontroleerd blijven gelden.

Linuxjob152398390721 levert reportartifact16863196461 (694 bytes, SHA `c6d806f52a784c3f433fd020a26f64fb9bdc48fc66c2b15fea490487c309fa50`) en nativeartifact16863791167 (1.243.001 bytes, SHA `5e40b991cd3babc4f24681e63a02be74fe5da69afb9dd7a6864a3e4c0294313c`). Beide ZIPs, alle35 CRC/memberhashes en bron/attempt/uploadvensters zijn zelfstandig gecontroleerd uit rootcache; geen nieuwe GET. Een eerdere lokale Windows-padlimiet bij root bleef een extractiebeperking: originele ZIP ongewijzigd, complete membercontrole direct op ZIP herhaald, geen producerfalen.

De producerreport-join is exact: DEB-SHA `38513a6e5957019681710584eb0751947c844e742cc99ad10aac0a6a7b342831` → packaged/installed ELF `e71b65292858606665bb1f78e37229811c0c238a117cee5cedbdffa5fefe72a2` → dezelfde editorbatch-ELF. De daadwerkelijke opgeslagen DOCX uit het artifact heeft SHA `0abe0cb3c135d74798d160b4ebac76b3e8fd402c1d05013499cb44c6264efdcd`; zelfstandige ZIP/XML-controle vindt precies één bodyalinea `NATIVE_LINUX_SAVED_MARKER Synthetic native Linux document.`. Beide originele Writerbeelden zijn bekeken: tekst/marker leesbaar, Find toont één resultaat na heropening. Fontsubstitutie blijft genoteerd.

De Writerbron dwingt nul overeenkomende app-PIDs tussen WebDriver-sessies en een ander PID na heropening af. Het rapport bevat geen PID/birth-/normale exit0-ledger; WebDriver DELETE en driver-SIGTERM gelden niet als normale UI-quit. Editorbatch is slechts de gerapporteerde rookproef met eigen executablehash, geen onafhankelijke OOXML-hercontrole van ontbrekende batchoutputbestanden of #443 layout-acceptatie. De MCP-stap is officieel SUCCESS; exacte bronasserties behandelen manifest, Writer insert/read/search/undo, maar ruwe antwoorden, per-PID-identiteit en save/heropenbewijs ontbreken hier. Geen native CalDAV-server/UI-acceptatie of AppImage-bediening afgeleid.

Offline Linuxdelta herhalen: `python -B docs/tests/candidate446-reports-20261215/audit-linux.py`. Geen product-, build-, host-, GUI-, main- of publicatieactie door reviewer.
