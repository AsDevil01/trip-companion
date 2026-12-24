// A place as a paper pop-up picture: real light for the hour there, your group standing in it, and pages that turn.
// The drawing code loads on its own after the screen has shown, and never runs while it can't be seen.
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { gpuTier } from '@/lib/gpu';
import { useReduceMotion } from '@/lib/motion';
import { letters } from '@/lib/paper/letters';
import type { Mode } from '@/lib/paper/kit';
import { cloudy, css, groundColour, type Light, lightAt } from '@/lib/paper/light';
import { loadPaper } from '@/lib/paper/load';
import type { Stage } from '@/lib/paper/stage';
import { useAir } from '@/lib/paper/weather';
import { type Lay, layName } from '@/lib/paper/words';

import type { PaperWorldProps } from './PaperWorld';

export type { PaperWorldProps } from './PaperWorld';

/** A plain sky in the right light, with the ground in place, for the moment before the paper goes up. */
const sky = (l: Light) => `linear-gradient(0deg, ${css(groundColour(l))} 7%, transparent 7%), linear-gradient(180deg, ${css(l.top)} 0%, ${css(l.mid)} 46%, ${css(l.hor)} 74%)`;

export function PaperWorld({ id, place, name, local, at, height, people = 4, mode = null, lit = 1, build = null, base, roof, when, onTurn, label, style, children }: PaperWorldProps) {
  const box = useRef<HTMLDivElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const stage = useRef<Stage | null>(null);
  const [up, setUp] = useState(false);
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
  const want = useRef({ id, place, name, local, at, people, mode, lit, build, base, roof, height, rain, snow, grey, t });
  const shown = useRef<{ id: string; place: string; name?: string; local?: string; people: number; mode: Mode | null } | null>(null);
  const apply = useRef<() => void>(() => {});
  useEffect(() => {
    want.current = { id, place, name, local, at, people, mode, lit, build, base, roof, height, rain, snow, grey, t };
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
    Promise.all([loadPaper(), letters(want.current.name, want.current.local)])
      .then(([k]) => {
        if (!live) return;
        const st = new k.Stage({
          canvas: cv,
          quality: tier === 'high' ? 'high' : tier === 'still' ? 'low' : 'low',
          still,
          onReady: () => live && setUp(true),
          onLost: () => {
            if (!live) return;
            stage.current = null;
            setUp(false);
            setTimeout(() => live && setLife((v) => v + 1), 400);
          },
        });
        stage.current = st;
        const half = () => el.clientWidth / Math.max(1, el.clientHeight) / 2;
        const make = (w = want.current) => {
          // The room kept for the buttons over the sky is so many pixels, whatever the picture's height has become.
          const roof = w.roof === undefined ? undefined : 1 - ((1 - w.roof) * w.height) / Math.max(1, el.clientHeight);
          return k.scene(w.id, { words: w.name ? { name: w.name, local: w.local } : undefined, people: w.people, mode: w.mode, base: w.base, roof }, w.place);
        };
        let greyed = 0;
        const relight = (smooth: boolean, sc = make()) => {
          const w = want.current;
          greyed = w.grey;
          st.setLight(cloudy(lightAt(w.t ? new Date(w.t) : new Date(), w.at[0], w.at[1], { horizon: sc.horizon, faces: sc.faces, moon: sc.moon, half: half() }), w.grey), smooth);
        };
        shown.current = null;
        let busy = false;
        const update = async () => {
          if (!live || busy) return;
          const w = want.current;
          const s = shown.current;
          st.setBuild(w.build);
          st.setLit(w.lit);
          st.setRain(w.rain, w.snow);
          const same = s && s.id === w.id && s.place === w.place && s.name === w.name;
          if (same && s.mode === w.mode && s.people === w.people) {
            // Clouds came over, or cleared.
            if (w.grey !== greyed) relight(true);
            return;
          }
          if (!same && s) {
            // The new name's letters have to be here before it can be cut.
            busy = true;
            await letters(w.name, w.local);
            busy = false;
            if (!live) return;
          }
          const now = want.current;
          shown.current = { id: now.id, place: now.place, name: now.name, local: now.local, people: now.people, mode: now.mode };
          const sc = make();
          if (same && s && s.mode === now.mode) {
            st.redraw('people', sc);
            return;
          }
          st.show(sc, same ? 'swap' : s ? 'turn' : now.build === null && !still ? 'turn' : 'cut');
          relight(!!s, sc);
          if (now !== want.current) void update();
        };
        apply.current = () => void update();

        st.resize(el.clientWidth, el.clientHeight);
        relight(false);
        void update();

        const size = new ResizeObserver(() => {
          // The same picture, with its lettering fitted to the new height.
          st.resize(el.clientWidth, el.clientHeight, shown.current ? () => make({ ...want.current, ...shown.current }) : undefined);
          relight(false);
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
          window.clearInterval(clock);
          window.removeEventListener('deviceorientation', tilt);
          window.removeEventListener('pointermove', point);
          scroller?.removeEventListener('scroll', walk);
          apply.current = () => {};
          st.dispose();
          stage.current = null;
        };
      })
      .catch((e) => {
        // No paper picture on this browser: the sky and the name stay.
        if (typeof console !== 'undefined') console.warn('paper', e);
      });
    return () => {
      live = false;
      tidy();
    };
  }, [life, calm]);

  const [lay, setLay] = useState<Lay | null>(null);
  // The plain name only shows when the picture is taking its time, or isn't coming.
  const [late, setLate] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLate(true), gpuTier() === 'none' ? 0 : 1400);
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

  return (
    <View style={[{ height, overflow: 'hidden' }, style]}>
      <div
        ref={box}
        role="img"
        aria-label={label ?? name ?? place}
        data-paper={up ? 'up' : 'wait'}
        data-place={id}
        {...touch}
        style={{ position: 'absolute', inset: 0, backgroundImage: sky(plain), touchAction: 'pan-y', userSelect: 'none' }}>
        <canvas key={life} ref={canvas} aria-hidden style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block', opacity: up ? 1 : 0, transition: 'opacity 160ms linear' }} />
        {/* Its ground fades into the plain ground colour, so whatever comes below joins without a seam. */}
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: -1, height: '9%', minHeight: 20, backgroundImage: `linear-gradient(0deg, ${css(groundColour(plain))} 12%, transparent)` }} />
      </div>
      {name ? <Name name={name} local={local} lay={lay} height={height} ink={css(plain.text)} seen={!up && late} /> : null}
      <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
        {children}
      </View>
    </View>
  );
}

/** The place's name as plain text, standing exactly where the paper letters will. Once they're up it is only there to be read out. */
function Name({ name, local, lay, height, ink, seen }: { name: string; local?: string; lay: Lay | null; height: number; ink: string; seen: boolean }) {
  const px = (v: number) => v * height;
  const line = (size: number, base: number, left: number, face: string): React.CSSProperties => ({ position: 'absolute', left, bottom: base, fontFamily: `${face}, AnekTight_800, system-ui, sans-serif`, fontWeight: 400, fontSize: size, lineHeight: 1, whiteSpace: 'nowrap', transform: 'translateY(21%)' });
  return (
    <h1 data-name={seen ? 'text' : 'paper'} style={{ position: 'absolute', inset: 0, margin: 0, overflow: 'hidden', color: ink, opacity: seen && lay ? 1 : 0, pointerEvents: 'none', userSelect: 'none' }}>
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
