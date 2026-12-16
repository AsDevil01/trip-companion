import type { PostHog } from 'posthog-js';

// PostHog project key and host are public by design (they only allow sending events).
const KEY = 'phc_tVR8qGbZhNfz7TmeZjedGSGRdMGZFAaQ5g99zVZKR6ki';
const HOST = 'https://us.i.posthog.com';

let started = false;
// The PostHog library (about 50 KB zipped) loads after the first screen is up, so it never slows the start.
// Calls made before it arrives wait in this queue.
let posthog: PostHog | null = null;
const queue: ((p: PostHog) => void)[] = [];
const run = (fn: (p: PostHog) => void) => (posthog ? fn(posthog) : queue.push(fn));

export function initAnalytics(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  const load = () =>
    import('posthog-js')
      .then((m) => {
        const ph = m.posthog;
        setup(ph);
        posthog = ph;
        queue.splice(0).forEach((fn) => fn(ph));
      })
      .catch(() => {});
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  setTimeout(() => (w.requestIdleCallback ? w.requestIdleCallback(load, { timeout: 4000 }) : load()), 2500);
}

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

export function setConsent(on: boolean): void {
  initAnalytics();
  run((ph) => (on ? ph.opt_in_capturing() : ph.opt_out_capturing()));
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
