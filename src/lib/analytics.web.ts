import type { PostHog } from 'posthog-js';

// PostHog project key and host are public by design (they only allow sending events).
const KEY = 'phc_tVR8qGbZhNfz7TmeZjedGSGRdMGZFAaQ5g99zVZKR6ki';
const HOST = 'https://us.i.posthog.com';

let started = false;
/** null until the saved answer has been read; then whether this person said yes. */
let agreed: boolean | null = null;
// The PostHog library (about 130 KB zipped) is only fetched once someone has agreed to be recorded, and then after the
// first screen is up, so it never slows the start. Calls made before it arrives wait in this queue; after a no, they're dropped.
let posthog: PostHog | null = null;
let fetching = false;
const queue: ((p: PostHog) => void)[] = [];
const run = (fn: (p: PostHog) => void) => {
  if (posthog) fn(posthog);
  else if (agreed !== false && queue.length < 80) queue.push(fn);
};

export function initAnalytics(): void {
  if (typeof window !== 'undefined') started = true;
}

function fetchLibrary(): void {
  if (fetching) return;
  fetching = true;
  const load = () =>
    import('posthog-js')
      .then((m) => {
        const ph = m.posthog;
        setup(ph);
        posthog = ph;
        if (agreed) agree(ph);
        queue.splice(0).forEach((fn) => fn(ph));
      })
      .catch(() => {
        fetching = false;
      });
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  setTimeout(() => (w.requestIdleCallback ? w.requestIdleCallback(load, { timeout: 4000 }) : load()), 2500);
}
const agree = (ph: PostHog) => {
  if (!ph.has_opted_in_capturing()) ph.opt_in_capturing();
};

function setup(ph: PostHog): void {
  ph.init(KEY, {
    api_host: HOST,
    person_profiles: 'always',
    capture_pageview: false, // screens are sent by the router listener with clean names
    capture_pageleave: true,
    autocapture: true,
    opt_out_capturing_by_default: true, // nothing is sent until the person taps OK on the notice
    session_recording: {
      maskAllInputs: true,
      maskTextSelector: '[data-ph-mask]',
    },
    persistence: 'localStorage+cookie',
    // Links can carry things that aren't ours to send (a pay link's UPI ID, an invite code): keep only the page path.
    before_send: (e) => {
      if (!e?.properties) return e;
      for (const k of Object.keys(e.properties)) {
        const v = e.properties[k];
        if (typeof v === 'string' && /url|referrer/i.test(k) && /^https?:\/\//.test(v)) e.properties[k] = v.replace(/[?#].*$/, '');
      }
      return e;
    },
  });
}

/** What the person said about being recorded. `false` also covers "not asked yet": nothing is fetched or kept. */
export function setConsent(on: boolean): void {
  initAnalytics();
  agreed = on;
  if (!on) {
    queue.length = 0;
    posthog?.opt_out_capturing();
  } else if (posthog) agree(posthog);
  else fetchLibrary();
}

export function track(event: string, props?: Record<string, unknown>): void {
  if (!started) return;
  run((ph) => ph.capture(event, props));
}

export function identify(id: string, props?: Record<string, unknown>): void {
  if (!started) return;
  run((ph) => ph.identify(id, props));
}

export function screen(path: string, params?: Record<string, unknown>): void {
  if (!started) return;
  const url = window.location.href;
  run((ph) => ph.capture('$pageview', { $current_url: url, screen: path, ...params }));
}

/** No screen recording on pages that show someone else's payment details. */
export function pauseRecording(): void {
  if (!started) return;
  run((ph) => ph.stopSessionRecording());
}

export function resetAnalytics(): void {
  if (!started) return;
  run((ph) => ph.reset());
}
