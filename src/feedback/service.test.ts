import { afterEach, describe, expect, it, vi } from "vitest";
import { FEEDBACK_APP, FEEDBACK_ENDPOINT, feedbackMessage, platformLabel, sendFeedback, type FeedbackInput } from "./service";

const context = { product: "Open Writer Studio", version: "2026.48.2", platform: "Windows · desktop" };
const input = (): FeedbackInput => ({ category: "bug", title: "  A real example  ", description: "Steps and expected outcome", name: "", email: "" });
const privateReceipt = { success: true, visibility: "private", githubIssueUrl: null, imageKeys: null };
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
const respond = (status: number, data: unknown) => vi.fn().mockResolvedValue(new Response(JSON.stringify(data), { status }));

describe("private Feedback Studio contract (#397), intercepted requests only", () => {
  it("sends only to the private inbox with correct app/product/version/platform and explicit contact", async () => {
    const fetch = respond(200, privateReceipt); vi.stubGlobal("fetch", fetch);
    const draft = { ...input(), name: " Jane ", email: " jane@example.test " };
    await expect(sendFeedback(draft, context)).resolves.toBe("received");
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, request] = fetch.mock.calls[0];
    expect(url).toBe("https://open-feedback-studio.pages.dev/api/private-feedback");
    expect(request).toMatchObject({ method: "POST", credentials: "omit", referrerPolicy: "no-referrer", headers: { "Content-Type": "application/json" } });
    expect(JSON.parse(request.body)).toEqual({ app: FEEDBACK_APP, category: "bug", message: "A real example\n\nSteps and expected outcome\n\nProduct: Open Writer Studio\nPlatform: Windows · desktop", appVersion: "2026.48.2", website: "", fullname: "Jane", email: "jane@example.test" });
  });
  it("never serializes attachments, document data, admin keys or unrequested input properties", async () => {
    const fetch = respond(200, privateReceipt); vi.stubGlobal("fetch", fetch);
    const legacy = { ...input(), images: [new File(["not sent"], "private.png", { type: "image/png" })], filename: "private.docx", document: "SECRET", admin_key: "SECRET" };
    await sendFeedback(legacy, context);
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(Object.keys(body).sort()).toEqual(["app", "appVersion", "category", "message", "website"]);
    expect(JSON.stringify(body)).not.toMatch(/SECRET|private\.png|private\.docx|image|admin|fullname|email/);
  });
  it("enforces input and contact limits before fetch", async () => {
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    for (const draft of [{ ...input(), title: " " }, { ...input(), title: "x", description: "" }, { ...input(), description: "x".repeat(5000) }, { ...input(), email: "wrong" }, { ...input(), name: "x".repeat(201) }]) {
      await expect(sendFeedback(draft, context)).rejects.toMatchObject({ kind: "validation" });
    }
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([200, 201])("accepts HTTP %i only with the private receipt", async status => {
    const fetch = respond(status, privateReceipt); vi.stubGlobal("fetch", fetch);
    await expect(sendFeedback(input(), context)).resolves.toBe("received");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("treats 409 as duplicate without claiming a new private record", async () => {
    const fetch = respond(409, { error: "Duplicate submission" }); vi.stubGlobal("fetch", fetch);
    await expect(sendFeedback(input(), context)).resolves.toBe("duplicate");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it.each([
    {}, { success: true }, { success: true, visibility: "public" },
    { ...privateReceipt, githubIssueUrl: "https://github.com/OpenAEC-Foundation/open-office-studio/issues/123" },
    { ...privateReceipt, imageKeys: ["public-image-key"] },
  ])("rejects non-private or publishing receipts without a second request: %j", async data => {
    const fetch = respond(200, data); vi.stubGlobal("fetch", fetch);
    await expect(sendFeedback(input(), context)).rejects.toMatchObject({ kind: "uncertain" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it.each([[400, "validation"], [403, "validation"], [404, "validation"], [413, "validation"], [429, "rateLimited"], [500, "uncertain"], [503, "uncertain"]])("classifies HTTP %i without public fallback/retry", async (status, kind) => {
    const fetch = respond(status as number, { error: "Server detail must not be blindly displayed" }); vi.stubGlobal("fetch", fetch);
    await expect(sendFeedback(input(), context)).rejects.toMatchObject({ kind });
    expect(fetch).toHaveBeenCalledTimes(1); expect(fetch.mock.calls[0][0]).toBe(FEEDBACK_ENDPOINT);
  });
  it("retains uncertain network/invalid JSON outcomes without assuming non-delivery", async () => {
    for (const fetch of [vi.fn().mockRejectedValue(new TypeError("Network error")), vi.fn().mockResolvedValue(new Response("not JSON"))]) {
      vi.stubGlobal("fetch", fetch);
      await expect(sendFeedback(input(), context)).rejects.toMatchObject({ kind: "uncertain" });
      expect(fetch).toHaveBeenCalledTimes(1);
    }
  });
  it("proves offline is unsent and never calls either backend", async () => {
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    await expect(sendFeedback(input(), context, { online: false })).rejects.toMatchObject({ kind: "failed" });
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each(["fetch", "body"])("times out the complete %s phase at 20 seconds, no retry", async phase => {
    vi.useFakeTimers(); let signal: AbortSignal;
    const pending = () => new Promise((_, reject) => signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true }));
    const fetch = vi.fn((_url, request) => { signal = request.signal; return phase === "fetch" ? pending() : Promise.resolve({ status: 200, ok: true, json: pending }); });
    vi.stubGlobal("fetch", fetch);
    const caught = expect(sendFeedback(input(), context)).rejects.toMatchObject({ kind: "uncertain" });
    await vi.advanceTimersByTimeAsync(19_999); expect(signal!.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1); await caught;
    expect(signal!.aborted).toBe(true); expect(fetch).toHaveBeenCalledTimes(1); expect(vi.getTimerCount()).toBe(0);
  });
  it("explicit cancellation aborts once and records uncertain delivery", async () => {
    const fetch = vi.fn((_url, request) => new Promise((_, reject) => request.signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")))));
    vi.stubGlobal("fetch", fetch); const controller = new AbortController();
    const result = sendFeedback(input(), context, { signal: controller.signal }); controller.abort();
    await expect(result).rejects.toMatchObject({ kind: "uncertain" }); expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("reports coarse actual platform context", () => {
    expect(platformLabel("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", true)).toBe("Windows · desktop");
    expect(platformLabel("Mozilla/5.0 (Macintosh; Intel Mac OS X)", false)).toBe("macOS · browser");
    expect(platformLabel("Mozilla/5.0 (X11; Linux x86_64)", true)).toBe("Linux · desktop");
    expect(feedbackMessage(input(), context)).not.toContain("filename");
  });
});
