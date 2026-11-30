# #381 — beperkte descriptorhook ter review

Dit is de door integratie toegestane **QA-voorbereiding** na review van4ec12a04. Geen nieuwe LIB/DEF-uitvoering, componentcompile, consumerlink, CI, Mac-restore of runtimepin. Beide stockrequests blijven disabled; de Windows-request heeft `descriptorMetadata:null`. Oude bewijsbestanden en receipts blijven ongewijzigd.

## Opt-in en bron-/toolbinding

De standaard `validate_archive(data, table)` blijft .debug$S afwijzen. Alleen een expliciet exact `descriptor_metadata`-profiel activeert de hook. De toekomstige verse Windows-request moet de volledige `DISCLOSURE` uit `descriptor_debug_proposal.py` bevatten (ook exacte veldtypen, geen extra velden). Dat omvat:

- profiel `issue381-msvc1444-three-descriptor-debug-v1`;
- oorspronkelijke DLL1dde32bf…, LIBfde148a2… en gepaarde LINKa364af80…;
- oorspronkelijke witness-librarycb5e37d7… en debugprofiel65B/flags0x42100040/SHAaf556089….

De recipe controleert dit vóór enig toolproces of eigen output. De bestaande werkelijke DLL-/LIB-/LINK-bytechecks vóór en na LIB blijven behouden. `FILES` bevat nu elf uitvoerings-/contractbestanden, inclusief helper, disabled beleidsdocument en dit reviewdocument. Een latere nieuwe frozen request bindt alle elf exact aan lokale én Gitbytes. De volledige disclosure wordt in de eigen rawrequest en het rapport bewaard. Een metadata-dictionary is op zichzelf geen bewijs dat een tool is uitgevoerd; die claim vereist de bestaande werkelijke proces-/hashbewijzen.

## Beperkte toelating, volledige librarycontrole

Vóór toelating controleert de hook alle drie complete normale descriptorobjects via het reeds gereviewde envelope: exacte rol/secties, x64, debugbytes/hash/flags, geen debugrelocaties/lines, geen code/execute/writebit, geen symbool naar debug, geen relocatie vanuit andere secties naar debug en geen overlap met idata/headers/symbooltable. Alleen daarna mag de bestaande sectiecheck .debug$S passeren. Geen generieke debugfallback en geen omzeiling van onbekende objecten.

De overige archivechecks blijven gelden: alle190 imports moeten NameType1 met oorspronkelijke PE-namen/revenge.dll/x64/code-/datatype zijn; beide linkerindices, membermapping en exacte publieke symbolen blijven verplicht. De oorspronkelijke DLL-SHA en190-exporttabel worden aanvullend aan het opt-in-profiel gekoppeld. `require`, `exports`, `validate_table` en `validate_import_records` blijven AST-identiek aan4ec12a04. De DEF-renderer is ongewijzigd sinds die review.

## Gerichte offline regressies

```powershell
python -m unittest test_preparation test_descriptor_hook -v
```

Voer uit vanuit deze QA-directory met de bestaande Pythonruntime. De tests lezen uitsluitend de behouden gehashte originele bewijs-ZIPs. De echte cb5e-library passeert de metadata-envelope maar blijft FAIL op de oorspronkelijke letterlijke quote-namen; correcte namen met ordinalbinding blijven afzonderlijk FAIL. Het positieve 190-importmodel combineert de drie echte descriptorbytes met **synthetische** NameType1-imports en beide synthetische indices, uitsluitend in geheugen. Dit model is geen Microsoft-uitvoer, ABI- of linkbaarheidsbewijs en wordt niet naar een `.lib` geschreven.

Negatieven veranderen één debugbyte, gebruiken echte idata-relocatierecords onjuist als debugrelocaties, laten een echt publiek symbool debug adresseren, wijzigen het tool-/profielcontract of missen de requestdisclosure. Die moeten vóór libraryacceptatie respectievelijk vóór tool/output falen. Bestaande extra-sectie/overlap/flags-/symbol-/cache-/environmentnegatieven blijven behouden.

Vervolg uitsluitend na exacte pinreview en een nieuwe afzonderlijke allocation: nieuwe nonce/epochs/request op deze elf bronnen, dezelfde oorspronkelijke DLL/tools, één echte named-only LIB-proef, originele output ongewijzigd valideren/bewaren. Geen automatische retry. Consumerlink/build/ABI/official-runtime/platformacceptatie blijven daarna afzonderlijk OPEN. Mac-restore blijft on-gealloceerd en buiten deze hookdelta.
