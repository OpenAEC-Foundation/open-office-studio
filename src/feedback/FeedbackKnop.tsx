import { useEffect, useId, useRef, useState } from "react";
import { MessageSquare } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Modal } from "../werkruimte/Modal";
import { studio } from "../studios/gekozen";
import versie from "../../versie.json";
import { FeedbackError, fallbackUrl, feedbackMessage, platformLabel, sendFeedback, validateFeedback, type Category, type FeedbackInput } from "./service";
import "./feedback.css";

const empty = (): FeedbackInput => ({ category: "general", title: "", description: "", name: "", email: "", images: [] });

/** Small shared shell control; Database imports this without loading OfficeStudio. */
export function FeedbackKnop() {
  const { t } = useTranslation("feedback");
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState<FeedbackInput>(empty);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ issue: string | null } | null>(null);
  const [error, setError] = useState<FeedbackError | null>(null);
  const [imageError, setImageError] = useState(false);
  const inFlight = useRef<AbortController | null>(null);
  const receipt = useRef<HTMLDivElement>(null);
  const failure = useRef<HTMLParagraphElement>(null);
  const id = useId();
  const context = {
    product: import.meta.env.VITE_DATABASE_APP === "1" ? "Open Database Studio" : studio.naam,
    version: versie.versie,
    platform: platformLabel(navigator.userAgent, "__TAURI_INTERNALS__" in window),
  };
  useEffect(() => () => inFlight.current?.abort(), []);
  useEffect(() => { if (open && sent) receipt.current?.focus(); }, [open, sent]);
  useEffect(() => { if (open && error) failure.current?.focus(); }, [open, error]);
  const set = (part: Partial<FeedbackInput>) => {
    setInput(previous => ({ ...previous, ...part }));
    if (error?.kind === "validation") setError(null);
  };
  const close = () => { inFlight.current?.abort(); setOpen(false); };
  const reset = () => { setInput(empty()); setSent(null); setError(null); setImageError(false); };
  const submit = async () => {
    if (inFlight.current || validateFeedback(input, context) || error?.kind === "uncertain") return;
    const controller = new AbortController();
    inFlight.current = controller; setSending(true); setError(null);
    try { setSent({ issue: await sendFeedback(input, context, { signal: controller.signal, online: navigator.onLine }) }); }
    catch (e) { setError(e instanceof FeedbackError ? e : new FeedbackError("uncertain")); }
    finally { inFlight.current = null; setSending(false); }
  };
  const length = feedbackMessage(input, context).length;
  const received = sent !== null;
  return <>
    <button type="button" className="office-iconknop office-feedbackknop" aria-label={t("open")} title={t("open")}
      onClick={() => { if (sent) reset(); setOpen(true); }}>
      <MessageSquare size={16} aria-hidden="true" />
    </button>
    {open && <Modal titel={t("open")} sluit={close} breedte={560} className="office-feedback" voet={<>
      {(received || error?.kind === "uncertain") && <button type="button" className="oa-knop" onClick={reset}>{t("new")}</button>}
      {error?.kind === "failed" && <a className="oa-knop" href={fallbackUrl(input, context)} target="_blank" rel="noopener noreferrer">{t("fallback")}</a>}
      <button type="button" className="oa-knop" onClick={close}>{t(received ? "close" : "cancel")}</button>
      {!received && <button type="submit" form={`${id}-form`} className="oa-knop is-primair"
        disabled={sending || imageError || !!validateFeedback(input, context) || error?.kind === "uncertain"}>{t(sending ? "sending" : "send")}</button>}
    </>}>
      {received ? <div className="office-feedback-form" role="status" ref={receipt} tabIndex={-1}>
        <p>{t(sent.issue ? "receivedIssue" : "received")}</p>
        {sent.issue && <a href={sent.issue} target="_blank" rel="noopener noreferrer" data-autofocus>{t("viewIssue")}</a>}
      </div> : <form id={`${id}-form`} className="office-feedback-form" onSubmit={event => { event.preventDefault(); void submit(); }}>
        <p className="office-feedback-context">{context.product} · {context.version} · {context.platform}</p>
        <p id={`${id}-notice`}>{t("publicNotice")}</p>
        <fieldset disabled={sending}>
          <legend>{t("category")}</legend>
          <div className="office-feedback-categories">{(["general", "bug", "feature"] as Category[]).map(category => <label key={category}>
            <input type="radio" name={`${id}-category`} checked={input.category === category} onChange={() => set({ category })} />{t(`categories.${category}`)}
          </label>)}</div>
        </fieldset>
        <label>{t("title")}<input data-autofocus required maxLength={200} value={input.title} disabled={sending} onChange={event => set({ title: event.target.value })} /></label>
        <label>{t("description")}<textarea rows={5} maxLength={5000} value={input.description} disabled={sending} aria-describedby={`${id}-notice ${id}-length`} onChange={event => set({ description: event.target.value })} /></label>
        <small id={`${id}-length`}>{t("length", { count: length })}</small>
        <div className="office-feedback-contact">
          <label>{t("name")}<input maxLength={200} value={input.name} disabled={sending} autoComplete="name" onChange={event => set({ name: event.target.value })} /></label>
          <label>{t("email")}<input type="email" maxLength={254} value={input.email} disabled={sending} autoComplete="email" onChange={event => set({ email: event.target.value })} /></label>
        </div>
        <small>{t("contactNotice")}</small>
        <label>{t("images")}<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" multiple disabled={sending}
          onChange={event => {
            const images = [...event.target.files ?? []];
            const invalid = validateFeedback({ ...input, title: "Valid title", description: "", email: "", name: "", images }, context) === "images";
            setImageError(invalid); if (!invalid) set({ images });
            event.target.value = "";
          }} /></label>
        <small>{t("imageHelp")}</small>
        {imageError && <p role="alert">{t("imageError")} <button type="button" onClick={() => { set({ images: [] }); setImageError(false); }}>{t("remove")}</button></p>}
        {input.images.length > 0 && <ul>{input.images.map((file, index) => <li key={`${index}-${file.name}`}>{file.name}
          <button type="button" disabled={sending} onClick={() => { set({ images: input.images.filter((_, n) => n !== index) }); setImageError(false); }}>{t("remove")}</button>
        </li>)}</ul>}
        {error && <p role="alert" ref={failure} tabIndex={-1} className="office-feedback-error">{t(`errors.${error.kind}`)}</p>}
      </form>}
    </Modal>}
  </>;
}
