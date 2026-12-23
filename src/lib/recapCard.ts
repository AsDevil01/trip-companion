// A picture of the trip once it's over, to share in the group: your own photos (or the place's), the days, the
// places you went, the best bits and, if you like, what the group spent. Drawn on this device; nothing is uploaded,
// and photos picked from the phone stay on the phone.
import { inr, nightsBetween, range } from './format';
import { tripMode } from './mode';
import { findPhoto, sightPlace } from './photos';
import { appHost, C, canKeep, DISPLAY, fit, footer, loadImage, onGround, page, picture, print, SANS, SANS_B, save, sheet, W, wrap } from './shareArt';
import type { Expense, Trip } from './types';

const CAT_LABEL: Record<Expense['category'], string> = { travel: 'travel', stay: 'stays', food: 'food', activity: 'activities', other: 'other things' };

export type RecapFacts = { days: number; places: number; people: number; total: number; each: number; top: string | null; highlights: { title: string; place: string }[] };

export function recapFacts(trip: Trip, expenses: Expense[], people: number): RecapFacts {
  const plan = trip.plan;
  const sights = (plan?.days ?? []).flatMap((d) => d.items.filter((i) => i.kind === 'sight' || i.kind === 'activity'));
  const seen = new Set<string>();
  const highlights = sights
    .filter((s) => {
      const k = s.title.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, 3)
    .map((s) => ({ title: s.title, place: sightPlace(s) }));
  const total = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const byCat = new Map<Expense['category'], number>();
  for (const e of expenses) byCat.set(e.category, (byCat.get(e.category) ?? 0) + Number(e.amount));
  const topCat = [...byCat.entries()].sort((a, b) => b[1] - a[1])[0];
  return {
    days: plan?.days?.length || Math.max(1, nightsBetween(trip.start_date, trip.end_date) + 1),
    places: seen.size,
    people: Math.max(1, people),
    total: Math.round(total),
    each: Math.round(total / Math.max(1, people)),
    top: topCat && total ? CAT_LABEL[topCat[0]] : null,
    highlights,
  };
}

/** Photos picked from this phone, as local links. Nothing is uploaded. */
export function pickPhotos(max = 3): Promise<string[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;
    input.onchange = () => resolve(Array.from(input.files ?? []).slice(0, max).map((f) => URL.createObjectURL(f)));
    input.click();
  });
}

export async function drawRecap(trip: Trip, f: RecapFacts, o: { money: boolean; mine: string[] }): Promise<Blob | null> {
  const s = await sheet();
  if (!s) return null;
  const { canvas, ctx } = s;
  const place = trip.destination ?? trip.plan?.destination ?? trip.title;

  // The place with everyone in it. Your own photos lie on top as prints.
  const TOP = 560;
  const ground = await picture(ctx, { place, theme: trip.theme, title: trip.title, date: trip.start_date, people: f.people, mode: tripMode(trip), height: TOP });
  const mine = (await Promise.all(o.mine.slice(0, 3).map((u) => loadImage(u)))).filter(Boolean) as HTMLImageElement[];
  const spots: [number, number, number, number, number][] = mine.length === 1 ? [[330, 176, 420, 362, -4]] : mine.length === 2 ? [[150, 190, 390, 336, -5], [540, 172, 390, 336, 4]] : [[48, 206, 344, 306, -6], [368, 184, 344, 318, 2], [690, 204, 344, 306, 6]];
  mine.forEach((img, i) => print(ctx, img, spots[i][0], spots[i][1], spots[i][2], spots[i][3], spots[i][4]));
  const under = onGround(ctx, ground, TOP, trip.title, `That’s a wrap. ${range(trip.start_date, trip.end_date)}, ${f.people === 1 ? 'just me' : `${f.people} of us`}`);
  page(ctx, under);

  // Three big numbers with a line between them.
  const stats: [string, string][] = [
    [String(f.days), f.days === 1 ? 'day' : 'days'],
    [String(f.places), f.places === 1 ? 'place' : 'places'],
    o.money && f.total ? [inr(f.each), 'each'] : [String(f.people), f.people === 1 ? 'traveller' : 'travellers'],
  ];
  let y = under + 62;
  const w = (W - 128) / 3;
  stats.forEach(([v, l], i) => {
    const x = 64 + i * w + (i ? 28 : 0);
    if (i) {
      ctx.fillStyle = C.line;
      ctx.fillRect(64 + i * w, y - 4, 2, 100);
    }
    ctx.fillStyle = C.ink;
    ctx.font = `${v.length > 7 ? 54 : 74}px ${DISPLAY}`;
    ctx.fillText(fit(ctx, v, w - 40), x, y + 54);
    ctx.fillStyle = C.mute;
    ctx.font = `28px ${SANS}`;
    ctx.fillText(l, x, y + 92);
  });
  y += 128;
  if (o.money && f.total) {
    ctx.fillStyle = C.sub;
    ctx.font = `29px ${SANS}`;
    ctx.fillText(fit(ctx, `${inr(f.total)} spent together${f.top ? `, most of it on ${f.top}` : ''}`, W - 128), 64, y + 20);
    y += 46;
  }

  // The best bits as small prints with their names.
  let credit = false;
  if (f.highlights.length) {
    const n = f.highlights.length;
    const gap = 26;
    const tw = Math.min(400, (W - 128 - gap * (n - 1)) / n);
    const th = o.money && f.total ? 162 : 200;
    const thumbs = await Promise.all(f.highlights.map((h) => findPhoto(h.place, place).then((p) => (p ? loadImage(p.url) : null)).catch(() => null)));
    for (let i = 0; i < n; i++) {
      const x = 64 + i * (tw + gap);
      const img = thumbs[i];
      const good = img && canKeep(img);
      if (good) {
        print(ctx, img, x, y + 8, tw, th, [-1.6, 1.2, -0.8][i], 11);
        credit = true;
      }
      ctx.fillStyle = C.ink;
      ctx.font = `29px ${SANS_B}`;
      wrap(ctx, f.highlights[i].title, tw, good ? 2 : 4).forEach((l, j) => ctx.fillText(l, x, y + (good ? th + 50 : 44) + j * 33));
    }
  }
  footer(ctx, { note: 'Planned together', credit: credit ? 'Photos: Wikipedia' : undefined });
  return save(canvas);
}

/** The recap as text, for a WhatsApp message. */
export function recapText(trip: Trip, f: RecapFacts, money: boolean): string {
  return [
    `*${trip.title}*, ${range(trip.start_date, trip.end_date)}`,
    `${f.days} ${f.days === 1 ? 'day' : 'days'}, ${f.places} ${f.places === 1 ? 'place' : 'places'}, ${f.people === 1 ? 'just me' : `${f.people} of us`}`,
    f.highlights.length ? `Best bits: ${f.highlights.map((h) => h.title).join(', ')}` : '',
    money && f.total ? `${inr(f.total)} spent together, about ${inr(f.each)} each` : '',
    `Planned on Trip Companion: ${appHost()}`,
  ]
    .filter(Boolean)
    .join('\n');
}
