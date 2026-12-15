# #447: daadwerkelijke tabrender bij onopgeslagen wijziging

Op exact APP747f/treec7bc is aanvullend de bestaande Vitest-omgeving gebruikt: de echte `TabBalk`, `tabbladReducer` en Engelse i18n renderen via ReactDOMServer de schone, gewijzigde en herstelde toestand. De echte vastgezette DOCX-fixturebytes worden in de reducer ingevoerd. De ongewijzigde c65-observer leest naam/dirty/selectie rechtstreeks uit die geproduceerde HTML-nodes. Geen componentmock of handgeschreven vervanging van de tabnaam-/dirtymarkup.

**6 gerichte tests PASS, 0 FAIL.** Het echte gewijzigde HTML bevat afzonderlijk de exacte bestandsnaam en “, unsaved changes”. De observer houdt de bestandsnaam exact en de dirtyflag waar. Een werkelijk andere naam, een echte bestandsnaam mét dezelfde woorden en een ontbrekende naamspan blijven weigeren. Dit vult de eerdere pure38+22-controles aan; ze zijn niet simpelweg opnieuw uitgevoerd. De daadwerkelijke HTML, observaties en Vitest-uitvoer zijn onveranderd bewaard en geïndexeerd.

Begrenzing: dit is SSR, zonder gemounte React-effecten of echte browserlayout/focus. De niet-tabgerelateerde Writer/canvas/portalrecords en focus/geometrie worden uitdrukkelijk gemodelleerd om het naamcontract geïsoleerd te toetsen. Geen nieuw bewijs van gebruikersinvoer, Undo/Redo, opslaan of fresh-reopen. R3 blijft historisch FAIL met afzonderlijk geldige echte Q-/headingwaarnemingen. De c65-consumer, productf868 en alle runtimecriteria zijn ongewijzigd.

Geen nieuwe browser/host/build/download/GUI/clipboard/opname of mainwijziging. Defaultrequests blijven gesloten; geen automatische hervatting. Afbouw14:40, bewijs14:50, harde stop15:00CET op15december.
