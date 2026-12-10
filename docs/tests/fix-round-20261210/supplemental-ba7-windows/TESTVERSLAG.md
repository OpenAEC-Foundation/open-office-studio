# Aanvullende Windows-praktijktest — 10 december 2026

Vaste applicatiebron ba7df995 / tree a7c901fc, versie 2026.50.1. Dit is de eerder gekwalificeerde ongetekende ontwikkelbuild, niet de komende kandidaat met fixes #433/#434.

## Uitgevoerd

Op eigen kopieën van de drie fictieve repositoryvoorbeelden is een gerichte wijziging uitgevoerd. De oorspronkelijke bestanden zijn op SHA256 ongewijzigd gecontroleerd.

- **Writer — geslaagd:** één tabelalinea aangevuld. Alle veertien alinea’s zijn verder exact behouden; tabel en zichtbare paginaopmaak blijven staan. Opgeslagen XML en zichtbaar heropenen in een nieuw proces kloppen.
- **Spreadsheet — geslaagd:** aantal D7 van 24 naar 25; G7 wordt 962,50 en G17 wordt 3.106,50. Alle overige gevulde constanten, negen formule-expressies en samenvoegbereiken blijven behouden. Opgeslagen XML en zichtbaar heropenen kloppen.
- **Presentation — geslaagd:** één sprekersnotitie aangevuld. Teksten van alle drie dia’s en aantallen vormen (9/16/16) blijven behouden. De notitie is na opslaan en zichtbaar heropenen correct.

Het eerste proces (4964) is normaal afgesloten en afwezig gecontroleerd; heropenen gebeurde in nieuw proces 5268. Ook dat proces is na de controles normaal afgesloten. Eigen opnamekernel is gereset. Het verdwijnen van de gele rand is niet met een nieuwe opname gecontroleerd.

## Nog ontbrekend

Het oorspronkelijke bestand voor de minutenlang vastgelopen Writer-paginateller is niet gevonden. De gebruiker weet de naam of map niet. De expliciete projectcorpusregisters ontbreken ook. Deze fictieve voorbeelden tellen daarom niet als echte werkbestandencorpus of als reproductie van de oorspronkelijke #366.

## Bediening en meldingen

Het rekenblad toont een algemene waarschuwing over beperkte document-/werkmapbeveiliging. Dit is als melding bewaard, zonder nieuwe productfout of oorzaakclaim. Writer meldt een Courier→Liberation Mono-lettertypevervanging met behoud van oorspronkelijke namen; op deze pagina is geen layoutfout waargenomen.

Er zijn in deze drie afgebakende bewerkingsrondes geen nieuwe blokkerende productfouten vastgesteld. Dit bewijst geen volledige compatibiliteit. De integratiechat ontvangt de bewijsmap; main en publicaties zijn niet gewijzigd.
