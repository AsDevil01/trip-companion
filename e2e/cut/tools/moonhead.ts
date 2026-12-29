// The trip header at night: does the moon stand clear of its buttons, the land and the edges, for every place?
import { read } from '../trip-companion/src/lib/world/pic';
import { lookOf, placed } from '../trip-companion/src/lib/world/scene';
import type { Box } from '../trip-companion/src/lib/world/stage';
import { PICS } from '../trip-companion/src/lib/world/pics';
async function run(shapes: [string, number, number, number][], on: boolean) {
  const out: unknown[] = [];
  for (const id of Object.keys(PICS)) {
    const f = read(await (await fetch(`../trip-companion/public/places/${PICS[id][0]}.${PICS[id][1]}.pic`)).arrayBuffer()).facts;
    for (const [tag, w, h, inset] of shapes) {
      const half = w / h / 2;
      const over = ([[14, inset + 9, 36, 36], [w - 202, inset + 9, 190, 36]] as const).map(([x, y, a, b]): Box => [x / h - half, 1 - (y + b) / h, (x + a) / h - half, 1 - y / h]);
      const o = { over: on ? over : undefined };
      const b = placed(f, half, o); const L = lookOf(f, half, o); const x = L.moon![0] * half, y = L.moon![1], R = 0.027;
      const line = (f.line ?? []).map((v: number, i: number, a: number[]) => [b[0] + ((i + 0.5) / a.length) * (b[2] - b[0]), b[1] + v * (b[3] - b[1])]);
      const land = Math.min(...line.map(([at, v]) => Math.hypot(at - x, Math.max(0, y - v))), 9) - R;
      const but = Math.min(...over.map(([a, c, e, g]) => Math.hypot(Math.max(0, a - x, x - e), Math.max(0, c - y, y - g)))) - R;
      const edge = Math.min(half - Math.abs(x), 1 - y) - R;
      out.push({ id, tag, at: [Math.round((x + half) * h), Math.round((1 - y) * h)], land: Math.round(land * h), button: Math.round(but * h), edge: Math.round(edge * h) });
    }
  }
  return out;
}
Object.assign(window, { run }); document.title = 'ready';
