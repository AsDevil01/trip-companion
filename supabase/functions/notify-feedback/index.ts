// Sends each new feedback note to the team's Telegram chat. Called by a database trigger with the note's id;
// it reads the note itself, so a stray call can at most repeat a real note. Does nothing until the
// TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID secrets are set.
import { createClient } from 'npm:@supabase/supabase-js@2';

const LABEL: Record<string, string> = { bug: '🐞 Bug', idea: '💡 Idea', ai: '✨ Trip AI', confusing: '😕 Confusing', praise: '💚 Praise' };

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Use POST', { status: 405 });
  const token = Deno.env.get('TELEGRAM_BOT_TOKEN');
  const chat = Deno.env.get('TELEGRAM_CHAT_ID');
  if (!token || !chat) return Response.json({ ok: true, skipped: 'not set up' });

  let id = '';
  try {
    id = String((await req.json()).id ?? '');
  } catch {
    return new Response('Bad request', { status: 400 });
  }
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response('Bad id', { status: 400 });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: f } = await db.from('feedback').select('id,body,screen,category,rating,trip_id,context,created_at').eq('id', id).maybeSingle();
  if (!f) return new Response('Not found', { status: 404 });
  // Only fresh notes, so replaying an old id doesn't spam the chat.
  if (Date.now() - Date.parse(f.created_at) > 10 * 60_000) return Response.json({ ok: true, skipped: 'old' });

  const ctx = (f.context ?? {}) as Record<string, unknown>;
  const lines = [
    `${LABEL[f.category ?? ''] ?? '📝 Feedback'}${f.rating ? ` · ${'★'.repeat(f.rating)}${'☆'.repeat(5 - f.rating)}` : ''} · ${f.screen ?? 'app'}`,
    '',
    String(f.body ?? '').slice(0, 1500),
  ];
  if (ctx.asked) lines.push('', `Asked: ${String(ctx.asked).slice(0, 300)}`);
  if (ctx.answer) lines.push(`AI said: ${String(ctx.answer).slice(0, 400)}`);
  if (ctx.model) lines.push(`Model: ${ctx.model}`);
  const device = [ctx.viewport, ctx.app_version].filter(Boolean).join(' · ');
  if (device) lines.push('', device);
  lines.push(`id ${f.id}${f.trip_id ? ` · trip ${f.trip_id}` : ''}`);

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chat, text: lines.join('\n').slice(0, 4000), disable_web_page_preview: true }),
  });
  if (!res.ok) console.error(`telegram ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return Response.json({ ok: res.ok });
});
