import type { DocsBestand, DocsHost } from "./docsHost";
import { OpslagEditie, OpslagFout, type BronMetadata } from "./opslagadapter";
import { YappOpslag, type YappOpslagOpties } from "./yapp-opslag";

/** De Y-app kent de actieve sessie en de bijlagen van het geopende project of bericht. */
export interface YappBijlagen extends YappOpslagOpties {
  initialFileId: string;
  list(): ReturnType<DocsHost["list"]>;
}

function bestand(bron: BronMetadata): DocsBestand {
  return { id: bron.id, name: bron.bestandsnaam, version: bron.sha256, readOnly: !bron.kanOpslaan };
}

/** Elke bevestigde opslag is bij de Y-app een nieuwe private bijlage, met een eigen File-ID. */
export class YappDocs implements DocsHost {
  private adapter: YappOpslag;
  private edities = new Map<string, OpslagEditie>();

  constructor(private host: YappBijlagen) {
    this.adapter = new YappOpslag(host);
  }

  get initialFileId() { return this.host.initialFileId; }
  list() { return this.host.list(); }

  async open(id: string) {
    const { editie, bytes } = await OpslagEditie.open(this.adapter, id);
    const huidige = this.edities.get(id);
    if (!huidige || (!huidige.onbevestigdeOperatie && huidige.bron.sha256 !== editie.bron.sha256))
      this.edities.set(id, editie);
    return { ...bestand(editie.bron), bytes };
  }

  async save(bytes: Uint8Array, opts: { id?: string; expectedVersion?: string | number }) {
    const id = opts.id;
    if (!id) throw new OpslagFout("niet-ondersteund");
    const editie = this.edities.get(id);
    if (!editie || editie.bron.sha256 !== opts.expectedVersion) throw new OpslagFout("bronconflict");
    const { kopie } = await editie.slaOp(bytes);
    if (this.edities.get(id) === editie) this.edities.delete(id);
    this.edities.set(kopie.id, editie);
    return bestand(kopie);
  }
}

const hosts = new WeakMap<YappBijlagen, YappDocs>();
export function yappDocs(host?: YappBijlagen) {
  if (!host || typeof host.transport !== "function" || typeof host.list !== "function") return undefined;
  let docs = hosts.get(host);
  if (!docs) {
    docs = new YappDocs(host);
    hosts.set(host, docs);
  }
  return docs;
}
