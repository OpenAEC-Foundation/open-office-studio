# #381 — named-only DEF en afzonderlijk descriptor-metadatavoorstel

Historische voorbereiding op4ec12a04. De daarna door integratie toegestane opt-in-hookvoorbereiding staat apart in [descriptor-hook-review.md](descriptor-hook-review.md); onderstaande beschrijving en het receipt named-def-preparation-checks.json leggen de eerdere, nog niet gekoppelde toestand vast.

Status: uitsluitend nieuwe source/testvoorbereiding na rootreview van de echte FAIL34403681. Geen nieuwe DEF op schijf, geen LIB/consumer/compiler/host/CI/cachetransfer. Beide stockrequests blijven disabled/null. Oude FAILs, oorspronkelijke LIB/EXP/DEF/reportbytes en checks287 blijven ongewijzigd.

## Named-only recipe

Microsofts primaire [EXPORTS-grammar](https://learn.microsoft.com/en-us/cpp/build/reference/exports?view=msvc-170) behandelt entryname als verplichte naam en @ordinal als optioneel veld; DATA markeert data. De [DEF-beschrijving](https://learn.microsoft.com/en-us/cpp/build/exporting-from-a-dll-using-def-files?view=msvc-170) vraagt bij C++ om de echte compilerdecorated namen. Het nieuwe voorstel gebruikt daarom de exact gehashte oorspronkelijke PE-namen als **raw token**, zonder quotes, alias of extra ordinalveld:

```text
LIBRARY revenge.dll
EXPORTS
  <exact-original-decorated-code-name>
  <exact-original-decorated-data-name> DATA
```

Dit blok is een schema, geen gegenereerd DEF-bestand. Alle190 originele naam/ordinal/RVA/kind-records in revenge-export-contract.json blijven bytegelijk en worden niet gemuteerd of vervangen. Alleen de afgeleide rendering verandert. Ingebedde @-tekens in een decorated naam blijven exact behouden; een afzonderlijk @ordinal-token/NONAME wordt niet geschreven. Zeven DATA-markeringen blijven nodig. Onveilige whitespace/quotes/aliases in de oorspronkelijke token blijven vroeg FAIL; er wordt niets gestript of genormaliseerd.

De onveranderde uiteindelijke validator blijft exact190 imports op NameType1, oorspronkelijke naam, revenge.dll, x64 en code/data eisen. Bij named-importtype1 is het unionveld een lookuphint, niet de oorspronkelijke gepubliceerde ordinal. De nieuwe recipe is **niet empirisch getest met LIB**: de bronnen onderbouwen de keuze, pas een later afzonderlijk vrijgegeven echte output kan haar bevestigen. Geen acceptatie van de oude190quoted/ordinalimports; geen fallback naar ordinalbinding om een groene uitslag te krijgen.

## .debug$S: apart, disabled en niet in de actieve validator

`descriptor_debug_proposal.py` en `descriptor-debug.disabled.json` zijn alleen een offline voorstel. De actieve `validate_archive`, `validate_import_records`, PE-reader en symbol-/machine-/naam-/dataregels blijven AST-identiek aan287. De Windows-recipe importeert deze voorstelmodule niet. De echte cb5e-library uit34403681 blijft met de actieve checker FAIL. Er is geen algemene debug-/sectiewhitelist toegevoegd.

Het voorgestelde envelope is uitsluitend de drie normale x64-descriptorobjects met hun precieze rollen/secties:

| Gedefinieerd publiek descriptoranker | Exacte secties |
| --- | --- |
| __IMPORT_DESCRIPTOR_revenge | .debug$S, .idata$2, .idata$6 |
| __NULL_IMPORT_DESCRIPTOR | .debug$S, .idata$3 |
| DEL+revenge_NULL_THUNK_DATA | .debug$S, .idata$5, .idata$4 |

Per object exact één .debug$S van65B, flags0x42100040, SHAaf556089b2cfc586e1d2befcee0f8d215feaf9b549b4680dc54ffb013f62df91. Het profiel is gebonden aan de behouden LIB-uitvoer en gepinde Microsoft lib/link, niet aan willekeurige debugdata. Niet-code/read-only/discardable sectieflags alleen zijn onvoldoende; daarom vereist het voorstel bovendien:

- geen code-, execute- of writebit, geen debug-relocatie- of linetable/pointers;
- debugbytes buiten headers/symbooltable en zonder overlap met idata;
- geen publiek of statisch symbool dat de debugsectie adresseert, ook geen undefined debugnaam;
- geen relocatie vanuit enig descriptorsegment naar de debugsectie;
- alleen verklaarde descriptorpublics/referenties, exact de drie rollen en geen extra secties.

De checks zijn een statische begrenzing van een metadata-uitzondering, **geen library-/ABI-/consumerpass**. De werkelijke cb5e-uitvoer heeft nog steeds de foutieve quote-/ordinalimports. De tests tonen expliciet dat het aparte metadatavoorstel die library niet toelaat. Root moet de exception eerst afzonderlijk beoordelen en een eventuele koppeling aan de actieve checker als nieuwe exacte delta reviewen; deze voorbereiding koppelt niets en start geen nieuwe proef.

## Proof en voorwaarden voor een volgende stap

Alle nieuwe controles gebruiken de behouden originele DLL/provenance en de ongewijzigde echte afgekeurde LIB uit de per-member geverifieerde ZIP36ec9916…. Positieve metadata-envelopechecks heten nadrukkelijk PROPOSAL_ONLY; byte/flag/reloc/publicsymbool/overlap/count-negatieven blijven FAIL. DEF-tests renderen alleen geheugenstrings en laten de oorspronkelijke provenance ongewijzigd.

`named-def-preparation-checks.json` is een nieuw receipt; preparation-checks.json op287 en beide werkelijke FAILproofs worden niet herschreven. De nieuwe Windows-sourcehashmap moet ook dit document binden. De tijd-, host-, tool-/DLL-hash-, negatieve import- en scopegrenzen blijven gelden. Nog geen nieuwe allocation: eerst rootreview van deze renderer en afzonderlijke metadata-exception, daarna pas eventueel een nieuwe sourcefreeze/request/nonce/clock en expliciete uitvoeringsvrijgave. Mac blijft apart on-gealloceerd en C2 behoudt prioriteit.
