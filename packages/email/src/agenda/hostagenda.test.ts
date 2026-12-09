import { describe, expect, it, vi } from "vitest";
import { yappAgenda } from "./hostagenda";
import type { Afspraak } from "./model";

const signal = new AbortController().signal;
const event: Afspraak = { id: "fixture-uid", titel: "Review", begin: "2026-12-03", eind: "2026-12-05", heleDag: true, gewijzigd: "" };
const json = (message: unknown) => Response.json({ message });

describe("Y-app calendar sources and writes", () => {
  it("uses the current session to discover the five ERPNext sources and individually permitted colleagues", async () => {
    const transport = vi.fn(async () => json({ collegas: [{ email: "reader@example.invalid", naam: "Reader" }] }));
    const api = yappAgenda({ transport }, "Busy");
    const sources = await api.sources(signal);
    expect(sources.map(s => s.id)).toEqual(["events", "meetings", "tasks", "leave", "timesheets", "mail:reader@example.invalid"]);
    expect(transport).toHaveBeenCalledWith(expect.stringContaining("y_next.api.agenda.agenda_collegas"), { method: "GET", signal });
    expect(api.create?.targets).toEqual(["erpnext"]);
  });

  it("keeps local dates, filters meeting and event sources separately, and masks private events", async () => {
    const auth = { transport: vi.fn(async (path: string) => {
      if (path.includes("agenda_collegas")) return json({ collegas: [] });
      const args = new URL(path, "https://fixture.invalid").searchParams;
      expect(JSON.parse(args.get("filters")!)).toContainEqual(["event_category", "!=", "Meeting"]);
      return json([{ name: "evt-1", subject: "Sensitive", event_type: "Private", owner: "other@example.invalid",
        starts_on: "2026-12-03 00:00:00", ends_on: "2026-12-04 00:00:00", all_day: 1,
        repeat_this_event: 1, repeat_on: "Weekly", thursday: 1, repeat_till: "2026-12-31" }]);
    }) };
    const api = yappAgenda(auth, "Busy");
    const events = await api.events((await api.sources(signal))[0], "2026-12-01", "2026-12-31", signal);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ titel: "Busy", begin: "2026-12-03", eind: "2026-12-05",
      herhaling: { freq: "week", dagen: [4], tot: "2026-12-31" }, alleenLezen: true });
    expect(events[0].hostRecord).toBeUndefined();
  });

  it("displays only the selected colleague and handles a partial server read as a source error", async () => {
    const r = { gebruiker: "reader@example.invalid", id: "remote", titel: "Private", locatie: "Hidden", privacy: "private",
      start: "2026-12-03T08:30:00", duur: "PT45M", tijdzone: "UTC", herhaling: [{ frequency: "weekly", count: 2 }] };
    const transport = vi.fn().mockResolvedValueOnce(json({ afspraken: [r, { ...r, gebruiker: "another" }], mislukt: [] }))
      .mockResolvedValueOnce(json({ afspraken: [], mislukt: [{ gebruiker: r.gebruiker }] }));
    const api = yappAgenda({ transport }, "Busy");
    const bron = { id: "mail:" + r.gebruiker, naam: "Reader", kleur: "#123456" };
    const [item] = await api.events(bron, "2026-12-01", "2026-12-08", signal);
    expect(item).toMatchObject({ titel: "Busy", locatie: undefined, herhaling: { freq: "week", aantal: 2 } });
    expect(transport.mock.calls[0][0]).toContain("gebruikers=reader%40example.invalid");
    await expect(api.events(bron, "2026-12-01", "2026-12-08", signal)).rejects.toThrow();
  });

  it("houdt details van agenda-items zonder zichtbaarheid verborgen voor collega's", async () => {
    const rij = { gebruiker: "Reader@example.invalid", id: "remote", titel: "Private", locatie: "Hidden",
      start: "2026-12-03T08:30:00", duur: "PT45M", tijdzone: "UTC" };
    const transport = vi.fn(async () => json({ afspraken: [rij], mislukt: [] }));
    const bron = { id: "mail:reader@example.invalid", naam: "Reader", kleur: "#123456" };
    const [collega] = await yappAgenda({ transport }, "Busy").events(bron, "2026-12-01", "2026-12-08", signal);
    const [eigen] = await yappAgenda({ transport, ownEmail: rij.gebruiker }, "Busy").events(bron, "2026-12-01", "2026-12-08", signal);
    expect(collega).toMatchObject({ titel: "Busy", locatie: undefined });
    expect(eigen).toMatchObject({ titel: "Private", locatie: "Hidden" });
  });

  it("creates private ERPNext events and requires a receipt from the requested destination", async () => {
    const transport = vi.fn().mockResolvedValueOnce(json({ doctype: "Event", name: "EV-1" })).mockResolvedValueOnce(json({}));
    const api = yappAgenda({ transport, csrfToken: () => "fixture" }, "Busy");
    await expect(api.create!.save("erpnext", event, false)).resolves.toEqual({ partial: 0 });
    const [path, req] = transport.mock.calls[0];
    expect(path).toBe("/api/method/frappe.client.insert");
    expect(req.headers["X-Frappe-CSRF-Token"]).toBe("fixture");
    expect(JSON.parse(req.body).doc).toMatchObject({ subject: "Review", event_type: "Private", ends_on: "2026-12-04" });
    await expect(api.create!.save("erpnext", event, false)).rejects.toThrow("Unconfirmed");
  });

  it("creates a dated task through the current session and requires the Task receipt", async () => {
    const transport = vi.fn().mockResolvedValueOnce(json({ doctype: "Task", name: "TASK-1" })).mockResolvedValueOnce(json({}));
    const api = yappAgenda({ transport }, "Busy");
    await api.createTask!(event);
    expect(JSON.parse(transport.mock.calls[0][1].body).doc).toMatchObject({ doctype: "Task", subject: event.titel, exp_start_date: event.begin.slice(0, 10), status: "Open" });
    await expect(api.createTask!(event)).rejects.toThrow("Unconfirmed");
  });

  it("requests only the user's calendar unless participants are explicitly selected, and reports partial delivery", async () => {
    const transport = vi.fn(async (_path, init) => {
      const data = JSON.parse(init.body);
      expect(data.ics).toMatch(/ORGANIZER.*owner@example.invalid/i);
      return json({ actie: "opslaan", uid: event.id, geschreven: ["owner@example.invalid"], mislukt: [{ agenda: "reader@example.invalid" }] });
    });
    const api = yappAgenda({ transport, ownEmail: "owner@example.invalid" }, "Busy");
    const meeting = { ...event, deelnemers: ["reader@example.invalid"] };
    await api.create!.save("mail", meeting, false);
    await expect(api.create!.save("mail", meeting, true)).resolves.toEqual({ partial: 1 });
    expect(transport.mock.calls.map(([,init]) => JSON.parse(init.body).agendas)).toEqual([
      "owner@example.invalid", "owner@example.invalid,reader@example.invalid",
    ]);
  });
  it("counts omitted calendars and external recipients separately from confirmed writes", async () => {
    const transport = vi.fn(async () => json({ actie: "opslaan", uid: event.id, geschreven: ["OWNER@example.invalid"], mislukt: [], extern: ["elsewhere@example.org"] }));
    const api = yappAgenda({ transport, ownEmail: "owner@example.invalid" }, "Busy");
    const meeting = { ...event, deelnemers: ["missing@example.invalid", "MISSING@example.invalid", "elsewhere@example.org"] };
    await expect(api.create!.save("mail", meeting, true)).resolves.toEqual({ partial: 2 });
    transport.mockResolvedValueOnce(json({ actie: "opslaan", uid: event.id, geschreven: ["unrequested@example.invalid"], mislukt: [] }));
    await expect(api.create!.save("mail", meeting, true)).rejects.toThrow("Unconfirmed");
  });

});
