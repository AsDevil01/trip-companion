// A picture of the trip once it's over, to share in the group: your own photos (or the place's), the days, the
// places you went, the best bits and, if you like, what the group spent. Drawn on this device; nothing is uploaded,
// and photos picked from the phone stay on the phone.
import { C, H, loadImage, roundRect, SANS, SANS_B, SERIF, W, fit, wrap } from './planCard';
import { inr, nightsBetween, range } from './format';
import { findPhoto, sightPlace } from './photos';
import type { Expense, Trip } from './types';

/** The address people see on shared pictures and texts: wherever this copy of the app runs. */
const appHost = () => (typeof window !== 'undefined' && window.location?.host && !/^(localhost|127\.)/.test(window.location.host) ? window.location.host : 'trip-companion.expo.app');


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

/** Draws an image to fill a box, cropped from the middle, with rounded corners. */
function cover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, r = 0) {
  ctx.save();
  if (r) {
    roundRect(ctx, x, y, w, h, r);
    ctx.clip();
  }
  const s = Math.max(w / img.width, h / img.height);
  ctx.drawImage(img, x + (w - img.width * s) / 2, y + (h - img.height * s) / 2, img.width * s, img.height * s);
  ctx.restore();
}

/** A soft hills-and-sun tile for a place with no photo. */
function blank(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.save();
  roundRect(ctx, x, y, w, h, 24);
  ctx.clip();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#E6ECF7');
  g.addColorStop(1, '#F3E6CF');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(227,168,87,0.55)';
  ctx.beginPath();
  ctx.arc(x + w * 0.7, y + h * 0.38, h * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(36,87,197,0.22)';
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + h * 0.72);
  ctx.quadraticCurveTo(x + w * 0.3, y + h * 0.45, x + w * 0.55, y + h * 0.7);
  ctx.quadraticCurveTo(x + w * 0.8, y + h * 0.55, x + w, y + h * 0.66);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** True when the canvas can still be saved (a photo from a site that doesn't allow it would block that). */
function clean(ctx: CanvasRenderingContext2D) {
  try {
    ctx.getImageData(0, 0, 1, 1);
    return true;
  } catch {
    return false;
  }
}

export async function drawRecap(trip: Trip, f: RecapFacts, o: { money: boolean; mine: string[] }): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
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
  const place = trip.destination ?? trip.plan?.destination ?? trip.title;

  // Top: your photos as a collage, or the place's photo.
  const TOP = 600;
  ctx.fillStyle = C.ink;
  ctx.fillRect(0, 0, W, TOP);
  const mine = (await Promise.all(o.mine.slice(0, 3).map((u) => loadImage(u)))).filter(Boolean) as HTMLImageElement[];
  let credit = false;
  if (mine.length === 1) cover(ctx, mine[0], 0, 0, W, TOP);
  else if (mine.length === 2) {
    cover(ctx, mine[0], 0, 0, W / 2 - 3, TOP);
    cover(ctx, mine[1], W / 2 + 3, 0, W / 2 - 3, TOP);
  } else if (mine.length >= 3) {
    const big = Math.round(W * 0.62);
    cover(ctx, mine[0], 0, 0, big - 3, TOP);
    cover(ctx, mine[1], big + 3, 0, W - big - 3, TOP / 2 - 3);
    cover(ctx, mine[2], big + 3, TOP / 2 + 3, W - big - 3, TOP / 2 - 3);
  } else {
    const photo = await findPhoto(place).catch(() => null);
    const img = photo ? await loadImage(photo.url) : null;
    if (img) {
      cover(ctx, img, 0, 0, W, TOP);
      if (clean(ctx)) credit = true;
      else {
        ctx.fillStyle = C.ink;
        ctx.fillRect(0, 0, W, TOP);
      }
    }
  }
  const shade = ctx.createLinearGradient(0, 200, 0, TOP);
  shade.addColorStop(0, 'rgba(15,27,46,0)');
  shade.addColorStop(1, 'rgba(15,27,46,0.9)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, TOP);

  ctx.font = `76px ${SERIF}`;
  const title = wrap(ctx, trip.title, W - 144, 2);
  const titleTop = TOP - 120 - (title.length - 1) * 84;
  ctx.fillStyle = C.sun;
  ctx.font = `30px ${SANS_B}`;
  ctx.fillText("THAT'S A WRAP", 72, titleTop - 92);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `76px ${SERIF}`;
  title.forEach((l, i) => ctx.fillText(l, 72, titleTop + i * 84));
  ctx.font = `32px ${SANS}`;
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillText(fit(ctx, [range(trip.start_date, trip.end_date), f.people === 1 ? 'just me' : `${f.people} of us`].join(' · '), W - 144), 72, TOP - 62);

  // Body.
  ctx.fillStyle = C.page;
  roundRect(ctx, 0, TOP - 30, W, H - TOP + 30, 44);
  ctx.fill();
  ctx.fillRect(0, TOP + 14, W, H - TOP - 14);

  // Three big numbers.
  const stats: [string, string][] = [
    [String(f.days), f.days === 1 ? 'day' : 'days'],
    [String(f.places), f.places === 1 ? 'place' : 'places'],
    o.money && f.total ? [inr(f.each), 'each'] : [String(f.people), f.people === 1 ? 'traveller' : 'travellers'],
  ];
  const tileW = (W - 144 - 40) / 3;
  stats.forEach(([v, l], i) => {
    const x = 72 + i * (tileW + 20);
    const y = TOP + 34;
    ctx.fillStyle = C.card;
    roundRect(ctx, x, y, tileW, 150, 28);
    ctx.fill();
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = C.ink;
    ctx.font = `${v.length > 6 ? 46 : 60}px ${SERIF}`;
    ctx.fillText(fit(ctx, v, tileW - 48), x + 28, y + 86);
    ctx.fillStyle = C.mute;
    ctx.font = `26px ${SANS}`;
    ctx.fillText(l, x + 28, y + 124);
  });

  // What the group spent, if they want it on the picture.
  let y = TOP + 220;
  if (o.money && f.total) {
    ctx.fillStyle = C.ink;
    ctx.font = `30px ${SANS_B}`;
    const line = `${inr(f.total)} spent together` + (f.top ? ` · most of it on ${f.top}` : '');
    ctx.fillText(fit(ctx, line, W - 144), 72, y + 10);
    y += 64;
  }

  // The best bits, with their photos where Wikipedia has one.
  if (f.highlights.length) {
    ctx.fillStyle = C.sunText;
    ctx.font = `26px ${SANS_B}`;
    ctx.fillText('BEST BITS', 72, y + 26);
    y += 50;
    const n = f.highlights.length;
    const gap = 20;
    const tw = (W - 144 - gap * (n - 1)) / n;
    const th = 180;
    const thumbs = await Promise.all(f.highlights.map((h) => findPhoto(h.place, place).then((p) => (p ? loadImage(p.url) : null)).catch(() => null)));
    for (let i = 0; i < n; i++) {
      const x = 72 + i * (tw + gap);
      const img = thumbs[i];
      blank(ctx, x, y, tw, th);
      if (img) {
        cover(ctx, img, x, y, tw, th, 24);
        if (!clean(ctx)) {
          // Not allowed to keep it: paint the box again.
          blank(ctx, x, y, tw, th);
        } else credit = true;
      }
      ctx.fillStyle = C.ink;
      ctx.font = `28px ${SANS_B}`;
      const name = wrap(ctx, f.highlights[i].title, tw, 2);
      name.forEach((l, j) => ctx.fillText(l, x, y + th + 40 + j * 34));
    }
  }

  const footer = 140;

  // Footer.
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(72, H - footer + 10);
  ctx.lineTo(W - 72, H - footer + 10);
  ctx.stroke();
  const fy = H - footer + 70;
  ctx.fillStyle = C.ink;
  ctx.font = `30px ${SANS_B}`;
  ctx.fillText('Planned together on Trip Companion', 72, fy);
  ctx.fillStyle = C.mute;
  ctx.font = `24px ${SANS}`;
  ctx.fillText(appHost(), 72, fy + 40);
  if (credit) {
    ctx.textAlign = 'right';
    ctx.fillText('Place photos: Wikipedia', W - 72, fy + 40);
    ctx.textAlign = 'left';
  }

  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
}

/** The recap as text, for a WhatsApp message. */
export function recapText(trip: Trip, f: RecapFacts, money: boolean): string {
  return [
    `*${trip.title}* · ${range(trip.start_date, trip.end_date)}`,
    `${f.days} ${f.days === 1 ? 'day' : 'days'}, ${f.places} ${f.places === 1 ? 'place' : 'places'}, ${f.people === 1 ? 'just me' : `${f.people} of us`}`,
    f.highlights.length ? `Best bits: ${f.highlights.map((h) => h.title).join(', ')}` : '',
    money && f.total ? `${inr(f.total)} spent together, about ${inr(f.each)} each` : '',
    `Planned on Trip Companion: ${appHost()}`,
  ]
    .filter(Boolean)
    .join('\n');
}
