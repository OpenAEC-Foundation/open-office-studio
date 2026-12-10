# Onafhankelijke browserbewijsaudit — run 48506255013

Bewaard bewijs op exact ba7df995 / tree a7c901fc / versie2026.50.1: drie platforms, beide routes, elk tien tabcases (60 gerapporteerde passes). De zes combinatie-samenvattingen binden alle24 deelrapporten en de juiste buildreceipts. Alle553 bewaarde bestanden en drie originele ZIPs zijn lokaal op bytes, SHA en CRC gecontroleerd; geen nieuwe download of uitvoering.

#400 omvat volgens de exacte uitgevoerde bron en zes rapporten: weigering van28geneste inhoudsbesturingen, geen documenttab, gewone tekstbewerking, SaveAs/download, daadwerkelijke DOCX-markercontrole en herupload/tekstvergelijking. De specifieke gedownloade #400-DOCX is niet bewaard; een nieuwe onafhankelijke XML-hercontrole daarvan is niet mogelijk. Wel zijn zes bewaarde #356-DOCX-bestanden onafhankelijk gecontroleerd op XML, marker, leesvolgorde, tabel en afbeeldingshash.

Bronhashes onderscheiden expliciet Git-LF en Windows-CRLF. De oorspronkelijke assetbytes zijn niet aanwezig: dit is geen volledige nieuwe buildasset-herhash. Native bediening en pakketacceptatie zijn geen onderdeel van dit browserbewijs.

Linux-extra’s blijven beperkt tot de aanwezige rapportclaims. Frappe/room/calendar-rapporten ontbreken in deze artifacts; PDF-layout en media worden hier niet onafhankelijk visueel of functioneel goedgekeurd. De eerdere ODF- en #376-reviewresultaten blijven afzonderlijk.

Zie review.json, platform-audit.json, raw-manifest.json en source-hash-audit.json. Originele ZIPs blijven centraal onder .local/integration-20261210/browser-{windows,linux,macos}.
