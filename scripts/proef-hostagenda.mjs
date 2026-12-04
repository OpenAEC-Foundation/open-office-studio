// Exercise Calendar through the Office home screen and an explicitly supplied workplace session.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";

const server = await preview({ configFile: false, build: { outDir: process.argv[2] }, preview: { host: "127.0.0.1", port: 0 } });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ locale: "en-GB" });
  await page.addInitScript(() => {
    window.openaecHost = { agenda: {
      preferenceScope: "fixture-workspace",
      sources: async () => [
        { id: "events", naam: "Shared appointments", kleur: "#123456" },
        { id: "leave", naam: "Unavailable source", kleur: "#789abc" },
        { id: "mail:colleague", naam: "Colleague A", kleur: "#456789" },
      ],
      events: async (source, from) => {
        if (source.id === "leave") throw new Error("Permission denied");
        return [{ id: "day-" + source.id, kalender: "host:" + source.id, titel: "Fixture " + source.naam,
          begin: from + "T10:00", eind: from + "T11:00", heleDag: false, gewijzigd: "", alleenLezen: true }];
      },
    } };
  });
  const origin = "http://127.0.0.1:" + server.httpServer.address().port;
  async function calendar() {
    await page.goto(origin);
    await page.getByRole("button", { name: /^Email\b/ }).first().click();
    await page.getByRole("button", { name: /^Calendar\b/ }).first().click();
    await page.getByRole("checkbox", { name: "Shared appointments" }).waitFor();
  }
  await calendar();
  const today = page.getByRole("button", { name: "Today", exact: true }).first();
  await today.focus();
  await page.keyboard.press("Control+n");
  const dialog = page.getByRole("dialog", { name: "New event" });
  await dialog.waitFor();
  assert.ok(await dialog.getByRole("textbox", { name: "Title", exact: true }).evaluate(el => el === document.activeElement));
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.ok(await today.evaluate(el => el === document.activeElement));
  const group = page.getByRole("region", { name: "Y-app" });
  const colleagues = group.locator(".agenda-groepskop").filter({ hasText: "Colleagues" });
  const colleague = group.getByRole("checkbox", { name: "Colleague A" });
  assert.equal(await colleague.isChecked(), false);
  await group.getByText("Unavailable source", { exact: true }).locator("xpath=ancestor::li").getByRole("status").waitFor();
  await colleagues.getByRole("button").first().click();
  assert.ok(await colleague.isChecked());
  const source = group.getByRole("checkbox", { name: "Shared appointments" });
  assert.ok(await source.isChecked());
  await page.locator(".agenda-legenda").getByText("Colleague A").waitFor();
  await page.getByRole("searchbox").fill("Fixture Colleague A");
  await page.locator(".agenda-zoek").getByRole("button", { name: /Fixture Colleague A/ }).waitFor();
  await colleagues.getByRole("button").last().click();
  await page.locator(".agenda-zoek").getByRole("status").waitFor();
  assert.ok(await source.isChecked());
  await source.uncheck();
  await calendar();
  assert.equal(await source.isChecked(), false);
  await today.focus();
  await page.keyboard.press("Control+n");
  await dialog.getByRole("textbox", { name: "Title", exact: true }).fill("Invitation acceptance");
  await dialog.getByRole("textbox", { name: /^Attendees/ }).fill("one@example.test; two@example.test");
  await dialog.getByRole("button", { name: "Save and invite" }).click();
  const compose = page.getByRole("dialog", { name: /^Compose: Invitation: Invitation acceptance/ });
  assert.match(await compose.getByRole("textbox", { name: "Subject" }).inputValue(), /^Invitation: Invitation acceptance — .+/);
  for (const address of ["one@example.test", "two@example.test"]) {
    await compose.getByRole("button", { name: "Remove " + address, exact: true }).waitFor();
  }
  await compose.getByRole("button", { name: /^Remove .+\.ics$/ }).waitFor();
  // This browser session uses the in-memory demo mailbox and reserved recipients.
  await compose.getByRole("button", { name: "Send", exact: true }).click();
  await compose.waitFor({ state: "hidden" });
  await calendar();
  await page.getByRole("searchbox").fill("Invitation acceptance");
  await page.locator(".agenda-zoek").getByRole("button", { name: /Invitation acceptance/ }).waitFor();
  console.log("PASS Calendar: two recipients, invitation subject and ICS attachment, send through the demo mailbox, event after reload");
  console.log("PASS Calendar: independent source errors, colleague controls, legend, search and persisted visibility");
} finally {
  await browser.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
