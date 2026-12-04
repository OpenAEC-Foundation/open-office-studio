import { useTranslation } from "react-i18next";
import { Dialoog } from "../../werkruimte/Dialoog";
import "../../werkruimte/werkruimte.css";
import { Fragment, useId, useRef, useState } from "react";
import { cmNaarTwips, twipsNaarCm } from "../eenheden";
import { GetalVeld, Keuze, Sectie } from "../velden";
import { INSPRINGING, lijstSjablonen, markering, plaatjeSoort, sjabloon, standaardMaten, type LijstSjabloon, type NiveauMaat } from "./nummering";
import type { LijstKeuze } from "./plan";

type Nummeren = "ongewijzigd" | "doorgaan" | "opnieuw";

function Voorbeeld({ s }: { s: LijstSjabloon }) {
  const regels =
    s.soort === "niveaus"
      ? [
          [0, [1]],
          [1, [1, 1]],
          [2, [1, 1, 1]],
        ]
      : [
          [0, [1]],
          [0, [2]],
          [0, [3]],
        ];
  return (
    <>
      {regels.map(([ilvl, tellers], i) => (
        <span key={i} style={{ paddingLeft: (ilvl as number) * 10, fontFamily: s.niveaus[ilvl as number]?.font }}>
          {markering(s.niveaus, ilvl as number, tellers as number[])} ―――
        </span>
      ))}
    </>
  );
}

export function LijstVenster({
  inLijst,
  niveau,
  pakketBeschikbaar,
  toepassen,
  koppenNummeren,
  sluit,
}: {
  /** De selectie staat (deels) in een lijst. */
  inLijst: boolean;
  /** Huidig niveau (0-gebaseerd) van de eerste lijstalinea. */
  niveau: number;
  /** Zonder herlaadfunctie kunnen nieuwe notaties en opnieuw beginnen niet. */
  pakketBeschikbaar: boolean;
  toepassen: (keuze: LijstKeuze) => void;
  /** Nummering 1 / 1.1 / 1.1.1 aan de kopstijlen koppelen (`true`) of die weghalen. */
  koppenNummeren: (aan: boolean) => void;
  sluit: () => void;
}) {
  const { t } = useTranslation(["writer", "common"]);
  // Opsommingen heten "Opsomming •"; nummervoorbeelden (1. 2. 3.) zijn geen tekst.
  const sjabloonNaam = (s: LijstSjabloon) =>
    s.soort === "opsomming" ? t("lists.bulletTemplate", { symbol: s.niveaus[0]?.lvlText ?? "" }) : s.naam;
  const [gekozen, setGekozen] = useState<string | null>(null);
  const [nieuwNiveau, setNieuwNiveau] = useState(niveau);
  const [nummeren, setNummeren] = useState<Nummeren>("ongewijzigd");
  const [beginBij, setBeginBij] = useState(1);
  const [eigenTeken, setEigenTeken] = useState("");
  const [inspringing, setInspringing] = useState(twipsNaarCm(INSPRINGING));
  // Eigen maten per niveau; zonder eigen maten volgt elk niveau de inspringing per niveau.
  const [eigenMaten, setEigenMaten] = useState<NiveauMaat[] | null>(null);
  const maten = eigenMaten ?? standaardMaten(cmNaarTwips(inspringing));
  const zetMaat = (i: number, deel: Partial<NiveauMaat>) =>
    setEigenMaten(maten.map((m, j) => (j === i ? { ...m, ...deel } : m)));
  const eigenId = useId();
  // Afbeelding als opsommingsteken; het gekozen teken blijft staan voor wie geen afbeelding toont.
  const [plaatje, setPlaatje] = useState<{ naam: string; bytes: Uint8Array } | null>(null);
  const [plaatjeFout, setPlaatjeFout] = useState(false);
  const plaatjeInvoer = useRef<HTMLInputElement>(null);
  const metPlaatje = !!plaatje && !!gekozen?.startsWith("teken:");
  async function kiesPlaatje(bestand: File | undefined) {
    if (!bestand) return;
    const bytes = new Uint8Array(await bestand.arrayBuffer());
    const goed = !!plaatjeSoort(bytes);
    setPlaatjeFout(!goed);
    if (!goed) return;
    setPlaatje({ naam: bestand.name, bytes });
    if (!gekozen?.startsWith("teken:")) setGekozen("teken:•");
  }
  const keuze: LijstKeuze = {
    ...(gekozen ? { sjabloon: gekozen } : {}),
    ...(metPlaatje ? { plaatje: plaatje.bytes } : {}),
    ...(gekozen && cmNaarTwips(inspringing) !== INSPRINGING ? { inspringing: cmNaarTwips(inspringing) } : {}),
    ...(gekozen && eigenMaten ? { maten: eigenMaten } : {}),
    ...(inLijst && nieuwNiveau !== niveau ? { niveau: nieuwNiveau } : {}),
    ...(nummeren === "doorgaan" ? { nummering: "doorgaan" as const } : nummeren === "opnieuw" ? { nummering: { beginBij } } : {}),
  };
  const iets = Object.keys(keuze).length > 0;
  const herlaadt = !!gekozen || nummeren === "opnieuw";
  const groep = (soort: LijstSjabloon["soort"], titel: string) => (
    <>
      <p className="tekstopmaak-voorbeeld-titel">{titel}</p>
      <div className="tekstopmaak-galerij" role="group" aria-label={titel}>
        {lijstSjablonen
          .filter((s) => s.soort === soort)
          .map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={gekozen === s.id}
              aria-label={sjabloonNaam(s)}
              title={sjabloonNaam(s)}
              disabled={!pakketBeschikbaar}
              onClick={() => setGekozen(gekozen === s.id ? null : s.id)}
            >
              <Voorbeeld s={s} />
            </button>
          ))}
      </div>
    </>
  );
  return (
    <Dialoog
      titel={t("lists.title")}
      sluit={sluit}
      className="tekstopmaak"
      acties={
        <>
          <button type="button" className="werkruimte-knop" onClick={sluit}>
            {t("common:cancel")}
          </button>
          <button type="button" className="werkruimte-knop is-primair" onClick={() => (iets ? toepassen(keuze) : sluit())}>
            {t("common:ok")}
          </button>
        </>
      }
    >
      {groep("opsomming", t("lists.bullets"))}
      <div className="tekstopmaak-veld">
        <label htmlFor={eigenId}>{t("lists.customBullet")}</label>
        <input
          id={eigenId}
          type="text"
          size={2}
          value={eigenTeken}
          disabled={!pakketBeschikbaar}
          onChange={(e) => {
            // Eén teken: het laatst getypte, ook als dat buiten het basisvlak valt.
            const teken = [...e.target.value.trim()].pop() ?? "";
            setEigenTeken(teken);
            if (teken && sjabloon(`teken:${teken}`)) setGekozen(`teken:${teken}`);
            else if (gekozen === `teken:${eigenTeken}`) setGekozen(null);
          }}
        />
      </div>
      <div className="tekstopmaak-veld">
        <button type="button" className="werkruimte-knop" disabled={!pakketBeschikbaar} onClick={() => plaatjeInvoer.current?.click()}>
          {t("lists.pictureBullet")}
        </button>
        {metPlaatje && <span>{plaatje.naam}</span>}
        <input
          ref={plaatjeInvoer}
          type="file"
          hidden
          accept="image/png,image/jpeg,image/gif"
          onChange={(e) => {
            void kiesPlaatje(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      {plaatjeFout && (
        <p className="tekstopmaak-melding" role="alert">
          {t("lists.errors.pictureUnsupported")}
        </p>
      )}
      {groep("nummering", t("lists.numberFormat"))}
      {groep("niveaus", t("lists.multilevel"))}
      <Sectie titel={t("lists.numbering")}>
        <Keuze
          label={t("lists.level")}
          waarde={String(nieuwNiveau)}
          uit={!inLijst}
          opties={Array.from({ length: 9 }, (_, i) => [String(i), t("lists.levelN", { n: i + 1 })] as const)}
          wijzig={(w) => setNieuwNiveau(Number(w))}
        />
        <Keuze<Nummeren>
          label={t("lists.numberingMode")}
          waarde={nummeren}
          opties={[
            ["ongewijzigd", t("lists.asIs")],
            ["doorgaan", t("lists.continuePrevious")],
            ["opnieuw", gekozen ? t("lists.startAt") : t("lists.restartAt")],
          ]}
          wijzig={setNummeren}
        />
        <GetalVeld
          label={t("lists.startValue")}
          stap={1}
          decimalen={0}
          min={0}
          max={32767}
          uit={nummeren !== "opnieuw" || (!inLijst && !gekozen)}
          waarde={beginBij}
          wijzig={(w) => setBeginBij(w ?? 1)}
        />
        <GetalVeld
          label={t("lists.indentPerLevel")}
          eenheid="cm"
          stap={0.25}
          min={0.25}
          max={5}
          uit={!gekozen}
          waarde={inspringing}
          wijzig={(w) => {
            // Eén inspringing voor alle niveaus zet de tabel terug op die waarden.
            setInspringing(w ?? twipsNaarCm(INSPRINGING));
            setEigenMaten(null);
          }}
        />
      </Sectie>
      <Sectie titel={t("lists.levelPositions")}>
        <div className="lijst-niveaus" role="group" aria-label={t("lists.levelPositions")}>
          <span />
          <span>{t("lists.textIndent")}</span>
          <span>{t("lists.numberPosition")}</span>
          {maten.map((m, i) => (
            <Fragment key={i}>
              <span>{t("lists.levelN", { n: i + 1 })}</span>
              <GetalVeld
                label={`${t("lists.levelN", { n: i + 1 })}: ${t("lists.textIndent")}`}
                eenheid="cm"
                stap={0.25}
                min={0}
                max={40}
                uit={!gekozen}
                waarde={twipsNaarCm(m.tekst)}
                wijzig={(w) => w !== null && zetMaat(i, { tekst: cmNaarTwips(w) })}
              />
              <GetalVeld
                label={`${t("lists.levelN", { n: i + 1 })}: ${t("lists.numberPosition")}`}
                eenheid="cm"
                stap={0.25}
                min={0}
                max={40}
                uit={!gekozen}
                waarde={twipsNaarCm(m.nummer)}
                wijzig={(w) => w !== null && zetMaat(i, { nummer: cmNaarTwips(w) })}
              />
            </Fragment>
          ))}
        </div>
      </Sectie>
      <Sectie titel={t("lists.headings")}>
        <p className="tekstopmaak-melding">{t("lists.headingsHint")}</p>
        <button type="button" className="werkruimte-knop" disabled={!pakketBeschikbaar} onClick={() => koppenNummeren(true)}>
          {t("lists.numberHeadings")}
        </button>{" "}
        <button type="button" className="werkruimte-knop" disabled={!pakketBeschikbaar} onClick={() => koppenNummeren(false)}>
          {t("lists.removeHeadingNumbering")}
        </button>
      </Sectie>
      {herlaadt && (
        <p className="tekstopmaak-melding">{t("lists.reloadNotice")}</p>
      )}
      {!pakketBeschikbaar && <p className="tekstopmaak-melding">{t("lists.notAvailable")}</p>}
    </Dialoog>
  );
}
