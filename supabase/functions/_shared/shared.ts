// Shared helpers for the AI edge functions: CORS, auth, quota and a Gemini client that
// finds a working free-tier model on its own.
import { createClient, SupabaseClient, User } from 'npm:@supabase/supabase-js@2';

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

export function fail(message: string, status = 400) {
  return json({ error: 'failed', message }, status);
}

export function admin(): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
}

/** Checks the caller's session. Returns the user and a client that acts as them (row-level security applies). */
export async function caller(req: Request): Promise<{ user: User; db: SupabaseClient } | null> {
  const auth = req.headers.get('Authorization') ?? '';
  const token = auth.replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const url = Deno.env.get('SUPABASE_URL')!;
  const key = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? '';
  const db = createClient(url, key, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });
  const { data, error } = await admin().auth.getUser(token);
  if (error || !data.user) return null;
  return { user: data.user, db };
}

const DAILY_LIMIT = Number(Deno.env.get('AI_DAILY_LIMIT') ?? '40');

/** A simple per-person daily cap so one tester can't use up the shared free AI quota. */
export async function underQuota(userId: string): Promise<boolean> {
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await admin().from('ai_calls').select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('created_at', since);
  return (count ?? 0) < DAILY_LIMIT;
}

export async function logCall(userId: string, fn: string, ok: boolean) {
  await admin().from('ai_calls').insert({ user_id: userId, fn, ok });
}

// ---------- Gemini ----------
const API = 'https://generativelanguage.googleapis.com/v1beta';
let cache: { flash: string[]; lite: string[] } | null = null;

const version = (n: string) => parseFloat((/gemini-(\d+(?:\.\d+)?)/.exec(n) ?? [])[1] ?? '0');

async function models(key: string) {
  if (cache) return cache;
  const out = { flash: [] as string[], lite: [] as string[] };
  try {
    const res = await fetch(`${API}/models?pageSize=200`, { headers: { 'x-goog-api-key': key } });
    if (res.ok) {
      const data = await res.json();
      const names: string[] = (data.models ?? [])
        .filter((m: { supportedGenerationMethods?: string[] }) => (m.supportedGenerationMethods ?? []).includes('generateContent'))
        .map((m: { name: string }) => String(m.name).replace(/^models\//, ''));
      const textModel = (n: string) => !/image|tts|audio|live|embed|vision|thinking|robotics|computer|native/.test(n);
      const stable = names.filter((n) => /^gemini-\d+(\.\d+)?-flash(-lite)?$/.test(n));
      const any = names.filter((n) => /^gemini-\d+(\.\d+)?-flash/.test(n) && textModel(n));
      out.flash = (stable.filter((n) => !n.endsWith('-lite')).length ? stable.filter((n) => !n.endsWith('-lite')) : any.filter((n) => !/lite/.test(n))).sort((a, b) => version(b) - version(a));
      out.lite = (stable.filter((n) => n.endsWith('-lite')).length ? stable.filter((n) => n.endsWith('-lite')) : any.filter((n) => /lite/.test(n))).sort((a, b) => version(b) - version(a));
    }
  } catch {
    // fall through to known names
  }
  if (!out.flash.length) out.flash = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-2.5-flash'];
  if (!out.lite.length) out.lite = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-flash-lite'];
  cache = out;
  return out;
}

function stripFences(t: string) {
  return t.replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/i, '').trim();
}

export type Part = { text: string } | { inlineData: { mimeType: string; data: string } };

type Opts = {
  system: string;
  parts: Part[];
  schema: Record<string, unknown>;
  tier?: 'flash' | 'lite';
  maxTokens?: number;
  temperature?: number;
  /** Give up after this long (default 130 s; edge functions stop at 150 s). */
  deadlineMs?: number;
  /** Start the backup tier after this long (default 15 s for lite, 25 s for flash). */
  hedgeMs?: number;
  /** Stop waiting for one model after this long and try the next (default 75 s). */
  attemptMs?: number;
};

type Kind = 'quota' | 'busy' | 'gone' | 'bad';

class AIError extends Error {
  constructor(message: string, readonly kind: Kind = 'bad') {
    super(message);
  }
}

/** Every model a chain tried, with why each failed. */
class ChainError extends Error {
  constructor(readonly errors: AIError[], label: string) {
    super(errors.map((e) => e.message).join(' | ') || `${label}: nothing tried`);
  }
}

/** Models that answered "not found" (retired, or not offered to this key). Skipped from then on. */
const gone = new Set<string>();

/** One model, trying the newer structured-output field names first and older ones if the request shape is refused. */
async function ask<T>(key: string, model: string, opts: Opts, stop: AbortSignal, deadline: number): Promise<{ model: string; data: T }> {
  let last = '';
  for (const variant of [0, 1, 2]) {
    const generationConfig: Record<string, unknown> = { temperature: opts.temperature ?? 0.6, maxOutputTokens: opts.maxTokens ?? 8192 };
    if (variant === 0) generationConfig.responseFormat = { text: { mimeType: 'APPLICATION_JSON', schema: opts.schema } };
    else if (variant === 1) {
      generationConfig.responseMimeType = 'application/json';
      generationConfig.responseJsonSchema = opts.schema;
    } else generationConfig.responseMimeType = 'application/json';
    // Quick answers: little hidden reasoning before the JSON.
    if (variant < 2) generationConfig.thinkingConfig = /gemini-2\./.test(model) ? { thinkingBudget: 512 } : { thinkingLevel: 'low' };
    const body = { systemInstruction: { parts: [{ text: opts.system }] }, contents: [{ role: 'user', parts: opts.parts }], generationConfig };

    const ctl = new AbortController();
    const onStop = () => ctl.abort();
    stop.addEventListener('abort', onStop);
    const timer = setTimeout(() => ctl.abort(), Math.max(3_000, Math.min(opts.attemptMs ?? 75_000, deadline - Date.now())));
    const t1 = Date.now();
    try {
      const res = await fetch(`${API}/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: ctl.signal,
      });
      if (res.ok) {
        const data = await res.json();
        const text = (data.candidates?.[0]?.content?.parts ?? []).filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text ?? '').join('');
        try {
          const parsed = JSON.parse(stripFences(text)) as T;
          console.log(`gemini ${model} ok in ${Date.now() - t1}ms`);
          return { model, data: parsed };
        } catch {
          const flat1 = (t: string) => t.replace(/\s+/g, ' ');
          throw new AIError(`unreadable answer from ${model} (finish=${data.candidates?.[0]?.finishReason}, chars=${text.length}, starts "${flat1(text.slice(0, 160))}", ends "${flat1(text.slice(-160))}")`);
        }
      }
      const err = await res.text();
      last = `${res.status} ${err.slice(0, 200)}`;
      if (res.status === 400 && variant < 2) continue; // the request shape wasn't accepted; try older field names
      if (res.status === 404) gone.add(model);
      throw new AIError(`${model}: ${last}`, res.status === 429 ? 'quota' : res.status === 404 ? 'gone' : res.status >= 500 ? 'busy' : 'bad');
    } catch (e) {
      if (e instanceof AIError) throw e;
      throw new AIError(`${model}: ${stop.aborted ? 'stopped' : `no answer after ${Date.now() - t1}ms`}`, 'busy');
    } finally {
      clearTimeout(timer);
      stop.removeEventListener('abort', onStop);
    }
  }
  throw new AIError(`${model}: ${last}`);
}

/** Tries models one after another until one answers. */
async function chain<T>(key: string, list: string[], opts: Opts, stop: AbortSignal, deadline: number, label: string) {
  const errors: AIError[] = [];
  for (const model of list.filter((m) => !gone.has(m)).slice(0, 4)) {
    if (stop.aborted || Date.now() > deadline - 3_000) break;
    try {
      return await ask<T>(key, model, opts, stop, deadline);
    } catch (e) {
      const err = e instanceof AIError ? e : new AIError(String(e));
      errors.push(err);
      if (!stop.aborted) console.error(`gemini ${label}: ${err.message}`);
    }
  }
  throw new ChainError(errors, label);
}

/** One round: the newest model of the chosen tier first; if it is slow, busy or failing, the other tier as a backup. */
async function round<T>(key: string, m: { flash: string[]; lite: string[] }, opts: Opts, deadline: number) {
  const main = opts.tier === 'lite' ? m.lite : m.flash;
  const backup = opts.tier === 'lite' ? m.flash : m.lite;
  const stop = new AbortController();
  let hedge: ReturnType<typeof setTimeout> | undefined;
  const first = chain<T>(key, main, opts, stop.signal, deadline, 'main');
  const second = new Promise<void>((go) => {
    hedge = setTimeout(go, opts.hedgeMs ?? (opts.tier === 'lite' ? 15_000 : 25_000));
    first.catch(() => {
      clearTimeout(hedge);
      go();
    });
  }).then(() => (stop.signal.aborted ? Promise.reject(new AIError('not needed', 'busy')) : chain<T>(key, backup, opts, stop.signal, deadline, 'backup')));
  try {
    return await Promise.any([first, second]);
  } finally {
    clearTimeout(hedge);
    stop.abort();
  }
}

const flat = (e: unknown): AIError[] =>
  e instanceof AggregateError ? (e.errors as unknown[]).flatMap(flat) : e instanceof ChainError ? e.errors : e instanceof AIError ? [e] : [new AIError(String((e as Error)?.message ?? e))];

/**
 * Asks Gemini for JSON that matches `schema`. Gemini's free models often answer "high demand" (503) or hit a
 * per-minute limit (429) for a few seconds at a time, so when every model of a round was busy, the round is tried
 * again after a short pause while there is time left.
 */
export async function geminiJSON<T>(opts: Opts): Promise<{ model: string; data: T }> {
  const key = Deno.env.get('GEMINI_API_KEY');
  if (!key) throw new Error('The AI key is not set up yet.');
  const m = await models(key);
  const deadline = Date.now() + (opts.deadlineMs ?? 130_000); // edge functions stop at 150 s
  const errors: AIError[] = [];
  let busy = false;
  for (const pause of [0, 2_000, 5_000, 10_000]) {
    if (pause) {
      if (!busy || Date.now() + pause + 12_000 > deadline) break;
      console.log(`gemini: every model was busy, trying again in ${pause / 1000}s`);
      await new Promise((r) => setTimeout(r, pause));
    }
    try {
      return await round<T>(key, m, opts, deadline);
    } catch (e) {
      const errs = flat(e);
      errors.push(...errs);
      busy = errs.some((x) => x.kind === 'busy' || x.kind === 'quota');
    }
  }
  const msg = errors.map((x) => x.message).join(' || ');
  if (errors.some((x) => x.kind === 'busy' || x.kind === 'quota')) throw new Error(`quota: the free AI is busy or at its limit (${msg.slice(0, 300)})`);
  throw new Error(`AI unavailable (${msg.slice(0, 400)})`);
}
