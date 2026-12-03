import {
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Copy, ClipboardPaste } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Actie, RibbonFout } from "../../Ribbon";
import { useEditorApi, useEditorZichtbaar } from "../../lint/editorApi";
import { huidigeIndex, geselecteerdeVorm } from "../../lint/presentatie-acties";
import { Dialoog } from "../../werkruimte/Dialoog";
import { leesKlembordTekst } from "../../klembord";
import {
  actueleGrafiek,
  isGrafiekKopie,
  leesGrafiekKopie,
  maakGrafiekKopie,
  plakGrafiekKopie,
  plakGrafiekKopieDocx,
} from "../kopie";
import {
  leesGrafiek,
  leesThemakleuren,
  lijstGrafieken,
  type GrafiekVerwijzing,
} from "../documenten";
import { rasterUitModel } from "../model";
import { GrafiekVenster } from "./GrafiekVenster";
import { herstelPlek, leesPlek } from "../../tekst/pagina/ui/engine";
import { planNaHerladen } from "../../tekst/pagina/ui/staat";

async function schrijf(tekst: string) {
  if ("__TAURI_INTERNALS__" in window) {
    const { writeText } = await import("@tauri-apps/plugin-clipboard-manager");
    await writeText(tekst);
  } else await navigator.clipboard.writeText(tekst);
}
/** Of de plakgebeurtenis voor de grafiekluisteraar is: niet in velden of vensters, wel in de tekstinvoer van Tekst. */
export function plakDoelToegestaan(doel: EventTarget | null, formaat: "xlsx" | "pptx" | "docx") {
  if (!(doel instanceof Element)) return true;
  if (doel.closest('[role="dialog"]')) return false;
  if (formaat === "docx" && doel.classList.contains("paged-editor__yrs-input")) return true;
  return !doel.closest('input,textarea,[contenteditable="true"]');
}
/** Afzonderlijke bediening; de drie apps blijven dezelfde grafiekeditor gebruiken. */
export function GrafiekOverdracht({
  formaat,
  bediening = true,
  tekstBewerkbaar = true,
}: {
  formaat: "xlsx" | "pptx" | "docx";
  bediening?: boolean;
  /** Tekst: of het document nu te bewerken is (alleen-lezen of wijzigingen bijhouden). */
  tekstBewerkbaar?: boolean;
}) {
  const { t } = useTranslation("charts"),
    apis = useEditorApi(),
    zichtbaar = useEditorZichtbaar(),
    meld = useContext(RibbonFout);
  const { herlaad, presentatie: pptx, rekenblad: xlsx } = apis;
  const live = useRef(apis);
  live.current = apis;
  const [kopie, setKopie] = useState<{
    grafieken: GrafiekVerwijzing[];
    keuze: number;
  } | null>(null);
  const [plakvenster, setPlakvenster] = useState<React.ReactNode>(null);
  const [laden, setLaden] = useState(false);
  const diaBewerkbaar = useSyncExternalStore(
    (l) => pptx?.commands.subscribe(l) ?? (() => {}),
    () => pptx?.commands.getState("insertSlide").enabled ?? false,
  );
  const bewerkbaar =
    formaat === "docx" ? tekstBewerkbaar && !!herlaad : diaBewerkbaar;
  const fout = (e: unknown) =>
    meld(e instanceof Error ? e.message : t("transfer.invalid"));
  async function openKopie() {
    if (!herlaad || laden) return;
    setLaden(true);
    try {
      const bytes = await herlaad.bytes(),
        grafieken = lijstGrafieken(bytes, formaat);
      if (!grafieken.length) throw new Error(t("transfer.empty"));
      const id = apis.grafiekSelectie?.lees(),
        vorm = pptx ? geselecteerdeVorm(pptx)?.vorm.sourceId : null;
      const paraId =
        formaat === "docx"
          ? apis.tekst()?.getSelectionInfo()?.paraId?.toUpperCase()
          : undefined;
      const index = grafieken.findIndex((g) =>
        formaat === "xlsx"
          ? `${g.houderPad}#${g.ankerIndex}` === id
          : formaat === "docx"
            ? !!paraId && g.paraId?.toUpperCase() === paraId
            : g.dia === huidigeIndex() && g.vormId === vorm,
      );
      setKopie({ grafieken, keuze: Math.max(0, index) });
    } catch (e) {
      fout(e);
    } finally {
      setLaden(false);
    }
  }
  /** Tekst: plakken na de alinea met de cursor, zoals Grafiek invoegen. */
  async function plakDocx(tekst?: string) {
    const reloader = herlaad;
    if (!reloader || !bewerkbaar) return;
    // Plek nu vastleggen: het venster neemt de focus over.
    const selectie = apis.tekst()?.getSelectionInfo();
    try {
      const bytes = await reloader.bytes();
      const inhoud = tekst ?? (await leesKlembordTekst()),
        gelezen = leesGrafiekKopie(inhoud);
      if (live.current.herlaad !== reloader)
        throw new Error(t("transfer.changed"));
      setPlakvenster(
        <GrafiekVenster
          modus="insert"
          begin={gelezen.model}
          waarschuwingen={gelezen.waarschuwingen}
          themakleuren={leesThemakleuren(bytes)}
          gegevens={{ soort: "blad", raster: rasterUitModel(gelezen.model) }}
          sluit={() => {
            setPlakvenster(null);
            live.current.tekst()?.focus();
          }}
          bevestig={async ({ model }) => {
            if (live.current.herlaad !== reloader)
              throw new Error(t("transfer.changed"));
            const editor = live.current.tekst();
            const plek = editor ? await leesPlek(editor) : null;
            const actueel = await reloader.bytes();
            const r = plakGrafiekKopieDocx(
              actueel,
              inhoud,
              { paraId: selectie?.paraId, alineaTekst: selectie?.paragraphText },
              model,
            );
            setPlakvenster(null);
            // De grafiek komt ná de alinea met de cursor: de cursor blijft daar.
            if (editor && plek)
              planNaHerladen(reloader, (n) => herstelPlek(n, { ...plek, pagina: 0 }, "begin"), editor);
            reloader.vervang(r.bytes, { paraId: r.paraId });
          }}
        />,
      );
    } catch (e) {
      fout(e);
    }
  }
  async function plak(tekst?: string) {
    if (formaat === "docx") return plakDocx(tekst);
    if (!herlaad || !pptx || !bewerkbaar) return;
    const owner = pptx,
      reloader = herlaad,
      dia = huidigeIndex();
    try {
      const bytes = await reloader.bytes();
      const versie = owner.handle.version();
      const inhoud = tekst ?? (await leesKlembordTekst()),
        gelezen = leesGrafiekKopie(inhoud);
      if (live.current.presentatie !== owner)
        throw new Error(t("transfer.changed"));
      setPlakvenster(
        <GrafiekVenster
          modus="insert"
          begin={gelezen.model}
          waarschuwingen={gelezen.waarschuwingen}
          themakleuren={leesThemakleuren(bytes)}
          gegevens={{ soort: "blad", raster: rasterUitModel(gelezen.model) }}
          sluit={() => setPlakvenster(null)}
          bevestig={async ({ model }) => {
            if (
              live.current.presentatie !== owner ||
              owner.handle.version() !== versie ||
              !owner.commands.getState("insertSlide").enabled
            )
              throw new Error(t("transfer.changed"));
            const actueel = await reloader.bytes();
            if (owner.handle.version() !== versie)
              throw new Error(t("transfer.changed"));
            const r = plakGrafiekKopie(actueel, inhoud, dia, model);
            setPlakvenster(null);
            reloader.vervang(r.bytes, { dia });
          }}
        />,
      );
    } catch (e) {
      fout(e);
    }
  }
  useEffect(() => {
    if (bediening || formaat === "xlsx" || !zichtbaar) return;
    if (formaat === "pptx" ? !pptx : !herlaad) return;
    const onPaste = (e: ClipboardEvent) => {
      if (e.defaultPrevented || !plakDoelToegestaan(e.target, formaat)) return;
      const inhoud = e.clipboardData?.getData("text/plain") ?? "";
      if (!isGrafiekKopie(inhoud)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      void plak(inhoud);
    };
    window.addEventListener("paste", onPaste, true);
    return () => window.removeEventListener("paste", onPaste, true);
  }, [bediening, formaat, zichtbaar, pptx, herlaad, bewerkbaar]);
  return (
    <>
      {bediening && (
        <div className="ribbon-stapel">
          <Actie
            naam={t("transfer.copy")}
            icoon={Copy}
            disabled={!herlaad || laden}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => void openKopie()}
          />
          {formaat !== "xlsx" && (
            <Actie
              naam={t("transfer.paste")}
              icoon={ClipboardPaste}
              disabled={!herlaad || !bewerkbaar}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => void plak()}
            />
          )}
        </div>
      )}
      {kopie && (
        <KopieVenster
          grafieken={kopie.grafieken}
          begin={kopie.keuze}
          sluit={() => setKopie(null)}
          doe={async (g) => {
            if (!herlaad) throw new Error(t("transfer.changed"));
            const bytes = await herlaad.bytes();
            if (
              !lijstGrafieken(bytes, formaat).some(
                (n) =>
                  n.chartPad === g.chartPad &&
                  n.houderPad === g.houderPad &&
                  n.rid === g.rid,
              )
            )
              throw new Error(t("transfer.changed"));
            const gelezen = leesGrafiek(bytes, g.chartPad),
              model =
                formaat === "xlsx" && xlsx
                  ? await actueleGrafiek(xlsx, gelezen.model)
                  : gelezen.model;
            await schrijf(maakGrafiekKopie(bytes, formaat, g.chartPad, model));
            setKopie(null);
          }}
        />
      )}
      {plakvenster}
    </>
  );
}
/** Blijft gemonteerd als het tabblad Invoegen sluit; verborgen documenten luisteren niet mee. */
export function GrafiekPlakListener({
  formaat = "pptx",
  tekstBewerkbaar,
}: {
  formaat?: "pptx" | "docx";
  tekstBewerkbaar?: boolean;
}) {
  return (
    <GrafiekOverdracht
      formaat={formaat}
      bediening={false}
      tekstBewerkbaar={tekstBewerkbaar}
    />
  );
}
function KopieVenster({
  grafieken,
  begin,
  sluit,
  doe,
}: {
  grafieken: GrafiekVerwijzing[];
  begin: number;
  sluit: () => void;
  doe: (g: GrafiekVerwijzing) => Promise<void>;
}) {
  const { t } = useTranslation("charts"),
    [keuze, setKeuze] = useState(begin),
    [bezig, setBezig] = useState(false),
    [melding, setMelding] = useState("");
  return (
    <Dialoog
      titel={t("transfer.copy")}
      sluit={() => {
        if (!bezig) sluit();
      }}
      acties={
        <>
          <button className="werkruimte-knop" disabled={bezig} onClick={sluit}>
            {t("common:cancel")}
          </button>
          <button
            className="werkruimte-knop is-primair"
            disabled={bezig}
            onClick={() => {
              setBezig(true);
              setMelding("");
              void doe(grafieken[keuze])
                .catch((e) =>
                  setMelding(
                    e instanceof Error ? e.message : t("transfer.invalid"),
                  ),
                )
                .finally(() => setBezig(false));
            }}
          >
            {t("transfer.copy")}
          </button>
        </>
      }
    >
      <p>{t("transfer.help")}</p>
      <label>
        {t("transfer.choose")}
        <select
          aria-label={t("transfer.choose")}
          disabled={bezig}
          value={keuze}
          onChange={(e) => setKeuze(Number(e.target.value))}
        >
          {grafieken.map((g, i) => (
            <option key={i} value={i}>
              {g.titel || g.naam}
              {g.bladNaam
                ? ` — ${g.bladNaam}`
                : g.dia !== undefined
                  ? ` — ${t("transfer.slide", { number: g.dia + 1 })}`
                  : ""}
            </option>
          ))}
        </select>
      </label>
      {melding && <p role="alert">{melding}</p>}
    </Dialoog>
  );
}
