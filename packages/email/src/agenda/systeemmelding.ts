/**
 * Herinneringen als melding van het besturingssysteem (#97), naast de melding
 * in de app. De schil heeft geen eigen meldingsroute; de webview van de
 * desktopapp en de browser kennen allebei de Notification API. Toestemming wordt
 * alleen gevraagd na een handeling van de gebruiker (een afspraak met een
 * herinnering bewaren), want browsers weigeren een vraag zonder aanleiding.
 */

type Meldingen = {
  permission: NotificationPermission;
  requestPermission: () => Promise<NotificationPermission>;
  new (titel: string, opties?: NotificationOptions): unknown;
};

function api(): Meldingen | null {
  const n = (globalThis as { Notification?: Meldingen }).Notification;
  return typeof n === "function" ? n : null;
}

/** Vraagt toestemming als die nog niet is gegeven of geweigerd; true als meldingen mogen. */
export async function vraagMeldingToestemming(): Promise<boolean> {
  const n = api();
  if (!n) return false;
  if (n.permission !== "default") return n.permission === "granted";
  try {
    return (await n.requestPermission()) === "granted";
  } catch {
    return false;
  }
}

/** Toont een melding van het systeem als dat mag; false als het niet kan of niet mag. */
export function toonSysteemmelding(titel: string, tekst: string, sleutel?: string): boolean {
  const n = api();
  if (!n || n.permission !== "granted") return false;
  try {
    new n(titel, { body: tekst, ...(sleutel ? { tag: sleutel } : {}) });
    return true;
  } catch {
    return false;
  }
}
