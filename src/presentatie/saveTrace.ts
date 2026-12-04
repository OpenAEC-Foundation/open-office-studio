/** QA-only source for a NOT-APPLIED, explicitly enabled research build. */
type Scalar = string | number | boolean | null;
type Entry = { seq: number; at: number; stage: string; owner: string | null; fields: Record<string, Scalar>; error?: { name: string; message: string; stack: string } };
export function createSaveTrace(enabled: boolean, maximumEntries = 512, maximumBytes = 1024 * 1024) {
  const rows: Entry[] = [], ids = new WeakMap<object, string>();
  let serial = 0, bytes = 0, lost = 0, stopped = false, lossReason: string | null = null;
  function id(value: unknown): string | null {
    if (!enabled || value === null || (typeof value !== "object" && typeof value !== "function")) return null;
    const object = value as object;
    let result = ids.get(object);
    if (!result) { result = `o${++serial}`; ids.set(object, result); }
    return result;
  }
  function record(stage: string, owner: unknown, fields: Record<string, Scalar> = {}, error?: unknown) {
    if (!enabled) return;
    if (stopped) { lost++; return; }
    try {
      const clean: Record<string, Scalar> = {};
      for (const [key, value] of Object.entries(fields)) {
        if (!(value === null || ["string", "number", "boolean"].includes(typeof value))) throw new Error("non-scalar trace field");
        clean[key] = value;
      }
      const row: Entry = { seq: rows.length + 1, at: performance.now(), stage, owner: id(owner), fields: clean };
      if (error !== undefined || stage === "error" || stage.endsWith(".error")) {
        // Full stack, never a sliced 'successful' stack. Fixture-only research scope.
        const e = error as { name?: unknown; message?: unknown; stack?: unknown } | null;
        const stack = e?.stack;
        if (typeof stack !== "string" || !stack.trim()) {
          lost++; stopped = true; lossReason = "TRACE_STACK_UNAVAILABLE"; return;
        }
        row.error = { name: typeof e?.name === "string" ? e.name : typeof error,
          message: typeof e?.message === "string" ? e.message : String(error),
          stack };
      }
      const size = new TextEncoder().encode(JSON.stringify(row)).byteLength;
      if (rows.length >= maximumEntries || bytes + size > maximumBytes) { lost++; stopped = true; lossReason = "TRACE_CAPACITY_EXCEEDED"; return; }
      rows.push(row); bytes += size;
    } catch { lost++; stopped = true; lossReason = "TRACE_OBSERVER_READ_FAILED"; } // Observer failure cannot replace a product result/error.
  }
  function read() {
    return { schema: "issue403-save-trace-v1", enabled, complete: enabled && !stopped && lost === 0,
      lost, stopped, lossReason, bytes, rows: rows.map(row => ({ ...row, fields: { ...row.fields }, ...(row.error ? { error: { ...row.error } } : {}) })) };
  }
  return Object.freeze({ id, record, read });
}

const active = import.meta.env.VITE_PPTX_SAVE_TRACE === "1";
const trace = createSaveTrace(active);
export const qaSaveTrace = trace.record;
export const qaSaveTraceId = trace.id;
if (active && typeof window !== "undefined") {
  // Read-only QA retrieval, no write/reset/injection endpoint or network transport.
  Object.defineProperty(window, "__OOS_QA_SAVE_TRACE__", { configurable: false, enumerable: false,
    writable: false, value: Object.freeze({ read: trace.read }) });
}
