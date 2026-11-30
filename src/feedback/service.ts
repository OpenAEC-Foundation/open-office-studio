/**
 * Open Feedback Studio wire contract, consulted at OpenAEC-Blueprint@2eb8a958
 * web/react/src/feedback-studio.tsx (CC-BY-SA-4.0). This Office implementation
 * uses its own UI and validation; no document or screenshot is collected.
 */
export const FEEDBACK_ENDPOINT = "https://open-feedback-studio.pages.dev/api/feedback";
export const FEEDBACK_APP = "open-office-studio";
export const FEEDBACK_REPO = "OpenAEC-Foundation/open-office-studio";
export const MAX_IMAGES = 3;
export const MAX_IMAGE_BYTES = 1024 * 1024;
export const MESSAGE_MAX = 5000;
const TIMEOUT_MS = 20_000;
const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);

export type Category = "general" | "bug" | "feature";
export interface FeedbackInput {
  category: Category;
  title: string;
  description: string;
  name: string;
  email: string;
  images: File[];
}
export interface FeedbackContext { product: string; version: string; platform: string }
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
export type Validation = "title" | "message" | "email" | "images" | "name";
export function validateFeedback(input: FeedbackInput, context: FeedbackContext): Validation | null {
  if (!input.title.trim() || input.title.length > 200) return "title";
  if (userMessage(input).length < 10 || feedbackMessage(input, context).length > MESSAGE_MAX) return "message";
  if (input.name.trim().length > 200) return "name";
  const email = input.email.trim();
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return "email";
  if (input.images.length > MAX_IMAGES || input.images.reduce((n, file) => n + file.size, 0) > MAX_IMAGE_BYTES ||
      input.images.some(file => !IMAGE_TYPES.has(file.type) || file.size === 0)) return "images";
  return null;
}

/** Stable, coarse platform context; never filenames, document contents or full UA. */
export function platformLabel(userAgent: string, native: boolean): string {
  const os = /Android/i.test(userAgent) ? "Android" : /iPhone|iPad/i.test(userAgent) ? "iOS" :
    /Windows/i.test(userAgent) ? "Windows" : /Macintosh|Mac OS X/i.test(userAgent) ? "macOS" :
    /Linux/i.test(userAgent) ? "Linux" : "Unknown OS";
  return `${os} · ${native ? "desktop" : "browser"}`;
}
/** Only an issue in this repository can become a link in the receipt. */
export function issueUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return /^https:\/\/github\.com\/OpenAEC-Foundation\/open-office-studio\/issues\/[1-9]\d*$/.test(value) ? value : null;
}

export async function sendFeedback(
  input: FeedbackInput,
  context: FeedbackContext,
  options: { signal?: AbortSignal; online?: boolean } = {},
): Promise<string | null> {
  if (validateFeedback(input, context) || !["general", "bug", "feature"].includes(input.category)) throw new FeedbackError("validation");
  // Only this pre-request condition proves that a message was not sent.
  if (options.online === false) throw new FeedbackError("failed");
  const fields: Record<string, string> = {
    app: FEEDBACK_APP, category: input.category, message: feedbackMessage(input, context),
    appVersion: context.version, website: "",
  };
  if (input.name.trim()) fields.fullname = input.name.trim();
  if (input.email.trim()) fields.email = input.email.trim();
  let body: BodyInit;
  const headers: Record<string, string> = {};
  if (input.images.length) {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) form.append(key, value);
    input.images.forEach((image, i) => form.append(`image${i}`, image, image.name));
    body = form;
  } else { body = JSON.stringify(fields); headers["Content-Type"] = "application/json"; }
  const controller = new AbortController();
  const abort = () => controller.abort();
  options.signal?.addEventListener("abort", abort, { once: true });
  if (options.signal?.aborted) controller.abort();
  const timer = setTimeout(abort, TIMEOUT_MS);
  try {
    const response = await fetch(FEEDBACK_ENDPOINT, { method: "POST", headers, body, signal: controller.signal, credentials: "omit", referrerPolicy: "no-referrer" });
    if (response.status === 409) return null;
    if (response.status === 429) throw new FeedbackError("rateLimited");
    if (response.status >= 400 && response.status < 500) throw new FeedbackError("validation");
    // A server or network failure may follow storage/issue creation. No blind fallback/retry.
    if (!response.ok) throw new FeedbackError("uncertain");
    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || !("success" in data) || data.success !== true) throw new FeedbackError("uncertain");
    return issueUrl("githubIssueUrl" in data ? data.githubIssueUrl : null);
  } catch (error) {
    if (error instanceof FeedbackError) throw error;
    throw new FeedbackError("uncertain");
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", abort);
  }
}

/** An explicit user action opens a prefilled form; it never submits an issue. */
export function fallbackUrl(input: FeedbackInput, context: FeedbackContext): string {
  const type = input.category === "bug" ? "bug" : input.category === "feature" ? "enhancement" : "question";
  const query = new URLSearchParams({ title: input.title.trim(), body: `${feedbackMessage(input, context)}\nApp version: ${context.version}`, labels: `algemeen,${type}` });
  return `https://github.com/${FEEDBACK_REPO}/issues/new?${query}`;
}
