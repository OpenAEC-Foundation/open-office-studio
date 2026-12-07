# Invoerbatching in de gewone Writer-desktop

`/usr/bin/python3 meten.py` voert het bewaarde Linux-harnas twee keer uit op een eigen Xvfb-scherm met een nieuw profiel en een kopie van het testdocument. Het gebruikt de lokale bouw- en proefbestanden van de native encodercachevergelijking. Het start uitsluitend de basisbinary en schrijft per uitvoering een nieuwe map onder `.local/integratiecontrole/writer-batchcadans`.

De extra waarnemer leest de tekstlengte en positie uit het geserialiseerde verzoek. Hij laat de oorspronkelijke fetchbelofte door en leest de antwoordbody niet. De antwoordtijd is het moment waarop de JavaScript-waarnemer de Response ontvangt. Het parsen en het registreren kosten zelf tijd. Deze proef dient voor aantallen, volgorde en wachttijden tijdens diagnose.

Om de controle zonder desktopbuild te herhalen, pak je `docs/tests/2026-12-07-writer-batchcadans.tar.gz` uit in een lege map. Voer vanuit deze scriptmap `/usr/bin/python3 controleren.py /pad/naar/uitgepakte/map` uit met Pillow beschikbaar. Het archief bevat de opnamen en het gebruikte harnas. De controle gebruikt ook de getrackte DOCX-fixture en de hash van de RGB-documentuitsnede uit de eerdere basisronde.
