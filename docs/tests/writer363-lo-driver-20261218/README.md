# Writer363 Lao selector correction for PR458

Original Linux/Windows reports on bcfe528b fail at exact English Styles after en/nl passed. The retained original Linux failurePNG was independently viewed: actual UI is Lao. This was an outdated English-fallback QA assumption after real Lo bundles became available. Original FAILs remain.

Only QA consumer/tests change. Fixed exact en/nl/lo labels qualify tab,independentgroup,pane,modify-current-Normal,newstyle,styleset; unknownlocale refuses. Lao tab/group differ and are checked separately. No selectorfallback,productedit,criteria reduction,extra wait/retry,fixture/build/timeout/workflow change. Receipt/resource/cleanup checks remain.

69targeted tests PASS/0skip; actual bundles+publicstyleNaam and existing production SSR are checked. Node syntaxPASS. Browser retest is NOT_RUN by author; root owns it. Attach limit100 prevented chatattachment; source work used the named isolated absolute worktree.
