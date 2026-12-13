// A picture of the plan to share in a WhatsApp group: the place, the dates, each day's stops and the cost.
// Drawn on this device (web) from the trip itself; nothing is uploaded to make it.
import { day, inr, range } from './format';
import { findPhoto } from './photos';
import type { Trip } from './types';

/** The address people see on shared pictures and texts: wherever this copy of the app runs. */
const appHost = () => (typeof window !== 'undefined' && window.location?.host && !/^(localhost|127\.)/.test(window.location.host) ? window.location.host : 'trip-companion.expo.app');


export const W = 1080;
export const H = 1350;
export const C = { ink: '#0F1B2E', page: '#F7F4EE', card: '#FFFFFF', line: '#E7E1D6', sub: '#4A5566', mute: '#5F6979', sun: '#E3A857', sunText: '#8A5A12', ocean: '#2457C5' };
export const SERIF = '"Fraunces_500Medium", Georgia, serif';
export const SANS = '"Manrope_400Regular", system-ui, sans-serif';
export const SANS_B = '"Manrope_700Bold", system-ui, sans-serif';

export const canDrawCard = () => typeof document !== 'undefined' && !!document.createElement('canvas').getContext;

export function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const t = setTimeout(() => resolve(null), 6000);
    img.onload = () => {
      clearTimeout(t);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(t);
      resolve(null);
    };
    img.src = url;
  });
}

/** Cuts text to fit a width, with an ellipsis. */
export function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

/** Breaks text into at most `lines` lines that fit a width. */
export function wrap(ctx: CanvasRenderingContext2D, text: string, max: number, lines: number): string[] {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width <= max || !cur) cur = next;
    else {
      out.push(cur);
      cur = w;
    }
  }
  if (cur) out.push(cur);
  if (out.length > lines) {
    const kept = out.slice(0, lines);
    kept[lines - 1] = fit(ctx, `${kept[lines - 1]} ${out.slice(lines).join(' ')}`, max);
    return kept;
  }
  return out;
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function drawPlanCard(trip: Trip, o: { cost: boolean; people: number }): Promise<Blob | null> {
  if (!canDrawCard()) return null;
  // The app's own fonts, so the picture matches the app.
  try {
    await Promise.all([document.fonts.load(`72px ${SERIF}`), document.fonts.load(`30px ${SANS}`), document.fonts.load(`30px ${SANS_B}`)]);
  } catch {
    // system fonts then
  }
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const plan = trip.plan;
  const place = trip.destination ?? plan?.destination ?? trip.title;

  // Top: the place's photo, darkened at the bottom for the title.
  const HERO = 560;
  ctx.fillStyle = C.ink;
  ctx.fillRect(0, 0, W, HERO + 40);
  const photo = await findPhoto(place).catch(() => null);
  const img = photo ? await loadImage(photo.url) : null;
  let photoOk = false;
  if (img) {
    const s = Math.max(W / img.width, (HERO + 40) / img.height);
    const w = img.width * s;
    const h = img.height * s;
    ctx.drawImage(img, (W - w) / 2, (HERO + 40 - h) / 2, w, h);
    try {
      // A photo from a site that doesn't allow it would block saving the picture; check now and drop it if so.
      ctx.getImageData(0, 0, 1, 1);
      photoOk = true;
    } catch {
      ctx.fillStyle = C.ink;
      ctx.fillRect(0, 0, W, HERO + 40);
    }
  }
  const g = ctx.createLinearGradient(0, photoOk ? 120 : 0, 0, HERO + 40);
  g.addColorStop(0, photoOk ? 'rgba(15,27,46,0)' : '#1B2A44');
  g.addColorStop(1, 'rgba(15,27,46,0.92)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, HERO + 40);

  ctx.textBaseline = 'alphabetic';
  ctx.font = `76px ${SERIF}`;
  const title = wrap(ctx, trip.title, W - 144, 2);
  // Laid out from the bottom up: facts, then the title's lines, then the label above them.
  const titleTop = 440 - (title.length - 1) * 84;
  ctx.fillStyle = C.sun;
  ctx.font = `30px ${SANS_B}`;
  ctx.fillText('TRIP PLAN', 72, titleTop - 92);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `76px ${SERIF}`;
  title.forEach((l, i) => ctx.fillText(l, 72, titleTop + i * 84));
  ctx.font = `32px ${SANS}`;
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  const facts = [range(trip.start_date, trip.end_date), o.people ? `${o.people} ${o.people === 1 ? 'person' : 'people'}` : null, trip.start_city ? `from ${trip.start_city}` : null].filter(Boolean).join(' · ');
  ctx.fillText(fit(ctx, facts, W - 144), 72, 500);

  // Body: each day and its stops.
  ctx.fillStyle = C.page;
  roundRect(ctx, 0, HERO, W, H - HERO, 44);
  ctx.fill();
  ctx.fillRect(0, HERO + 44, W, H - HERO - 44);

  const days = plan?.days ?? [];
  const footer = 150;
  const top = HERO + 56;
  const room = H - footer - top;
  const showDays = days.slice(0, days.length > 3 ? 3 : days.length);
  const perDay = showDays.length <= 1 ? 7 : showDays.length === 2 ? 5 : 3;
  const rowH = 42;
  let y = top;
  let drawn = 0;
  for (let i = 0; i < showDays.length; i++) {
    const d = showDays[i];
    const items = d.items.filter((it) => it.kind !== 'free').slice(0, perDay);
    const blockH = 48 + items.length * rowH;
    if (y + blockH > top + room) break;
    drawn++;
    ctx.fillStyle = C.sunText;
    ctx.font = `26px ${SANS_B}`;
    ctx.fillText(`DAY ${i + 1} · ${day(d.date).toUpperCase()}`, 72, y + 30);
    let ry = y + 48;
    for (const it of items) {
      ctx.fillStyle = C.mute;
      ctx.font = `26px ${SANS}`;
      ctx.fillText(fit(ctx, it.time || '', 150), 72, ry + 30);
      ctx.fillStyle = C.ink;
      ctx.font = `30px ${SANS}`;
      ctx.fillText(fit(ctx, it.title, W - 72 - 240), 240, ry + 30);
      ry += rowH;
    }
    y = ry + 18;
  }
  const more = days.length - drawn;
  if (more > 0) {
    ctx.fillStyle = C.ocean;
    ctx.font = `28px ${SANS_B}`;
    ctx.fillText(`+ ${more} more ${more === 1 ? 'day' : 'days'} in the app`, 72, Math.min(y + 24, H - footer - 16));
  }

  // Footer: the cost (if shown) and where it was planned.
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(72, H - footer + 10);
  ctx.lineTo(W - 72, H - footer + 10);
  ctx.stroke();
  const fy = H - footer + 70;
  if (o.cost && plan?.per_person?.total) {
    ctx.fillStyle = C.ink;
    ctx.font = `44px ${SERIF}`;
    const amount = `About ${inr(plan.per_person.total)} each`;
    ctx.fillText(amount, 72, fy);
    ctx.fillStyle = C.mute;
    ctx.font = `24px ${SANS}`;
    ctx.fillText('Estimate, check prices when you book', 72, fy + 40);
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = C.ink;
  ctx.font = `30px ${SANS_B}`;
  ctx.fillText('Trip Companion', W - 72, fy);
  ctx.fillStyle = C.mute;
  ctx.font = `24px ${SANS}`;
  ctx.fillText(appHost(), W - 72, fy + 40);
  ctx.textAlign = 'left';
  if (photoOk && photo) {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `20px ${SANS}`;
    ctx.textAlign = 'right';
    ctx.fillText('Photo: Wikipedia', W - 40, 48);
    ctx.textAlign = 'left';
  }

  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
}

/** The plan as plain text, for a WhatsApp message. */
export function planText(trip: Trip, o: { cost: boolean; link: string }): string {
  const plan = trip.plan;
  const lines = [`*${trip.title}*`, range(trip.start_date, trip.end_date)];
  (plan?.days ?? []).forEach((d, i) => {
    const stops = d.items.filter((it) => it.kind === 'sight' || it.kind === 'activity').map((it) => it.title);
    if (stops.length) lines.push(`Day ${i + 1}: ${stops.slice(0, 4).join(', ')}`);
  });
  if (o.cost && plan?.per_person?.total) lines.push(`About ${inr(plan.per_person.total)} each (estimate)`);
  lines.push(`See the plan and join: ${o.link}`);
  return lines.join('\n');
}

/** Shares the picture through the phone's share sheet (WhatsApp and others), or saves it when that isn't possible. */
export async function sharePicture(blob: Blob, name: string, text: string): Promise<'shared' | 'saved' | 'cancelled'> {
  const file = new File([blob], name, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], text });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'saved';
}
