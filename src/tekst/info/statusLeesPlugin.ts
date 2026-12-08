/** Eén uitsluitend lezende plug-in per editor, gekoppeld aan diens eigen sessie. */
import { defineDocxPlugin, type DocxEditorRef, type DocxPluginContext } from "@betteroffice/docx-react";
import { leesAlleAlineas } from "../gedeeld/engine";
import { leesStatusGroepen, type StatusLeesKoppeling } from "./statusLeesgroepen";

type Context = DocxPluginContext<Record<string, never>>;
type Koppeling = StatusLeesKoppeling & { huidige: () => DocxEditorRef | null };
const koppelingen = new WeakMap<object, Koppeling>();
const selectiemelders = new WeakMap<object, Set<() => void>>();

/** De plug-in meldt ook een verschoven bereik met dezelfde opmaak. */
export function volgStatusSelectie(sessie: object, meld: () => void) {
  const melders = selectiemelders.get(sessie) ?? new Set<() => void>();
  selectiemelders.set(sessie, melders);
  melders.add(meld);
  return () => { melders.delete(meld); };
}

export const STATUS_LEES_PLUGIN = "openaec-statuslezing";

export function maakStatusLeesPlugin(huidige: () => DocxEditorRef | null) {
  let hadBereik = false;
  let eigen: Koppeling | null = null;
  const verwijder = (k: Koppeling) => {
    if (koppelingen.get(k.sessie) === k) koppelingen.delete(k.sessie);
    if (eigen === k) eigen = null;
  };
  const koppel = (context: Context) => {
    const sessie = huidige()?.getEditorRef()?.getYrsSession();
    if (!sessie || context.lifetimeSignal.aborted) return;
    if (eigen?.sessie === sessie && eigen.generatie === context.snapshot.generation &&
        eigen.context.lifetimeSignal === context.lifetimeSignal) {
      eigen.context = context;
      return;
    }
    if (eigen) verwijder(eigen);
    hadBereik = false;
    const k: Koppeling = { context, sessie, generatie: context.snapshot.generation, huidige };
    eigen = k;
    koppelingen.set(sessie, k);
    context.onCleanup(() => verwijder(k));
  };
  return defineDocxPlugin<Record<string, never>>({
    id: STATUS_LEES_PLUGIN,
    createState: () => ({}),
    initialize: koppel,
    onEvent(context, event) {
      koppel(context);
      if (event.type !== "selection-change" || !eigen || eigen.context !== context || context.lifetimeSignal.aborted) return;
      const bereik = event.selection.displayRange;
      const heeftBereik = !!bereik && bereik.from !== bereik.to;
      if (heeftBereik || hadBereik) selectiemelders.get(eigen.sessie)?.forEach(meld => meld());
      hadBereik = heeftBereik;
    },
  });
}

/** Zonder gekoppelde plug-in blijft de bestaande openbare leesroute bruikbaar. */
export async function leesStatusAlineas(ref: DocxEditorRef, signal: AbortSignal) {
  if (signal.aborted) return null;
  const sessie = ref.getEditorRef()?.getYrsSession();
  if (!sessie) return null;
  const k = koppelingen.get(sessie);
  if (!k) {
    const alineas = await leesAlleAlineas(ref);
    return signal.aborted ? null : alineas;
  }
  const alineas = await leesStatusGroepen(k, k.huidige, undefined, signal);
  return !signal.aborted && koppelingen.get(sessie) === k ? alineas : null;
}
