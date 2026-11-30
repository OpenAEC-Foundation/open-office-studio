# #381 — echte importarchive gemaakt, oorspronkelijke COFF-policy FAIL

Eén nieuwe door9635 vrijgegeven lokale300s-uitvoering op fysieke Windows-hostMSI, source `28757638452aac00adea2ececea2fcd65f27832d`, nonce381-import-win-20261130-9f0aaf30b8bc4383. Start1796038743 (**12:39:03 CET op30november**), finish1796038745 (**12:39:05 CET**); tooldeadline1796038863, finale1796039043 (**12:44:03 CET**). Verse queued-runswaarneming leeg; geen CI/Mac-slot.

De SystemRoot-correctie kwam voorbij initialisatie. De echte gepinde LIB-wrapper retourneerde0 en maakte `revenge.lib`80646B/SHA `cb5e37d7e95b696a3fd65e2873071425d036b0c29a430fd47ceaefe9a1530f7c` en `revenge.exp`49336B/SHA `9692d395a4d828a6b9f403071e6e8dbf595dcc78e7e7ef0109124ab5820741cc`. Dit is uitsluitend afgeleide uitvoer; geen oorspronkelijke producerimportlibrary of nieuwe revenge.dll. Geen cl of consumerlink uitgevoerd.

**FAIL blijft FAIL:** de ongewijzigde validator stopte met `ValueError: Unexpected implementation section`; recipe-exit2. Geen classifier-/recipewijziging, herhaling of consumergebruik na de fout. De library is niet voor een runtime/producer geaccepteerd.

Begrensde read-only uitlezing van precies dezelfde oorspronkelijke librarybytes levert drie afzonderlijke observaties:

- Alle drie normale COFF-descriptorobjects bevatten naast .idata een `.debug$S` van65B/flags0x42100040/rawSHAaf556089b2cfc586e1d2befcee0f8d215feaf9b549b4680dc54ffb013f62df91. De codeflag staat niet aan. Dit is sectiemetadata, geen zelfstandig bewijs dat de inhoud onschadelijk/toelaatbaar is.
-190 shortimportheaders:183code/7data, maar **NameType0 (ordinal)** voor alle190, terwijl de voorgestelde policy named-importtype1 eist. Het veld dat de oorspronkelijke diagnostiek `hint` noemt is bij dit type een ordinal; range1–190. Dit wordt niet als named-importhint behandeld of door een gewijzigde policy toegelaten.
-**Alle190 importnamen bevatten letterlijk omringende quote-bytes**, bijvoorbeeld `"??0Iter@RVNGPropertyList@librevenge@@QEAA@AEBV12@@Z"`. Geen van die190 strings matcht de oorspronkelijke exportnaam exact. Daarom is blind alleen .debug$S toestaan nadrukkelijk geen oplossing. Er worden geen quotes gestript of ordinals/namen genormaliseerd om deze uitvoer groen te verklaren.

De oorspronkelijke gate bereikte door de eerste sectiefout de latere import-/symbooltests niet; bovenstaande punten zijn aparte statische waarnemingen en geen geclaimde volledige tweede validatorrun. De complete ongewijzigde LIB/EXP/DEF/logs/report/request zijn behouden.

`retained-local-coff-failure.zip`:25928B/SHA `36ec99162ccbf3cad06ff2115fc5609bf18f74b7189cfe49b0a0008f9790968e`,18members, volledig per member geverifieerd tegen de oorspronkelijke bestanden. Dit is een lokaal bewijscontainer, geen officieel runtime/CIartifact. `members.json` en ongewijzigde rawreports staan erbij. Raw blijft ook op `.local/issue381/{allocation-,derived-import-}381-import-win-20261130-9f0aaf30b8bc4383/` beschikbaar.

Originele revenge.dll/lib.exe/link.exe en request postrun bytegelijk. Eigen LIB-wrapper/controller zijn geëindigd; geen GUI/capture/server/watchers of gedeelde procesactie. Oude c32d045d-FAIL blijft ongewijzigd. Geen automatische volgende proef, policyverruiming, componentbuild, Macrestore, runtimepin/main/publicatie. Eerst rootreview van de daadwerkelijke debugmetadata en DEF-/naam-/ordinalrecipe; consumer-/ABI-/officiële runtime-/platformacceptatie blijft OPEN.
