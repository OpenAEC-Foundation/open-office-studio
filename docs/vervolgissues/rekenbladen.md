# XLSX-adapter en onafhankelijke formulecontrole

De herbruikbare adapter staat in `packages/rekenbladen`. De Office-kern en
IronCalc 0.9.1 (MIT of Apache-2.0) lezen dezelfde acht synthetische XLSX-bestanden.
De verwachte waarden komen uit een afzonderlijke evaluator. De vergelijking
draait in de bestaande Linux-matrix en kan lokaal worden herhaald.

```sh
node scripts/test-matrix-rekenbladen.mjs
node scripts/test-rekenblad-referentie.mjs
```

| Onderzoeksvraag van #3 | Uitkomst |
| --- | --- |
| Rekenen R1–R3 | Alle dertien formules kloppen bij openen en na de bewerking. Na opslaan door Office berekent IronCalc alle dertien opnieuw met hetzelfde resultaat. Over alle acht bestanden omvat die laatste controle 6.034 formulecellen. |
| Oude caches, foutwaarden en onbekende functies | De matrix controleert de geschreven XML vóór heropenen. Voor drie cellen met een onbekende functie of een afhankelijkheid ervan blijft de oude waarde staan. De editor waarschuwt hiervoor. [Opgeslagen waarden en uitzonderingen](../tests/2026-11-06-rekenbladmatrix.md) |
| Grafieken, verborgen bladen, afdrukinstellingen en onbekende pakketdelen | De Office-matrix vergelijkt de bestanden en hun inhoud vóór en na opslaan. Bij de alternatieve schrijver veranderen onder meer grafiek- en afdrukgegevens. [Pakketvergelijking en bevindingen](../tests/2026-11-06-rekenbladmatrix.md) |
| Nederlandse invoer en weergave | Getallen en datums zijn met de actieve werkmapregio in de werkelijke editor getest. [Regioproef](../tests/2026-11-06-getalnotatie.md) |
| Toegankelijkheid | De Linux-desktopproeven omvatten het raster, het naamvak, selectie en zoomen met Orca en AT-SPI. [Schermlezer](../tests/2026-11-06-rekenblad-schermlezer.md) · [Focus en snelle invoer](../tests/2026-11-06-statuswerkbalk-focus.md) |
| Grote werkmap | De matrix opent, bewerkt en heropent 120.001 cellen, waaronder 6.001 formules. In de Linux-productiebouw op 3 december verscheen A1 na 12,6 s. Via het naamvak toonde T6000 de formule `SUM(A6000:S6000)` en A1 daarna weer 7. Beide sprongen samen duurden 0,86 s. De prestatiedoelstelling voor drie miljoen cellen staat in #74. [Openprofiel](../tests/2026-11-10-rekenblad-openen.md) |

Praktijkbestanden worden apart gevolgd in #6. De vergelijkingen hierboven
gebruiken openbare, reproduceerbare synthetische gegevens.
