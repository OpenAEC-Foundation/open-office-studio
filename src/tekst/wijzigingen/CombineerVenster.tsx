/**
 * Venster ‘Documenten combineren’ (#57): het origineel en twee of meer
 * nagekeken exemplaren kiezen, per exemplaar de naam van de reviewer. Het
 * resultaat opent als nieuw document met het deelvenster Wijzigingen; wat de
 * vergelijking van een bestand weigert, staat eerst per bestand in het venster.
 */
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import i18next from "../../i18n/config";
import { Dialoog } from "../../werkruimte/Dialoog";
import "../../werkruimte/werkruimte.css";
import { openNieuwDocument } from "../../werkruimte/gebeurtenissen";
import { useEditorApi } from "../../lint/editorApi";
import { fout } from "../gedeeld/engine";
import { auteurUitBestand, combineer, type Combinatie, type Exemplaar } from "./combineren";
import { meldingen } from "./vergelijken";
import { paneelBijVolgendTabblad } from "./VergelijkVenster";

const DOCX = ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export function CombineerVenster({ sluit }: { sluit: () => void }) {
  const { herlaad } = useEditorApi();
  const { t } = useTranslation("writer");
  const [dit, setDit] = useState(true);
  const [origineel, setOrigineel] = useState<{ naam: string; bytes: Uint8Array } | null>(null);
  const [exemplaren, setExemplaren] = useState<Exemplaar[]>([]);
  const [korrel, setKorrel] = useState<"word" | "char">("word");
  const [accepteren, setAccepteren] = useState(true);
  const [bezig, setBezig] = useState(false);
  const [uitkomst, setUitkomst] = useState<Combinatie | null>(null);
  const [fouttekst, setFouttekst] = useState("");
  const [leest, setLeest] = useState(false);
  const invoerOrigineel = useRef<HTMLInputElement>(null);
  const invoerExemplaren = useRef<HTMLInputElement>(null);

  // Een andere keuze maakt de vorige uitkomst (of foutmelding) ongeldig.
  const wijzig = (doe: () => void) => {
    setUitkomst(null);
    setFouttekst("");
    doe();
  };
  const geldig = !leest && (dit || !!origineel) && exemplaren.length >= 2;

  function open(bytes: Uint8Array) {
    paneelBijVolgendTabblad();
    openNieuwDocument({ naam: `${i18next.t("writer:changes.combine.resultName")}.docx`, bytes });
    sluit();
  }
  async function start() {
    setBezig(true);
    setFouttekst("");
    setUitkomst(null);
    try {
      if (dit && !herlaad) throw new Error(i18next.t("writer:general.documentNotReady"));
      const basis = dit ? await herlaad!.bytes() : origineel!.bytes;
      const uit = await combineer(basis, exemplaren, { korrel, eerstAccepteren: accepteren });
      // Zonder iets te melden gaat het resultaat meteen open.
      if (uit.bytes && uit.exemplaren.every((e) => !e.overgeslagen && !e.botsingen && !e.meldingen.length)) open(uit.bytes);
      else setUitkomst(uit);
    } catch (e) {
      setFouttekst(fout(e));
    } finally {
      setBezig(false);
    }
  }
  const resultaat = uitkomst?.bytes;
  return (
    <Dialoog
      titel={t("changes.combine.title")}
      sluit={sluit}
      className="tw-venster is-breed"
      acties={
        <>
          <span className="werkruimte-melding" role="status">
            {bezig ? t("changes.compare.comparing") : uitkomst && !resultaat ? t("changes.combine.nothing") : ""}
          </span>
          <button type="button" className="werkruimte-knop" onClick={sluit}>
            {t("common:close")}
          </button>
          {resultaat ? (
            <button type="button" className="werkruimte-knop is-primair" onClick={() => open(resultaat)}>
              {t("changes.combine.openResult")}
            </button>
          ) : (
            <button type="button" className="werkruimte-knop is-primair" disabled={!geldig || bezig} onClick={() => void start()}>
              {t("changes.combine.combine")}
            </button>
          )}
        </>
      }
    >
      <p className="werkruimte-uitleg">{t("changes.combine.intro")}</p>
      <fieldset disabled={bezig || leest}>
        <legend>{t("changes.compare.original")}</legend>
        <div className="werkruimte-keuzes" role="radiogroup" aria-label={t("changes.compare.original")}>
          <label>
            <input type="radio" checked={dit} onChange={() => wijzig(() => setDit(true))} /> {t("changes.compare.thisDocument")}
          </label>
          <label>
            <input type="radio" checked={!dit} onChange={() => wijzig(() => setDit(false))} /> {t("changes.compare.otherFile")}
          </label>
          <button type="button" className="werkruimte-knop" onClick={() => invoerOrigineel.current?.click()}>
            {origineel ? t("changes.compare.chooseOtherFile") : t("changes.compare.chooseFile")}
          </button>
        </div>
        {origineel && <p className="werkruimte-uitleg">{origineel.naam}</p>}
      </fieldset>
      <fieldset disabled={bezig || leest}>
        <legend>{t("changes.combine.copies")}</legend>
        {exemplaren.map((e, i) => (
          <div className="tw-raster2" key={i}>
            <label className="werkruimte-veld">
              <span>{t("changes.combine.reviewer", { name: e.naam })}</span>
              <input
                type="text"
                value={e.auteur}
                onChange={(ev) => wijzig(() => setExemplaren(exemplaren.map((x, j) => (j === i ? { ...x, auteur: ev.target.value } : x))))}
              />
            </label>
            <button
              type="button"
              className="werkruimte-knop"
              aria-label={t("changes.combine.remove", { name: e.naam })}
              onClick={() => wijzig(() => setExemplaren(exemplaren.filter((_, j) => j !== i)))}
            >
              {t("common:remove")}
            </button>
          </div>
        ))}
        <button type="button" className="werkruimte-knop" onClick={() => invoerExemplaren.current?.click()}>
          {t("changes.combine.addFiles")}
        </button>
      </fieldset>
      <div className="tw-raster2">
        <label className="werkruimte-veld">
          <span>{t("changes.compare.compareBy")}</span>
          <select value={korrel} onChange={(e) => wijzig(() => setKorrel(e.target.value as "word" | "char"))}>
            <option value="word">{t("changes.compare.words")}</option>
            <option value="char">{t("changes.compare.characters")}</option>
          </select>
        </label>
      </div>
      <label className="werkruimte-vink">
        <input type="checkbox" checked={accepteren} onChange={(e) => wijzig(() => setAccepteren(e.target.checked))} />
        {t("changes.compare.acceptFirst")}
      </label>
      {fouttekst && <p className="werkruimte-fout">{fouttekst}</p>}
      {uitkomst && (
        <div role="alert">
          <p className="werkruimte-uitleg">{t("changes.combine.report")}</p>
          <ul>
            {uitkomst.exemplaren.map((e, i) => (
              <li key={i}>
                {e.naam}
                {" — "}
                {e.overgeslagen
                  ? t("changes.combine.skipped")
                  : e.verschillen
                    ? t("changes.combine.differences", { number: e.verschillen })
                    : t("changes.compare.noDifferences")}
                {e.botsingen > 0 && ` ${t("changes.combine.conflicts", { number: e.botsingen })}`}
                {e.meldingen.length > 0 && (
                  <ul>
                    {meldingen(e.meldingen).map((m) => (
                      <li key={m.tekst}>
                        {m.tekst}
                        {m.aantal > 1 ? ` ${t("changes.compare.times", { number: m.aantal })}` : ""}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      <input
        ref={invoerOrigineel}
        type="file"
        hidden
        accept={DOCX}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          wijzig(() => {
            setOrigineel(null);
            setDit(false);
            setLeest(true);
          });
          void file.arrayBuffer()
            .then((buffer) => setOrigineel({ naam: file.name, bytes: new Uint8Array(buffer) }))
            .catch((e) => setFouttekst(fout(e)))
            .finally(() => setLeest(false));
        }}
      />
      <input
        ref={invoerExemplaren}
        type="file"
        hidden
        multiple
        accept={DOCX}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (!files.length) return;
          wijzig(() => setLeest(true));
          void Promise.all(
            files.map(async (f) => ({ naam: f.name, auteur: auteurUitBestand(f.name), bytes: new Uint8Array(await f.arrayBuffer()) })),
          ).then((nieuw) => wijzig(() => setExemplaren((oud) => [...oud, ...nieuw])))
            .catch((e) => setFouttekst(fout(e))).finally(() => setLeest(false));
        }}
      />
    </Dialoog>
  );
}
