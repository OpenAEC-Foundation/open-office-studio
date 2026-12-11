/** Serialized unchanged into the owned test page; no editor APIs or input actions. */
export function installCompletionObserver() {
  window.__writer435Completion = null;
  document.addEventListener("DOMContentLoaded", () => {
    const selector = ".tekst-plakopties-knop";
    const note = (records = []) => {
      if (window.__writer435Completion) return;
      // Mutation records retain the added subtree even if Save has since removed it.
      const recorded = records.some(record => Array.from(record.addedNodes).some(node =>
        node.nodeType === 1 && (node.matches(selector) || node.querySelector(selector))));
      if (recorded || document.querySelector(selector)) {
        window.__writer435Completion = {
          observedAt: performance.now(), wallMs: Date.now(), selector,
          via: recorded ? "addedNodes-record" : "live-query",
          timeMeaning: "observer delivery, not exact mount time",
        };
      }
    };
    const observer = new MutationObserver(note);
    observer.observe(document.documentElement, { childList: true, subtree: true });
    note();
  }, { once: true });
}
