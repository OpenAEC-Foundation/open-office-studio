# Bronopname bij een echte native fontquery

Geen productwijziging. De bestaande U-binary en oorspronkelijke worker worden
via de eigen Worker-inspector onderzocht. AutoContinue-meetpunten direct vóór
en na `mg` worden op de gehashte originele workerbron opgelost. Een aparte
ijkfunctie raakt exact drie keer; onverwachte workerpauzes keuren de proef af.

De echte uitgaande fontvraag wordt tijdelijk vastgehouden na het aanmaken van
de oorspronkelijke pendingentry, daarna ongewijzigd doorgestuurd. Bij een
cachemiss wordt de native `layoutFontRequirementsJson` tijdelijk door een
methode met dezelfde aanroep/resultaatroute gevolgd. Die registreert het
werkelijke argument ná de workertransformatie. De oorspronkelijke descriptor
wordt direct na de query hersteld. Geen cache legen of antwoord namaken.

De host en worker bewaren eigen kopieën van de volledige bronstaat en vector.
De volledige beginbytes worden één keer als base64 uitgevoerd; alle overige
volledige kopieën krijgen SHA-256 met WebCrypto. De onafhankelijke nacontrole
herhasht de uitgevoerde bytes en vergelijkt die byte-exact tussen host en
worker. Tijdens beide native queries blijven bronhash/vector/workerowner gelijk;
het echte native resultaat komt bij de oorspronkelijke pendingentry terug.

Twee processen toetsen ieder een natuurlijke query na fysieke x-invoer en een
expliciete aanvraag via de bestaande client na fysieke BackSpace. Bij die
verwijdering volgt niet noodzakelijk automatisch een nieuwe app-fontvraag;
geen dekking van iedere automatische delete-route uit deze proef afleiden.
De layoutInput en vector blijven gelijk, terwijl de volle bronstaat wijzigt.
Ook verschillen host- en workerversielabels bij bytegelijke bron. Alleen een
vector, gelijk input-JSON of gelijk versielabel is dus geen broncertificaat.

Alle vier waarnemingen zijn cachemisses met één echte native methodeaanroep.
Dit is een momentopname van die query, geen doorlopend bewijs voor de volgende
sync/layoutpass, native reset, omgeving, frame of pixels. Het bestaande
cyclusmodel krijgt hierdoor nog geen producentverifier; geen guard versoepeld.

Een eerdere proef wachtte onterecht op een automatische delete-fontvraag.
Daarna overschreed een export van herhaalde grote cijferarrays de bestaande
64-MiB-datagrens. Beide afkeuringen zijn behouden; de grens is niet verhoogd.
Het grote eigen afkeurverslag is verliesloos gecomprimeerd en teruggehasht.
De compacte ronden bewaren één volledig bronpaar per case plus hashes.

Beide definitieve processen behouden 1110 fysieke ASCII-tekens, Undo/Redo,
selectie van acht posities, 128 XML-exacte tabellen, styles/settings en 27 eigen
tabelgrepen. Beide documentuitsneden zijn RGB-exact aan de eerdere referentie.
Geen volledige GUI-/65pagina-/IME-, snelheids-, andere platform- of framedekking.

```sh
python3 native/onderzoek/writer-fontbron/controleren.py \
  .local/integratiecontrole/native-fontbron
```

[Verslag, originele meetpunten, bronnen, afkeuringen en uitvoer](../../../docs/tests/2026-12-03-writer-native-fontbron.json).
Bestaande ELF/WASM, SDK en systeemgereedschap blijven gehashte lokale
bouwafhankelijkheden; het bewijsarchief is geen zelfstandige bouwomgeving.
