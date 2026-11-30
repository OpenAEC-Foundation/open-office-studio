/**
 * Original Office implementation of the feedback wire contract. Blueprint's
 * public route is intentionally superseded by Feedback Studio@d1f7b889's
 * explicit private route: no automatic issue creation or public attachments.
 */
export const FEEDBACK_ENDPOINT = "https://open-feedback-studio.pages.dev/api/private-feedback";
export const FEEDBACK_APP = "open-office-studio";
export const MESSAGE_MAX = 5000;
const TIMEOUT_MS = 20_000;

export type Category = "general" | "bug" | "feature";
export interface FeedbackInput {
  category: Category;
  title: string;
  description: string;
  name: string;
  email: string;
}
export interface FeedbackContext { product: string; version: string; platform: string }
export type FeedbackReceipt = "received" | "duplicate";
export type FailureKind = "validation" | "rateLimited" | "failed" | "uncertain";
export class FeedbackError extends Error {
  constructor(readonly kind: FailureKind) { super(kind); this.name = "FeedbackError"; }
}

export function userMessage(input: FeedbackInput): string {
  return [input.title.trim().replace(/\s+/g, " "), input.description.trim()].filter(Boolean).join("\n\n");
}
export function feedbackMessage(input: FeedbackInput, context: FeedbackContext): string {
  return `${userMessage(input)}\n\nProduct: ${context.product}\nPlatform: ${context.platform}`;
}
export type Validation = "title" | "message" | "email" | "name";
export function validateFeedback(input: FeedbackInput, context: FeedbackContext): Validation | null {
  if (!input.title.trim() || input.title.length > 200) return "title";
  if (userMessage(input).length < 10 || feedbackMessage(input, context).length > MESSAGE_MAX) return "message";
  if (input.name.trim().length > 200) return "name";
  const email = input.email.trim();
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return "email";
  return null;
}

/** Stable, coarse platform context; never filenames, document contents or full UA. */
export function platformLabel(userAgent: string, native: boolean): string {
  const os = /Android/i.test(userAgent) ? "Android" : /iPhone|iPad/i.test(userAgent) ? "iOS" :
    /Windows/i.test(userAgent) ? "Windows" : /Macintosh|Mac OS X/i.test(userAgent) ? "macOS" :
    /Linux/i.test(userAgent) ? "Linux" : "Unknown OS";
  return `${os} · ${native ? "desktop" : "browser"}`;
}
export async function sendFeedback(
  input: FeedbackInput,
  context: FeedbackContext,
  options: { signal?: AbortSignal; online?: boolean } = {},
): Promise<FeedbackReceipt> {
  if (validateFeedback(input, context) || !["general", "bug", "feature"].includes(input.category)) throw new FeedbackError("validation");
  // Only this pre-request condition proves that a message was not sent.
  if (options.online === false) throw new FeedbackError("failed");
  const fields: Record<string, string> = {
    app: FEEDBACK_APP, category: input.category, message: feedbackMessage(input, context),
    appVersion: context.version, website: "",
  };
  if (input.name.trim()) fields.fullname = input.name.trim();
  if (input.email.trim()) fields.email = input.email.trim();
  const controller = new AbortController();
  const abort = () => controller.abort();
  options.signal?.addEventListener("abort", abort, { once: true });
  if (options.signal?.aborted) controller.abort();
  const timer = setTimeout(abort, TIMEOUT_MS);
  try {
    const response = await fetch(FEEDBACK_ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fields), signal: controller.signal, credentials: "omit", referrerPolicy: "no-referrer" });
    // Duplicate detection spans the inbox: do not claim a fresh private copy.
    if (response.status === 409) return "duplicate";
    if (response.status === 429) throw new FeedbackError("rateLimited");
    if (response.status >= 400 && response.status < 500) throw new FeedbackError("validation");
    // A server or network failure may follow storage. Never retry blindly.
    if (!response.ok) throw new FeedbackError("uncertain");
    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || !("success" in data) || data.success !== true ||
        !("visibility" in data) || data.visibility !== "private" ||
        ("githubIssueUrl" in data && data.githubIssueUrl != null) ||
        ("imageKeys" in data && data.imageKeys != null)) throw new FeedbackError("uncertain");
    return "received";
  } catch (error) {
    if (error instanceof FeedbackError) throw error;
    throw new FeedbackError("uncertain");
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", abort);
  }
}
