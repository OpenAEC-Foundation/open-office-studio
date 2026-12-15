# #24 — NVDA op Windows: haalbaarheid, geen spraakacceptatie

15 december 2026. **NOT_READY: er is geen aangetroffen, gekwalificeerde NVDA-audiolane.** Er is wel een bestaande afgeschermde Windows-consument met pakket- en proceseigendomcontroles. Die bevat geen NVDA-start, synthcontrole, audioreceiver of opgenomen spraak. Er is niets uitgevoerd op een testhost of de gebruikers-pc. #24 blijft ongewijzigd open.

## Vastgelegde bronnen en beschikbare pakketten

| Onderdeel | Exact punt | Betekenis |
| --- | --- | --- |
| Onderzoeksbasis | `e482327ef97da7eded8a8ae98698a02f729b9abe`, tree `1b617b6628191e19e6628a1b46ac9f809aafb502` | Verse `origin/main`, op afstand gecontroleerd; 2026.50.2. Geen nieuw pakket daarvan verondersteld. |
| Beschikbaar vergelijkingspakket C2 | `55944b6442c90074f53e9c02659993582a575710`, tree `daa88666552ce6194da294643d77d0e9c0b1616a`, 2026.50.1 | Afzonderlijke ontwikkelbron; geen main-equivalentie of getekende-releaseclaim. |
| C2 Windows | run `48761149346`, attempt 1, job `149901111493`; artifact `16512045512` | Actuele officiële metadata: success, 74.181.136 bytes, ZIP-SHA256 `70be23073bbc425fcaca10ff4ff058c10a74560d38a43441570fcc85420c4a1a`. Niet verlopen bij intake. Archief hier niet gedownload. |
| NVDA-voorstel | release `2026.3.2`; tagobject `41a081d3b33c53ac4b3933d9a1ea36bd0ef799bb` → commit `4bdd1e4cacb85f9c9d04bcfd465341abaa53cd42` | Primaire release-/bronmetadata gecontroleerd, geen NVDA-pakket uitgevoerd of gedownload. |

De oude C2-consument op `34b5ed11cdbfb9b673f5949be8730193de13738c` bewaart als verwachte inner-pinnen: NSIS 74.174.849 bytes / `07829d75ea57100a50462211d2220f6fe62ea072e078b4786ae187996865f717`; PE 85.124.608 bytes / `317671ee383cf3cf42a2bd7e4ec39ad38241fce9df417db905771ab2b8927428`. Dit zijn hergebruikte verwachte bytepinnen, geen door deze audit opnieuw gelezen installerbytes. De oude bron verlangt `NotSigned` 2026.50.1; dat mag niet naar release/signatuuracceptatie worden opgewaardeerd.

## Bestaande route en concrete ontbrekende onderdelen

De repository meldt op het intakepunt **nul geregistreerde self-hosted runners**. Dit zegt niets over beschikbaarheid van GitHub-hosted runners. De aangetroffen bestaande kandidaat is `.github/workflows/writer-thema-windows.yml`, afzonderlijk purpose `writer435-c2-native`, met `windows-latest`, en `qa/writer435-native-windows/*`. Het is verlopen, uitgeschakeld QA-werk voor een andere afgebakende scope; niet hervatten of ombouwen zonder centrale toewijzing. De behouden source-only overdracht meldt geen geslaagde native uitvoering. De oude drie-platform/browser-C2-job bewijst evenmin een interactieve NVDA-audiosessie.

Herbruikbaar zijn uitsluitend het ontwerp voor eenmalige pakketintake, eigen installatie/profiel, PE/PID/geboortecontrole, bestaande WebView2-policyherstel en eigen commanddeadline. CDP-toetsinvoer is geen fysieke HID- of NVDA-gesturekwalificatie. Ontbrekend: werkelijk toegewezen Windows-host/image, interactieve sessie en desktop, bestaande actieve audio-renderendpoint, werkende receiver met vastgezette toolbytes, werkelijke NVDA/synthbytes, gesproken positieve controle, opnames en normale gezamenlijke cleanup. Geen van deze velden is uit `windows-latest`, een build of een toegankelijkheidsboom afgeleid.

## Welk bewijs telt

De huidige projectverslagen verklaren NVDA/VoiceOver uitdrukkelijk onuitgevoerd; oude Orca-resultaten worden niet geleend. [NVDA Speech Viewer](https://api.nvaccess.org/documentation/userGuide.html#SpeechViewer) toont tekst. De [vastgezette upstream SpeechSpy-synth](https://github.com/nvaccess/nvda/blob/4bdd1e4cacb85f9c9d04bcfd465341abaa53cd42/tests/system/libraries/SystemTestSpy/speechSpySynthDriver.py) verwerkt sequenties en notificaties; dit is geen audioreceiver. DOM/UIA-namen, spy-sequenties en logtekst bewijzen dus geen hoorbare NVDA-uitvoer.

De echte eSpeak-route geeft PCM aan NVDA's WASAPI-speler. De [vastgezette spelerbron](https://github.com/nvaccess/nvda/blob/4bdd1e4cacb85f9c9d04bcfd465341abaa53cd42/source/nvwave.py) kent ontbrekende endpoints en audio-feedfouten; een logregel over gewenste spraak kan daarnaast bestaan. [WASAPI-loopback](https://learn.microsoft.com/en-us/windows/win32/coreaudio/loopback-recording) leest het renderendpoint; standaard kan de mix meerdere sessies bevatten. Een exclusieve disposable host en exact endpoint zijn daarom voorwaarden voor toeschrijving. Microfoonopname of opnieuw synthetiseren van verzamelde tekst vervangt deze keten niet.

## Kleinst afgebakende opvolger, nog niet uitvoerbaar

1. Root kiest een verse, exclusieve Windows-allocatie en beoordeelt eerst een beperkte desktop/audio-capabilityproef. Leg OS/image/build, user/session/window-station/desktop, vrij apparaat en werkelijke endpoint-ID/format vast. Geen bruikbaar endpoint of actieve desktop betekent STOP; geen virtueel audiostuurprogramma of audio-/volumewijziging stil installeren.
2. Kwalificeer daarna de afzonderlijk toegestane NVDA-pakketbytes, eigen portable map/profiel en echte eSpeak-voice. Houd app en NVDA op dezelfde niet-verhoogde desktop/integriteit. Gebruik Talk, geen SpeechSpy/silence-synth; leg taal/voice/rate/volume vast zonder het systeemvolume te wijzigen. Portable NVDA heeft beperkingen voor verhoogde apps en secure screens. [Handleiding](https://api.nvaccess.org/documentation/userGuide.html#PortableAndTemporaryCopyRestrictions).
3. Vóór brede #24-bediening: eigen app/foreground/focus en receiver controleren. Een normale NVDA-titelopvraag en één lintfocuswisseling moeten tijdgebonden PCM/WAV met herkenbare woorden opleveren. Behoud originele audiohash/format/timestamps, acties en NVDA-/endpoint-/procesidentiteiten. Niet-lege audio alleen is onvoldoende: inhoud beluisteren, geen piep/startgeluid als gesproken controle accepteren. Deze beperkte controle sluit #24 niet.
4. Pas na deze gates passende echte #24-scenario's uitvoeren op één vast appcodepunt. Browser-NVDA is een afzonderlijke nog ontbrekende route. App normaal sluiten; uitsluitend aantoonbaar eigen NVDA stoppen en op normale exit wachten; capture finaliseren/disposen, eigen policy/profiel opruimen en resterende eigen processen rapporteren. Bestaande NVDA mag nooit worden herstart of via algemeen `--quit` worden geraakt: standaard NVDA-start kan een andere kopie vervangen.

NVDA 2026.3.2 is volgens de [primaire licentie](https://github.com/nvaccess/nvda/blob/4bdd1e4cacb85f9c9d04bcfd465341abaa53cd42/copying.txt) GPL-2.0-or-later met twee beschreven uitzonderingen en afzonderlijke componentlicenties. Bewaar licenties en bronverwijzing bij een toekomstige eigen tooltransfer. Hier zijn alleen metadata en bronhashes opgenomen; geen NVDA-binaire distributie, betaalde voice, pakketinstallatie of audio-opname.

`result.json` en `successor.disabled.json` houden alle uitvoeringsrechten gesloten. Werkelijke beschikbaarheid van desktop, NVDA en audio is **onbekend**, niet mislukt bevonden en niet geslaagd verklaard. Een app-rebuild is voor deze eerste capabilitykwalificatie niet onderbouwd nodig. Geen issue-, product-, workflow-, main-, tag- of publicatiewijziging.
