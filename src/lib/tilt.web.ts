// Makes a card lean toward the pointer or finger in 3D, with a light shine that follows.
// It only sets two CSS variables per frame; the browser's compositor does the rest (see [data-tilt] in index.html).
import { type RefObject, useEffect } from 'react';

const MAX = 9; // degrees

export function useTilt(ref: RefObject<unknown>, on = true) {
  useEffect(() => {
    const el = ref.current as HTMLElement | null;
    if (!on || !el || typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    let pressed = false;
    const set = (x: number, y: number) => {
      const r = el.getBoundingClientRect();
      const px = Math.min(1, Math.max(0, (x - r.left) / r.width));
      const py = Math.min(1, Math.max(0, (y - r.top) / r.height));
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.setProperty('--ry', `${(px - 0.5) * 2 * MAX}deg`);
        el.style.setProperty('--rx', `${(0.5 - py) * 2 * MAX}deg`);
        el.style.setProperty('--mx', `${px * 100}%`);
        el.style.setProperty('--my', `${py * 100}%`);
        el.setAttribute('data-tilting', '');
      });
    };
    const reset = () => {
      pressed = false;
      cancelAnimationFrame(raf);
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
      el.removeAttribute('data-tilting');
    };
    const move = (e: PointerEvent) => {
      // Mouse: lean on hover. Touch: lean while the finger is down.
      if (e.pointerType === 'mouse' || pressed) set(e.clientX, e.clientY);
    };
    const down = (e: PointerEvent) => {
      pressed = true;
      set(e.clientX, e.clientY);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerleave', reset);
    el.addEventListener('pointerup', reset);
    el.addEventListener('pointercancel', reset);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointerleave', reset);
      el.removeEventListener('pointerup', reset);
      el.removeEventListener('pointercancel', reset);
    };
  }, [ref, on]);
}
