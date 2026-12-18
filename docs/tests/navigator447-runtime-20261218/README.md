# #447 runtimehervatting18december

Kleine QA-opvolger vanaf `9b5f288e`: dezelfde gereviewde c65-bodyportal-/exacte tabnaamobserver en dezelfde zes daadwerkelijke TabBalk-SSR-tests blijven behouden. De volledige consumer verschilt alleen in de datum van de harde stop en de bijbehorende foutmelding; de volledige kwalificatieworker alleen in de stopdatum. Historische R2/R3-FAILs en eerdere proofbestanden zijn ongewijzigd. SSR wordt niet als browseracceptatie geteld.

APP blijft exact `747f0bc7244a5d56bdaceaa6374f2b4d4df74eea`, tree `c7bc319ecce3e49001aeb7e8eecec6d4cc6b39fb`. Alle19 canonieke productiebronpinnen zijn opnieuw tegen dit Gitobject gecontroleerd. De huidige main is geen vervangende acceptatiebron. De parent moet zijn buildreceipt/source/tree op deze APP binden. De consumer valideert die werkelijk geladen buildreceipt plus19 bronblobs en alle frontendoutputbytes; geen oude UI-uitkomst wordt geleend.

Interface ongewijzigd: `runNavigator447({browser,url,fixture,output,budget,allocation})`. Import zonder `allocation.runNavigator447 === true` blijft DISABLED. Root levert de bestaande browser, server, geverifieerde frontend, fixture/output en absolute parentklok. Beide routes `/` en `/office/` blijven verplicht voor de platformvergelijking. Parent moet447 en448 afzonderlijk uitvoeren zodat de ene driverfout de andere case niet overslaat. Geen host of CI gestart vanuit deze branch.

Harde bovengrens voor consumer én worker:18dec15:30CET/14:30UTC. Afbouw15:10, bewijs/cleanup15:20. De caller kiest een vroegere workUntil en voldoende cleanupreserve; geen nieuwe klok, geen timeoutverruiming binnen een case. Na afloop geen automatische hervatting.

Gerichte controles:14 datum/bron/echte-workernegatieven,22 request/XML/bronchecks,38 portal-/tabnaam-/adapterchecks en8 geladen-helper/deadlinecontroles PASS. De laatste zijn gecontroleerde Node/FS/Git-modellen met0 browsercontexts. De asyncmodelwachter werd binnen zijn oorspronkelijke cleanupklok afgesloten; dit bewijst geen hard-realtime OS-garantie. Alle oorspronkelijke Save/UndoRedo/documentnavigatie/freshcontext-OOXML-criteria blijven intact. Werkelijke volledige UI-edit/save/reopen en platformuitkomsten blijven OPEN tot root de verse proeven en bewijscontrole uitvoert.

`raw/` bevat originele gerichte outputs en de volledige eigen closuremodellen. `preparation.json` behoudt historische reviewcontext apart; de nieuwe datumdelta wacht op rootreview. Geen productwijziging/main/tag/publicatie/GUI/clipboard/capture of automatische dispatch.
