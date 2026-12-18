# CalDAV restart checks for #103

The follow-up starts from origin/main 75cf4eaf and includes 15fb5671 by fast-forward. There are no additional product changes. Run the tests with:

```sh
pnpm exec vitest run packages/email/src/agenda/caldav-herstart.test.tsx
```

The test uses fresh React server renders and invokes the calendar refresh button handler from each render. It uses the real Agenda synchronization, queue, appointment storage and iCalendar code. A temporary file per key implements the localStorage interface. Only the files and the synthetic server state carry over between renders. The Y-app host is absent and the shell transport is mocked. The tests do not run automatic mount effects, a browser or native desktop, or a live server.

1. The first conditional PUT for A sees server version v2 and returns 412. A network failure leaves B pending. A fresh Agenda displays the conflict for A and one pending item. Refresh sends only B, using its original v1. A remains local with the original ETag and conflict flag. The server A payload and v2 remain identical. B is written once and receives v3.
2. The mock server accepts a PUT and holds its response. A disk snapshot still has the original queue entry. The response is released to finish the first instance, whose queue empties. A fresh instance starts from the pre-response snapshot only. The conditional retry still uses v1 and receives 412. The server has exactly one successful write. The local change remains available as a conflict. The app does not infer that the first request succeeded.

This models restart from durable state at a controlled boundary. It does not kill a running app or test crash consistency of a real browser storage engine. No claim is made about simultaneous independent windows or server-side conflict resolution.

Windows, Node 24.24.0, Vitest 3.2.7. Both tests passed. Full pnpm exec tsc --noEmit passed. Linux, macOS, browser and native checks were not run for this test-only follow-up.
