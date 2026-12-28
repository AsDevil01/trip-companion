// A picture of a place that doesn't move, drawn when it's about to come into view.
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { css, lightAt } from '@/lib/world/light';
import { still } from '@/lib/world/still';

import type { StillProps } from './Still';

export type { StillProps } from './Still';

export function Still({ id, at, name, local, lit = 1, base, roof, walk, style, children }: StillProps) {
  const box = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [got, setGot] = useState<string | null>(null);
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
  useEffect(() => {
    if (!w || !h) return;
    let live = true;
    const draw = () => still({ id, at: [lat, lon], w, h, name, local, lit, base, roof, walk }).then((url) => live && url && setGot(url));
    void draw();
    // Without signal it waits for the connection.
    window.addEventListener('online', draw);
    return () => {
      live = false;
      window.removeEventListener('online', draw);
    };
  }, [id, lat, lon, w, h, name, local, lit, base, roof, walk]);

  const plain = useMemo(() => {
    const l = lightAt(new Date(), lat, lon);
    return { sky: `linear-gradient(180deg, ${css(l.top)}, ${css(l.mid)} 50%, ${css(l.hor)} 82%)`, ground: `linear-gradient(0deg, ${css(l.ground)} 3%, ${css(l.ground, 0.7)} 26%, ${css(l.ground, 0.22)} 64%, ${css(l.ground, 0)})` };
  }, [lat, lon]);

  return (
    <View style={[{ overflow: 'hidden' }, style]}>
      <div ref={box} aria-hidden data-still={got ? 'up' : 'wait'} style={{ position: 'absolute', inset: 0, backgroundImage: plain.sky }}>
        {got ? <img src={got} alt="" draggable={false} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : null}
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: -1, height: '27%', backgroundImage: plain.ground }} />
      </div>
      <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
        {children}
      </View>
    </View>
  );
}
