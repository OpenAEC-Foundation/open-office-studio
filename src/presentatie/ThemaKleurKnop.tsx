import { useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Palette } from "lucide-react";
import { RibbonFout, type GebondenOpdracht } from "../Ribbon";
import { useEditorApi } from "../lint/editorApi";
import { huidigeIndex } from "../lint/presentatie-acties";
import { leesThemakleuren, type Themakleur } from "./themakleuren";
import { onthoudThemakeuze, type ThemaKleurNaam } from "./themakeuzes";
import "./ontwerp.css";

/**
 * Knop naast een kleuropdracht van het presentatielint: toont de kleuren van
 * het thema van de huidige dia, één klik past er een toe. De engine neemt
 * alleen een hexwaarde aan; daarom wordt onthouden dat deze waarde een
 * themakleur was, zodat een latere themawissel hem omzet (#78).
 */
export function ThemaKleuren({
  opdracht,
  naam,
  args,
}: {
  opdracht: GebondenOpdracht;
  naam: string;
  args: (kleur: string, thema: ThemaKleurNaam) => unknown;
}) {
  const { t } = useTranslation("presentation"),
    { herlaad } = useEditorApi(),
    meld = useContext(RibbonFout);
  const knop = useRef<HTMLButtonElement>(null),
    vak = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<{
    kleuren: Themakleur[];
    x: number;
    y: number;
  } | null>(null);
  const titel = `${naam} · ${t("design.themeColors")}`,
    uit = !opdracht.state.enabled || !herlaad;

  useEffect(() => {
    if (!open) return;
    const buiten = (e: MouseEvent) => {
      const doel = e.target as Node;
      if (!vak.current?.contains(doel) && !knop.current?.contains(doel))
        setOpen(null);
    };
    const toets = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
    };
    document.addEventListener("mousedown", buiten);
    document.addEventListener("keydown", toets);
    return () => {
      document.removeEventListener("mousedown", buiten);
      document.removeEventListener("keydown", toets);
    };
  }, [open]);

  async function wissel() {
    if (open) return setOpen(null);
    if (uit || !herlaad) return;
    try {
      const kleuren = leesThemakleuren(await herlaad.bytes(), huidigeIndex());
      if (!kleuren.length) return meld(t("design.themeColorsMissing"));
      const r = knop.current?.getBoundingClientRect();
      setOpen({ kleuren, x: r?.left ?? 0, y: (r?.bottom ?? 0) + 4 });
    } catch {
      meld(t("design.themeColorsMissing"));
    }
  }
  function kies(kleur: string, thema: ThemaKleurNaam) {
    setOpen(null);
    void opdracht
      .execute(args(kleur, thema) as never)
      .then((r) => {
        if (!r.ok) meld(r.failure?.message ?? t("design.errors.missing"));
        else if (herlaad) onthoudThemakeuze(herlaad, { naam: thema, kleur });
      })
      .catch((e) => meld(e instanceof Error ? e.message : String(e)));
  }
  return (
    <>
      <button
        ref={knop}
        type="button"
        className="ribbon-kleur thema-kleuren-knop"
        title={titel}
        aria-label={titel}
        aria-haspopup="true"
        aria-expanded={!!open}
        data-disabled={uit}
        disabled={uit}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => void wissel()}
      >
        <Palette size={15} strokeWidth={1.65} />
      </button>
      {open && (
        <div
          ref={vak}
          className="thema-kleuren"
          role="group"
          aria-label={t("design.themeColors")}
          style={{ left: open.x, top: open.y }}
        >
          <span>{t("design.themeColors")}</span>
          <div>
            {open.kleuren.map(({ naam: sleutel, kleur }) => (
              <button
                key={sleutel}
                type="button"
                title={`${t(`design.colors.${sleutel}`)} (${kleur})`}
                aria-label={t(`design.colors.${sleutel}`)}
                style={{ background: kleur }}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => kies(kleur, sleutel)}
              />
            ))}
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Dezelfde knop naast een kleurveld in een venster of paneel: de gekozen
 * themakleur gaat naar `kies` in plaats van naar een lintopdracht, met de
 * naam van de themakleur erbij voor wie die als themaverwijzing kan bewaren.
 */
export function ThemaKleurKeuze({
  naam,
  kies,
  uit = false,
}: {
  naam: string;
  kies: (kleur: string, thema: ThemaKleurNaam) => void;
  uit?: boolean;
}) {
  return (
    <ThemaKleuren
      naam={naam}
      args={(kleur, thema) => ({ kleur, thema })}
      opdracht={{
        label: naam,
        shortcut: null,
        state: { enabled: !uit },
        execute: async (keuze?: never) => {
          const { kleur, thema } = keuze as unknown as {
            kleur: string;
            thema: ThemaKleurNaam;
          };
          kies(kleur, thema);
          return { ok: true };
        },
      }}
    />
  );
}
