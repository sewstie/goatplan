declare global {
  interface Window {
    umami?: {
      track: (name: string, data?: Record<string, string | number>) => void;
    };
  }
}

export type AnalyticsEvent =
  | "schedules_generated"
  | "plan_saved"
  | "share_link_created"
  | "ics_exported"
  | "degree_opened"
  | "degree_major_requested";

type EventData = Record<string, string | number>;

const WAIT_MS = 10_000;
const POLL_MS = 250;

let waiting: [AnalyticsEvent, EventData | undefined][] = [];
let poll: ReturnType<typeof setInterval> | undefined;

/** Sends the waiting events once Umami is there, or drops them when it never comes. */
function sendWaiting(started: number) {
  if (!window.umami && Date.now() - started < WAIT_MS) return;
  clearInterval(poll);
  poll = undefined;
  const events = waiting;
  waiting = [];
  for (const [event, data] of events) window.umami?.track(event, data);
}

/**
 * Sends a named event to Umami analytics.
 *
 * Does nothing when:
 * - The site ID isn't configured (NEXT_PUBLIC_UMAMI_WEBSITE_ID is empty)
 * - The app isn't running in production
 *
 * Events sent before the Umami script loads wait up to 10 seconds for it, then are dropped,
 * so a blocked or failing script never affects the app.
 */
export function track(event: AnalyticsEvent, data?: EventData): void {
  try {
    if (!process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID) return;
    if (process.env.NODE_ENV !== "production") return;
    if (window.umami) return window.umami.track(event, data);
    waiting.push([event, data]);
    if (poll) return;
    const started = Date.now();
    poll = setInterval(() => {
      try {
        sendWaiting(started);
      } catch {
        // A failing script must never affect the app.
      }
    }, POLL_MS);
  } catch {
    // A blocked or failing script must never affect the app.
  }
}
