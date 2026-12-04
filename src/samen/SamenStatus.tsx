import { useTranslation } from "react-i18next";

/** Klein label linksonder in de editor: hoeveel mensen in het document zitten, of dat de verbinding weg is. */
export function SamenStatus(props: { leden: number; verbonden: boolean; meekijken: boolean }) {
  const { t } = useTranslation("shell");
  const tekst = !props.verbonden
    ? t("collaboration.reconnecting")
    : props.meekijken
      ? [t("collaboration.viewing"), t("collaboration.active", { aantal: props.leden })].join(" · ")
      : t("collaboration.active", { aantal: props.leden });
  return (
    <div className={`office-samen${props.verbonden ? "" : " office-samen-weg"}`} role="status" aria-live="polite">
      {tekst}
    </div>
  );
}
