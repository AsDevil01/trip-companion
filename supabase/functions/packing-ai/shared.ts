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

/** One row per AI request: which model answered (or why none did) and how long it took. */
export async function logCall(userId: string, fn: string, ok: boolean, info: { model?: string; ms?: number; error?: string } = {}) {
  await admin()
    .from('ai_calls')
    .insert({ user_id: userId, fn, ok, model: info.model ?? null, ms: info.ms ?? null, error: info.error ? info.error.slice(0, 500) : null });
}

// ---------- AI models ----------
// Each task tries a fixed list of models in order (no racing, so one request spends one model's quota at a time).
// Gemini's free tier gives Flash-Lite far more requests than Flash (about 500 a day vs 20), so Flash-Lite leads
// everywhere except the full plan. Gemma 4 is slow and often busy, so it is the last resort. The lists can be
// changed without a deploy through app_config key "ai_routes" (JSON: {"chat": ["model", ...], ...}).
const API = 'https://generativelanguage.googleapis.com/v1beta';

export type Task = 'parse' | 'chat' | 'plan' | 'ticket';

const ROUTES: Record<Task, string[]> = {
  parse: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash', 'gemma-4-26b-a4b-it'],
  chat: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash', 'gemma-4-31b-it', 'gemma-4-26b-a4b-it'],
  plan: ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.1-flash-lite', 'gemma-4-31b-it'],
  ticket: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash', 'gemma-4-31b-it'],
};
/** How long to wait for one model before trying the next. */
const ATTEMPT_MS: Record<Task, number> = { parse: 4_500, chat: 25_000, plan: 60_000, ticket: 15_000 };

let routeCache: { at: number; routes: Record<Task, string[]> } | null = null;
async function routes(): Promise<Record<Task, string[]>> {
  if (routeCache && Date.now() - routeCache.at < 5 * 60_000) return routeCache.routes;
  let out = ROUTES;
  try {
    const { data } = await admin().from('app_config').select('value').eq('key', 'ai_routes').maybeSingle();
    if (data?.value) {
      const custom = JSON.parse(data.value) as Partial<Record<Task, string[]>>;
      out = { ...ROUTES, ...Object.fromEntries(Object.entries(custom).filter(([, v]) => Array.isArray(v) && v.length)) } as Record<Task, string[]>;
    }
  } catch {
    // defaults
  }
  routeCache = { at: Date.now(), routes: out };
  return out;
}

// Models that are rate-limited, overloaded or gone rest for a while. Kept in Postgres so every function sees it.
async function coldModels(): Promise<Set<string>> {
  try {
    const { data } = await admin().from('ai_model_health').select('model').gt('cold_until', new Date().toISOString());
    return new Set((data ?? []).map((r: { model: string }) => r.model));
  } catch {
    return new Set();
  }
}
function rest(model: string, ms: number, status: number, error: string) {
  // Fire and forget: a failed write only means the next request tries the model again.
  admin()
    .from('ai_model_health')
    .upsert({ model, cold_until: new Date(Date.now() + ms).toISOString(), last_status: status, last_error: error.slice(0, 300), updated_at: new Date().toISOString() })
    .then(() => {}, () => {});
}
/** Milliseconds until the free daily quota resets (midnight Pacific time). */
function untilPacificMidnight() {
  const now = new Date();
  const pt = new Date(now.toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
  const next = new Date(pt);
  next.setHours(24, 0, 0, 0);
  return Math.max(60_000, next.getTime() - pt.getTime());
}

/** Pulls the JSON object out of a reply, even when a model wrote some reasoning or a code fence first. */
export function readJSON<T>(text: string): T {
  const t = text.replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/i, '').trim();
  try {
    return JSON.parse(t) as T;
  } catch {
    const end = t.lastIndexOf('}');
    for (let i = t.indexOf('{'); i !== -1 && i < end; i = t.indexOf('{', i + 1)) {
      try {
        return JSON.parse(t.slice(i, end + 1)) as T;
      } catch {
        // try the next brace
      }
    }
    throw new Error('no JSON');
  }
}

export type Part = { text: string } | { inlineData: { mimeType: string; data: string } };

type Opts = {
  task: Task;
  system: string;
  parts: Part[];
  schema: Record<string, unknown>;
  maxTokens?: number;
  temperature?: number;
  /** Give up after this long (default 130 s; edge functions stop at 150 s). */
  deadlineMs?: number;
  /** Try these models instead of the task's usual list. */
  models?: string[];
};

type Kind = 'quota' | 'busy' | 'gone' | 'bad';
class AIError extends Error {
  constructor(message: string, readonly kind: Kind = 'bad', readonly status = 0) {
    super(message);
  }
}

// Request shapes, newest first. Gemma takes no system instruction or JSON schema, so it gets the last shape, with
// the rules and the expected JSON written into the prompt. A shape a model refuses (400) is remembered.
const SHAPES = ['schema', 'mime', 'prompt'] as const;
type Shape = (typeof SHAPES)[number];
const refused = new Map<string, Set<Shape>>();

function body(model: string, shape: Shape, o: Opts) {
  const gemma = /^gemma/.test(model);
  const generationConfig: Record<string, unknown> = { temperature: o.temperature ?? 0.6, maxOutputTokens: o.maxTokens ?? 8192 };
  if (!gemma) generationConfig.thinkingConfig = /gemini-2\./.test(model) ? { thinkingBudget: 512 } : { thinkingLevel: 'low' };
  if (shape === 'prompt') {
    const rules = `${o.system}\n\nReply with only a JSON object that follows this JSON schema, no other text:\n${JSON.stringify(o.schema)}`;
    return { contents: [{ role: 'user', parts: [{ text: rules }, ...o.parts] }], generationConfig };
  }
  generationConfig.responseMimeType = 'application/json';
  if (shape === 'schema') generationConfig.responseJsonSchema = o.schema;
  return { systemInstruction: { parts: [{ text: o.system }] }, contents: [{ role: 'user', parts: o.parts }], generationConfig };
}

async function ask<T>(key: string, model: string, o: Opts, deadline: number): Promise<T> {
  const shapes = SHAPES.filter((s) => !refused.get(model)?.has(s) && !(/^gemma/.test(model) && s !== 'prompt'));
  let last = '';
  for (const shape of shapes) {
    // Leave time for a backup model: one attempt never takes more than ~60% of what is left.
    const left = deadline - Date.now();
    const ms = Math.max(2_000, Math.min(ATTEMPT_MS[o.task], left > 12_000 ? left * 0.6 : left - 500));
    const t1 = Date.now();
    let res: Response;
    try {
      res = await fetch(`${API}/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify(body(model, shape, o)),
        signal: AbortSignal.timeout(ms),
      });
    } catch {
      throw new AIError(`${model}: no answer after ${Date.now() - t1}ms`, 'busy', 0);
    }
    if (res.ok) {
      const data = await res.json();
      const text = (data.candidates?.[0]?.content?.parts ?? [])
        .filter((p: { thought?: boolean }) => !p.thought)
        .map((p: { text?: string }) => p.text ?? '')
        .join('');
      try {
        const parsed = readJSON<T>(text);
        console.log(`ai ${o.task} ${model} ok in ${Date.now() - t1}ms`);
        return parsed;
      } catch {
        const flat1 = (t: string) => t.replace(/\s+/g, ' ');
        throw new AIError(`${model}: unreadable answer (finish=${data.candidates?.[0]?.finishReason}, chars=${text.length}, starts "${flat1(text.slice(0, 120))}", ends "${flat1(text.slice(-120))}")`);
      }
    }
    const err = (await res.text()).replace(/\s+/g, ' ');
    last = `${res.status} ${err.slice(0, 200)}`;
    if (res.status === 400) {
      if (!refused.has(model)) refused.set(model, new Set());
      refused.get(model)!.add(shape);
      continue; // try a plainer request shape
    }
    const kind: Kind = res.status === 429 ? 'quota' : res.status === 404 ? 'gone' : res.status >= 500 ? 'busy' : 'bad';
    throw new AIError(`${model}: ${last}`, kind, res.status);
  }
  throw new AIError(`${model}: ${last || 'no request shape accepted'}`);
}

export type AIResult<T> = { model: string; data: T; ms: number };

/**
 * Asks for JSON that matches `schema`, trying the task's models in order. A busy model (503) gets one quick retry;
 * a rate-limited one (429) rests for a minute, or until the daily reset when the day's quota is used up; a model that
 * doesn't answer in time rests briefly. When every model was busy, one more pass runs if there is time.
 * Errors starting with "quota" mean the free AI is busy; others mean the answer couldn't be used.
 */
export async function askAI<T>(o: Opts): Promise<AIResult<T>> {
  const key = Deno.env.get('GEMINI_API_KEY');
  if (!key) throw new Error('The AI key is not set up yet.');
  const t0 = Date.now();
  const deadline = t0 + (o.deadlineMs ?? 130_000);
  const list = o.models?.length ? o.models : (await routes())[o.task];
  const errors: AIError[] = [];
  for (let pass = 0; pass < 2; pass++) {
    const cold = await coldModels();
    const todo = list.filter((m) => !cold.has(m));
    // Everything resting: still try the first model rather than fail without asking.
    if (!todo.length && pass === 0) todo.push(list[0]);
    for (const model of todo) {
      if (Date.now() > deadline - 2_000) break;
      for (let retry = 0; retry < 2; retry++) {
        try {
          const data = await ask<T>(key, model, o, deadline);
          return { model, data, ms: Date.now() - t0 };
        } catch (e) {
          const err = e instanceof AIError ? e : new AIError(String(e));
          errors.push(err);
          console.error(`ai ${o.task}: ${err.message}`);
          if (err.kind === 'busy' && err.status === 503 && retry === 0 && Date.now() < deadline - 5_000) {
            await new Promise((r) => setTimeout(r, 1_200 + Math.random() * 800));
            continue; // one quick retry on the same model
          }
          if (err.kind === 'quota') rest(model, /per ?day|PerDay|daily/i.test(err.message) ? untilPacificMidnight() : 60_000, err.status, err.message);
          else if (err.kind === 'gone') rest(model, 7 * 86_400_000, err.status, err.message);
          else if (err.kind === 'busy') rest(model, err.status ? 20_000 : 30_000, err.status, err.message);
          break;
        }
      }
    }
    const busy = errors.some((x) => x.kind === 'busy' || x.kind === 'quota');
    if (!busy || Date.now() > deadline - 15_000) break;
    await new Promise((r) => setTimeout(r, 3_000));
  }
  const msg = errors.map((x) => x.message).join(' || ');
  if (errors.some((x) => x.kind === 'busy' || x.kind === 'quota')) throw new Error(`quota: the free AI is busy or at its limit (${msg.slice(0, 400)})`);
  throw new Error(`AI unavailable (${msg.slice(0, 400)})`);
}
