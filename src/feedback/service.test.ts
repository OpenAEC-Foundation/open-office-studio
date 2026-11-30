import { afterEach, describe, expect, it, vi } from "vitest";
import { FEEDBACK_APP, FEEDBACK_ENDPOINT, MAX_IMAGE_BYTES, fallbackUrl, feedbackMessage, issueUrl, platformLabel, sendFeedback, validateFeedback, type FeedbackInput } from "./service";

const context = { product: "Open Writer Studio", version: "2026.48.2", platform: "Windows · desktop" };
const input = (): FeedbackInput => ({ category: "bug", title: "  A real example  ", description: "Steps and expected outcome", name: "", email: "", images: [] });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
const respond = (status: number, data: unknown) => vi.fn().mockResolvedValue(new Response(JSON.stringify(data), { status }));

describe("Feedback Studio contract (#397), intercepted requests only", () => {
  it("sends correct Office identity/product/version/platform, optional contact and no document data", async () => {
    const fetch = respond(200, { success: true, githubIssueUrl: "https://github.com/OpenAEC-Foundation/open-office-studio/issues/123" });
    vi.stubGlobal("fetch", fetch);
    const draft = { ...input(), name: " Jane ", email: " jane@example.test " };
    await expect(sendFeedback(draft, context)).resolves.toBe("https://github.com/OpenAEC-Foundation/open-office-studio/issues/123");
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, request] = fetch.mock.calls[0];
    expect(url).toBe(FEEDBACK_ENDPOINT);
    expect(request).toMatchObject({ method: "POST", credentials: "omit", referrerPolicy: "no-referrer", headers: { "Content-Type": "application/json" } });
    expect(JSON.parse(request.body)).toEqual({ app: FEEDBACK_APP, category: "bug", message: "A real example\n\nSteps and expected outcome\n\nProduct: Open Writer Studio\nPlatform: Windows · desktop", appVersion: "2026.48.2", website: "", fullname: "Jane", email: "jane@example.test" });
  });

  it("enforces input, contact and total image limits before fetch", async () => {
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    const bad = [
      { ...input(), title: " " }, { ...input(), title: "x", description: "" },
      { ...input(), description: "x".repeat(5000) }, { ...input(), email: "wrong" },
      { ...input(), name: "x".repeat(201) },
      { ...input(), images: [new File(["text"], "x.svg", { type: "image/svg+xml" })] },
      { ...input(), images: [new File([], "empty.png", { type: "image/png" })] },
      { ...input(), images: Array.from({ length: 4 }, () => new File(["x"], "a.png", { type: "image/png" })) },
      { ...input(), images: [new File([new Uint8Array(MAX_IMAGE_BYTES + 1)], "large.png", { type: "image/png" })] },
    ];
    for (const draft of bad) await expect(sendFeedback(draft, context)).rejects.toMatchObject({ kind: "validation" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("uses multipart only for explicitly selected images and accepts the exact total limit", async () => {
    const images = [new File([new Uint8Array(MAX_IMAGE_BYTES)], "chosen.png", { type: "image/png" })];
    expect(validateFeedback({ ...input(), images }, context)).toBeNull();
    const fetch = respond(200, { success: true, githubIssueUrl: null }); vi.stubGlobal("fetch", fetch);
    await sendFeedback({ ...input(), images }, context);
    const request = fetch.mock.calls[0][1];
    expect(request.headers).toEqual({});
    expect(request.body).toBeInstanceOf(FormData);
    expect(request.body.get("image0").name).toBe("chosen.png");
    expect(request.body.get("app")).toBe("open-office-studio");
    expect(request.body.get("email")).toBeNull();
  });

  it.each([200, 201, 409])("accepts HTTP %i receipt without inventing an issue", async status => {
    const fetch = respond(status, { success: status !== 409 }); vi.stubGlobal("fetch", fetch);
    await expect(sendFeedback(input(), context)).resolves.toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it.each([[400, "validation"], [403, "validation"], [413, "validation"], [429, "rateLimited"], [500, "uncertain"], [503, "uncertain"]])("classifies HTTP %i and never retries", async (status, kind) => {
    const fetch = respond(status as number, { error: "Server detail must not be blindly displayed" }); vi.stubGlobal("fetch", fetch);
    await expect(sendFeedback(input(), context)).rejects.toMatchObject({ kind });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("does not assume a rejected network call was unsent; invalid success JSON is also uncertain", async () => {
    for (const fetch of [vi.fn().mockRejectedValue(new TypeError("Network error")), respond(200, {}), vi.fn().mockResolvedValue(new Response("not JSON"))]) {
      vi.stubGlobal("fetch", fetch);
      await expect(sendFeedback(input(), context)).rejects.toMatchObject({ kind: "uncertain" });
      expect(fetch).toHaveBeenCalledTimes(1);
    }
  });
  it("proves offline is unsent and fallback excludes optional contact while preserving context", async () => {
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    const draft = { ...input(), email: "private@example.test", name: "Private Contact" };
    await expect(sendFeedback(draft, context, { online: false })).rejects.toMatchObject({ kind: "failed" });
    expect(fetch).not.toHaveBeenCalled();
    const url = new URL(fallbackUrl(draft, context));
    expect(url.origin + url.pathname).toBe("https://github.com/OpenAEC-Foundation/open-office-studio/issues/new");
    expect(url.searchParams.get("labels")).toBe("algemeen,bug");
    expect(url.searchParams.get("body")).toContain(feedbackMessage(draft, context));
    expect(url.toString()).not.toContain("private%40");
    expect(url.toString()).not.toContain("Private+Contact");
  });

  it.each(["fetch", "body"])("times out the complete %s phase at 20 seconds with no retry", async phase => {
    vi.useFakeTimers();
    let signal: AbortSignal;
    const pending = () => new Promise((_, reject) => signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true }));
    const fetch = vi.fn((_url, request) => { signal = request.signal; return phase === "fetch" ? pending() : Promise.resolve({ status: 200, ok: true, json: pending }); });
    vi.stubGlobal("fetch", fetch);
    const result = sendFeedback(input(), context);
    const caught = expect(result).rejects.toMatchObject({ kind: "uncertain" });
    await vi.advanceTimersByTimeAsync(19_999); expect(signal!.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1); await caught;
    expect(signal!.aborted).toBe(true); expect(fetch).toHaveBeenCalledTimes(1); expect(vi.getTimerCount()).toBe(0);
  });
  it("explicit cancellation aborts once and records uncertain delivery", async () => {
    const fetch = vi.fn((_url, request) => new Promise((_, reject) => request.signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")))));
    vi.stubGlobal("fetch", fetch);
    const controller = new AbortController(); const result = sendFeedback(input(), context, { signal: controller.signal });
    controller.abort(); await expect(result).rejects.toMatchObject({ kind: "uncertain" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("only links to this repository and reports coarse actual platform context", () => {
    for (const value of ["javascript:alert(1)", "https://evil.test/123", "https://github.com/other/repo/issues/1", "https://github.com/OpenAEC-Foundation/open-office-studio/issues/1?x=1"]) expect(issueUrl(value)).toBeNull();
    expect(platformLabel("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", true)).toBe("Windows · desktop");
    expect(platformLabel("Mozilla/5.0 (Macintosh; Intel Mac OS X)", false)).toBe("macOS · browser");
    expect(platformLabel("Mozilla/5.0 (X11; Linux x86_64)", true)).toBe("Linux · desktop");
  });
});
