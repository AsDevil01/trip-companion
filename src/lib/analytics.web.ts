import { posthog } from 'posthog-js';

// PostHog project key and host are public by design (they only allow sending events).
const KEY = 'phc_tVR8qGbZhNfz7TmeZjedGSGRdMGZFAaQ5g99zVZKR6ki';
const HOST = 'https://us.i.posthog.com';

let started = false;

export function initAnalytics(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  posthog.init(KEY, {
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
  });
}

export function setConsent(on: boolean): void {
  initAnalytics();
  if (on) posthog.opt_in_capturing();
  else posthog.opt_out_capturing();
}

export function track(event: string, props?: Record<string, unknown>): void {
  if (!started) return;
  posthog.capture(event, props);
}

export function identify(id: string, props?: Record<string, unknown>): void {
  if (!started) return;
  posthog.identify(id, props);
}

export function screen(path: string, params?: Record<string, unknown>): void {
  if (!started) return;
  posthog.capture('$pageview', { $current_url: window.location.href, screen: path, ...params });
}

export function resetAnalytics(): void {
  if (!started) return;
  posthog.reset();
}
