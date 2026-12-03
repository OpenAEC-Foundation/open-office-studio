import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Soort } from "../editors";
import { bijWijziging, eigenSjablonen, haalSjabloon, laadCatalogus, sjabloonTaal, type Catalogus, type EigenSjabloon } from "./catalogus";
import { bewaarStandaard, standaardNaam, volgStandaarden, wisStandaard, MAX_SJABLOON_BYTES, STANDAARD_MODULES } from "./standaard";
import "./standaard.css";

const MODULE = { docx: "tekst", xlsx: "rekenblad", pptx: "presentatie" } as const;
const EXT = { docx: ["dotx", "docx"], xlsx: ["xltx", "xlsx"], pptx: ["potx", "pptx"] } as const;
type Samenvatting = { naam: string | null; fout: boolean };

/** Only defaults: reuses existing template sources without adding a gallery. */
export function StandaardSjablonen({ soorten = STANDAARD_MODULES, bezig = false }: { soorten?: readonly Soort[]; bezig?: boolean }) {
  const { t, i18n } = useTranslation(["defaultTemplates", "common"]);
  const id = useId();
  const [catalogus, setCatalogus] = useState<Catalogus | null>(null);
  const [eigen, setEigen] = useState<EigenSjabloon[]>([]);
  const [status, setStatus] = useState<Partial<Record<Soort, Samenvatting>>>({});
  const [wacht, setWacht] = useState(false);
  const [bericht, setBericht] = useState<{ tekst: string; fout: boolean } | null>(null);

  useEffect(() => {
    let actief = true, ronde = 0;
    laadCatalogus().then(data => { if (actief) setCatalogus(data); }).catch(() => {});
    const ververs = () => {
      const eigenRonde = ++ronde;
      void Promise.all(STANDAARD_MODULES.map(async soort => [soort, await standaardNaam(soort)] as const)).then(rows => {
        if (actief && eigenRonde === ronde) setStatus(Object.fromEntries(rows));
      });
      void eigenSjablonen().then(rows => { if (actief) setEigen(rows); });
    };
    ververs();
    const stop = volgStandaarden(ververs);
    const stopEigen = bijWijziging(ververs);
    window.addEventListener("focus", ververs);
    return () => { actief = false; stop(); stopEigen(); window.removeEventListener("focus", ververs); };
  }, []);
  const taal = sjabloonTaal(i18n.language, catalogus?.talen ?? ["en"]);
  const naam = (r: Record<string, string>) => r[taal] ?? r.en ?? Object.values(r)[0] ?? "";

  async function stelIn(soort: Soort, label: string, lees: () => Promise<Uint8Array>) {
    setWacht(true); setBericht(null);
    try { await bewaarStandaard(soort, label, await lees()); setBericht({ tekst: t("saved", { name: label }), fout: false }); }
    catch { setBericht({ tekst: t("saveFailed"), fout: true }); }
    finally { setWacht(false); }
  }
  function kiesBestand(soort: Soort) {
    const veld = document.createElement("input"); veld.type = "file";
    veld.accept = EXT[soort].map(ext => `.${ext}`).join(",");
    veld.onchange = () => {
      const file = veld.files?.[0]; if (!file) return;
      const ext = file.name.split(".").pop()?.toLowerCase();
      if (!ext || !(EXT[soort] as readonly string[]).includes(ext) || !file.size || file.size > MAX_SJABLOON_BYTES) {
        setBericht({ tekst: t("unsupported"), fout: true }); return;
      }
      void stelIn(soort, file.name, async () => new Uint8Array(await file.arrayBuffer()));
    };
    veld.click();
  }
  async function wissen(soort: Soort) {
    setWacht(true); setBericht(null);
    try { await wisStandaard(soort); setBericht({ tekst: t("cleared", { module: t(`common:modules.${MODULE[soort]}`) }), fout: false }); }
    catch { setBericht({ tekst: t("saveFailed"), fout: true }); }
    finally { setWacht(false); }
  }

  return <section className="standaard-sjablonen" aria-labelledby={`${id}-titel`}>
    <h3 id={`${id}-titel`}>{t("title")}</h3>
    <p>{t("snapshot")}</p>
    <p className="standaard-formaten">{t("formats")}</p>
    {soorten.map(soort => {
      const module = t(`common:modules.${MODULE[soort]}`), huidige = status[soort];
      const uit = bezig || wacht || !huidige;
      return <div className="standaard-rij" key={soort}>
        <div><strong>{module}</strong><span>{!huidige ? t("loading") : huidige.fout ? t("unreadable") : huidige.naam ?? t("blank")}</span></div>
        <label><span className="standaard-keuzelabel">{t("choose", { module })}</span>
          <select aria-label={t("choose", { module })} disabled={uit} value="" onChange={event => {
            const value = event.target.value;
            const mine = eigen.find(s => `mine:${s.id}` === value && s.soort === soort);
            const bundled = catalogus?.sjablonen.find(s => `bundled:${s.id}` === value && s.soort === soort);
            if (mine) void stelIn(soort, mine.naam, async () => mine.bytes);
            else if (bundled) void stelIn(soort, naam(bundled.naam), () => haalSjabloon(bundled, taal));
          }}>
            <option value="">{t("select")}</option>
            <optgroup label={t("bundled")}>{catalogus?.sjablonen.filter(s => s.soort === soort).map(s => <option key={s.id} value={`bundled:${s.id}`}>{naam(s.naam)}</option>)}</optgroup>
            <optgroup label={t("mine")}>{eigen.filter(s => s.soort === soort).map(s => <option key={s.id} value={`mine:${s.id}`}>{s.naam}</option>)}</optgroup>
          </select>
        </label>
        <button type="button" className="office-knop" disabled={uit} onClick={() => kiesBestand(soort)} aria-label={t("fileFor", { module })}>{t("file")}</button>
        <button type="button" className="office-knop" disabled={uit || (!huidige?.naam && !huidige?.fout)} onClick={() => void wissen(soort)} aria-label={t("clearFor", { module })}>{t("clear")}</button>
      </div>;
    })}
    {bericht && <p role={bericht.fout ? "alert" : "status"}>{bericht.tekst}</p>}
  </section>;
}
