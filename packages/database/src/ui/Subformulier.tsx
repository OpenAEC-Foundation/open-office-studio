/**
 * Subformulier in een formulier: de rijen van een gerelateerde tabel bij het
 * huidige record, als bewerkbaar raster. Bewerken loopt via dezelfde
 * werkkopie-aanroepen als het tabelraster (`wijzig`, `voegToe`, `verwijder`).
 */
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus, Trash2 } from "lucide-react";
import type { TabelSchema, Waarde, Werkkopie } from "../werkkopie/contract.ts";
import { bewerkbaar, bewerkTekst, leesbareFout, leesInvoer } from "./invoer.ts";
import { koppelWaarden, subformulierQuery, type Subformulier as Definitie } from "./formulier-logica.ts";
import { useDialogen } from "./Dialoog.tsx";

export function Subformulier({
  werkkopie,
  definitie,
  schema,
  ouder,
  onGewijzigd,
}: {
  werkkopie: Werkkopie;
  definitie: Definitie;
  /** Schema van de gerelateerde tabel; null als die niet (meer) bestaat. */
  schema: TabelSchema | null;
  /** Bewaarde waarden van het huidige record van het formulier. */
  ouder: Record<string, Waarde>;
  onGewijzigd: () => void;
}) {
  const { t } = useTranslation("database");
  const dialogen = useDialogen();
  const [rijen, setRijen] = useState<{ rowid: number | null; waarden: Waarde[] }[]>([]);
  const [nieuw, setNieuw] = useState<Record<string, string>>({});
  const [fout, setFout] = useState("");
  const koppel = koppelWaarden(definitie, ouder);
  // Tekstsleutel: het raster volgt het record van het formulier, niet elke hertekening.
  const sleutel = koppel ? JSON.stringify(definitie.koppeling.map((k) => String(koppel[k.kind]))) : null;
  const veld = (naam: string) => schema?.velden.find((v) => v.naam.toLowerCase() === naam.toLowerCase()) ?? null;
  const vast = !schema;

  const laad = useCallback(async () => {
    const sql = subformulierQuery(definitie);
    if (!sql || !koppel) return setRijen([]);
    try {
      const r = await werkkopie.query(sql, { parameters: definitie.koppeling.map((k) => koppel[k.kind]), limiet: 5000 });
      setRijen(r.rijen.map((waarden, i) => ({ rowid: r.bron?.rowids[i] ?? null, waarden })));
      setFout("");
    } catch (e) {
      setRijen([]);
      setFout(t("tableView.rowsReadFailed", { error: leesbareFout(e) }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [werkkopie, definitie, sleutel]);

  useEffect(() => {
    setNieuw({});
    void laad();
  }, [laad]);

  async function voer(actie: () => Promise<void>) {
    let melding = "";
    try {
      await actie();
      onGewijzigd();
    } catch (e) {
      melding = leesbareFout(e);
    }
    await laad();
    setFout(melding);
  }

  function wijzig(rowid: number, naam: string, tekst: string, oud: string) {
    const v = veld(naam);
    if (!v || tekst === oud) return;
    const r = leesInvoer(tekst, v);
    if (!r.ok) return setFout(r.fout);
    void voer(() => werkkopie.wijzig(definitie.tabel, rowid, { [v.naam]: r.waarde }));
  }

  function voegToe() {
    if (!koppel) return;
    const waarden: Record<string, Waarde> = {};
    for (const naam of definitie.velden) {
      const v = veld(naam);
      const tekst = nieuw[naam] ?? "";
      if (!v || !bewerkbaar(v.soort) || (!tekst.trim() && !v.verplicht)) continue;
      const r = leesInvoer(tekst, v);
      if (!r.ok) return setFout(r.fout);
      waarden[v.naam] = r.waarde;
    }
    // De koppelvelden als laatste: een nieuwe rij hoort altijd bij dit record.
    void voer(async () => {
      await werkkopie.voegToe(definitie.tabel, { ...waarden, ...koppel });
      setNieuw({});
    });
  }

  async function verwijder(rowid: number) {
    const ja = await dialogen.bevestig({
      titel: t("tableView.deleteRow.title"),
      tekst: `${t("tableView.deleteRow.text", { table: definitie.tabel })} ${t("tableView.deleteRow.workingCopy")}`,
      ja: t("common:delete"),
      gevaarlijk: true,
    });
    if (ja) void voer(() => werkkopie.verwijder(definitie.tabel, rowid));
  }

  return (
    <fieldset className="database-subformulier">
      <legend>{definitie.label || definitie.tabel}</legend>
      {fout && (
        <p className="melding fout" role="alert">
          {fout}
        </p>
      )}
      {!koppel ? (
        <p className="muted">{t("form.subformSaveFirst")}</p>
      ) : (
        <div className="table-wrap">
          <table aria-label={t("tableView.gridLabel", { table: definitie.label || definitie.tabel })}>
            <thead>
              <tr>
                {definitie.velden.map((naam) => (
                  <th key={naam} scope="col">
                    {naam}
                  </th>
                ))}
                <th scope="col">
                  <span className="sr-only">{t("formDesigner.actions")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rijen.map((rij, i) => (
                <tr key={rij.rowid ?? `r${i}`}>
                  {definitie.velden.map((naam, k) => {
                    const v = veld(naam);
                    const tekst = bewerkTekst(rij.waarden[k], v?.soort ?? null);
                    return (
                      <td key={naam}>
                        <input
                          // Na het herladen toont de cel weer de bewaarde waarde.
                          key={tekst}
                          aria-label={t("form.subformCell", { field: naam, row: i + 1 })}
                          defaultValue={tekst}
                          readOnly={vast || rij.rowid === null || !v || !bewerkbaar(v.soort)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") e.currentTarget.blur();
                          }}
                          onBlur={(e) => rij.rowid !== null && wijzig(rij.rowid, naam, e.currentTarget.value, tekst)}
                        />
                      </td>
                    );
                  })}
                  <td className="database-rij-acties">
                    <button
                      type="button"
                      aria-label={t("form.subformDeleteRow", { row: i + 1 })}
                      disabled={vast || rij.rowid === null}
                      onClick={() => rij.rowid !== null && void verwijder(rij.rowid)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
              {!vast && (
                <tr>
                  {definitie.velden.map((naam) => {
                    const v = veld(naam);
                    return (
                      <td key={naam}>
                        <input
                          aria-label={t("form.subformCell", { field: naam, row: rijen.length + 1 })}
                          disabled={!v || !bewerkbaar(v.soort)}
                          placeholder={v?.soort === "autonummer" ? t("tableView.automatic") : v?.soort === "datum" ? t("tableView.datePlaceholder") : undefined}
                          value={nieuw[naam] ?? ""}
                          onChange={(e) => setNieuw({ ...nieuw, [naam]: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") voegToe();
                          }}
                        />
                      </td>
                    );
                  })}
                  <td className="database-rij-acties">
                    <button type="button" aria-label={t("tableView.addRow")} title={t("tableView.addRow")} onClick={voegToe}>
                      <Plus size={14} />
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </fieldset>
  );
}
