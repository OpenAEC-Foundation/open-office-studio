/**
 * De desktopapp: daar gaan verzoeken naar een agendaserver via een opdracht van
 * de schil, omdat het inhoudsbeleid de webview alleen de eigen herkomst toestaat.
 */
export function isDesktop() {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

/** Roept een opdracht van de schil aan. */
export async function roep<T>(opdracht: string, argumenten?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(opdracht, argumenten);
}
