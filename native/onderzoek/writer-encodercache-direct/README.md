# Rechtstreekse encodercacheproeven

Zeven nieuwe Rust-proeven zijn rechtstreeks uitgevoerd tegen dezelfde
cache-implementatie als de vorige actuele kandidaat. Een nieuwe bronkopie bevat
uitsluitend één extra `cfg(test)`-module. De implementatieprefix en oude tests
zijn bytegelijk; alle overige kandidaatbestanden, de basis en beide locks zijn
exact aan de vorige kopieën. Productbron en historische referenties blijven
behouden.

Gecontroleerd in Linux x86_64/release met `--locked --offline`:

- Any/JSON-waarden, bijzondere getallen, Unicode, buffers en COW-mutatie zijn
  bytegelijk aan de normale encoder zonder cache; echte cachetreffers vereist.
- Nul, kleine en volle limieten en te grote waarden behouden bytes en de
  boekhoudgrens. Dit is geen harde proces-RSS-grens.
- Zeventien werkelijk botsende sleutels op dezelfde startplek in 32 plaatsen:
  na zestien plaatsen terugval met exacte bytes, nog lege plaatsen aanwezig,
  geen groei of nieuwe treffer; de eerste zestien treffers blijven werken.
- Een sterke Arc-eigenaar blijft tijdens de cachelevensduur bestaan en is na
  het vrijgeven van de cache niet meer via een zwakke verwijzing bereikbaar.
- Twintig mutatiecycli met verwijderingen, een externe update, twee gescheiden
  replica-eigenaren en een koude cache: snapshots gelijk aan de normale encoder,
  vector en epoch ongewijzigd door de encoder, echte snapshot-cachetreffers.
- Een echte pending update en pending delete-set afzonderlijk: volledige bytes
  en vector behouden, warme cachecijfers onveranderd bij terugval. Na causale
  import zijn beide pending-toestanden weg en bytes/vector exact aan de peer.

Alle zeven directe proeven plus twaalf bestaande encoderproeven zijn groen:
19 geslaagd, geen mislukt/genegeerd/gemeten, 972 overige kern-tests uitgefilterd.
De twaalf bestaande proeven omvatten de eerdere elf `deterministic::tests` en
één bestaande sorteringsproef die de bredere selectie ook meeneemt. Dit is
geen volledige kernsuite.

De eerste opzet is tijdens compilatie vóór testuitvoering bewust gestopt om de
waardenvergelijking rechtstreeks op de normale encoder te baseren. Die bron en
log zijn bewaard. Een volgende kopie compileerde goed, maar de uitvoerder
verwachtte ten onrechte achttien namen en stopte vóór testuitvoering. De
negatieve telling en bron zijn behouden; een nieuwe kopie controleert de exacte
negentien namen. De cache-implementatie is bij deze herstelstappen niet gewijzigd.

```sh
python3 native/onderzoek/writer-encodercache-direct/voorbereiden.py .local/integratiecontrole/encodercache-direct-nieuwe-proef
python3 native/onderzoek/writer-encodercache-direct/uitvoeren.py .local/integratiecontrole/encodercache-direct-nieuwe-proef
```

Voorbereiden vereist de bestaande gecontroleerde kopie
`.local/integratiecontrole/encodercache-actueel-werkruimte-v3` en de lokale
afhankelijkheden/fixtures van de vorige proef. Bestaande uitvoermappen worden
geweigerd. Elke uitvoering krijgt een eigen verslag en een bouwslot; minimaal
4 GiB vrij vóór iedere opdracht. In de vastgelegde ronde zijn bestaande targets
per variant via een lokale symlink hergebruikt, uitsluitend na elkaar.

De vorige 57-aanvragenketen en 30/31 adapter-librarytests zijn niet herhaald.
Beide eerdere protocolbinaries blijven bytegelijk. Alle 132 oude desktopbinaries,
standaarddist 529 byte/mode/mtime, SDK/productbron en vendorkern zijn behouden.
Geen cache, referentie of gebruikersdocument verwijderd. Twee Python-scripts
syntactisch gecontroleerd; geen frontendtests, TypeScript of desktopbuild.

Geen algemene geheugenlek-/duuracceptatie, volledige document-/update-/IME-
dekking, actuele Tauri-/visuele-/snelheidsacceptatie, Windows/macOS, andere
edities of journaalfeature. Geen productpromotie of issue/migratiegebied voltooid.
De volgende stap is een geïsoleerde native desktopvergelijking met dezelfde
cache-implementatie, met functionele/visuele controles en afzonderlijke meting
van invoer en selectie. Writer-lag/selectieteller blijven eerst, Database laatst.

Zie het [verslag](../../../docs/tests/2026-12-07-writer-encodercache-direct.json).
Het gehashte archief bevat bronbinding, oude en nieuwe proefbron, logs en
bewijsverzamelaar; geen volledige bouwomgeving, targets of binaries.
