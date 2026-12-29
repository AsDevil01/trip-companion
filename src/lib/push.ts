// Phone reminders: this phone's web push subscription and which reminders to send. The server works out what's
// due and when (supabase/functions/reminders); the phone only says where to send them.
import { Platform } from 'react-native';

import { supabase } from './supabase';

export type ReminderPrefs = { go: boolean; day: boolean; travel: boolean; packing: boolean; settle: boolean };
export const DEFAULT_PREFS: ReminderPrefs = { go: true, day: true, travel: true, packing: true, settle: true };

/** 'unsupported' (old browser, or an iPhone that hasn't added the app to its Home Screen), 'blocked' (said no), 'off', 'on'. */
export type PushState = 'unsupported' | 'ios-home' | 'blocked' | 'off' | 'on';

const isIOS = () => typeof navigator !== 'undefined' && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const standalone = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);

export function pushSupported(): boolean {
  return Platform.OS === 'web' && typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!pushSupported()) return null;
  const reg = (await navigator.serviceWorker.getRegistration('/')) ?? (await navigator.serviceWorker.register('/sw.js'));
  return navigator.serviceWorker.ready.then(() => reg).catch(() => reg);
}

export async function pushState(): Promise<PushState> {
  if (!pushSupported()) return isIOS() && !standalone() ? 'ios-home' : 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

function keyBytes(b64: string): Uint8Array {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(s, (ch) => ch.charCodeAt(0));
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('reminders', { body });
  if (error) {
    let msg = error.message;
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      try {
        msg = (await ctx.json())?.message ?? msg;
      } catch {
        // keep the generic message
      }
    }
    throw new Error(msg);
  }
  return data as T;
}

/** Asks the phone for permission and saves where to send reminders. Returns the new state. */
export async function turnOnPush(): Promise<PushState> {
  const now = await pushState();
  if (now === 'unsupported' || now === 'ios-home' || now === 'blocked') return now;
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm === 'denied' ? 'blocked' : 'off';
  const reg = await registration();
  if (!reg) return 'unsupported';
  const { key } = await call<{ key: string }>({ action: 'key' });
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) as BufferSource });
  const j = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  if (!j.endpoint || !j.keys?.p256dh || !j.keys?.auth) throw new Error('This browser gave no address for reminders');
  const { error } = await supabase.rpc('save_push_subscription', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
  if (error) throw new Error(error.message);
  return 'on';
}

/** Stops reminders on this phone. */
export async function turnOffPush(): Promise<PushState> {
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
    await sub.unsubscribe().catch(() => false);
  }
  return 'off';
}

export function sendTestReminder(): Promise<{ sent: number }> {
  return call<{ sent: number }>({ action: 'test' });
}

export async function reminderPrefs(): Promise<ReminderPrefs> {
  const { data } = await supabase.from('reminder_prefs').select('go, day, travel, packing, settle').maybeSingle();
  return data ? (data as ReminderPrefs) : DEFAULT_PREFS;
}

export async function saveReminderPrefs(p: ReminderPrefs): Promise<void> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error('Sign in first');
  const { error } = await supabase.from('reminder_prefs').upsert({ user_id: u.user.id, ...p, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) throw new Error(error.message);
}
