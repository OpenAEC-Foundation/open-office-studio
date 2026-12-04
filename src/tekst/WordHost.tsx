/**
 * Altijd gemonteerde host van de Word-functies (W4) in een tekst-editor:
 * het zoekvenster en Ga naar (#29), de tabel- en afbeeldingsvensters (#48,
 * #49), afbeeldingen die op het document worden gesleept (#17), en de aanmelding van die vensters bij het rechtermuismenu
 * (src/tekst/menu/opdrachten.ts). Alleen de zichtbare editor meldt aan.
 */
import { useContext, useEffect } from "react";
import { RibbonFout } from "../Ribbon";
import { useEditorApi, useEditorZichtbaar, zichtbaarElement } from "../lint/editorApi";
import { volgEngineVensters } from "./gedeeld/enginevenster";
import { meldOpdrachtAan } from "./menu/opdrachten";
import { openVenster, sluitVenster, useOpenVenster } from "./gedeeld/vensters";
import { fout } from "./gedeeld/engine";
import { ZoekHost } from "./zoeken/ZoekPaneel";
import { TabelVenster, openTekstNaarTabel, splitsHuidigeTabel } from "./tabel/TabelIndeling";
import { kolommenGelijk } from "./tabel/opdrachten";
import { AfbeeldingVenster, kiesNieuweAfbeelding, leesBeeld } from "./afbeelding/AfbeeldingGroepen";
import { neergezetteBeelden, zetBeeldenNeer } from "./afbeelding/neerzetten";
import { alsRasterbeeld } from "./afbeelding/svgNaarPng";
import { beeldNeerzetten } from "../neerzetBeelden";
import { MarkeringVoorbeeld, WijzigingenPaneel, wijzigingenWinkel } from "./wijzigingen/Wijzigingen";
import { usePaneelStaat } from "./zoeken/paneelstaat";
import { VergelijkVenster, neemPaneelVerzoek } from "./wijzigingen/VergelijkVenster";

/** Opdrachten die het rechtermuismenu via de registry kan aanroepen. */
export const MENU_OPDRACHTEN = [
  "tabel.rij",
  "tabel.marges",
  "tabel.sorteren",
  "tabel.kolommenGelijk",
  "tabel.naarTekst",
  "tabel.splitsen",
  "tabel.tekstNaarTabel",
  "afbeelding.bijsnijden",
  "afbeelding.alt",
  "afbeelding.positie",
  "afbeelding.wijzigen",
] as const;

export function WordHost() {
  const apis = useEditorApi();
  const api = apis.tekst;
  const meld = useContext(RibbonFout);
  const zichtbaar = useEditorZichtbaar();
  const open = useOpenVenster(api);
  const wijzigingen = wijzigingenWinkel.gebruik(api);
  const zoeken = usePaneelStaat(api).zoeken;
  const recent = { apis, meld };

  useEffect(() => {
    if (!zichtbaar) return;
    const doe = (taak: () => unknown) => () => {
      try {
        const uit = taak();
        if (uit instanceof Promise) uit.catch((e) => recent.meld(fout(e)));
      } catch (e) {
        recent.meld(fout(e));
      }
    };
    const afmelden = [
      meldOpdrachtAan("tabel.rij", doe(() => openVenster(api, "tabel.rij"))),
      meldOpdrachtAan("tabel.marges", doe(() => openVenster(api, "tabel.marges"))),
      meldOpdrachtAan("tabel.sorteren", doe(() => openVenster(api, "tabel.sorteren"))),
      meldOpdrachtAan("tabel.naarTekst", doe(() => openVenster(api, "tabel.naarTekst"))),
      meldOpdrachtAan("tabel.kolommenGelijk", doe(() => kolommenGelijk(api()))),
      meldOpdrachtAan("tabel.splitsen", doe(() => splitsHuidigeTabel(api()))),
      meldOpdrachtAan("tabel.tekstNaarTabel", doe(() => openTekstNaarTabel(api(), api))),
      meldOpdrachtAan("afbeelding.bijsnijden", doe(() => openVenster(api, "afbeelding.bijsnijden"))),
      meldOpdrachtAan("afbeelding.alt", doe(() => openVenster(api, "afbeelding.alt"))),
      meldOpdrachtAan("afbeelding.positie", doe(() => openVenster(api, "afbeelding.positie"))),
      meldOpdrachtAan("afbeelding.wijzigen", doe(() => kiesNieuweAfbeelding(api, recent.meld))),
    ];
    return () => afmelden.forEach((weg) => weg());
  }, [zichtbaar, api, apis.herlaad]);

  // Een afbeelding op het document slepen voegt haar in op die plek (#17);
  // andere bestanden opent de werkruimte zoals altijd.
  useEffect(() => {
    if (!zichtbaar) return;
    const neemtAan = (doel: EventTarget | null) =>
      doel instanceof Element &&
      !!doel.closest(".office-tekst .docx-editor__viewport") &&
      !doel.closest("[hidden], [inert]") &&
      !!api()?.commands.getState("insertImage").enabled;
    const zet = (punt: { x: number; y: number }, bestanden: File[]) =>
      void Promise.all(bestanden.map(async (bestand) => ({ naam: bestand.name, ...(await leesBeeld(await alsRasterbeeld(bestand))) })))
        .then((beelden) => zetBeeldenNeer(api(), punt, beelden))
        .then(() => api()?.focus())
        .catch((error) => recent.meld(fout(error)));
    const los = (e: DragEvent) => {
      const bestanden = neemtAan(e.target) ? neergezetteBeelden([...(e.dataTransfer?.files ?? [])]) : null;
      if (!bestanden) return;
      // De werkruimte slaat een drop over die hier al is afgehandeld.
      e.preventDefault();
      zet({ x: e.clientX, y: e.clientY }, bestanden);
    };
    document.addEventListener("drop", los, true);
    // Desktopapp: de schil meldt het punt, de beelden komen via de werkruimte.
    const meldAf = beeldNeerzetten.meldAan((punt) =>
      neemtAan(document.elementFromPoint(punt.x, punt.y)) ? (bestanden) => zet(punt, bestanden) : null,
    );
    return () => {
      document.removeEventListener("drop", los, true);
      meldAf();
    };
  }, [zichtbaar, api]);

  // Enginevensters (Cel splitsen, Eigenschappen, Koppeling) krijgen de focus,
  // zodat Esc en Tab erin werken.
  useEffect(() => {
    if (!zichtbaar) return;
    const wortel = zichtbaarElement<HTMLElement>(".office-tekst");
    return wortel ? volgEngineVensters(wortel) : undefined;
  }, [zichtbaar]);

  // Het resultaat van Versies vergelijken opent met het deelvenster Wijzigingen.
  useEffect(() => {
    if (neemPaneelVerzoek()) wijzigingenWinkel.zet(api, { paneel: true });
  }, [api]);

  const sluit = () => {
    sluitVenster(api);
    requestAnimationFrame(() => api()?.focus());
  };
  return (
    <>
      <ZoekHost />
      {zichtbaar && wijzigingen.paneel && !zoeken && <WijzigingenPaneel />}
      {zichtbaar && <MarkeringVoorbeeld />}
      {zichtbaar && wijzigingen.vergelijken && (
        <VergelijkVenster
          sluit={() => {
            wijzigingenWinkel.zet(api, { vergelijken: false });
            requestAnimationFrame(() => api()?.focus());
          }}
        />
      )}
      {zichtbaar && open?.id.startsWith("tabel.") && <TabelVenster key={open.id} id={open.id} gegevens={open.gegevens} sluit={sluit} />}
      {zichtbaar && open?.id.startsWith("afbeelding.") && <AfbeeldingVenster key={open.id} id={open.id} sluit={sluit} />}
    </>
  );
}
