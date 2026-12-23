// A paper picture that doesn't move, drawn when it's about to come into view.
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { css, groundColour, lightAt } from '@/lib/paper/light';
import { still } from '@/lib/paper/still';

import type { PaperStillProps } from './PaperStill';

export type { PaperStillProps } from './PaperStill';

export function PaperStill({ id, place, at, name, local, people = 0, mode = null, lit = 1, base, roof, walk, style, children }: PaperStillProps) {
  const box = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [got, setGot] = useState<{ url: string; key: string } | null>(null);
  const [lat, lon] = at;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let near = false;
    const measure = () => near && el.clientWidth && setSize((s) => (s && Math.abs(s.w - el.clientWidth) < 6 && Math.abs(s.h - el.clientHeight) < 6 ? s : { w: el.clientWidth, h: el.clientHeight }));
    const eye = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        near = true;
        measure();
        eye.disconnect();
      },
      { rootMargin: '500px' },
    );
    eye.observe(el);
    const grow = new ResizeObserver(measure);
    grow.observe(el);
    return () => {
      eye.disconnect();
      grow.disconnect();
    };
  }, []);

  const w = size?.w ?? 0;
  const h = size?.h ?? 0;
  const key = `${id}|${place}|${name}|${people}|${mode}|${lit}|${w}|${h}`;
  useEffect(() => {
    if (!w || !h) return;
    let live = true;
    still({ id, place, at: [lat, lon], w, h, name, local, people, mode, lit, base, roof, walk }).then((url) => live && url && setGot({ url, key }));
    return () => {
      live = false;
    };
  }, [id, place, lat, lon, w, h, name, local, people, mode, lit, base, roof, walk, key]);

  const plain = useMemo(() => {
    const l = lightAt(new Date(), lat, lon);
    return `linear-gradient(0deg, ${css(groundColour(l))} 8%, transparent 8%), linear-gradient(180deg, ${css(l.top)}, ${css(l.mid)} 50%, ${css(l.hor)} 80%)`;
  }, [lat, lon]);

  return (
    <View style={[{ overflow: 'hidden' }, style]}>
      <div ref={box} aria-hidden data-still={got ? 'up' : 'wait'} style={{ position: 'absolute', inset: 0, backgroundImage: plain }}>
        {got ? <img src={got.url} alt="" draggable={false} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : null}
      </div>
      <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
        {children}
      </View>
    </View>
  );
}
