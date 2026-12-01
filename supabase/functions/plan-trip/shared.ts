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

/**
 * Asks Gemini for JSON that matches `schema`. Tries the newest Flash (or Flash-Lite) model first and
 * moves down the list when a model is missing or out of free quota.
 */
export async function geminiJSON<T>(opts: { system: string; parts: Part[]; schema: Record<string, unknown>; tier?: 'flash' | 'lite'; maxTokens?: number; temperature?: number }): Promise<{ model: string; data: T }> {
  const key = Deno.env.get('GEMINI_API_KEY');
  if (!key) throw new Error('The AI key is not set up yet.');
  const m = await models(key);
  const order = [...(opts.tier === 'lite' ? [...m.lite, ...m.flash] : [...m.flash, ...m.lite])];
  const seen = new Set<string>();
  let last = '';
  const t0 = Date.now();
  for (const model of order) {
    if (seen.has(model) || seen.size >= 4) continue;
    if (Date.now() - t0 > 110_000) break; // stay inside the function's time limit
    seen.add(model);
    for (const variant of [0, 1, 2]) {
      const generationConfig: Record<string, unknown> = { temperature: opts.temperature ?? 0.6, maxOutputTokens: opts.maxTokens ?? 8192 };
      if (variant === 0) generationConfig.responseFormat = { text: { mimeType: 'APPLICATION_JSON', schema: opts.schema } };
      else if (variant === 1) {
        generationConfig.responseMimeType = 'application/json';
        generationConfig.responseJsonSchema = opts.schema;
      } else generationConfig.responseMimeType = 'application/json';
      // Quick answers: little hidden reasoning before the JSON (older field names get the plain request).
      if (variant < 2) generationConfig.thinkingConfig = /gemini-2\./.test(model) ? { thinkingBudget: 512 } : { thinkingLevel: 'low' };
      const body = { systemInstruction: { parts: [{ text: opts.system }] }, contents: [{ role: 'user', parts: opts.parts }], generationConfig };
      let res: Response;
      const t1 = Date.now();
      try {
        const left = Math.max(10_000, 135_000 - (Date.now() - t0));
        res = await fetch(`${API}/models/${model}:generateContent`, { method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(Math.min(70_000, left)) });
      } catch (e) {
        last = String(e);
        console.error(`gemini ${model} variant ${variant} (${Date.now() - t1}ms): ${last}`);
        break;
      }
      if (res.ok) {
        const data = await res.json();
        const text = (data.candidates?.[0]?.content?.parts ?? []).filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text ?? '').join('');
        try {
          return { model, data: JSON.parse(stripFences(text)) as T };
        } catch {
          last = `unreadable answer from ${model}`;
          console.error(`gemini ${model}: unreadable JSON, finish=${data.candidates?.[0]?.finishReason}, chars=${text.length}, ms=${Date.now() - t1}`);
          break;
        }
      }
      const err = await res.text();
      last = `${res.status} ${err.slice(0, 240)}`;
      console.error(`gemini ${model} variant ${variant} (${Date.now() - t1}ms): ${last}`);
      if (res.status === 400 && variant < 2) continue; // the request shape wasn't accepted; try the older field names
      break; // quota, missing model or server error: try the next model
    }
  }
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(last)) throw new Error('quota: the free AI limit for today is used up. Try again later.');
  throw new Error(`AI unavailable (${last.slice(0, 160)})`);
}
