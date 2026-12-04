// Linux acceptance with a disposable Evolution Data Server calendar on a private D-Bus.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "vite";

process.env.TZ = "UTC";
const profile = await mkdtemp(join(tmpdir(), "office-calendar-evolution-"));
const vite = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true }, appType: "custom" });
try {
  const { leesIcs, schrijfIcs } = await vite.ssrLoadModule("/packages/email/src/agenda/ics.ts");
  const { antwoordBijlage, afzegBijlage } = await vite.ssrLoadModule("/packages/email/src/agenda/uitnodiging.ts");
  const options = { zone: "UTC", nu: new Date("2026-12-04T00:00:00Z") };
  const event = {
    id: "acceptance@example.test", titel: "Project review", begin: "2026-12-10T10:00", eind: "2026-12-10T11:00",
    gewijzigd: options.nu.toISOString(), organisator: "organizer@example.test", deelnemers: ["person@example.test"], heleDag: false, versie: 1,
  };
  const moved = { ...event, begin: "2026-12-11T12:00", eind: "2026-12-11T13:00", versie: 2 };
  for (const [file, data] of Object.entries({
    request: schrijfIcs([event], { ...options, methode: "REQUEST" }),
    reschedule: schrijfIcs([moved], { ...options, methode: "REQUEST" }),
    reply: antwoordBijlage(moved, event.deelnemers[0], "ACCEPTED", options).bytes,
    cancel: afzegBijlage(moved, event.organisator, options).bytes,
  })) await writeFile(join(profile, file + ".ics"), data);
  await mkdir(join(profile, "run"), { mode: 0o700 });
  execFileSync("dbus-run-session", ["--", "/usr/bin/python3", "scripts/agenda-evolution.py", profile], {
    timeout: 60000, stdio: "inherit", env: {
      ...process.env, XDG_CONFIG_HOME: join(profile, "config"), XDG_DATA_HOME: join(profile, "data"),
      XDG_CACHE_HOME: join(profile, "cache"), XDG_STATE_HOME: join(profile, "state"), XDG_RUNTIME_DIR: join(profile, "run"),
    },
  });
  const [reopened] = leesIcs(await readFile(join(profile, "reopened.ics"), "utf8")).afspraken;
  for (const key of ["id", "titel", "versie", "begin", "eind", "organisator", "deelnemers"])
    assert.deepEqual(reopened[key], moved[key], key);
  console.log("PASS Evolution saved, rescheduled, reopened and deleted the event. Office reopened the independent export.");
} finally {
  await vite.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
