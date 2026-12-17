// Home's 3D travel island (see lib/world/scene.ts). The 3D library loads in its own file after the page is up;
// until then, and on browsers without WebGL, the soft colour field and globe stay in its place.
// Drag sideways to turn the island; the plane flies to the kind of trip you type or point at.
import { Asset } from 'expo-asset';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { Aurora } from '@/components/Aurora';
import { Globe } from '@/components/Globe';
import { ICONS } from '@/components/Icon3D';
import { gpuTier, whenIdle } from '@/lib/gpu';
import { useReduceMotion } from '@/lib/motion';
import { homeLand } from '@/lib/world/homes';
import type { World as W, Zone } from '@/lib/world/scene';

export type WorldProps = {
  height: number;
  dark: boolean;
  bg: string;
  city: string;
  /** The kind of trip to fly to, or null to wander. */
  focus: Zone | null;
  /** Place names to show next to each kind of trip. */
  names: Partial<Record<Zone, string[]>>;
  /** For the fallback globe. */
  home: [number, number] | null;
  places: { at: [number, number] }[];
  focusAt: [number, number] | null;
};

const LABELS: Record<Zone, string> = {
  snow: 'Snow peaks',
  hills: 'Hills and coffee',
  city: 'City breaks',
  heritage: 'Temples and ruins',
  backwaters: 'Backwaters',
  beach: 'Beaches',
  desert: 'Desert and forts',
};
const ICON_OF: Record<Zone, keyof typeof ICONS> = { snow: 'mountain', hills: 'tree', city: 'hotel', heritage: 'temple', backwaters: 'palm', beach: 'beach', desert: 'sun' };

function scroller(el: HTMLElement | null): HTMLElement | null {
  for (let n = el?.parentElement; n; n = n.parentElement) {
    const oy = getComputedStyle(n).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight) return n;
  }
  return null;
}

function pill(dark: boolean, strong: boolean) {
  const d = document.createElement('div');
  Object.assign(d.style, {
    position: 'absolute',
    left: '0',
    top: '0',
    transform: 'translate(-9999px,0)',
    padding: strong ? '7px 12px' : '5px 10px',
    borderRadius: '999px',
    font: `${strong ? 700 : 600} ${strong ? 13 : 12}px Manrope_600SemiBold, system-ui, sans-serif`,
    color: dark ? '#EAF0FF' : '#14213D',
    background: dark ? 'rgba(15,24,44,0.62)' : 'rgba(255,255,255,0.72)',
    border: `0.5px solid ${dark ? 'rgba(255,255,255,0.16)' : 'rgba(20,33,61,0.10)'}`,
    backdropFilter: 'blur(12px)',
    webkitBackdropFilter: 'blur(12px)',
    boxShadow: '0 6px 18px rgba(10,20,40,0.12)',
    whiteSpace: 'nowrap',
    pointerEvents: 'none',
    transition: 'opacity 260ms cubic-bezier(.2,0,0,1)',
    opacity: '0',
    willChange: 'transform',
  } as Partial<CSSStyleDeclaration>);
  return d;
}

export function World(p: WorldProps) {
  const wrap = useRef<HTMLElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const overlay = useRef<HTMLElement | null>(null);
  const world = useRef<W | null>(null);
  const live = useRef(p);
  useEffect(() => {
    live.current = p;
  });
  const reduce = useReduceMotion();
  const [state, setState] = useState<'wait' | 'on' | 'off'>('wait');

  useEffect(() => {
    const tier = gpuTier();
    let gone = false;
    if (tier === 'none') {
      const t = setTimeout(() => setState('off'), 0);
      return () => clearTimeout(t);
    }
    let cleanup = () => {};
    const stop = whenIdle(() => {
      import('@/lib/world/scene')
        .then(({ createWorld }) => {
          const el = canvas.current, box = wrap.current, ov = overlay.current;
          if (gone || !el || !box || !ov) return;
          const icons: Partial<Record<Zone, string>> = {};
          (Object.keys(ICON_OF) as Zone[]).forEach((z) => (icons[z] = Asset.fromModule(ICONS[ICON_OF[z]]).uri));
          let w: W;
          try {
            w = createWorld({ canvas: el, dark: live.current.dark, land: homeLand(new URLSearchParams(location.search).get('home') ?? live.current.city), icons, quality: tier === 'high' ? 'high' : 'low', still: tier === 'still' || reduce });
          } catch {
            return setState('off');
          }
          world.current = w;
          const fit = () => w.resize(box.clientWidth, box.clientHeight);
          fit();
          const ro = new ResizeObserver(fit);
          ro.observe(box);
          w.focus(live.current.focus);

          // Labels over the canvas: your city's pin, and the kind of trip the plane is heading to.
          const dark = live.current.dark;
          const home = pill(dark, false);
          const dest = pill(dark, true);
          ov.append(home, dest);
          let shown: Zone | null = null;
          w.onFrame(() => {
            const a = w.anchors();
            const L = live.current;
            home.textContent = `📍 ${L.city}`;
            home.style.transform = `translate(${Math.round(a.home.x)}px, ${Math.round(a.home.y)}px) translate(-50%, -100%)`;
            home.style.opacity = '1';
            const z = L.focus ?? w.heading();
            if (z !== shown) {
              shown = z;
              const names = (L.names[z] ?? []).slice(0, 2).join(', ');
              dest.textContent = names ? `${LABELS[z]} · ${names}` : LABELS[z];
              dest.style.opacity = '0';
              requestAnimationFrame(() => (dest.style.opacity = '1'));
            }
            const at = a[z];
            const half = dest.offsetWidth / 2;
            const x = Math.max(half + 8, Math.min(box.clientWidth - half - 8, at.x));
            dest.style.transform = `translate(${Math.round(x)}px, ${Math.round(at.y)}px) translate(-50%, -100%)`;
          });

          // Scrolling the page dives the camera in a little as the hero leaves.
          const sc = scroller(box);
          const onScroll = () => w.scroll((sc?.scrollTop ?? 0) / Math.max(1, box.clientHeight));
          sc?.addEventListener('scroll', onScroll, { passive: true });

          // Drag sideways to turn the island; vertical moves still scroll the page.
          let x0: number | null = null, y0 = 0, sideways = false;
          const down = (e: PointerEvent) => ((x0 = e.clientX), (y0 = e.clientY), (sideways = false));
          const move = (e: PointerEvent) => {
            if (x0 === null) return;
            const dx = e.clientX - x0, dy = e.clientY - y0;
            if (!sideways && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) sideways = true;
            if (sideways) {
              w.drag(dx);
              x0 = e.clientX;
            }
          };
          const up = () => (x0 = null);
          el.addEventListener('pointerdown', down);
          window.addEventListener('pointermove', move, { passive: true });
          window.addEventListener('pointerup', up);
          window.addEventListener('pointercancel', up);

          setState('on');
          cleanup = () => {
            ro.disconnect();
            sc?.removeEventListener('scroll', onScroll);
            el.removeEventListener('pointerdown', down);
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            window.removeEventListener('pointercancel', up);
            home.remove();
            dest.remove();
            w.dispose();
            world.current = null;
          };
        })
        .catch(() => !gone && setState('off'));
    }, 500);
    return () => {
      gone = true;
      stop();
      cleanup();
    };
    // The scene is rebuilt when light/dark or the home city changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.dark, p.city]);

  useEffect(() => {
    world.current?.focus(p.focus);
  }, [p.focus]);

  return (
    <View ref={wrap as never} style={{ height: p.height, width: '100%' }} pointerEvents="box-none" {...({ dataSet: { world: state } } as object)}>
      {/* The sky: the soft colour field stays behind the island in every mode. */}
      <View style={{ position: 'absolute', inset: 0 } as object} pointerEvents="none">
        <Aurora height={p.height} dark={p.dark} bg={p.bg} />
      </View>
      {state === 'off' ? (
        <View style={{ position: 'absolute', right: -78, top: 34 }}>
          <Globe size={300} dark={p.dark} home={p.home} places={p.places} focus={p.focusAt} />
        </View>
      ) : null}
      <canvas
        ref={canvas}
        aria-label="A 3D island with a plane flying between kinds of trips. Drag sideways to turn it."
        role="img"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          touchAction: 'pan-y',
          opacity: state === 'on' ? 1 : 0,
          transform: state === 'on' ? 'scale(1)' : 'scale(0.94) translateY(24px)',
          transition: 'opacity 900ms cubic-bezier(.2,0,0,1), transform 1400ms cubic-bezier(.16,1,.3,1)',
          cursor: 'grab',
        }}
      />
      <View ref={overlay as never} pointerEvents="none" style={{ position: 'absolute', inset: 0, overflow: 'hidden' } as object} />
    </View>
  );
}
