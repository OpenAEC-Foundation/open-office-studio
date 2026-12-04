import { CalendarDays, Mail } from "lucide-react";
import { useTranslation } from "react-i18next";

export type Werkgebied = "mail" | "agenda";

/** Wissel tussen E-mail en Agenda, onder in het zijpaneel (Ctrl+1 en Ctrl+2). */
export function Navigatie({ actief, kies }: { actief: Werkgebied; kies: (w: Werkgebied) => void }) {
  const { t } = useTranslation("email");
  const knop = (w: Werkgebied, Icoon: typeof Mail, naam: string, toets: string) => (
    <button
      type="button"
      className={`email-navknop ${actief === w ? "is-actief" : ""}`}
      aria-pressed={actief === w}
      title={t("ribbon.withShortcut", { action: naam, shortcut: toets })}
      onClick={() => kies(w)}
    >
      <Icoon size={17} strokeWidth={1.7} />
      <span>{naam}</span>
    </button>
  );
  return (
    <div className="email-navigatie" role="group" aria-label={t("nav.label")}>
      {knop("mail", Mail, t("nav.mail"), "Ctrl+1")}
      {knop("agenda", CalendarDays, t("nav.calendar"), "Ctrl+2")}
    </div>
  );
}
