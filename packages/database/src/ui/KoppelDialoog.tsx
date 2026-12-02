/** Instellingen voor een gekoppeld CSV- of rekenbladbestand: tabelnaam, scheidingsteken of blad en de kopregel. */
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Dialoog } from "./Dialoog.tsx";
import type { KoppelInstellingen } from "./koppeling-logica.ts";

export function KoppelDialoog({
  bestand,
  soort,
  bladen,
  standaardNaam,
  bezet,
  onKoppel,
  onSluit,
}: {
  bestand: string;
  soort: KoppelInstellingen["soort"];
  /** Bladnamen van een rekenblad. */
  bladen: string[];
  standaardNaam: string;
  /** Namen van bestaande tabellen en query’s. */
  bezet: string[];
  onKoppel: (naam: string, instellingen: KoppelInstellingen) => void;
  onSluit: () => void;
}) {
  const { t } = useTranslation("database");
  const id = useId();
  const [naam, setNaam] = useState(standaardNaam);
  const [scheiding, setScheiding] = useState("");
  const [blad, setBlad] = useState(bladen[0] ?? "");
  const [kop, setKop] = useState(true);
  const schoon = naam.trim();
  const fout = !!schoon && (/[[\]`"]/.test(schoon) || bezet.some((b) => b.toLowerCase() === schoon.toLowerCase()));
  const koppel = () => {
    if (schoon && !fout) onKoppel(schoon, soort === "xlsx" ? { soort, scheiding: "", kop, blad } : { soort, scheiding, kop });
  };
  return (
    <Dialoog
      titel={t("studio.link.title", { file: bestand })}
      onSluit={onSluit}
      acties={
        <>
          <button className="primary" disabled={!schoon || fout} onClick={koppel}>
            {t("ribbon.link")}
          </button>
          <button onClick={onSluit}>{t("common:cancel")}</button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          koppel();
        }}
      >
        <label className="database-veld" htmlFor={`${id}-naam`}>
          <span>{t("studio.link.name")}</span>
          <input id={`${id}-naam`} data-autofocus value={naam} aria-invalid={fout} aria-describedby={fout ? `${id}-fout` : undefined} onChange={(e) => setNaam(e.target.value)} />
        </label>
        {fout && (
          <p id={`${id}-fout`} className="database-veldfout" role="alert">
            {t("studio.link.nameTaken")}
          </p>
        )}
        {soort === "xlsx" ? (
          <label className="database-veld" htmlFor={`${id}-blad`}>
            <span>{t("studio.link.sheet")}</span>
            <select id={`${id}-blad`} value={blad} onChange={(e) => setBlad(e.target.value)}>
              {bladen.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
          </label>
        ) : (
          <label className="database-veld" htmlFor={`${id}-scheiding`}>
            <span>{t("studio.link.delimiter")}</span>
            <select id={`${id}-scheiding`} value={scheiding} onChange={(e) => setScheiding(e.target.value)}>
              <option value="">{t("studio.link.delimiterAuto")}</option>
              <option value=";">;</option>
              <option value=",">,</option>
              <option value={"\t"}>{t("studio.link.delimiterTab")}</option>
              <option value="|">|</option>
            </select>
          </label>
        )}
        <label>
          <input type="checkbox" checked={kop} onChange={(e) => setKop(e.target.checked)} /> {t("studio.link.header")}
        </label>
      </form>
    </Dialoog>
  );
}
