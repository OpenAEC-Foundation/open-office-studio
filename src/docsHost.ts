import { YappDocs, yappDocs, type YappBijlagen } from "./yappDocs";
import type { HostSamen } from "./host";

/** Identiteit van één tabblad in SuperCloud Docs. Gelijke bestandsnamen mogen naast elkaar bestaan. */
export interface DocsBestand {
  id: string;
  name: string;
  version: string | number;
  readOnly?: boolean;
}

export interface DocsHost {
  initialFileId?: string;
  open(id: string): Promise<DocsBestand & { bytes: ArrayBuffer | Uint8Array }>;
  list(): Promise<{ id: string; name: string; modified: string }[]>;
  save(bytes: Uint8Array, options: { id?: string; name?: string; expectedVersion?: string | number }): Promise<DocsBestand>;
  samen?: HostSamen;
}

export function docsHost(): DocsHost | undefined {
  if (typeof window === "undefined") return undefined;
  const host = (window as Window & { openaecHost?: Partial<DocsHost> & { yapp?: YappBijlagen } }).openaecHost;
  return host && typeof host.open === "function" && typeof host.list === "function" && typeof host.save === "function"
    ? host as DocsHost : yappDocs(host?.yapp);
}

export async function openDocsBestand(host: DocsHost, id: string) {
  const { bytes, id: sleutel, name, version, readOnly } = await host.open(id);
  const byteType = Object.prototype.toString.call(bytes);
  if (sleutel !== id || !name || !geldigeVersie(version) ||
      !(byteType === "[object ArrayBuffer]" || (ArrayBuffer.isView(bytes) && byteType === "[object Uint8Array]")))
    throw new Error("Invalid Docs file");
  return { file: new File([new Uint8Array(bytes)], name), docs: { id, name, version, readOnly } };
}

function geldigeVersie(waarde: unknown) {
  return typeof waarde === "string" ? waarde.length > 0 : typeof waarde === "number" && Number.isFinite(waarde);
}

export async function bewaarDocsBestand(host: DocsHost, bestand: DocsBestand | undefined, naam: string, bytes: Uint8Array) {
  if (bestand?.readOnly) throw new Error("Read-only document");
  if (bestand && bestand.name.split(".").pop()?.toLowerCase() !== naam.split(".").pop()?.toLowerCase())
    throw new Error("Choose Save As to change the file format");
  const antwoord = await host.save(bytes.slice(), bestand ? { id: bestand.id, expectedVersion: bestand.version } : { name: naam });
  if (!antwoord?.id || !antwoord.name || !geldigeVersie(antwoord.version) || (bestand && antwoord.id !== bestand.id && !(host instanceof YappDocs)))
    throw new Error("Invalid Docs save confirmation");
  return antwoord;
}
