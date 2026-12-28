// The look of the pictures people send to their group: the place itself, the trip's name on the ground, and the details
// on a pale sheet below. Drawn on this device; nothing is uploaded to make them.
import { css, lightAt } from './world/light';
import { creditOf, goldenHour, still } from './world/still';
import { whereIs } from './world/where';

export const W = 1080;
export const H = 1350;
export const C = { ink: '#0F1B2E', page: '#F1F4F3', card: '#FFFFFF', line: '#C3CFD3', sub: '#44526A', mute: '#5C6A80', sun: '#F0A63C', sunText: '#85540C', ocean: '#1F5CC2', pale: '#D5DEEE' };
export const DISPLAY = '"AnekTight_800", system-ui, sans-serif';
export const SANS = '"Anek_400", system-ui, sans-serif';
export const SANS_B = '"Anek_700", system-ui, sans-serif';

/** The address people see on shared pictures and texts: wherever this copy of the app runs. */
export const appHost = () => (typeof window !== 'undefined' && window.location?.host && !/^(localhost|127\.)/.test(window.location.host) ? window.location.host : 'trip-companion-five.vercel.app');

export async function sheet(): Promise<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null> {
  if (typeof document === 'undefined') return null;
  // The app's own fonts, so the picture matches the app.
  try {
    await Promise.all([document.fonts.load(`72px ${DISPLAY}`), document.fonts.load(`30px ${SANS}`), document.fonts.load(`30px ${SANS_B}`)]);
  } catch {
    // system fonts then
  }
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.textBaseline = 'alphabetic';
  return { canvas, ctx };
}

export const save = (canvas: HTMLCanvasElement) => new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));

/** The place across the top, in late golden light on the day the trip starts. Returns the ground colour under it. */
export async function picture(ctx: CanvasRenderingContext2D, o: { place: string; theme?: string | null; title?: string; date?: string | null; height: number }): Promise<string> {
  const w = whereIs(o.place, o.theme, o.title);
  const when = goldenHour(w.at[0], w.at[1], o.date);
  const light = lightAt(new Date(when), w.at[0], w.at[1]);
  const ground = css(light.ground);
  const url = await still({ id: w.id, at: w.at, w: W / 2, h: o.height / 2, sharp: 2, name: w.say, local: w.local, lit: 1, when, roof: 0.95 });
  const img = url ? await loadImage(url) : null;
  if (img) {
    ctx.drawImage(img, 0, 0, W, o.height);
    // The photographer's name goes with the photo wherever it's sent.
    const by = await creditOf(w.id);
    if (by) {
      ctx.save();
      ctx.font = `21px ${SANS}`;
      ctx.textAlign = 'right';
      ctx.globalAlpha = 0.78;
      ctx.fillStyle = css(light.text);
      ctx.fillText(fit(ctx, by, W * 0.6), W - 30, 40);
      ctx.restore();
    }
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, o.height);
    g.addColorStop(0, css(light.top));
    g.addColorStop(0.5, css(light.mid));
    g.addColorStop(0.82, css(light.hor));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, o.height);
    ctx.fillStyle = css(light.text);
    ctx.font = `170px ${DISPLAY}`;
    ctx.fillText(fit(ctx, w.say, W - 130), 64, o.height * 0.5);
  }
  // Its ground runs on into whatever comes below.
  const deep = Math.round(o.height * 0.27);
  const g = ctx.createLinearGradient(0, o.height, 0, o.height - deep);
  for (const [a, at] of [[1, 0.03], [0.86, 0.18], [0.6, 0.38], [0.3, 0.6], [0.09, 0.82], [0, 1]]) g.addColorStop(at, css(light.ground, a));
  ctx.fillStyle = g;
  ctx.fillRect(0, o.height - deep, W, deep + 1);
  return ground;
}

/** The trip's name and dates on the ground. Returns where the ground may end. */
export function onGround(ctx: CanvasRenderingContext2D, ground: string, y: number, title: string, line: string): number {
  ctx.font = `68px ${DISPLAY}`;
  const lines = wrap(ctx, title, W - 128, 2);
  const h = 26 + lines.length * 68 + 62;
  ctx.fillStyle = ground;
  ctx.fillRect(0, y - 1, W, h + 60);
  ctx.fillStyle = '#FFFFFF';
  lines.forEach((l, i) => ctx.fillText(l, 64, y + 60 + i * 68));
  ctx.font = `34px ${SANS}`;
  ctx.fillStyle = C.pale;
  ctx.fillText(fit(ctx, line, W - 128), 64, y + 60 + (lines.length - 1) * 68 + 52);
  return y + h;
}

/** The pale sheet for the details, with a loose top edge. */
export function page(ctx: CanvasRenderingContext2D, y: number) {
  ctx.save();
  ctx.shadowColor = 'rgba(3, 8, 22, 0.5)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = -4;
  ctx.fillStyle = C.page;
  ctx.beginPath();
  ctx.moveTo(0, y + 22);
  ctx.bezierCurveTo(90, y + 6, 180, y + 2, 290, y + 12);
  ctx.bezierCurveTo(420, y + 24, 500, y + 26, 610, y + 14);
  ctx.bezierCurveTo(730, y + 1, 830, y + 2, 920, y + 14);
  ctx.bezierCurveTo(990, y + 22, 1030, y + 18, W, y + 10);
  ctx.lineTo(W, H + 20);
  ctx.lineTo(0, H + 20);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function footer(ctx: CanvasRenderingContext2D, o: { left?: string; note?: string; credit?: string }) {
  const y = H - 116;
  ctx.fillStyle = C.line;
  ctx.fillRect(64, y, W - 128, 2);
  if (o.left) {
    ctx.fillStyle = C.ink;
    ctx.font = `46px ${DISPLAY}`;
    ctx.fillText(o.left, 64, y + 56);
  }
  if (o.note) {
    ctx.fillStyle = C.mute;
    ctx.font = `24px ${SANS}`;
    ctx.fillText(o.note, 64, y + 90);
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = C.ink;
  ctx.font = `38px ${DISPLAY}`;
  ctx.fillText('Trip Companion', W - 64, y + 52);
  ctx.fillStyle = C.mute;
  ctx.font = `24px ${SANS}`;
  ctx.fillText(o.credit ? `${appHost()}. ${o.credit}` : appHost(), W - 64, y + 90);
  ctx.textAlign = 'left';
}

/** A photo print: white border, a little crooked, casting a small shadow. */
export function print(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, turn = 0, border = 14) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate((turn * Math.PI) / 180);
  ctx.translate(-w / 2, -h / 2);
  ctx.save();
  ctx.shadowColor = 'rgba(3, 8, 22, 0.45)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 7;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  ctx.beginPath();
  ctx.rect(border, border, w - border * 2, h - border * 2);
  ctx.clip();
  const s = Math.max((w - border * 2) / img.width, (h - border * 2) / img.height);
  ctx.drawImage(img, w / 2 - (img.width * s) / 2, h / 2 - (img.height * s) / 2, img.width * s, img.height * s);
  ctx.restore();
}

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

/** False for a photo whose site doesn't allow copies: drawing it would block saving the whole picture. */
export function canKeep(img: HTMLImageElement): boolean {
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0, 1, 1);
    g.getImageData(0, 0, 1, 1);
    return true;
  } catch {
    return false;
  }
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
