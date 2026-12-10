# Writer-plakintentie en ODF-bronbeveiliging — 10 december 2026

De kandidaat is vastgezet op **d4ae9aeb17d2790354eb8b9be82d47a86e98cd5c**, tree **90c6b16b8f63476bc761d431478e44e867229948**, vanaf main **ba7df995**. Versie 2026.50.1 is hier een ontwikkelbuild; dezelfde versie op een oudere publieke release bewijst geen gelijke bronbytes. Deze bewijsbranch voegt uitsluitend documentatie toe boven de vaste kandidaat. De runtimebranch blijft `codex/integration-fixes-20261210`.

## Twee afzonderlijke fixes

- [#433](https://github.com/OpenAEC-Foundation/open-office-studio/issues/433): Writer verbruikt de platte-plakintentie één keer, na rijke-only MIME-normalisatie. Gewone Ctrl/Command+V of Shift+Insert wist een ongebruikte intentie; ongeldige/verborgen/read-only invoer en cleanup bewaren geen oude intentie. Het oorspronkelijke native 314ms/DOCX-falen blijft in de vorige review bewaard.
- [#434](https://github.com/OpenAEC-Foundation/open-office-studio/issues/434): onvolledig onderzochte ODF-metadata kwalificeert geen terugschrijven naar het origineel. De leeslimiet blijft 4 MiB. Na geslaagde conversie wordt een zelfstandige OOXML-kopie geopend met uitleg; oorspronkelijke token en fingerprint vervallen. Bekend verlies, rustige metadata en bestaande template-routes blijven apart behandeld.

Productcommits van de auteurs: `068b8595` en `e3b6c753`; alle twaalf gewijzigde productbestanden zijn ongewijzigd in de kandidaat overgenomen. Twee verdere commits corrigeren uitsluitend oude tests die voor een bedoelde rustige ODF-bron geen vereiste metadata bevatten. De productbeveiliging en de oorspronkelijke bewerk-/opslag-/heropencriteria zijn daarbij niet teruggedraaid.

## Controle vóór CI

80 gerichte gecombineerde controles slagen; de 15 echte Rust-adaptergevallen zijn lokaal expliciet overgeslagen wegens ontbrekende binary. TypeScript slaagt. De brede lokale run met 4.682 PASS, één oude-fixturefailure en 25 skips blijft volledig behouden; de gecorrigeerde doeltests slagen. Dit is geen herschrijving naar een algemene groene broad-runclaim.

Onafhankelijke bronreview van #433 en #434 is uitgevoerd. De aparte CI-review sloot een echte tijdsbudgetbevinding: een begrensde handmatige job heeft nu 50 minuten werk plus tien minuten reserve binnen zijn cap van 60 minuten; de normale workflowdefaults blijven ongewijzigd. De oorspronkelijke reviewafwijzing is bewaard. Geen bron-/pure-test-PASS wordt als native bediening voorgesteld.

## Actuele uitvoeringen

| Controle | Run | Staat bij vastzetten |
|---|---|---|
| Desktop Windows/Linux/macOS, echte Linux-Rust-adapter en pakketten | [48520507938](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/48520507938) | Gestart op de vaste kandidaat; resultaat volgt uit de officiële bewijzen |
| Productiebrowser, drie hosts, `/` en `/office/` | [48520513608](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/48520513608) | Gestart; bestaande combinatie en nieuwe afgebakende UI-families |

Nieuwe browserfamilies: echte #433 Clipboard-API-controle op private CI-hosts; zes Tab/ShiftTab/Escape-dialogen; Spreadsheet waarden/formules/opmaak/transpose met onafhankelijke XML-oracle; Presentation-afbeeldingen/groeperen/uitlijnen en duidelijk apart tekst-/slideklembord. Hele-objectklembord, volledige #20/#24/#80-acceptatie en native Mac-bediening zijn niet uit deze voorbereiding afgeleid. Elke familie heeft eigen bron/outputbinding, eerste invoercontrole, klok, resultaat en cleanup.

De handmatige opdrachten zijn eenmalig, attempt 1, met bron- en deadlinecontrole vóór installatie. De eigen monitor bewaart officiële metadata en annuleert uitsluitend deze eigen runs als het werkbudget eindigt. Geen vervolgproef of retry wordt stil gestart.

## Grenzen en afsluiting

## Eerste resultaten en aparte QA-opvolger

De eerste desktoprun is afgerond: Windows en macOS SUCCESS, Linux FAILURE in
de editorbatch bij het wachten op A2 na formulebalkinvoer, vóór Spreadsheet Save.
De Linux Rust-ODF-groep heeft 15 tests doorlopen; deze uitvoerbestanden zijn niet
in het officiële artifact bewaard. Een geslaagde pakketjob bewijst geen volledige
native bediening. De afzonderlijke platformkwalificaties leggen die grenzen vast.

De eerste nieuwe browserproeven blijven FAIL: alle drie gewone rich-paste-controls
hebben correcte tekst maar verkeerde opmaak vóór de snelle #433-toetsreeks.
`initial-browser/independent-xml-audit.json` bevat de werkelijke verschillende
Windows- en Linux/macOS-runindices. De hele oorspronkelijke ZIPs zijn behouden.
De oorzaak is niet vastgesteld; een mogelijke verkeerde selectie-/plakrange is
alleen voor de macOS-opmaak bronmatig gereproduceerd. De aparte Playwright
CJS-importfout blokkeerde de dialoogtest vóór browserstart. Latere families zijn
in die run niet uitgevoerd.

Een onafhankelijk gereviewde QA-opvolger op `6094affc` controleert twee echte
prefix-Save/XML-checkpoints en kwalificeert de tooling-exports. De native appbron
blijft exact `d4ae9aeb`; de twee-checkoutcontrole bewijst 6.957 ongewijzigde inputs
en uitsluitend afgebakende QA-wijzigingen. Nieuwe browserrun
[48526083304](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/48526083304)
is een afzonderlijke eenmalige toewijzing, geen automatische rerun. Er is hiervoor
geen native apppakket opnieuw gebouwd. Resultaten volgen uit de nieuwe originele
bewijzen; deze voorbereiding verklaart geen nieuwe functionaliteit als PASS.

De lokale Windows-proef heeft de grote ODS- en ODP-bronnen als zelfstandige
OOXML-kopie opgeslagen, met A1=42 respectievelijk `Preserve masters` en gelijke
bronhashes/tijdstempels. Onafhankelijke XML-bronveiligheidsaudit: `c204787d`.
Normale afsluiting/PID-wissel zijn daarbij testerattestaties. De #433-nativeproef
bleef geblokkeerd op een gewone controle die alleen platte tekst opleverde;
native Clipboard-HTML is niet onafhankelijk gelezen. Fast keys en history zijn
dus NOTRUN, geen oorzaak of regressie uit deze waarneming afgeleid.

## Grenzen en afsluiting

Hard stop op 10 december: **15:45 CET / 14:45 UTC**; vanaf 15:25 geen werk dat niet past, afbouw uiterlijk 15:35. De lokale Windows-operator is exclusief toegewezen wanneer een gekwalificeerd nieuw pakket beschikbaar is. Root en andere auteurs bedienen de lokale pc niet gelijktijdig.

De aanvullende Windows-proef met de fictieve, gelicenseerde projectvoorbeelden staat onder `supplemental-ba7-windows`. Die is expliciet oude ba7-baseline, geen bewijs voor de nieuwe fixes. De oorspronkelijke #366-fixture en een geautoriseerde set van negen echte documenten zijn niet aangetoond; er is geen willekeurige privéfolderzoektocht of upload gedaan.

Geen mainmerge, rechtstreekse mainpush, tag, release of publicatie is toegestaan of uitgevoerd. De andere computer blijft releasebeheerder. Issues #20/#6/#77 en de oorspronkelijke #403-oorzaak blijven afzonderlijk; deze ronde sluit geen brede roadmap op basis van deelcontroles.
