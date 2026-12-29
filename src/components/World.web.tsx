// A place as a photo you can look into: cut into layers that stand one behind the other, lit for the hour and the
// weather there, with its name standing in the sky behind them. Pages turn from one place to the next.
// The drawing code and the photo load on their own after the screen has shown, and nothing is drawn while it can't be seen.
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { gpuTier } from '@/lib/gpu';
import { useReduceMotion } from '@/lib/motion';
import { letters } from '@/lib/world/letters';
import { cloudy, css, type Light, lightAt } from '@/lib/world/light';
import { getPic, loadSky, loadWorld, wantPic } from '@/lib/world/load';
import type { Pic } from '@/lib/world/pic';
import { WHAT } from '@/lib/world/pics';
import type { Box, Stage } from '@/lib/world/stage';
import { useAir } from '@/lib/world/weather';
import { type Lay, layName } from '@/lib/world/words';

import type { WorldProps } from './World';

export type { WorldProps } from './World';

/** A plain sky in the right light, for the moment before the picture goes up. */
const sky = (l: Light) => `linear-gradient(180deg, ${css(l.top)} 0%, ${css(l.mid)} 46%, ${css(l.hor)} 78%)`;
/** The picture runs into the plain ground colour, so whatever comes below joins without a seam. */
const ground = (l: Light) => `linear-gradient(0deg, ${[[1, 4], [0.86, 18], [0.6, 38], [0.3, 60], [0.09, 82], [0, 100]].map(([a, at]) => `${css(l.ground, a)} ${at}%`).join(', ')})`;

/** Whether the smaller version of the photo has pixels enough for a picture this size, or the connection asks for it. */
function wantsSmall(w: number, h: number): boolean {
  const net = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (net?.saveData || /2g|3g/.test(net?.effectiveType ?? '')) return true;
  const sharp = Math.min(gpuTier() === 'high' ? 2.4 : 1.35, window.devicePixelRatio || 1);
  return Math.max(w * 1.1, h * 1.35) * sharp < 1250;
}

export function World({ id, place, name, local, at, height, lit = 1, build = null, base, roof, over, when, onTurn, label, note, next, style, children }: WorldProps) {
  const box = useRef<HTMLDivElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const stage = useRef<Stage | null>(null);
  const [up, setUp] = useState(false);
  /** The name stands alone in its sky: its photo is still on the way, or can't come. */
  const [bare, setBare] = useState(false);
  // The plain name only shows when the picture is taking its time, or isn't coming.
  const [late, setLate] = useState(false);
  const isLate = useRef(false);
  // Bumped when the browser takes the graphics away, to start again with a fresh canvas.
  const [life, setLife] = useState(0);
  const calm = useReduceMotion();
  const t = when?.getTime();
  const [lat, lon] = at;
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (t) return;
    const every = setInterval(() => setTick((v) => v + 1), 60_000);
    return () => clearInterval(every);
  }, [t]);
  // The weather there now. A picture of another moment has a clear sky.
  const air = useAir(t ? null : at);
  const grey = air?.grey ?? 0;
  const rain = air?.rain ?? 0;
  const snow = !!air?.snow;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- tick: read the clock again each minute
  const plain = useMemo(() => cloudy(lightAt(t ? new Date(t) : new Date(), lat, lon), grey), [t, lat, lon, tick, grey]);

  // What the drawing code needs next; it reads this whenever it is ready.
  const want = useRef({ id, place, name, local, at, lit, build, base, roof, over, height, rain, snow, grey, t });
  const apply = useRef<() => void>(() => {});
  useEffect(() => {
    want.current = { id, place, name, local, at, lit, build, base, roof, over, height, rain, snow, grey, t };
    apply.current();
  });

  useEffect(() => {
    const el = box.current;
    const cv = canvas.current;
    if (!el || !cv) return;
    let live = true;
    let tidy = () => {};
    const tier = gpuTier();
    if (tier === 'none') return;
    const still = tier === 'still' || calm;
    // Ask for the photo now, so it travels alongside the drawing code.
    const small = () => wantsSmall(el.clientWidth, el.clientHeight);
    void getPic(want.current.id, small()).catch(() => {});
    Promise.all([loadWorld(), letters(want.current.name, want.current.local)])
      .then(([k]) => {
        if (!live) return;
        let retry = 0;
        let tries = 0;
        /** What has been asked for, and what is standing. */
        let asked: { id: string; place: string; name?: string; local?: string; small: boolean } | null = null;
        let shown: { pic: Pic | null; w: typeof want.current } | null = null;
        let turnNo = 0;
        let soon = 0;
        let greyed = 0;
        const half = () => el.clientWidth / Math.max(1, el.clientHeight) / 2;
        const options = (w = want.current) => ({
          words: w.name ? { name: w.name, local: w.local } : undefined,
          base: w.base,
          // The room kept for the buttons over the sky is so many pixels, whatever the picture's height has become.
          roof: w.roof === undefined ? undefined : 1 - ((1 - w.roof) * w.height) / Math.max(1, el.clientHeight),
          over: w.over?.map(([x, y, wide, high]): Box => {
            const tall = Math.max(1, el.clientHeight);
            const left = (x < 0 ? el.clientWidth + x : x) / tall - half();
            return [left, 1 - (y + high) / tall, left + wide / tall, 1 - y / tall];
          }),
          scale: tier === 'high' ? 1 : 0.62,
        });
        const lightOf = (pic: Pic | null, w = want.current) => {
          greyed = w.grey;
          return cloudy(lightAt(w.t ? new Date(w.t) : new Date(), w.at[0], w.at[1], pic ? k.lookOf(pic.facts, half(), options(w)) : k.bareLook(half(), options(w))), w.grey);
        };
        const make = (pic: Pic | null, w: typeof want.current) => ({ ...(pic ? k.sceneOf(pic, options(w)) : k.bareOf(options(w))), light: () => lightOf(pic) });
        const st = new k.Stage({
          canvas: cv,
          quality: tier === 'high' ? 'high' : 'low',
          still,
          sky: loadSky,
          onReady: () => live && setUp(true),
          onLost: () => {
            if (!live) return;
            stage.current = null;
            setUp(false);
            setTimeout(() => live && setLife((v) => v + 1), 400);
          },
        });
        stage.current = st;
        const relight = (smooth: boolean) => shown && st.setLight(lightOf(shown.pic, { ...want.current, at: shown.w.at }), smooth);
        const again = () => {
          asked = shown?.pic ? { id: shown.w.id, place: shown.w.place, name: shown.w.name, local: shown.w.local, small: small() } : null;
          update(true);
        };
        const put = (pic: Pic | null, w: typeof want.current, how: 'turn' | 'cut' | 'rise') => {
          shown = { pic, w };
          setBare(!pic);
          void st.show(make(pic, w), how);
        };
        function update(retrying = false) {
          if (!live) return;
          const w = want.current;
          st.setBuild(w.build);
          st.setLit(w.lit);
          st.setWeather(w.grey, w.rain, w.snow);
          const same = asked && asked.id === w.id && asked.place === w.place && asked.name === w.name && asked.local === w.local;
          // It has grown since: the small version no longer has the pixels for it.
          const sharper = same && asked!.small && !small();
          if (same && !sharper) {
            // Clouds came over, or cleared.
            if (w.grey !== greyed) relight(true);
            return;
          }
          const first = !shown;
          asked = { id: w.id, place: w.place, name: w.name, local: w.local, small: small() };
          const mine = ++turnNo;
          window.clearTimeout(retry);
          window.clearTimeout(soon);
          if (!retrying) tries = 0;
          const named = () => !!shown && !shown.pic && shown.w.id === w.id && shown.w.name === w.name;
          // A photo that takes a moment, or can't come: turn to the place's name in its own sky, and stand the photo up when it's here.
          const nameFirst = () =>
            letters(w.name, w.local).then(() => {
              if (live && mine === turnNo && !first && !sharper && w.name && !named()) put(null, w, still ? 'cut' : 'turn');
            });
          if (!first && !sharper) soon = window.setTimeout(nameFirst, 420);
          // The new name's letters have to be here before it can be set.
          Promise.all([getPic(w.id, asked.small), letters(w.name, w.local)])
            .then(([pic]) => {
              if (!live || mine !== turnNo) return;
              window.clearTimeout(soon);
              tries = 0;
              // A name that is already standing stays where it is, whether it was drawn or still plain text.
              const stands = first ? isLate.current && !!w.name : named();
              put(pic, w, sharper || still || (first && w.build !== null) ? 'cut' : stands ? 'rise' : 'turn');
            })
            .catch(() => {
              // No photo: the sky and the name stay, and it tries again in a while.
              if (!live || mine !== turnNo) return;
              window.clearTimeout(soon);
              void nameFirst();
              asked = null;
              if (tries++ < 5) retry = window.setTimeout(again, 2500 * tries);
            });
        }
        apply.current = () => update();
        const back = () => !asked && again();
        window.addEventListener('online', back);

        st.resize(el.clientWidth, el.clientHeight);
        update();

        const size = new ResizeObserver(() => {
          // The same picture, with its lettering fitted to the new height.
          const s = shown;
          st.resize(el.clientWidth, el.clientHeight, s ? () => make(s.pic, s.w) : undefined);
          relight(false);
          if (asked?.small && !small()) update();
        });
        size.observe(el);

        // Only draw while it can be seen, and give the memory back if it stays hidden.
        let nap = 0;
        const eye = new IntersectionObserver(([e]) => {
          st.setVisible(e.isIntersecting);
          window.clearTimeout(nap);
          if (e.isIntersecting) st.wake();
          else nap = window.setTimeout(() => st.sleep(), 20_000);
        }, { rootMargin: '40px' });
        eye.observe(el);

        // The light moves on with the clock.
        const clock = window.setInterval(() => !want.current.t && document.visibilityState === 'visible' && relight(true), 60_000);

        // Look around: tilt the phone, or move the pointer.
        let bx: number | null = null;
        let by = 0;
        const tilt = (e: DeviceOrientationEvent) => {
          if (e.gamma === null || e.beta === null) return;
          if (bx === null) {
            bx = e.gamma;
            by = e.beta;
          }
          // Whatever way it is being held becomes "straight ahead" after a moment.
          bx += (e.gamma - bx) * 0.012;
          by += (e.beta - by) * 0.012;
          st.look((e.gamma - bx) / 16, (e.beta - by) / 18);
        };
        const point = (e: PointerEvent) => {
          if (e.pointerType !== 'mouse') return;
          const r = el.getBoundingClientRect();
          if (r.bottom < 0) return;
          st.look(((e.clientX - r.left) / r.width - 0.5) * 2, ((e.clientY - r.top) / r.height - 0.5) * -1.2);
        };
        // Walk in a little as the page scrolls past.
        let scroller: Element | null = el.parentElement;
        while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
        const walk = () => scroller && st.setWalk(Math.min(1, scroller.scrollTop / Math.max(1, el.clientHeight)) * 0.42);
        if (!still) {
          window.addEventListener('deviceorientation', tilt);
          window.addEventListener('pointermove', point, { passive: true });
          scroller?.addEventListener('scroll', walk, { passive: true });
        }
        tidy = () => {
          size.disconnect();
          eye.disconnect();
          window.clearTimeout(nap);
          window.clearTimeout(retry);
          window.clearTimeout(soon);
          window.clearInterval(clock);
          window.removeEventListener('online', back);
          window.removeEventListener('deviceorientation', tilt);
          window.removeEventListener('pointermove', point);
          scroller?.removeEventListener('scroll', walk);
          apply.current = () => {};
          st.dispose();
          stage.current = null;
        };
      })
      .catch((e) => {
        // No moving picture on this browser: the sky and the name stay.
        if (typeof console !== 'undefined') console.warn('world', e);
      });
    return () => {
      live = false;
      tidy();
    };
  }, [life, calm]);

  const [lay, setLay] = useState<Lay | null>(null);
  useEffect(() => {
    const t = setTimeout(
      () => {
        isLate.current = true;
        setLate(true);
      },
      gpuTier() === 'none' ? 0 : 1400,
    );
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!name) return;
    let on = true;
    const put = () => {
      const el = box.current;
      if (on && el && el.clientHeight) setLay(layName({ name, local }, { half: el.clientWidth / el.clientHeight / 2, base, roof }));
    };
    void letters(name, local).then(put);
    window.addEventListener('resize', put);
    return () => {
      on = false;
      window.removeEventListener('resize', put);
    };
  }, [name, local, base, roof, height]);

  // Swipe sideways to turn the page; up and down still scrolls.
  const from = useRef<{ x: number; y: number; t: number } | null>(null);
  const touch = onTurn
    ? {
        onTouchStart: (e: React.TouchEvent) => (from.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() }),
        onTouchMove: (e: React.TouchEvent) => {
          const f = from.current;
          if (f) stage.current?.look(((f.x - e.touches[0].clientX) / 150) * 1.1, 0);
        },
        onTouchEnd: (e: React.TouchEvent) => {
          const f = from.current;
          from.current = null;
          if (!f) return;
          const dx = e.changedTouches[0].clientX - f.x;
          const dy = e.changedTouches[0].clientY - f.y;
          stage.current?.look(0, 0);
          if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.4 && Date.now() - f.t < 900) onTurn(dx < 0 ? 1 : -1);
        },
      }
    : {};

  // With this one up, fetch the photos of the pages beside it, so turning to them doesn't wait.
  const soon = next?.join() ?? '';
  useEffect(() => {
    if (!up || !soon) return;
    const wait = setTimeout(() => {
      const el = box.current;
      if (el) soon.split(',').forEach((n) => wantPic(n, wantsSmall(el.clientWidth, el.clientHeight)));
    }, 900);
    return () => clearTimeout(wait);
  }, [up, soon]);

  const flat = gpuTier() === 'none';
  return (
    <View style={[{ height, overflow: 'hidden' }, style]}>
      <div ref={box} role="img" aria-label={label ?? (WHAT[id] && !bare ? `Photo: ${WHAT[id]}` : place)} data-world={up ? 'up' : 'wait'} data-place={id} {...touch} style={{ position: 'absolute', inset: 0, backgroundImage: sky(plain), touchAction: 'pan-y', userSelect: 'none' }}>
        {flat ? null : <canvas key={life} ref={canvas} aria-hidden style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block', opacity: up ? 1 : 0, transition: 'opacity 160ms linear' }} />}
      </div>
      {name ? <Name name={name} local={local} lay={lay} height={height} ink={css(plain.text)} seen={!up && late} /> : null}
      {flat ? <Flat id={id} name={name} local={local} base={base} roof={roof} light={plain} box={box} /> : null}
      <div aria-hidden style={{ position: 'absolute', left: 0, right: 0, bottom: -1, height: '27%', minHeight: 40, backgroundImage: ground(plain), pointerEvents: 'none' }} />
      {note && WHAT[id] && !bare ? (
        <div aria-hidden style={{ position: 'absolute', right: 12, bottom: 5, left: 12, textAlign: 'right', fontFamily: 'Anek_500, system-ui, sans-serif', fontSize: 10.5, lineHeight: '13px', color: 'rgba(255,255,255,0.72)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', pointerEvents: 'none' }}>
          {`Photo: ${WHAT[id]}`}
        </div>
      ) : null}
      <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
        {children}
      </View>
    </View>
  );
}

/** Browsers that can't draw in 3D get the same photo as plain pictures, one laid over the other, dimmed after dark. */
function Flat({ id, name, local, base, roof, light, box }: { id: string; name?: string; local?: string; base?: number; roof?: number; light: Light; box: React.RefObject<HTMLDivElement | null> }) {
  const [got, setGot] = useState<{ at: React.CSSProperties; url: string }[]>([]);
  useEffect(() => {
    let on = true;
    let urls: string[] = [];
    void Promise.all([getPic(id, true), import('@/lib/world/scene'), letters(name, local)])
      .then(([pic, { placed }]) => {
        const el = box.current;
        if (!on || !el) return;
        const put = () => {
          const h = el.clientHeight;
          const half = el.clientWidth / h / 2;
          const [x0, y0, x1, y1] = placed(pic.facts, half, { words: name ? { name, local } : undefined, base, roof });
          urls.forEach((u) => URL.revokeObjectURL(u));
          urls = pic.facts.parts.map((_, i) => URL.createObjectURL(pic.part(i)));
          setGot(
            pic.facts.parts.map((p, i) => ({
              url: urls[i],
              at: { position: 'absolute', left: (x0 + p.at[0] * (x1 - x0) + half) * h, bottom: (y0 + p.at[1] * (y1 - y0)) * h, width: p.at[2] * (x1 - x0) * h, height: p.at[3] * (y1 - y0) * h, maxWidth: 'none' },
            })),
          );
        };
        put();
      })
      .catch(() => {});
    return () => {
      on = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [id, name, local, base, roof, box]);
  const g = light.gain;
  const dim = Math.min(1.05, Math.sqrt((g[0] + g[1] + g[2]) / 3));
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none', filter: `brightness(${dim.toFixed(2)}) saturate(${light.sat.toFixed(2)})` }}>
      {got.map((p) => (
        <img key={p.url} src={p.url} alt="" draggable={false} style={p.at} />
      ))}
    </div>
  );
}

/** The place's name as plain text, standing exactly where the lettering in the picture will. Once that's up it is only there to be read out. */
function Name({ name, local, lay, height, ink, seen }: { name: string; local?: string; lay: Lay | null; height: number; ink: string; seen: boolean }) {
  const px = (v: number) => v * height;
  const line = (size: number, base: number, left: number, face: string): React.CSSProperties => ({ position: 'absolute', left, bottom: base, fontFamily: `${face}, AnekTight_800, system-ui, sans-serif`, fontWeight: 400, fontSize: size, lineHeight: 1, whiteSpace: 'nowrap', transform: 'translateY(21%)' });
  return (
    <h1 data-name={seen ? 'text' : 'drawn'} style={{ position: 'absolute', inset: 0, margin: 0, overflow: 'hidden', color: ink, opacity: seen && lay ? 1 : 0, pointerEvents: 'none', userSelect: 'none' }}>
      {local && lay ? (
        <span lang="und" aria-hidden style={line(px(lay.localSize), px(lay.base + lay.step * (lay.lines.length - 1) + lay.size * 0.7 + lay.localSize * 0.34), px(lay.left), 'AnekLocal')}>
          {local}
        </span>
      ) : null}
      {lay
        ? lay.lines.map((l, i) => (
            <span key={l} style={line(px(lay.size), px(lay.base + lay.step * (lay.lines.length - 1 - i)), px(lay.left - lay.size * 0.03), lay.face)}>
              {l + (i < lay.lines.length - 1 ? ' ' : '')}
            </span>
          ))
        : name}
    </h1>
  );
}
