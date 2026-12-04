import type { Afspraak } from "./model";

/** De records-capability van de werkplek handelt sessie, projectrechten en de ERPNext-koppeling af. */
export interface ProjectTaken {
  projects(): Promise<{ id: string; title: string }[]>;
  save(records: { kind: string; key: string; title: string; data: { description: string }; task: { end?: string; progress: number } }[],
    scope: { project: string }): Promise<{ kind: string; key: string; taskId: string | null }[]>;
}

export function projectTaken(): ProjectTaken | undefined {
  const host = (window as Window & { openaecHost?: { records?: ProjectTaken } }).openaecHost;
  return typeof host?.records?.projects === "function" && typeof host.records.save === "function" ? host.records : undefined;
}

export async function bewaarProjectTaak(host: ProjectTaken, project: string, taak: Afspraak) {
  const [antwoord] = await host.save([{
    kind: "taak", key: taak.id, title: taak.titel, data: { description: taak.notitie ?? "" },
    task: { end: taak.begin.slice(0, 10) || undefined, progress: taak.afgerond ? 100 : 0 },
  }], { project });
  if (!antwoord?.taskId || antwoord.key !== taak.id || antwoord.kind !== "taak") throw new Error("ERPNext did not confirm the task");
}
