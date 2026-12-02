# Databaseformulieren: de formulierdefinitie

Een formulier in de databasemodule is een `Ontwerp` in de werkkopie
(`soort: "formulier"`), met een naam, een bron (tabel, opgeslagen query of
SQL) en een JSON-definitie. Deze notitie beschrijft die definitie.

| Onderdeel | Bestand |
| --- | --- |
| Vorm, lezen, controleren, navigatie (puur, getest) | `packages/database/src/ui/formulier-logica.ts` |
| Ontwerper | `packages/database/src/ui/FormulierOntwerper.tsx` |
| Weergave: één record tegelijk of gegevensblad | `packages/database/src/ui/Formulier.tsx` |
| Raster van een subformulier | `packages/database/src/ui/Subformulier.tsx` |

## Opslag

`werkkopie.bewaarOntwerp({ naam, soort: "formulier", bron, definitie })` legt
het formulier vast; `werkkopie.ontwerpen()` geeft het terug. De definitie is
vrije JSON voor de werkkopie. `leesFormulierDefinitie` zet wat is opgeslagen
om naar een geldige `FormulierDefinitie`: onbekende of kapotte delen vallen
weg, ontbrekende labels krijgen de veldnaam. `controleerDefinitie` geeft de
meldingen waarmee de ontwerper opslaan weigert.

## Vorm

```jsonc
{
  "versie": 1,
  "titel": "Klanten",
  "gegevensblad": false,          // openen als gegevensblad
  "velden": [
    { "veld": "Naam", "label": "Naam", "besturing": "txtNaam" },
    { "veld": "Status", "label": "Status", "besturing": "Status",
      "keuzelijst": { "opties": ["Nieuw", "Bezig", "Klaar"] } },
    { "veld": "PlaatsId", "label": "Plaats", "besturing": "PlaatsId",
      "keuzelijst": { "tabel": "Plaatsen", "waardeVeld": "Id", "weergaveVeld": "Naam" } }
  ],
  "knoppen": [{ "naam": "cmdOpslaan", "label": "Opslaan" }],
  "subformulieren": [
    { "tabel": "Orders", "label": "Orders",
      "koppeling": [{ "kind": "KlantId", "ouder": "Id" }],
      "velden": ["Datum", "Bedrag"] }
  ]
}
```

### Velden

Elk veld is gebonden aan een kolom van de bron (`veld`). `label` is de tekst
ervoor, `besturing` de naam waarmee een formuliermodule het veld aanspreekt;
die naam is uniek binnen het formulier en bevat geen `!`, `.`, `[` of `]`.
De volgorde in de lijst is de volgorde op het formulier. De veldsoort bepaalt
het besturingselement: een selectievakje voor ja/nee, een tekstvlak voor
memo, anders een tekstvak. Autonummers en binaire velden zijn alleen-lezen.

### Keuzelijst

Met `keuzelijst` wordt een veld een keuzelijst in plaats van een tekstvak.
Er zijn twee vormen:

- **Vaste lijst**: `{ "opties": [...] }`. De gekozen tekst wordt in het veld
  bewaard. Een lege lijst is ongeldig.
- **Uit een tabel**: `{ "tabel", "waardeVeld", "weergaveVeld" }`. Het
  formulier leest de opties met `keuzelijstQuery`
  (`SELECT DISTINCT waarde, weergave … ORDER BY weergave`), toont de weergave
  en bewaart de waarde. Zonder `weergaveVeld` is de waarde ook de weergave.
  Tabel en waardeveld zijn verplicht.

De lijst begint met een lege keuze. Staat de huidige waarde van het record
niet in de lijst, dan komt die er als extra keuze bij, zodat openen en
opslaan niets verandert.

### Knoppen

Een knop heeft een `naam` (letter, daarna letters, cijfers of `_`) en een
`label`. Klikken voert de procedure `<naam>_Click` uit de formuliermodule
uit, als die bestaat en de gebruiker het uitvoeren heeft toegestaan.

### Subformulier

Een subformulier toont onder de velden de rijen van een gerelateerde tabel
die bij het huidige record horen, als bewerkbaar raster.

- `tabel`: de gerelateerde tabel.
- `koppeling`: één of meer paren `kind = ouder`; `kind` is een veld van de
  gerelateerde tabel, `ouder` een veld van de bron van het formulier.
- `velden`: de getoonde velden van de gerelateerde tabel, in volgorde.
- `label`: het opschrift boven het raster.

Tabel, minstens één volledig koppelpaar en minstens één veld zijn verplicht.

**Voorstel uit de relaties.** De ontwerper leest `werkkopie.relaties()`. Elke
relatie waarvan `naarTabel` de bron van het formulier is, levert een voorstel:
`tabel` van de relatie wordt de tabel van het subformulier, de paren
`velden[i] = naarVelden[i]` worden de koppeling, en alle velden behalve de
koppelvelden en binaire velden worden getoond (`subformulierVoorstellen`).
Kiest de gebruiker zelf een tabel zonder relatie, dan begint de koppeling met
één leeg paar. De ontwerper bewerkt de paren die er zijn; een samengestelde
koppeling ontstaat alleen uit een relatie met meer velden.

**Rijen lezen.** `subformulierQuery` maakt
`SELECT velden FROM tabel WHERE kind1 = ? AND kind2 = ?`; de parameters zijn
de bewaarde waarden van de oudervelden van het huidige record
(`koppelWaarden`). Omdat het een SELECT op één tabel is, geeft de werkkopie
per rij de rowid mee (`QueryResultaat.bron`). Het raster leest opnieuw
zodra de koppelwaarden veranderen, dus ook als de gebruiker naar een ander
record gaat. Bij een nieuw, nog niet opgeslagen record zijn er geen
koppelwaarden: het raster toont dan alleen de aanwijzing om eerst op te slaan.

**Bewerken.** Het raster gebruikt dezelfde aanroepen als het tabelraster:

- een cel verlaten met een andere tekst: `leesInvoer` en dan
  `werkkopie.wijzig(tabel, rowid, { veld: waarde })`;
- de onderste regel met de plusknop of Enter:
  `werkkopie.voegToe(tabel, { …ingevuld, …koppelwaarden })`; de koppelvelden
  krijgen dus altijd de waarde van het huidige record;
- de prullenbak, na bevestiging: `werkkopie.verwijder(tabel, rowid)`.

Een geweigerde wijziging (bijvoorbeeld door een verplichte of unieke waarde)
verschijnt als melding boven het raster; daarna toont het raster weer wat er
werkelijk in de werkkopie staat.

## Grenzen van deze opzet

- Het raster van een subformulier leest hooguit 5000 rijen en heeft geen
  sorteren, zoeken, plakken of ongedaan maken; daarvoor is het gegevensblad
  van de tabel zelf.
- Een subformulier heeft geen eigen besturingsnaam en is vanuit een
  formuliermodule niet aan te spreken.
- Subformulieren worden niet getoond in de gegevensbladweergave van het
  formulier.
- Vrije plaatsing van besturingselementen is er niet: velden, knoppen en
  subformulieren staan onder elkaar in de volgorde van de definitie.
