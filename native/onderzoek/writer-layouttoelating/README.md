# Diagnose van Writer-layouttoelating

Geen productwijziging en geen wijziging aan guards. Deze private diagnose op
U/actieve269db-kern/oorspronkelijke worker voegt zeven meetpunten toe aan de
twaalf eerder getoetste publicatiepunten. De zes tekstvervangingen keren
byte-exact terug naar die vorige diagnose. Syntax en helpercontracten zijn groen.

Twee gewone invoerproeven laten76/74nieuwe passes toe, zonder uitstel.
Bij74/71aanmeldingen loopt al fontwerk zonder geregistreerde layoutvlucht;
maximaal9/12fontpasses tegelijk. De layoutvlucht wordt pas na fontvoorbereiding
gezet. De gemeten onHost-waarde is niet true; workerOwned/onHostPath/
remotePending/pending/deferred zijn in deze vensters false. Dit bewijst niet
dat een eenvoudige verandering van die vlaggen veilig is.

Een afzonderlijke proef splitst dezelfde fysieke1110ASCII-tekens na24tekens.
De rest wordt verzonden nadat een syncrequest is gezien dat nog geen antwoord
heeft. De volgende hostaanmelding valt echter pas100ms ná het opruimen van
die layoutvlucht. De bedoelde aanmelding tijdens een actieve vlucht is daarmee
niet gereproduceerd; de proef mag niet als bevestiging van die tak gelden.

Wel publiceert deze proef een tussenlayout. Voor de cached-framelezing verandert
de content-epoch11→12, waarna ook het nieuwe frameantwoord12→13ziet. De renderpass
blijft gelijk; de contentguard voorkomt publicatie. Het eindframe voldoet aan
de guards. Dit weerlegt de aanname dat alleen pass-toelating aanpassen vanzelf
tussenfeedback oplevert. Bron-/framebewaking behouden.

Drie eigen native processen controleren sourcexacte invoer/UndoRedo/selectie,
128tabellen, styles/settings en eindpixels. Geen performance-/IME-/paint-/FPS-,
volledige-interface-, andere platform- of gezamenlijke raceacceptatie.

De scripts zijn reviewbare kopieën; de meet- en bouwpaden verwijzen naar de
lokale proefmap. Bestaande volledige bronrecepten, SDK, gereedschap en ELF/WASM
zijn gehashte lokale afhankelijkheden, geen zelfstandige bouwomgeving in dit
archief. De eigen bouwcache is hergebruikt met eerdere ELF/dist behouden.

Volgende stap: ontwerp een bron-/sessie-/loadgebonden levensduur van fontquery
via layout tot framecommit. Toets annulering/herstart bij lokale en remote
mutatie, UndoRedo, laden/herstellen en preview vóór een kandidaat. Alleen
pending inschakelen of een versheidscontrole weghalen is niet onderbouwd.

[Bewijs, exacte vensters en grenzen](../../../docs/tests/2026-12-03-writer-layouttoelating.json).
