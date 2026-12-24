import type { Session, User } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { identify, resetAnalytics, track } from './analytics';
import { clearSaved } from './offline';
import { getItem, setItem } from './storage';
import { niceError, supabase, SUPABASE_KEY, SUPABASE_URL } from './supabase';

export type Profile = { id: string; name: string | null; home_city: string | null; taste: Taste };
/** How you like to travel; every field optional. Trip AI starts new plans from this. */
export type Taste = { food?: 'veg' | 'any' | null; pace?: 'relaxed' | 'packed' | null; modes?: ('bus' | 'train' | 'flight' | 'drive' | 'cab')[]; budget?: number | null; notes?: string | null };

type AuthCtx = {
  ready: boolean;
  user: User | null;
  session: Session | null;
  isGuest: boolean;
  profile: Profile | null;
  problem: string | null;
  /** True once Google sign-in is switched on in Supabase. */
  googleEnabled: boolean;
  setName: (name: string) => Promise<void>;
  setHomeCity: (city: string) => Promise<void>;
  /** What Trip AI remembers about how you like to travel (shown and edited in You). */
  setTaste: (taste: Taste) => Promise<void>;
  signInWithGoogle: (returnTo?: string) => Promise<string | null>;
  /** Guest: puts an email on this account (Supabase emails a link and code), so the trips are kept and can be opened anywhere. */
  saveWithEmail: (email: string) => Promise<string | null>;
  /** Another phone or browser: emails a link and code that open the account already saved to this email. */
  emailSignIn: (email: string) => Promise<string | null>;
  /** Types the code from that email: 'save' for the first, 'signin' for the second. */
  verifyEmailCode: (email: string, code: string, kind: 'save' | 'signin') => Promise<string | null>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);
/** Your name, city and tastes, kept on this device so the app opens as yours without waiting for the server. */
const PROFILE = 'tc.profile.v1';

function redirectTo(returnTo?: string) {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return window.location.origin + (returnTo ?? window.location.pathname);
  return Linking.createURL(returnTo ?? '/');
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState<string | null>(() => {
    // Errors from a Google round trip come back in the address bar.
    if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
    const q = new URLSearchParams(window.location.search + '&' + window.location.hash.replace(/^#/, ''));
    const err = q.get('error_description');
    if (!err) return null;
    return /already/i.test(err) ? 'That Google account already has its own trips here. Use "Sign in instead" on the You tab.' : err;
  });
  const started = useRef(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);

  // What was changed here since the app opened: it shows at once, and a slow answer from the server doesn't undo it.
  const changed = useRef<Partial<Profile>>({});
  const loadProfile = useCallback(async (u: User | null) => {
    if (!u) return setProfile(null);
    const mineOver = (p: Profile): Profile => (changed.current.id === p.id ? { ...p, ...changed.current } : p);
    const { data, error } = await supabase.from('profiles').select('id,name,home_city,taste').eq('id', u.id).maybeSingle();
    if (data) setProfile(mineOver(data as Profile));
    // No answer (no signal): keep what we have, here or saved on this device, rather than a blank profile.
    else if (error) {
      const mine = await getItem<Profile | null>(PROFILE, null);
      setProfile((p) => p ?? (mine?.id === u.id ? mine : { id: u.id, name: (u.user_metadata?.name as string) ?? null, home_city: null, taste: {} }));
    } else {
      const name = (u.user_metadata?.full_name as string) ?? (u.user_metadata?.name as string) ?? null;
      const { data: made } = await supabase.from('profiles').upsert({ id: u.id, name }).select('id,name,home_city,taste').single();
      setProfile(mineOver((made as Profile) ?? { id: u.id, name, home_city: null, taste: {} }));
    }
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    // Clean a returning Google error out of the address bar (it was read into `problem` above).
    if (Platform.OS === 'web' && typeof window !== 'undefined' && /error_description=/.test(window.location.search + window.location.hash)) {
      window.history.replaceState(null, '', window.location.pathname);
    }

    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (s?.user && (event === 'SIGNED_IN' || event === 'USER_UPDATED' || event === 'INITIAL_SESSION')) {
        identify(s.user.id, { guest: !!s.user.is_anonymous, email_domain: s.user.email?.split('@')[1] });
        loadProfile(s.user);
      }
    });

    // Only offer Google sign-in once it is switched on in Supabase.
    fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } })
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => setGoogleEnabled(!!s?.external?.google))
      .catch(() => {});

    (async () => {
      const { data } = await supabase.auth.getSession();
      let s = data.session;
      if (s) {
        // Back again: show the app at once with the profile saved on this device, and check with the server meanwhile.
        const mine = await getItem<Profile | null>(PROFILE, null);
        const known = mine?.id === s.user.id;
        if (known) {
          setProfile((p) => p ?? mine);
          setSession(s);
          setReady(true);
        }
        // A saved session for an account that no longer exists (deleted test data) would fail every save. Start over
        // as a new guest; a network error keeps the session.
        const [{ error: gone }] = await Promise.all([supabase.auth.getUser(), loadProfile(s.user)]);
        if (gone && (gone.status === 401 || gone.status === 403 || /does not exist|not found/i.test(gone.message))) {
          setReady(false);
          setProfile(null);
          await supabase.auth.signOut({ scope: 'local' });
          await clearSaved();
          s = null;
        } else {
          setSession(s);
          setReady(true);
          return;
        }
      }
      if (!s) {
        // Everyone starts as a guest so they can plan right away. Google sign-in later keeps the same trips.
        const { data: anon, error } = await supabase.auth.signInAnonymously();
        if (error) {
          setProblem(
            /disabled/i.test(error.message)
              ? 'Guest sign-in is switched off right now. Please try again a little later.'
              : "Couldn't connect. Check your internet and reload the page.",
          );
        }
        s = anon?.session ?? null;
        if (s) track('guest_started');
      }
      setSession(s);
      // A new guest has nothing saved yet: no need to wait for the server to say so (the profile is made as they
      // sign in, just below onAuthStateChange above).
      if (s) setProfile((p) => p ?? { id: s.user.id, name: null, home_city: null, taste: {} });
      setReady(true);
    })();

    return () => sub.subscription.unsubscribe();
  }, [loadProfile]);

  const kept = useRef(false);
  useEffect(() => {
    if (profile || kept.current) void setItem(PROFILE, profile);
    kept.current = !!profile;
  }, [profile]);

  const user = session?.user ?? null;

  /** Shows a change to the profile at once and saves it behind that; if it can't be saved, it goes back and says why. */
  const change = useCallback(
    async (patch: Partial<Profile>) => {
      if (!user) return;
      const before = profile;
      changed.current = { ...(changed.current.id === user.id ? changed.current : {}), ...patch, id: user.id };
      setProfile((p) => ({ ...(p ?? { id: user.id, name: null, home_city: null, taste: {} }), ...patch }));
      const { error } = await supabase.from('profiles').update(patch).eq('id', user.id);
      if (!error) return;
      const back = Object.fromEntries(Object.keys(patch).map((k) => [k, before?.[k as keyof Profile] ?? (k === 'taste' ? {} : null)])) as Partial<Profile>;
      changed.current = { ...changed.current, ...back };
      setProfile((p) => (p ? { ...p, ...back } : p));
      throw new Error(niceError(error));
    },
    [user, profile],
  );

  const value = useMemo<AuthCtx>(
    () => ({
      ready,
      user,
      session,
      isGuest: !!user?.is_anonymous,
      profile,
      problem,
      googleEnabled,
      refreshProfile: () => loadProfile(user),
      setName: async (name) => {
        await change({ name: name.trim().slice(0, 60) });
        track('name_set');
      },
      setHomeCity: (city) => change({ home_city: city }),
      setTaste: async (taste) => {
        await change({ taste });
        track('ai_memory_saved', { keys: Object.keys(taste).filter((k) => taste[k as keyof Taste] != null && taste[k as keyof Taste] !== '').length });
      },
      signInWithGoogle: async (returnTo) => {
        track('google_sign_in_started', { guest: !!user?.is_anonymous });
        const options = { redirectTo: redirectTo(returnTo) };
        if (user?.is_anonymous) {
          // Turns the guest into a Google account, keeping every trip they made.
          const { error } = await supabase.auth.linkIdentity({ provider: 'google', options });
          if (!error) return null;
          if (!/manual linking|disabled/i.test(error.message)) return niceError(error);
        }
        const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options });
        return error ? niceError(error) : null;
      },
      saveWithEmail: async (email) => {
        track('email_save_started');
        const { error } = await supabase.auth.updateUser({ email: email.trim().toLowerCase() }, { emailRedirectTo: redirectTo('/you') });
        if (error) track('email_failed', { step: 'save', reason: error.code ?? error.message.slice(0, 60) });
        return error ? emailError(error.message, error.code) : null;
      },
      emailSignIn: async (email) => {
        track('email_sign_in_started', { guest: !!user?.is_anonymous });
        const { error } = await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: false, emailRedirectTo: redirectTo('/you') } });
        if (error) track('email_failed', { step: 'signin', reason: error.code ?? error.message.slice(0, 60) });
        return error ? emailError(error.message, error.code) : null;
      },
      verifyEmailCode: async (email, code, kind) => {
        const { data, error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.replace(/\D/g, ''), type: kind === 'save' ? 'email_change' : 'email' });
        if (error) return error.code === 'otp_expired' || /expired|invalid/i.test(error.message) ? 'That code didn’t work. It may have expired, so ask for a new email.' : emailError(error.message, error.code);
        track(kind === 'save' ? 'email_saved' : 'email_signed_in');
        if (data.session) {
          setSession(data.session);
          await loadProfile(data.session.user);
        }
        return null;
      },
      signOut: async () => {
        track('signed_out');
        await clearSaved();
        await supabase.auth.signOut();
        resetAnalytics();
        const { data } = await supabase.auth.signInAnonymously();
        setSession(data.session ?? null);
        await loadProfile(data.session?.user ?? null);
      },
    }),
    [ready, user, session, profile, problem, googleEnabled, loadProfile, change],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Email errors from Supabase, in words people can act on. */
function emailError(raw: string, code?: string): string {
  if (code === 'email_address_invalid' || /email address .* is invalid/i.test(raw)) return 'That email address can’t get mail. Check the spelling and try again.';
  if (code === 'otp_disabled' || /signups not allowed/i.test(raw)) return 'No trips are saved to that email yet. Check the spelling, or save this phone’s trips to it first.';
  if (code === 'email_exists' || code === 'user_already_exists') return 'That email already has saved trips. Use “Sign in instead” to open them.';
  if (code === 'over_email_send_rate_limit') return 'Too many emails just now. Wait a minute, then try again.';
  if (code === 'email_address_not_authorized' || /not authorized/i.test(raw)) return 'Email sign-in isn’t open to everyone yet, so this address can’t get the email. Try again in a few days.';
  if (/already (been )?registered|already exists|already in use/i.test(raw)) return 'That email already has saved trips. Use “Sign in instead” to open them.';
  if (/signups not allowed|user not found|not found/i.test(raw)) return 'No trips are saved to that email yet. Check the spelling, or save this phone’s trips to it first.';
  if (/rate limit|too many|seconds/i.test(raw)) return 'Too many emails just now. Wait a minute, then try again.';
  if (/invalid.*email|valid email/i.test(raw)) return 'That doesn’t look like an email address.';
  return niceError({ message: raw });
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}
