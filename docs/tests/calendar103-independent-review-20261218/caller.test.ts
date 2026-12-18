import { afterEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import ts from "typescript";
import * as dav from "../../../packages/email/src/agenda/caldav";
import {
  bewaarAfspraken,
  bewaarKalenders,
} from "../../../packages/email/src/agenda/opslag";
import {
  plusDagen,
  type Afspraak,
} from "../../../packages/email/src/agenda/model";

const sourcePath = "packages/email/src/agenda/Agenda.tsx";
const source = readFileSync(sourcePath, "utf8");
const ast = ts.createSourceFile(
  sourcePath,
  source,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
const component = ast.statements.find(
  (s): s is ts.FunctionDeclaration =>
    ts.isFunctionDeclaration(s) && s.name?.text === "Agenda",
)!;
const functions = [
  "zetKalenders",
  "zetStil",
  "zetRij",
  "haalKalender",
  "schrijfNaarServer",
  "leegWachtrij",
  "voerUit",
  "ontkoppel",
];
const variables = ["inRij", "accountVan", "kalenderNaam", "rijVan"];
const picked = component.body!.statements.filter(
  (s) =>
    (ts.isFunctionDeclaration(s) && functions.includes(s.name?.text ?? "")) ||
    (ts.isVariableStatement(s) &&
      s.declarationList.declarations.some((d) =>
        variables.includes(d.name.getText(ast)),
      )) ||
    (ts.isExpressionStatement(s) &&
      ts.isBinaryExpression(s.expression) &&
      s.expression.left.getText(ast) === "naarServer.current"),
);
expect(picked).toHaveLength(functions.length + variables.length + 1);
const actualCode = picked.map((s) => s.getText(ast)).join("\n");
const compiled = ts.transpileModule(actualCode, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.None,
  },
}).outputText;
const queueState = component
  .body!.statements.flatMap((s) =>
    ts.isVariableStatement(s) ? Array.from(s.declarationList.declarations) : [],
  )
  .find(
    (d) =>
      ts.isArrayBindingPattern(d.name) &&
      d.name.elements[0]?.getText(ast) === "wachtrijStatus",
  )!;
const queueInitializer = (
  queueState.initializer as ts.CallExpression
).arguments[0].getText(ast);
const proof = ".local/review-calendar103";
mkdirSync(proof, { recursive: true });
writeFileSync(
  `${proof}/source-fragments.json`,
  JSON.stringify(
    {
      sourcePath,
      sourceSha256: createHash("sha256")
        .update(readFileSync(sourcePath))
        .digest("hex"),
      queueInitializer,
      fragments: picked.map((s) => ({
        line: ast.getLineAndCharacterOfPosition(s.getStart(ast)).line + 1,
        text: s.getText(ast),
        sha256: createHash("sha256").update(s.getText(ast)).digest("hex"),
      })),
    },
    null,
    2,
  ),
);

const account = {
  id: "account",
  url: "https://dav.test/dav/",
  gebruiker: "review",
};
const calendar = {
  id: "work",
  naam: "Work",
  caldav: {
    account: account.id,
    href: "https://dav.test/cal/work/",
    onderdelen: ["VEVENT" as const],
  },
};
const item = (id: string, title: string, etag = '"v1"'): Afspraak => ({
  id,
  titel: title,
  kalender: calendar.id,
  heleDag: false,
  begin: "2026-12-18T10:00",
  eind: "2026-12-18T11:00",
  gewijzigd: "2026-12-18T08:00:00.000Z",
  bron: { href: `${calendar.caldav.href}${id}.ics`, etag },
});
const ics = (a: Afspraak) =>
  [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "BEGIN:VEVENT",
    `UID:${a.id}`,
    "DTSTAMP:20261218T080000Z",
    "DTSTART:20261218T090000Z",
    "DTEND:20261218T100000Z",
    `SUMMARY:${a.titel}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
const report = (items: Afspraak[]) =>
  `<d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">${items.map((a) => `<d:response><d:href>${a.bron!.href}</d:href><d:propstat><d:prop><d:getetag>${a.bron!.etag!.replaceAll('"', "&quot;")}</d:getetag><c:calendar-data><![CDATA[${ics(a)}]]></c:calendar-data></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`).join("")}</d:multistatus>`;
const traces: unknown[] = [];

function harness(
  initial: Afspraak[],
  transport: dav.Stuur,
  storage = new Map<string, string>(),
) {
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value);
    },
    removeItem: (key: string) => {
      storage.delete(key);
    },
  });
  const ref = <T>(current: T) => ({ current });
  const messages: string[] = [];
  const status = {
    queue: new Function(
      "kalenders",
      "leesWachtrij",
      `return (${queueInitializer})();`,
    )([calendar], dav.leesWachtrij) as Record<string, dav.Bewerking[]>,
    errors: {},
    busy: [] as string[],
  };
  const ctx = {
    ...dav,
    plusDagen,
    bewaarAfspraken,
    bewaarKalenders,
    stuurViaSchil: transport,
    rij: ref<Promise<unknown>>(Promise.resolve()),
    accounts: ref([account]),
    versies: ref(new Map<string, string>()),
    opgehaald: ref({}),
    wachtend: ref(0),
    getoond: ref({
      van: new Date("2026-12-01T00:00Z"),
      tot: new Date("2027-01-01T00:00Z"),
    }),
    zoneRef: ref("UTC"),
    lijst: ref(initial),
    kalendersRef: ref([calendar]),
    wachtrij: ref(new Map<string, dav.Bewerking[]>()),
    lopendeOphaling: ref(new Map<string, symbol>()),
    geweigerd: ref(new Set<string>()),
    ongedaan: ref<unknown[]>([]),
    haalRef: ref<(...args: unknown[]) => unknown>(() => undefined),
    naarServer: ref<(...args: unknown[]) => unknown>(() => undefined),
    recent: ref({ melding: (s: string) => messages.push(s) }),
    props: { melding: (s: string) => messages.push(s) },
    t: (key: string) => key,
    caldavFoutTekst: (_: unknown, e: unknown) => String(e),
    setAfspraken: (_: unknown) => undefined,
    setKalenders: (_: unknown) => undefined,
    setWachtrijStatus: (f: (s: typeof status.queue) => typeof status.queue) => {
      status.queue = f(status.queue);
    },
    setServerFout: (f: (s: typeof status.errors) => typeof status.errors) => {
      status.errors = f(status.errors);
    },
    setBezig: (f: (s: string[]) => string[]) => {
      status.busy = f(status.busy);
    },
    vraag: async () => "ja",
    wisCaldavWachtwoord: async () => undefined,
  };
  // Only React state/ref/storage/shell boundaries are injected. All selected
  // caller bodies and all CalDAV parsing/writing/queue functions are production.
  const api = new Function(
    ...Object.keys(ctx),
    `${compiled}\nreturn {inRij,haalKalender,schrijfNaarServer,leegWachtrij,voerUit,ontkoppel};`,
  )(...Object.values(ctx));
  ctx.haalRef.current = api.haalKalender;
  const idle = async () => {
    for (;;) {
      const current = ctx.rij.current;
      await current;
      if (current === ctx.rij.current) return;
    }
  };
  const submit = (next: Afspraak[], old = ctx.lijst.current) => {
    ctx.lijst.current = next; // React's already committed local edit boundary
    ctx.naarServer.current(old, next);
  };
  const snapshot = () => ({
    list: ctx.lijst.current.map((a) => [a.id, a.titel, a.bron?.etag]),
    queue: dav.leesWachtrij(calendar.id),
    messages,
    status: structuredClone(status),
  });
  return { ctx, api, submit, idle, snapshot, storage };
}
afterEach(() => {
  vi.unstubAllGlobals();
  writeFileSync(
    `${proof}/caller-traces.json`,
    JSON.stringify(traces, null, 2) + "\n",
  );
});

describe("independent review: actual Agenda caller bodies (#103)", () => {
  it("retains the local replay conflict and original ETag across reload/refresh, syncs another item, then deletes only the local copy", async () => {
    const calls: dav.CaldavVerzoek[] = [];
    let offline = true;
    const a = item("a", "Original"),
      b = item("b", "Other");
    const transport: dav.Stuur = async (q) => {
      calls.push(q);
      if (q.methode === "REPORT")
        return {
          status: 207,
          tekst: report([item("a", "Remote", '"v2"'), b]),
          url: q.url,
        };
      if (q.methode === "PUT" && q.url === a.bron!.href) {
        if (offline) throw "netwerk";
        return { status: 412, tekst: "", url: q.url };
      }
      if (q.methode === "PUT" && q.url === b.bron!.href)
        return { status: 204, tekst: "", url: q.url, etag: '"b2"' };
      throw new Error(`unexpected ${q.methode} ${q.url}`);
    };
    let h = harness([a, b], transport);
    h.submit([{ ...a, titel: "Local" }, b]);
    await h.idle();
    expect(dav.leesWachtrij(calendar.id)[0]).toMatchObject({
      etag: '"v1"',
      afspraken: [{ titel: "Local" }],
    });
    // Reconstruct refs from actual persisted JSON, as on remount/reload.
    h = harness(h.ctx.lijst.current, transport, h.storage);
    offline = false;
    await h.api.inRij(() => h.api.haalKalender(calendar.id, true));
    expect(dav.leesWachtrij(calendar.id)[0]).toMatchObject({
      conflict: true,
      etag: '"v1"',
      afspraken: [{ titel: "Local" }],
    });
    expect(h.ctx.lijst.current.find((x) => x.id === "a")!.titel).toBe("Local");
    const afterConflict = h.snapshot();
    h = harness(h.ctx.lijst.current, transport, h.storage);
    expect(h.snapshot().status.queue[calendar.id][0]).toMatchObject({
      conflict: true,
      etag: '"v1"',
    });
    await h.api.inRij(() => h.api.haalKalender(calendar.id, true));
    expect(calls.map((q) => q.methode)).toEqual([
      "PUT",
      "REPORT",
      "PUT",
      "REPORT",
    ]);
    expect(
      calls.filter((q) => q.methode === "PUT").map((q) => q.alsGelijk),
    ).toEqual(['"v1"', '"v1"']);
    h.submit(
      h.ctx.lijst.current.map((x) =>
        x.id === "a" ? { ...x, titel: "Local changed" } : x,
      ),
    );
    await h.idle();
    expect(dav.leesWachtrij(calendar.id)[0]).toMatchObject({
      conflict: true,
      etag: '"v1"',
      afspraken: [{ titel: "Local changed" }],
    });
    expect(calls.map((q) => q.methode)).toEqual([
      "PUT",
      "REPORT",
      "PUT",
      "REPORT",
    ]);
    h.submit(
      h.ctx.lijst.current.map((x) =>
        x.id === "b" ? { ...x, titel: "Other changed" } : x,
      ),
    );
    await h.idle();
    expect(dav.leesWachtrij(calendar.id)).toHaveLength(1);
    expect(h.ctx.lijst.current.find((x) => x.id === "b")!.bron?.etag).toBe(
      '"b2"',
    );
    h.submit(h.ctx.lijst.current.filter((x) => x.id !== "a"));
    await h.idle();
    expect(dav.leesWachtrij(calendar.id)).toEqual([]);
    expect(
      calls.some((q) => q.methode === "DELETE" || q.methode === "GET"),
    ).toBe(false);
    traces.push({
      case: "conflict-reload-other-delete",
      calls,
      afterConflict,
      final: h.snapshot(),
    });
  });

  it("persists the actually used newer ETag after an earlier successful write and renewed network failure", async () => {
    const calls: dav.CaldavVerzoek[] = [];
    const a = item("a", "Original");
    const h = harness([a], async (q) => {
      calls.push(q);
      if (calls.length === 1)
        return { status: 204, tekst: "", url: q.url, etag: '"v2"' };
      throw "netwerk";
    });
    h.submit([{ ...a, titel: "First" }]);
    await h.idle();
    expect(h.ctx.lijst.current[0].bron?.etag).toBe('"v2"');
    // A dialog held an older object, but the caller has the successful version.
    h.submit([{ ...a, titel: "Second" }]);
    await h.idle();
    expect(calls.map((q) => q.alsGelijk)).toEqual(['"v1"', '"v2"']);
    expect(dav.leesWachtrij(calendar.id)[0]).toMatchObject({
      etag: '"v2"',
      afspraken: [{ titel: "Second" }],
    });
    traces.push({ case: "newer-etag-network", calls, final: h.snapshot() });
  });

  it("serializes a pending replay, an actual queued edit callback and a second refresh", async () => {
    const calls: dav.CaldavVerzoek[] = [];
    const a = item("a", "Original");
    let release!: () => void, entered!: () => void;
    const pending = new Promise<void>((r) => {
      release = r;
    });
    const firstPut = new Promise<void>((r) => {
      entered = r;
    });
    let writes = 0;
    const h = harness([{ ...a, titel: "Local" }], async (q) => {
      calls.push(q);
      if (q.methode === "REPORT")
        return {
          status: 207,
          tekst: report([
            item("a", writes ? "Later" : "Remote", writes ? '"v3"' : '"v1"'),
          ]),
          url: q.url,
        };
      expect(q.methode).toBe("PUT");
      writes++;
      if (writes === 1) {
        entered();
        await pending;
      }
      return {
        status: 204,
        tekst: "",
        url: q.url,
        etag: writes === 1 ? '"v2"' : '"v3"',
      };
    });
    const operation = dav.syncBewerkingen([a], h.ctx.lijst.current, [
      calendar,
    ])[0];
    dav.bewaarWachtrij(calendar.id, [operation]);
    const first = h.api.inRij(() => h.api.haalKalender(calendar.id, true));
    await firstPut;
    h.submit([{ ...a, titel: "Later" }]);
    const refresh = h.api.inRij(() => h.api.haalKalender(calendar.id, true));
    await new Promise((r) => setTimeout(r, 0));
    expect(calls.map((q) => q.methode)).toEqual(["REPORT", "PUT"]);
    expect(dav.leesWachtrij(calendar.id)[0].afspraken[0].titel).toBe("Local");
    release();
    await Promise.all([first, refresh]);
    await h.idle();
    expect(calls.map((q) => [q.methode, q.alsGelijk])).toEqual([
      ["REPORT", undefined],
      ["PUT", '"v1"'],
      ["PUT", '"v2"'],
      ["REPORT", undefined],
    ]);
    expect(dav.leesWachtrij(calendar.id)).toEqual([]);
    expect(h.ctx.lijst.current[0]).toMatchObject({
      titel: "Later",
      bron: { etag: '"v3"' },
    });
    traces.push({
      case: "serialized-refresh-edit",
      calls,
      final: h.snapshot(),
    });
  });

  it("does not resurrect a replay conflict or send the next item after actual disconnect during the awaited PUT", async () => {
    const a = item("a", "Original"),
      b = item("b", "Other");
    const calls: dav.CaldavVerzoek[] = [];
    let release!: () => void, entered!: () => void;
    const pending = new Promise<void>((r) => {
      release = r;
    });
    const firstPut = new Promise<void>((r) => {
      entered = r;
    });
    const h = harness(
      [
        { ...a, titel: "Local" },
        { ...b, titel: "Other changed" },
      ],
      async (q) => {
        calls.push(q);
        if (q.methode === "REPORT")
          return { status: 207, tekst: report([a, b]), url: q.url };
        entered();
        await pending;
        return { status: 412, tekst: "", url: q.url };
      },
    );
    dav.bewaarWachtrij(
      calendar.id,
      dav.syncBewerkingen([a, b], h.ctx.lijst.current, [calendar]),
    );
    const refresh = h.api.inRij(() => h.api.haalKalender(calendar.id, true));
    await firstPut;
    await h.api.ontkoppel(calendar);
    release();
    await refresh;
    await h.idle();
    expect(calls.map((q) => q.methode)).toEqual(["REPORT", "PUT"]);
    expect(h.ctx.kalendersRef.current).toEqual([]);
    expect(h.ctx.lijst.current).toEqual([]);
    expect(dav.leesWachtrij(calendar.id)).toEqual([]);
    expect(h.ctx.wachtrij.current.get(calendar.id)).toEqual([]);
    traces.push({
      case: "disconnect-awaited-replay",
      calls,
      final: h.snapshot(),
    });
  });
});
