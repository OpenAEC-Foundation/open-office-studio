# CalDAV offline edits and HTTP 412

Refs #103. Windows, Node 24.24.0, pnpm 11.25.0, Vitest 3.2.7. Base 75cf4eaf6612afc769c03cad7110a9a363c304ca. Tested change 8745b3d17dd3bdd655683373375e4c41861072ee.

## Reproduction

A temporary Vitest probe ran the source bodies of Agenda.tsx from rijVan through voerUit, including haalKalender, schrijfNaarServer and leegWachtrij. It used the real CalDAV functions and the existing synthetic ICS and REPORT fixtures. In-memory refs, a Map for localStorage, a state callback for the visible list, a message collector and an injected Stuur transport replaced component rendering and the native shell. This was a source-level probe.

1. Edit event a@test locally with the original strong ETag "v1". The first PUT fails offline. Check that the edit is persisted, then clear the in-memory queue.
2. Return an updated REPORT with ETag "v2" and title Server. Reject the old conditional PUT with 412. A GET, if requested, returns the server item.
3. Refresh again. Check the visible title and persisted queue. The original trace rows are in trace.json. Each row records the cumulative method and If-Match pairs, transient messages, visible titles and persisted title, ETag and conflict flag.

On the base, both reads showed Server and an empty queue. The app issued a warning and discarded the offline edit. With the change, both reads showed Lokaal, the queue held the original version with conflict=true, and the second sync issued only REPORT. The calendar sidebar renders a persistent conflict notice in place of a pending count for that item. No automatic merge or server override is provided. A further local edit stays blocked. Deleting the local conflict version drops that copy without a server DELETE.

## Repeatable checks

- pnpm exec vitest run packages/email/src/agenda --maxWorkers=3 --minWorkers=1 passed 227 tests in 19 files, including 48 in caldav.test.ts. Four added tests exercise the production functions with injected responses, including reload, repeated sync, direct resend protection, independent successful replay, local edits, disconnect and renewed network failure.
- pnpm exec tsc --noEmit passed. pnpm run i18n:check passed for nine supported languages with 23 warnings about other locale directories. git diff --check passed.
- No live transport, account, renderer, browser or packaged application was used. Linux was unavailable locally (WSL not installed). No Linux, macOS or CI runs were started here. No claim about JMAP, conflict resolution UI, or completion of all #103 requirements.

## Concurrent refresh and edit

One additional Windows Vitest probe passed against 8745b3d1 using the same source-body approach. It included the actual inRij promise chain, naarServer.current, voerOpVolgordeUit, voerUit, haalKalender and leegWachtrij. The injected transport held the first conditional PUT open with a deferred promise. While it was pending, the probe submitted a new edit to the same UID through naarServer.current and scheduled a second refresh via inRij. After one event-loop turn only the initial REPORT and PUT had reached the transport and the original queue entry was still persisted.

After release the recorded order was REPORT v1, PUT Lokaal If-Match v1, PUT Later If-Match v2, REPORT v3. Peak simultaneous PUT count was one. The mock returned 412 for stale preconditions, which never occurred. The final visible title was Later with v3, the queue was empty and there were no warnings.

Manual refresh, opening, periodic refresh, period changes, initial connection and edit/undo all enter the same inRij chain per mounted Agenda. Error refreshes run within the scheduled operation, with queued errors refreshed after processing. This check covers one component instance only. It does not assert coordination between independent windows, remounts or direct concurrent calls to the helper outside the app.
