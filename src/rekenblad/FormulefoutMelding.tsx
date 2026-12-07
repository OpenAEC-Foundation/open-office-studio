import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { TriangleAlert } from "lucide-react";
import type { XlsxEditorApi } from "@betteroffice/xlsx-react";
import { leesFormulefout, toonFoutcode, type Formulefout } from "./formulefouten";

export function FormulefoutMelding({
  api,
  sheetId,
  row,
  col,
}: {
  api: XlsxEditorApi;
  sheetId: string;
  row: number;
  col: number;
}) {
  const { t, i18n } = useTranslation("spreadsheet");
  const cel = `${sheetId}:${row}:${col}`;
  const [status, zetStatus] = useState<{ api: XlsxEditorApi; cel: string; fout: Formulefout | null } | null>(null);
  useEffect(() => {
    const ververs = () => {
      const fout = leesFormulefout(api.handle, sheetId, row, col);
      zetStatus(oud =>
        oud?.api === api && oud.cel === cel &&
        oud.fout?.soort === fout?.soort && oud.fout?.waarde === fout?.waarde
          ? oud : { api, cel, fout },
      );
    };
    ververs();
    return api.handle.onUpdate(ververs);
  }, [api, cel, sheetId, row, col]);
  // Een live-regio mag op het nieuwe blad geen melding van de vorige cel aankondigen.
  const fout = status?.api === api && status.cel === cel ? status.fout : null;
  const titel = fout ? t(`formulaErrors.${fout.soort}.title`) : "";
  const uitleg = fout ? t(`formulaErrors.${fout.soort}.help`) : "";
  return (
    <>
      <span className="visueel-verborgen" role="status" aria-atomic="true" data-testid="xlsx-formula-error-status">
        {fout ? `${fout.cel}: ${titel}. ${uitleg}` : ""}
      </span>
      {fout && (
        <details
          className="rekenblad-formulefout"
          key={`${cel}:${fout.soort}`}
          onKeyDown={e => {
            if (e.key !== "Escape" || !e.currentTarget.open) return;
            e.preventDefault();
            e.stopPropagation();
            e.currentTarget.open = false;
            e.currentTarget.querySelector("summary")?.focus();
          }}
        >
          <summary
            aria-label={t("formulaErrors.explain", { cell: fout.cel, error: titel })}
            title={`${fout.cel}: ${titel} — ${uitleg}`}
          >
            <TriangleAlert size={16} aria-hidden="true" />
            <span>
              {fout.soort === "cycle" || fout.soort === "limited"
                ? titel
                : toonFoutcode(fout.waarde, i18n.resolvedLanguage ?? i18n.language)}
            </span>
          </summary>
          <div>
            <strong>{fout.cel}: {titel}</strong>
            <p>{uitleg}</p>
          </div>
        </details>
      )}
    </>
  );
}
