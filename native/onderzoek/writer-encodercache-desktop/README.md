# Desktopvergelijking encodercache: niet promoveren

De kandidaat doorstaat de gecontroleerde documentgevallen, maar vertraagt de
gemeten invoerfase in deze native ABBA-proef. De cache blijft experimenteel;
productbron en SDK zijn niet gewijzigd.

Twee nieuwe Linux x86_64/Tauri-binaries zijn na elkaar met `--release --locked
--offline --features tauri/custom-protocol` gebouwd en apart behouden. De
214 app-/locale-invoerbestanden zijn gelijk aan de actuele bron, behalve
private Cargo-padbindingen. De twee private apps verschillen alleen in die
padbindingen; hun afhankelijkheden kiezen de eerder getoetste basis of
kandidaat met vier Rust-cachewijzigingen. Locks en overige bronbestanden zijn
exact gecontroleerd. Dezelfde bestaande private frontend met 529 bestanden is
in beide ingebakken: actuele U-kern/worker, bestaande diagnose- en ownerhooks.
Dit is een vergelijking op identiek geïnstrumenteerde frontend.

De eerste metadata-opdracht voor alle platforms miste offline een Android-
pakket. De kopie/log zijn behouden. Een nieuwe kopie gebruikt expliciet
`--filter-platform x86_64-unknown-linux-gnu`; beide grafen slagen zonder lock-
of versieaanpassing. Geen Android- of andere platformacceptatie afleiden.
Alleen `src-tauri/gen` is als gegenereerde private uitvoer uitgesloten van de
bronmanifesten. De bouw bewaakt iedere seconde de vloer van 4 GiB en stopt
uitsluitend zijn eigen procesgroep bij overschrijding of na 1800 seconden.
De minimumruimte was 5.75/5.53 miljard bytes voor basis/kandidaat.

Vier verse native processen zijn in ABBA-volgorde uitgevoerd op eigen
XDG-profielen, DBus-sessies en Xvfb. Geen ScriptProfiler of debuggermeetpunten;
wel dezelfde bestaande doorsturende waarnemer en Rust-invoermeting. Iedere
ronde gebruikt dezelfde rijke bron, 1110 ASCII-tekens via X11/xdotool met
`--delay 2`, bronexacte Undo/Redo, acht selectieposities en documentexport.

| Ronde | Variant | Rust-aanvragen | Rust binnen, som ms | Invoer tot eindtekst/renderlijst + twee rAF, ms |
| --- | --- | ---: | ---: | ---: |
| 1 | Basis | 61 | 3343 | 8295 |
| 2 | Kandidaat | 93 | 3390 | 11493 |
| 3 | Kandidaat | 94 | 3433 | 11575 |
| 4 | Basis | 60 | 3302 | 8031 |

Gemiddeld: invoerfase 8163 → 11534 ms (+41.3%), Rust-binnentijd 3322.5 →
3411.5 ms (+2.7%), adapterduur-som +12.0%. Dezelfde invoer geeft gemiddeld
60.5 → 93.5 Rust-aanvragen (+54.5%). Alle uitkomsten Rust, één poging,
nul overgeslagen. Worker `applyUpdate` en `fontRequirements` nemen overeenkomstig
toe van 61/60 naar 93/94. Meer en vermoedelijk kleinere batches is een
afleiding; batchtekstlengtes zijn niet afzonderlijk opgenomen. Dit bewijst
niet dat fontvragen de enige oorzaak zijn.

De selectiewandmeting is gemiddeld 1197.5 → 939.5 ms, maar omvat X11-zending,
planning, flush, broncontrole en twee rAF. Dit bewijst geen lagere per-toets-
of paintlatency. De invoerfase omvat eveneens zending/planning en controle van
de React-renderlijst; geen exclusieve CPUtijd of precieze schermpainttijd.
Rust-binnentijd zit binnen transport. Het oude veld `story_ms=2` is een
harnasmarker en is niet als gemeten duur gebruikt. Eén ABBA met twee processen per variant
is geen algemeen snelheidscertificaat; beide kandidaatwaarden zijn hier wel
groter dan beide basiswaarden. Daarom geen productpromotie.

Alle vier: tekst en volledige storystructuur na Undo/Redo behouden, 128 tabellen
XML-exact, styles/settings bytegelijk, 27 grepen behouden. De documentcrop
`(300,184,1430,979)` is in alle eindbeelden RGB-exact aan de eerste basis.
Alle vier volledige eindbeelden zijn handmatig bekeken. De statusbalk telt
achtereenvolgens 2/1/2/1 tekens bij acht werkelijke bronposities; de bestaande
fout blijft in beide varianten aanwezig. Geen volledige GUIpariteit claimen.

```sh
python3 native/onderzoek/writer-encodercache-desktop/voorbereiden.py .local/integratiecontrole/encodercache-desktop-nieuwe-proef
python3 native/onderzoek/writer-encodercache-desktop/bouwen.py .local/integratiecontrole/encodercache-desktop-nieuwe-proef
# Gebruik daarna de nieuwe, geslaagde bouwmap:
python3 native/onderzoek/writer-encodercache-desktop/vergelijken.py PROEFMAP BOUWMAP
python3 native/onderzoek/writer-encodercache-desktop/ronden_controleren.py PROEFMAP VERGELIJKINGSMAP
```

De scripts verwachten de behouden lokale kernkopieën, frontend, native
bouwcache en GUI-proefgereedschappen. Bestaande mappen worden geweigerd;
iedere bouw/vergelijking krijgt een eigen map. Alle 132 oude desktopbinaries,
standaarddist 529 byte/mode/mtime, SDK/productbron en vendorkern blijven behouden;
twee nieuwe ELF-kopieën zijn apart gehasht. Geen gebruikersdocument, cache of
referentie verwijderd. Geen frontend-/volledige Rust-suite/TypeScript,
Windows/macOS/andere edities/journaalfeature/installers/release/CI herhaald.
Geen IME-, alle-contexten-, duur-/RSS-/volledige 65-pagina- of glyphacceptatie.
Geen issue of migratiegebied gesloten.

Volgende stap: bij dezelfde invoer de batchgroottes, native antwoordcadans en
bijbehorende update-/font-/renderwachtrij begrenzen; daarna een gecontroleerde
batchingwijziging toetsen. Selectieteller apart blijven volgen. Geen bron-,
selectie-, generatie- of frameguards versoepelen. Writer-lag blijft eerst,
Database laatst.

[Verslag, beelden en negatieve prestatie-uitkomst](../../../docs/tests/2026-12-07-writer-encodercache-desktop.json).
