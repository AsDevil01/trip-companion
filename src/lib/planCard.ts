// A picture of the plan to share in a WhatsApp group: the place with everyone in it, the dates, each day's stops and the cost.
// Drawn on this device (web) from the trip itself; nothing is uploaded to make it.
import { tripMode } from './mode';
import { day, inr, range } from './format';
import { C, fit, footer, H, onGround, page, picture, SANS, SANS_B, save, sheet, W } from './shareArt';
import type { Trip } from './types';

export const canDrawCard = () => typeof document !== 'undefined' && !!document.createElement('canvas').getContext;

export async function drawPlanCard(trip: Trip, o: { cost: boolean; people: number }): Promise<Blob | null> {
  const s = canDrawCard() ? await sheet() : null;
  if (!s) return null;
  const { canvas, ctx } = s;
  const plan = trip.plan;
  const place = trip.destination ?? plan?.destination ?? trip.title;
  const TOP = 520;
  const ground = await picture(ctx, { place, theme: trip.theme, title: trip.title, date: trip.start_date, people: o.people || trip.travellers, mode: tripMode(trip), height: TOP });
  const facts = [range(trip.start_date, trip.end_date), o.people ? `${o.people} ${o.people === 1 ? 'person' : 'people'}` : null, trip.start_city ? `from ${trip.start_city}` : null].filter(Boolean).join(', ');
  const under = onGround(ctx, ground, TOP, trip.title, facts);
  page(ctx, under);

  // Each day and its stops.
  const days = plan?.days ?? [];
  const top = under + 54;
  const end = H - 134;
  const shown = days.slice(0, 3);
  // As many stops as the paper has room for, the same for each day.
  const rowH = 37;
  const per = Math.max(1, Math.min(7, Math.floor(((end - top) / Math.max(1, shown.length) - 50) / rowH)));
  let y = top;
  shown.forEach((d, i) => {
    ctx.fillStyle = C.sunText;
    ctx.font = `27px ${SANS_B}`;
    ctx.fillText(fit(ctx, `Day ${i + 1}, ${day(d.date)}`, W - 128), 64, y + 28);
    y += 40;
    for (const it of d.items.filter((x) => x.kind !== 'free').slice(0, per)) {
      ctx.fillStyle = C.mute;
      ctx.font = `27px ${SANS}`;
      ctx.fillText(fit(ctx, it.time || '', 150), 64, y + 28);
      ctx.fillStyle = C.ink;
      ctx.font = `30px ${SANS}`;
      ctx.fillText(fit(ctx, it.title, W - 64 - 226), 226, y + 28);
      y += rowH;
    }
    y += 10;
  });
  const more = days.length - shown.length;
  if (more > 0) {
    ctx.fillStyle = C.ocean;
    ctx.font = `28px ${SANS_B}`;
    ctx.fillText(`And ${more} more ${more === 1 ? 'day' : 'days'} in the app`, 64, Math.min(y + 24, H - 134));
  }
  footer(ctx, o.cost && plan?.per_person?.total ? { left: `About ${inr(plan.per_person.total)} each`, note: 'An estimate. Check prices when you book.' } : {});
  return save(canvas);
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
