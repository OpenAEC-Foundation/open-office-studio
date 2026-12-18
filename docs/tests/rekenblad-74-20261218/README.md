# #74 — Formulecontrole op grote gegevensbladen

Bij het openen roept de app in `src/editors.tsx` de functie
`inventariseerRekenblad` aan. Op een blad zonder formule-elementen of
foutcellen hoeft de functie geen afzonderlijke cellen te onderzoeken.
De nieuwe voorcontrole zoekt naar zowel `<f` als `:f` op een woordgrens
en gebruikt exact dezelfde test voor foutattributen als de cellus.
Een onbedoelde treffer (bijvoorbeeld in commentaar) laat de cellus intact.
Uitpakken, groottecontroles, werkmapinstellingen en verwerking van andere
bladen blijven gelijk.

## Lokale meting

Windows, Node 24.24.0, Vitest 3.2.7 met één worker. De twee versies draaiden
in dezelfde test op dezelfde ZIP-bytes. A komt van
`75cf4eaf6612afc769c03cad7110a9a363c304ca` (bronblob `0c487726`),
B is de nieuwe functie (bronblob `3fae4441`). De tijd in milliseconden betreft
de hele functie inclusief uitpakken en decoderen. Genereren, comprimeren en
de resultaatcontrole vielen buiten de meting.

| 100.000 rijen × 30 kolommen | Eerste A/B apart | A, vijf metingen | B, vijf metingen | Mediaan A → B |
|---|---|---|---|---|
| Alleen getallen | 2119 / 906 | 2259, 1586, 1520, 1182, 1048 | 718, 990, 771, 738, 429 | 1520 → 738 ms |
| 50.000 formules | 2162 / 1325 | 1554, 1355, 1446, 1204, 1150 | 1670, 1259, 1357, 1299, 1340 | 1355 → 1340 ms |

Beide reeksen liepen in volgorde `ABABBAABBAAB`. De invoer was een minimaal
synthetisch ZIP-pakket voor deze lezer met werkmap, relaties en één werkblad
`Data`. Rijen 1 t/m 100000 bevatten kolommen A t/m AD met waarde 1.
De tweede reeks voegt in kolom A van elke even rij vóór de waarde de formule
`SUM(B<rijnummer>)` toe. De werkblad-XML telde respectievelijk 80.155.791
en 81.050.241 bytes. Compressie via `fflate.zipSync` op niveau 1.
De SHA-256 van `JSON.stringify` van de volledige inventaris bleef in alle
twaalf metingen per reeks gelijk.

- Getallen — `3fb80f57383b73ef20d87ff9baf61da081623696df3ce8defaa418a699119cf5`
- Formules — `7f2a1c1e637f76cf2d524a2cbc847e4b78e1f1ea357d6b37c85dd98aa7954597`

De spreiding op de gedeelde pc is groot. Alleen bij het waardenblad is hier
een duidelijke tijdwinst zichtbaar. Op bladen met een late eerste formule
of fout kost de extra zoekstap mogelijk tijd. Deze meting zegt niets over
de totale openingstijd, scrollen, piekgeheugen of herberekening in de engine.

## Regressies

Vitest gaf 22 geslaagde controles in `src/rekenbladcontrole.test.ts`
en 8 in `src/import/werkmapgrootte.test.ts`. Toegevoegd zijn lege cellen
en bladen met alleen gegevens naast een losse foutcel, een formule met
namespaceprefix zonder adres of cache en een formule met een foutwaarde.
Linux was lokaal niet beschikbaar (geen WSL). Native apps, macOS, browser
en CI zijn hier niet uitgevoerd. Dit is een deelverbetering voor #74.
