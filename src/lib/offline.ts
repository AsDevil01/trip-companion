// Working without signal: the app keeps a copy of your trips on this device, and a small service worker keeps the
// app's own files, so the plan, tickets, Today and money still open on a bus or a hill with no network.
// Nothing here leaves the device. Signing out clears it.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';

import { getItem, setItem } from './storage';

const TRIP = 'tc.saved.trip.';
const LIST = 'tc.saved.trips';
const RECENT = 'tc.saved.recent';
const PACK = 'tc.saved.packing.';
/** How many trips to keep on the device: the ones opened most recently. */
const KEEP = 5;

export type Saved<T> = { data: T; at: string };

/** True when the error is "no connection" rather than a real answer from the server. */
export function isOffline(e: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const m = (e as { message?: string })?.message ?? String(e ?? '');
  return /fetch|network|reach the server|timed? ?out/i.test(m);
}

type Bundle = { messages: unknown[] } & Record<string, unknown>;

export async function saveTrip<T extends Bundle>(id: string, b: T): Promise<void> {
  // The chat can be long; the latest 60 messages are plenty to read offline.
  const slim = { ...b, messages: b.messages.slice(-60) };
  await setItem<Saved<T>>(TRIP + id, { data: slim as T, at: new Date().toISOString() });
  const recent = (await getItem<string[]>(RECENT, [])).filter((x) => x !== id);
  recent.unshift(id);
  for (const old of recent.slice(KEEP)) await Promise.all([AsyncStorage.removeItem(TRIP + old), AsyncStorage.removeItem(PACK + old)]).catch(() => {});
  await setItem(RECENT, recent.slice(0, KEEP));
}

export const savedTrip = <T,>(id: string) => getItem<Saved<T> | null>(TRIP + id, null);

/** The trip's packing list, kept with the trip so it opens without signal. */
export const savePacking = <T,>(id: string, data: T) => setItem<Saved<T>>(PACK + id, { data, at: new Date().toISOString() });
export const savedPacking = <T,>(id: string) => getItem<Saved<T> | null>(PACK + id, null);

export const saveTrips = <T,>(list: T[]) => setItem<Saved<T[]>>(LIST, { data: list, at: new Date().toISOString() });
export const savedTrips = <T,>() => getItem<Saved<T[]> | null>(LIST, null);

/** Removes every saved trip from this device (on sign-out). */
export async function clearSaved(): Promise<void> {
  const recent = await getItem<string[]>(RECENT, []);
  await Promise.all([...recent.map((id) => AsyncStorage.removeItem(TRIP + id)), ...recent.map((id) => AsyncStorage.removeItem(PACK + id)), AsyncStorage.removeItem(LIST), AsyncStorage.removeItem(RECENT)].map((p) => p.catch(() => {})));
}

/** "7:05 AM today", "yesterday, 9:10 PM", "12 Dec, 9:10 PM" */
export function savedAt(iso: string): string {
  const d = new Date(iso);
  const t = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase();
  const day = (x: Date) => x.toDateString();
  const now = new Date();
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (day(d) === day(now)) return `${t} today`;
  if (day(d) === day(y)) return `yesterday, ${t}`;
  return `${d.getDate()} ${d.toLocaleString('en-IN', { month: 'short' })}, ${t}`;
}

/** Starts the service worker that keeps the app's files on the device (web, live site only). */
export function startOfflineWorker(): void {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  if (/^(localhost|127\.)/.test(location.hostname)) return;
  const go = () => navigator.serviceWorker.register('/sw.js').catch(() => {});
  if (document.readyState === 'complete') go();
  else window.addEventListener('load', go, { once: true });
}

/** How many of the app's files are saved for offline use, or null when that can't be told. */
export function offlineFiles(): Promise<number | null> {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !navigator.serviceWorker?.controller) return Promise.resolve(null);
  return new Promise((resolve) => {
    const done = (e: MessageEvent) => {
      if (e.data?.type !== 'tc-status') return;
      navigator.serviceWorker.removeEventListener('message', done);
      resolve(Number(e.data.files) || 0);
    };
    navigator.serviceWorker.addEventListener('message', done);
    navigator.serviceWorker.controller!.postMessage('tc-status');
    setTimeout(() => {
      navigator.serviceWorker.removeEventListener('message', done);
      resolve(null);
    }, 2000);
  });
}

/** Runs when someone comes back to the app after a while in another one, or with the phone locked. */
export function onReturn(cb: () => void, away = 2000): () => void {
  let left = 0;
  const sub = AppState.addEventListener('change', (s) => {
    if (s !== 'active') left = left || Date.now();
    else {
      if (left && Date.now() - left > away) cb();
      left = 0;
    }
  });
  return () => sub?.remove();
}

/** Whether the device says it is online, kept current. */
export function onConnection(cb: (online: boolean) => void): () => void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return () => {};
  const on = () => cb(true);
  const off = () => cb(false);
  window.addEventListener('online', on);
  window.addEventListener('offline', off);
  return () => {
    window.removeEventListener('online', on);
    window.removeEventListener('offline', off);
  };
}
