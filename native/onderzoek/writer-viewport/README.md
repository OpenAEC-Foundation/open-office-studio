# Vensterbinding van een oorspronkelijke fontaanvraag

Onderzoekshelper `viewport.mjs` levert een afzonderlijk opaque generatietoken
voor breedte, hoogte en devicePixelRatio. Een echte resize-melding roteert ook
bij gelijke eindmaten. Daarmee kan A-B-A tussen twee antwoordlezingen het oude
token niet herleven. Rechtstreekse lezing ontdekt ook een gewijzigde actuele
maat zonder melding. Een volledig onopgemerkte A-B-A is hiermee niet gedekt.
Onbekende/nul/niet-eindige maten geven geen token; herstel maakt een nieuw token.
Stop meldt eenmaal af. Veertien nieuwe gevallen; totaal 171 modeltests groen.

De native proef volgt naast het eerdere raw/framebasisonderzoek dezelfde echte
fontaanvraag via begin, originele pendingentry, post en oorspronkelijke ontvangst.
Alleen viewport is hier op een echte vensterlezer en resize-abonnement aangesloten;
omgeving/fonts/media/preview/reserveringen blijven controledubbels. De primaire
onderzoeksvolger en de oorspronkelijke SDK-dispatcher worden niet aangepast.
Alle layout-/frame-/payloadverifiers blijven weigeren, `certified:false`.

Twee eigen Linux x86_64/schema2/2026.45.52 zonder journaalfeature-processen
gebruiken de bestaande private binary met oorspronkelijke worker en U-kern.
Controle houdt dezelfde maat en accepteert uitsluitend de eigen fontfase.
De andere ronde verkleint het echte X11-venster van 1440×1000 naar 1280×920 en
zet het terug terwijl de oorspronkelijke uitgaande fontvraag vaststaat.
De oorspronkelijke vraag en het echte antwoord worden daarna ongewijzigd
verstuurd/afgeleverd. Ondanks gelijke eindmaten weigert de extra volger het oude
token met `binding-veranderd`. Dit is conservatieve onderzoeksintrekking,
geen productafwijzing, bewijs dat layout van venstermaten afhangt of paintpreventie.
Bron/vector/versie/selectie blijven bij de maatcontroles exact gelijk.

Bestaande producent-/raw-/framebasiswaarnemingen en behoudscontroles blijven
onderdeel van de proef. Eindbeelden worden vergeleken met U; geen volledige GUI-,
IME-, glyph-, viewport-/scroll-/zoom-/schaal-, layoutpayload-, framecommit-,
snelheids-, release- of platformacceptatie. De overige contextassen en de
koppeling van een actuele fontcyclus naar gecertificeerde layout/framecommit
blijven open. Ernstige invoer-/selectielag en de selectieteller blijven open.

De eerste twee starts zijn afgekeurd vóór de fontproef door een ontbrekend
scheidingsteken tussen twee geïnjecteerde IIFE’s. De eerste correctie raakte
door een verkeerd aangenomen newline niet de bedoelde tekst. Beide logs,
verslagen en exacte oude injectiebronnen zijn bewaard; geen productfout afgeleid.
Definitieve ronden heten `gereed-controle` en `gereed-aba`.

Zie het [verslag](../../../docs/tests/2026-12-03-writer-native-viewport.json)
en bijbehorend archief voor bronnen, controles, beelden, hashes en afbakening.

```sh
python3 native/onderzoek/writer-viewport/controleren.py .local/integratiecontrole/native-viewport
```

De checker verwacht de lokale gehashte binary/worker en eerdere bronreferenties;
het bewijsarchief is geen zelfstandige bouwomgeving.
