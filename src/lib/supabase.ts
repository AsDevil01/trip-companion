import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

// Public values: the publishable key is meant to ship in the app. Row-level security protects the data.
export const SUPABASE_URL = 'https://imoawrlstbhajrtdelsi.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_nyMgN4M4vAvx6ns5_RvYDQ_95qp1DNH';

/** Hands over the guest account that public/index.html asked for while the app was downloading, if it did. */
const quickFetch: typeof fetch = async (input, init) => {
  const page = globalThis as { __guest?: Promise<Response> };
  if (page.__guest && init?.method === 'POST' && String(input).endsWith('/auth/v1/signup')) {
    const asked = page.__guest;
    page.__guest = undefined;
    const answer = await asked.catch(() => null);
    if (answer?.ok) return answer;
  }
  return fetch(input, init);
};

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  global: { fetch: quickFetch },
  auth: {
    storage: Platform.OS === 'web' ? undefined : AsyncStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: Platform.OS === 'web',
    flowType: 'pkce',
  },
});

/** Turns Supabase and function errors into one short sentence people can act on. */
export function niceError(e: unknown): string {
  const raw = (e as { message?: string })?.message ?? String(e ?? '');
  if (/invalid input syntax for type uuid/i.test(raw)) return 'This link is missing a piece. Ask for it again, or open the trip from Trips.';
  if (/fetch|network|Failed to fetch/i.test(raw)) return "Can't reach the server. Check your connection and try again.";
  if (/quota|429|limit/i.test(raw)) return 'The AI is busy right now. Try again in a minute.';
  if (/JWT|session|auth/i.test(raw)) return 'Your session expired. Reload the page and try again.';
  return raw.length > 160 ? raw.slice(0, 157) + '…' : raw || 'Something went wrong.';
}
