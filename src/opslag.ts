import { qaSaveTrace, qaSaveTraceId } from "./presentatie/saveTrace";
import type { DocsBestand } from "./docsHost";
import i18next from "./i18n/config";
import type { Werkbestand } from "./werkbestand";

/** Verwerk reeds wachtende invoer vóór het vastleggen van de opslagrevisie. */
export type Serialiseerder = (() => Promise<Uint8Array>) & {
  bereidVoor?: () => Promise<void>;
};

export type BewaarUitkomst = (
  | {
      status: "opgeslagen";
      pad: string;
      /** Na Opslaan als in het eigen formaat: het nieuwe werkbestand. */
      werkbestand?: Werkbestand;
      docs?: DocsBestand;
    }
  /** Terugschrijven kan niet (alleen-lezen, ander formaat): toon Opslaan als. */
  | { status: "opslaan-als" }
  | { status: "geëxporteerd"; pad: string }
  | { status: "geannuleerd" }
  | { status: "download" }
) & { toelichting?: string; ifcx?: import("./ifcx/dossier").IfcxBron };

type OpslagResultaat =
  | { status: "bezig" | "verouderd" }
  | {
      status: "afgerond";
      uitkomst: BewaarUitkomst;
      actueel: boolean;
      schoon: boolean;
    }
  | { status: "mislukt"; fout: string; actueel: boolean };

/** Bewaakt het document én de revisie vanaf vóór het serialiseren. */
export class DocumentOpslag {
  documentId = 0;
  private revisie = 0;
  private opgeslagenRevisie = 0;
  private actief = false;

  get bezig() {
    return this.actief;
  }

  get gewijzigd() {
    return this.revisie !== this.opgeslagenRevisie;
  }

  /** Anders dan 'schoon': ook na tussentijds opslaan blijft dit onwaar. */
  get ongewijzigdSindsOpenen() {
    return this.revisie === 0;
  }

  /** Verandert bij elke wijziging; voor herstelkopieën. */
  get versie() {
    return `${this.documentId}:${this.revisie}`;
  }

  wissel() {
    this.revisie = 0;
    this.opgeslagenRevisie = 0;
    return ++this.documentId;
  }

  wijzig(documentId: number) {
    if (documentId !== this.documentId) return false;
    this.revisie++;
    return true;
  }

  async opslaan(
    serialiseer: Serialiseerder,
    bewaar: (bytes: Uint8Array) => Promise<BewaarUitkomst>,
  ): Promise<OpslagResultaat> {
    qaSaveTrace("storage.request", this, {busy:this.actief,documentId:this.documentId,serializer:qaSaveTraceId(serialiseer)});
    if (this.actief) return { status: "bezig" };
    this.actief = true;
    const documentId = this.documentId;
    try {
      if (serialiseer.bereidVoor) {
        qaSaveTrace("storage.prepare.enter", this);
        await serialiseer.bereidVoor();
        qaSaveTrace("storage.prepare.exit", this);
      }
      if (documentId !== this.documentId) return { status: "verouderd" };
      const revisie = this.revisie;
      qaSaveTrace("storage.serialize.enter", this, {documentId,revisie});
      const bytes = await serialiseer();
      qaSaveTrace("storage.serialize.exit", this, {bytes:bytes.byteLength});
      // Een oude editor mag na een documentwissel geen opslagdialoog openen.
      if (documentId !== this.documentId) return { status: "verouderd" };
      if (!bytes.byteLength || bytes.byteLength > 100 * 1024 * 1024)
        throw new Error(i18next.t("backstage:saveResult.tooLarge"));
      qaSaveTrace("storage.write.enter", this);
      const uitkomst = await bewaar(bytes);
      qaSaveTrace("storage.write.exit", this, {status:uitkomst.status});
      const actueel = documentId === this.documentId;
      const schoon =
        uitkomst.status === "opgeslagen" && actueel && revisie === this.revisie;
      if (schoon) this.opgeslagenRevisie = revisie;
      return {
        status: "afgerond",
        uitkomst,
        actueel,
        schoon,
      };
    } catch (error) {
      qaSaveTrace("storage.error", this, {documentId,currentDocumentId:this.documentId}, error);
      return {
        status: "mislukt",
        fout: error instanceof Error ? error.message : String(error),
        actueel: documentId === this.documentId,
      };
    } finally {
      qaSaveTrace("storage.finish", this, {documentId,currentDocumentId:this.documentId});
      this.actief = false;
    }
  }
}
