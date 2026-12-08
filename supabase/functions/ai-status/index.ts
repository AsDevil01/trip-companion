// Health check for the AI setup: which Gemini/Gemma models this key can use, and (signed in) a tiny
// test call per model and request shape. Returns model names and status codes only.
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const fail = (message: string, status = 400) => json({ error: 'failed', message }, status);
/** Signed in to this project (any user, anonymous included). */
async function caller(req: Request) {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return false;
  const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, { headers: { Authorization: `Bearer ${token}`, apikey: Deno.env.get('SUPABASE_ANON_KEY') ?? '' } });
  return r.ok;
}

const API = 'https://generativelanguage.googleapis.com/v1beta';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const key = Deno.env.get('GEMINI_API_KEY');
  if (!key) return fail('no key', 503);
  const res = await fetch(`${API}/models?pageSize=200`, { headers: { 'x-goog-api-key': key } });
  const data = await res.json();
  const names: string[] = (data.models ?? [])
    .filter((m: { supportedGenerationMethods?: string[] }) => (m.supportedGenerationMethods ?? []).includes('generateContent'))
    .map((m: { name: string }) => String(m.name).replace(/^models\//, ''));
  const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
  if (!body.probe) return json({ models: names });
  if (!(await caller(req))) return fail('sign in', 401);
  const schema = { type: 'object', properties: { city: { type: 'string' }, ok: { type: 'boolean' } }, required: ['city', 'ok'] };
  const shapes: Record<string, (m: string) => Record<string, unknown>> = {
    json_schema_sys: () => ({ systemInstruction: { parts: [{ text: 'Reply in JSON.' }] }, contents: [{ role: 'user', parts: [{ text: 'Capital of Karnataka?' }] }], generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema, maxOutputTokens: 200 } }),
    json_mime_nosys: () => ({ contents: [{ role: 'user', parts: [{ text: 'Reply in JSON {"city":string,"ok":boolean}. Capital of Karnataka?' }] }], generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 200 } }),
    plain_sys: () => ({ systemInstruction: { parts: [{ text: 'Be brief.' }] }, contents: [{ role: 'user', parts: [{ text: 'Capital of Karnataka? One word.' }] }], generationConfig: { maxOutputTokens: 50 } }),
    tools: () => ({ contents: [{ role: 'user', parts: [{ text: 'Move lunch to 2 PM on day 2.' }] }], tools: [{ functionDeclarations: [{ name: 'move_item', description: 'Move an item', parameters: { type: 'object', properties: { day: { type: 'integer' }, time: { type: 'string' } }, required: ['day', 'time'] } }] }] }),
  };
  const out: Record<string, unknown> = {};
  for (const model of (body.models as string[]) ?? []) {
    out[model] = {};
    for (const [shape, make] of Object.entries(shapes)) {
      if (body.shapes && !body.shapes.includes(shape)) continue;
      const t = Date.now();
      try {
        const r = await fetch(`${API}/models/${model}:generateContent`, { method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify(make(model)), signal: AbortSignal.timeout(25_000) });
        const txt = await r.text();
        (out[model] as Record<string, unknown>)[shape] = `${r.status} ${Date.now() - t}ms ${txt.replace(/\s+/g, ' ').slice(0, r.ok ? 160 : 220)}`;
      } catch (e) {
        (out[model] as Record<string, unknown>)[shape] = `error ${String(e).slice(0, 80)}`;
      }
    }
  }
  return json({ probe: out });
});
