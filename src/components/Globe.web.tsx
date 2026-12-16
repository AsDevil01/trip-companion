// A real 3D globe drawn with WebGL by COBE (about 7 KB). It starts after the page has settled, draws at most
// 30 frames a second and only while something is moving (the opening sway, a spin with the finger, a flight to a
// place), then rests on a still frame. Budget phones, data saver and "reduce motion" get the still frame straight away.
import { useEffect, useRef } from 'react';
import { View } from 'react-native';

import { lowPower, whenIdle } from '@/lib/gpu';
import { useReduceMotion } from '@/lib/motion';

export type GlobePoint = { at: [number, number]; id?: string };

type Props = {
  size: number;
  /** Where the user starts from: a warm dot, and the arcs start here. */
  home?: [number, number] | null;
  places?: GlobePoint[];
  /** Fly to this place and zoom in a little. */
  focus?: [number, number] | null;
  /** Draw arcs from home to each place, growing in one after another. */
  arcs?: boolean;
  dark?: boolean;
  /** Sway gently for the first few seconds. */
  spin?: boolean;
};

const D = Math.PI / 180;
/** COBE's angles for a point to face the viewer. */
const facing = (lat: number, lon: number): [number, number] => [Math.PI - (lon * D - Math.PI / 2), lat * D];
const INTRO = 7000; // ms of gentle sway before it rests

export function Globe({ size, home, places = [], focus, arcs = true, dark, spin = true }: Props) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const still = useReduceMotion();
  // Live values the draw loop reads, so new props don't restart WebGL.
  const live = useRef({ focus, still, spin });
  const kick = useRef<() => void>(() => {});
  useEffect(() => {
    live.current = { focus, still, spin };
    kick.current();
  }, [focus, still, spin]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let globe: { update: (s: Record<string, unknown>) => void; destroy: () => void } | null = null;
    let raf = 0;
    let visible = false;
    let dead = false;
    let last = 0;
    let t0 = 0;
    const calmDevice = lowPower();
    const start = facing(home?.[0] ?? 21, home?.[1] ?? 79);
    const view = { phi: start[0] + 0.6, theta: start[1] * 0.6, scale: 0.92 };
    const drag = { on: false, x: 0, y: 0, dphi: 0, dtheta: 0 };
    const dpr = calmDevice ? 1 : Math.min(1.5, window.devicePixelRatio || 1);

    const markers = [
      ...(home ? [{ location: home, size: 0.07, color: [0.94, 0.62, 0.22] as [number, number, number] }] : []),
      ...places.map((p) => ({ location: p.at, size: 0.035 })),
    ];
    const allArcs = home && arcs ? places.map((p) => ({ from: home, to: p.at })) : [];

    const step = (now: number): boolean => {
      if (!globe) return false;
      const { focus: f, still: calm, spin: sway } = live.current;
      const quiet = calm || calmDevice;
      const age = now - t0;
      const target = f ? facing(f[0], f[1]) : facing(home?.[0] ?? 21, home?.[1] ?? 79);
      // A slow sway for the opening seconds, easing out to rest.
      const swayAmt = quiet || !sway || f ? 0 : Math.sin(age / 1300) * 0.28 * Math.max(0, 1 - age / INTRO);
      const tPhi = target[0] + swayAmt + drag.dphi;
      const tTheta = (f ? target[1] : target[1] * 0.75) + drag.dtheta;
      const tScale = f ? 1.25 : 1;
      const k = calm ? 1 : 0.09;
      view.phi += (tPhi - view.phi) * k;
      view.theta += (tTheta - view.theta) * k;
      view.scale += (tScale - view.scale) * k;
      if (!drag.on) {
        drag.dphi *= 0.92;
        drag.dtheta *= 0.92;
      }
      // Arcs grow in one by one.
      const grown = quiet ? 1 : Math.min(1, age / 2400);
      globe.update({
        phi: view.phi,
        theta: view.theta,
        scale: view.scale,
        arcs: allArcs.map((a, i) => ({ ...a, progress: Math.max(0, Math.min(1, grown * (allArcs.length + 2) - i * 0.8)) })),
      });
      const moving = Math.abs(tPhi - view.phi) + Math.abs(tTheta - view.theta) + Math.abs(tScale - view.scale) > 0.0015 || Math.abs(drag.dphi) + Math.abs(drag.dtheta) > 0.001;
      return drag.on || moving || (!quiet && (age < INTRO || grown < 1));
    };
    const loop = (now: number) => {
      raf = 0;
      if (dead || !visible || document.hidden) return;
      let more = true;
      if (now - last >= 32) {
        last = now;
        more = step(now);
      }
      if (more) raf = requestAnimationFrame(loop);
    };
    const go = () => {
      if (!raf && globe && visible && !document.hidden) raf = requestAnimationFrame(loop);
    };
    kick.current = go;

    const stopIdle = whenIdle(() => {
      import('cobe')
        .then(({ default: createGlobe }) => {
          if (dead) return;
          try {
            globe = createGlobe(el, {
              devicePixelRatio: dpr,
              width: size,
              height: size,
              phi: view.phi,
              theta: view.theta,
              dark: dark ? 1 : 0,
              diffuse: dark ? 1.4 : 1.15,
              mapSamples: calmDevice ? 8000 : 11000,
              mapBrightness: dark ? 4 : 5.5,
              mapBaseBrightness: dark ? 0.02 : 0,
              baseColor: dark ? [0.32, 0.38, 0.52] : [1, 1, 1],
              markerColor: [0.15, 0.39, 0.86],
              glowColor: dark ? [0.16, 0.22, 0.38] : [0.98, 0.93, 0.85],
              arcColor: [0.94, 0.62, 0.22],
              arcWidth: 0.6,
              arcHeight: 0.25,
              markers,
              arcs: [],
              scale: view.scale,
              opacity: 0.95,
            }) as unknown as typeof globe;
            t0 = performance.now();
            el.style.opacity = '1';
            step(t0);
            go();
          } catch {
            // No WebGL here: leave the space empty.
          }
        })
        .catch(() => {});
    });

    const io = new IntersectionObserver(([e]) => {
      visible = !!e?.isIntersecting;
      go();
    });
    io.observe(el);
    document.addEventListener('visibilitychange', go);

    // Spin it with a finger or mouse.
    const down = (e: PointerEvent) => {
      drag.on = true;
      drag.x = e.clientX;
      drag.y = e.clientY;
      el.style.cursor = 'grabbing';
      go();
    };
    const move = (e: PointerEvent) => {
      if (!drag.on) return;
      drag.dphi += (e.clientX - drag.x) / 160;
      drag.dtheta = Math.max(-0.6, Math.min(0.6, drag.dtheta + (e.clientY - drag.y) / 300));
      drag.x = e.clientX;
      drag.y = e.clientY;
    };
    const up = () => {
      drag.on = false;
      el.style.cursor = 'grab';
    };
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);

    return () => {
      dead = true;
      stopIdle();
      cancelAnimationFrame(raf);
      kick.current = () => {};
      io.disconnect();
      document.removeEventListener('visibilitychange', go);
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      globe?.destroy();
    };
    // Rebuild only when the picture itself changes; focus, motion and spin are read live.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, dark, home?.[0], home?.[1], places.map((p) => p.at.join()).join('|'), arcs]);

  return (
    <View pointerEvents="box-none" style={{ width: size, height: size }} aria-hidden>
      <canvas
        ref={canvas}
        style={{ width: size, height: size, opacity: 0, transition: 'opacity 1.2s ease', cursor: 'grab', touchAction: 'pan-y', contain: 'layout paint size' }}
      />
    </View>
  );
}
