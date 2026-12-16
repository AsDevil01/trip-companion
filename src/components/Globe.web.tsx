// A real 3D globe drawn with WebGL by COBE (about 7 KB). It loads after the page, draws only while on screen,
// can be spun with a finger, and flies to a place when asked. With less motion asked for, it draws one still frame.
import { useEffect, useRef } from 'react';
import { View } from 'react-native';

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
  /** Spin slowly on its own. */
  spin?: boolean;
};

const D = Math.PI / 180;
/** COBE's angles for a point to face the viewer. */
const facing = (lat: number, lon: number): [number, number] => [Math.PI - (lon * D - Math.PI / 2), lat * D];

export function Globe({ size, home, places = [], focus, arcs = true, dark, spin = true }: Props) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const still = useReduceMotion();
  // Live values the draw loop reads, so new props don't restart WebGL.
  const live = useRef({ focus, still, spin });
  useEffect(() => {
    live.current = { focus, still, spin };
  }, [focus, still, spin]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let globe: { update: (s: Record<string, unknown>) => void; destroy: () => void } | null = null;
    let raf = 0;
    let visible = false;
    let dead = false;
    const start = facing(home?.[0] ?? 21, home?.[1] ?? 79);
    const view = { phi: start[0] + 0.6, theta: start[1] * 0.6, scale: 0.92, t: 0 };
    const drag = { on: false, x: 0, y: 0, dphi: 0, dtheta: 0 };
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const t0 = performance.now();

    const markers = [
      ...(home ? [{ location: home, size: 0.07, color: [0.94, 0.62, 0.22] as [number, number, number] }] : []),
      ...places.map((p) => ({ location: p.at, size: 0.035 })),
    ];
    const allArcs = home && arcs ? places.map((p) => ({ from: home, to: p.at })) : [];

    const frame = () => {
      if (dead || !globe) return;
      const now = performance.now();
      const { focus: f, still: calm, spin: turning } = live.current;
      // Where the globe wants to face: the focus place, or near home with a slow sway.
      const target = f ? facing(f[0], f[1]) : facing(home?.[0] ?? 21, home?.[1] ?? 79);
      const sway = calm || !turning || f ? 0 : Math.sin((now - t0) / 4200) * 0.35;
      const tPhi = target[0] + sway + drag.dphi;
      const tTheta = (f ? target[1] : target[1] * 0.75) + drag.dtheta;
      const tScale = f ? 1.25 : 1;
      // Ease toward the target each frame (a soft spring).
      const k = calm ? 1 : 0.06;
      view.phi += (tPhi - view.phi) * k;
      view.theta += (tTheta - view.theta) * k;
      view.scale += (tScale - view.scale) * k;
      if (!drag.on) {
        drag.dphi *= 0.94;
        drag.dtheta *= 0.94;
      }
      // Arcs grow in one by one over the first two seconds.
      const grown = calm ? 1 : Math.min(1, (now - t0) / 2200);
      globe.update({
        phi: view.phi,
        theta: view.theta,
        scale: view.scale,
        arcs: allArcs.map((a, i) => ({ ...a, progress: Math.max(0, Math.min(1, grown * (allArcs.length + 2) - i * 0.8)) })),
      });
      if (!calm && visible) raf = requestAnimationFrame(frame);
    };
    const run = () => {
      cancelAnimationFrame(raf);
      if (visible && !document.hidden) raf = requestAnimationFrame(frame);
    };

    import('cobe')
      .then(({ default: createGlobe }) => {
        if (dead) return;
        try {
          globe = createGlobe(el, {
            devicePixelRatio: dpr,
            width: size * dpr,
            height: size * dpr,
            phi: view.phi,
            theta: view.theta,
            dark: dark ? 1 : 0,
            diffuse: dark ? 1.4 : 1.15,
            mapSamples: 14000,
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
          el.style.opacity = '1';
          frame();
          run();
        } catch {
          // No WebGL here: leave the space empty.
        }
      })
      .catch(() => {});

    const io = new IntersectionObserver(([e]) => {
      visible = !!e?.isIntersecting;
      run();
    });
    io.observe(el);
    const onVis = () => run();
    document.addEventListener('visibilitychange', onVis);

    // Spin it with a finger or mouse.
    const down = (e: PointerEvent) => {
      drag.on = true;
      drag.x = e.clientX;
      drag.y = e.clientY;
      el.style.cursor = 'grabbing';
    };
    const move = (e: PointerEvent) => {
      if (!drag.on) return;
      drag.dphi += (e.clientX - drag.x) / 160;
      drag.dtheta = Math.max(-0.6, Math.min(0.6, drag.dtheta + (e.clientY - drag.y) / 300));
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (live.current.still) frame();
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
      cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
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
