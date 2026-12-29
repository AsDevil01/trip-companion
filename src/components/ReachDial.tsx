// How far your days off and your money go, from your own door: every place is a lamp, standing the way you'd leave and as
// far out as it takes to get there. The ones you can reach are lit.
import { useMemo, useRef, useState } from 'react';
import { type GestureResponderEvent, Platform, Pressable, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { Icon } from '@/components/Icon';
import { T } from '@/components/ui';
import { layDial, placeLabels, type Spot } from '@/lib/dial';
import { motionTag } from '@/lib/motion';
import { PLACES } from '@/lib/reach';

const web = Platform.OS === 'web';
export const NIGHT = '#111D42';
const LAMP = '#F6BC57';
/** Lit: you can go. Dear: enough days, too much money. Far: not enough days. */
export type Lamp = 'lit' | 'dear' | 'far';

type Props = {
  from: [number, number];
  people: number;
  height: number;
  lamp: (place: string) => Lamp;
  /** Which lit places get their name first. */
  first: string[];
  picked?: string | null;
  onPick?: (place: string) => void;
  /** Said aloud in place of the picture. */
  says: string;
  /** Names on the picture. The small one on Home has fewer. */
  names?: number;
};

const SIZE = 12;
const SCALE: Record<Lamp, number> = { lit: 1, dear: 0.6, far: 0.36 };
const FILL: Record<Lamp, string> = { lit: LAMP, dear: '#7488B8', far: '#5A6C9B' };

export function ReachDial({ from, people, height, lamp, first, picked, onPick, says, names = 40 }: Props) {
  const [w, setW] = useState(0);
  const box = useRef<View | null>(null);
  const dial = useMemo(() => (w ? layDial(PLACES, from, w, height, people) : null), [w, height, from, people]);
  const spots = useMemo(() => new Map((dial?.spots ?? []).map((s) => [s.p.place, s])), [dial]);
  const rings = useMemo(() => (dial ? dial.rings.map((r) => ({ hours: r.hours, at: ringSpot(dial.home, r.r, w, height, dial.spots) })) : []), [dial, w, height]);
  const labels = useMemo(() => {
    if (!dial) return [];
    const order = [...(picked && spots.has(picked) ? [picked] : []), ...first.filter((x) => x !== picked)];
    const list = order.map((x) => spots.get(x)).filter((s): s is Spot => !!s);
    return placeLabels(
      list.map((s) => ({ key: s.p.place, x: s.x, y: s.y, r: s.p.place === picked ? 13 : SIZE / 2 })),
      w,
      height,
      dial.spots.filter((s) => lamp(s.p.place) !== 'far'),
      [{ x: dial.home.x - 14, y: dial.home.y - 14, w: 28, h: 28 }, ...rings.filter((r) => r.at).map((r) => ({ x: r.at!.x - 18, y: r.at!.y - 9, w: 36, h: 18 }))],
    ).slice(0, names);
  }, [dial, spots, rings, first, picked, lamp, w, height, names]);

  const tap = (e: GestureResponderEvent) => {
    if (!dial || !onPick) return;
    const at = where(e, box.current);
    let best: { place: string; d: number } | null = null;
    for (const s of dial.spots) {
      // A lit lamp is easier to hit than one that's out.
      const d = Math.hypot(s.x - at.x, s.y - at.y) * (lamp(s.p.place) === 'lit' ? 1 : 1.7);
      if (d < 46 && (!best || d < best.d)) best = { place: s.p.place, d };
    }
    if (best) onPick(best.place);
  };

  return (
    <Pressable
      ref={box as never}
      onPress={onPick ? tap : undefined}
      disabled={!onPick}
      accessibilityRole="image"
      accessibilityLabel={says}
      focusable={false}
      onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}
      style={[{ height, overflow: 'hidden' }, web && onPick ? ({ cursor: 'pointer' } as ViewStyle) : null]}>
      {dial ? (
        <>
          <Svg width={w} height={height} style={{ position: 'absolute' }}>
            <Defs>
              <RadialGradient id="door" cx={dial.home.x} cy={dial.home.y} r={dial.rings[2].r} gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor="#F6BC57" stopOpacity={0.2} />
                <Stop offset="0.45" stopColor="#6C83C4" stopOpacity={0.14} />
                <Stop offset="1" stopColor="#6C83C4" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx={dial.home.x} cy={dial.home.y} r={dial.rings[2].r} fill="url(#door)" />
            {dial.rings.map((r) => (
              <Circle key={r.hours} cx={dial.home.x} cy={dial.home.y} r={r.r} fill="none" stroke="#9DB0DE" strokeOpacity={0.3} strokeWidth={1} strokeDasharray="2 5" />
            ))}
          </Svg>
          {rings.map((r) => (
            <RingName key={r.hours} hours={r.hours} at={r.at} />
          ))}
          <View style={{ position: 'absolute', left: dial.home.x - 13, top: dial.home.y - 13, width: 26, height: 26, borderRadius: 13, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="home" size={15} color="#0F1B2E" strokeWidth={2.2} />
          </View>
          {dial.spots.map((s) => (
            <Light key={s.p.place} s={s} is={lamp(s.p.place)} on={picked === s.p.place} />
          ))}
          {labels.map((l) => {
            const on = l.key === picked;
            return (
              <View key={l.key} pointerEvents="none" {...motionTag({ name: '' })} style={{ position: 'absolute', left: l.x, top: l.y, width: l.w + 6 }}>
                <T v="label" c={on || lamp(l.key) === 'lit' ? '#FFFFFF' : '#B6C3E4'} lines={1} style={[{ fontSize: 13, lineHeight: 17, fontFamily: on ? 'Anek_700' : 'Anek_600' }, web ? ({ textShadow: `0 0 4px ${NIGHT}, 0 0 4px ${NIGHT}` } as object) : null]}>
                  {l.key}
                </T>
              </View>
            );
          })}
        </>
      ) : null}
    </Pressable>
  );
}

function Light({ s, is, on }: { s: Spot; is: Lamp; on: boolean }) {
  const move = web
    ? ({ transitionProperty: 'transform, background-color, box-shadow, opacity', transitionDuration: '0.32s', transitionTimingFunction: 'cubic-bezier(0.2, 0.9, 0.25, 1.25)', transitionDelay: `${Math.round(Math.min(14, s.hours) * 14)}ms` } as unknown as ViewStyle)
    : null;
  return (
    <>
      {on ? <View pointerEvents="none" style={{ position: 'absolute', left: s.x - 13, top: s.y - 13, width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: '#FFFFFF' }} /> : null}
      <View
        pointerEvents="none"
        style={[
          { position: 'absolute', left: s.x - SIZE / 2, top: s.y - SIZE / 2, width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: FILL[is], transform: [{ scale: SCALE[is] }] },
          is === 'lit' ? ({ boxShadow: '0 0 12px 3px rgba(246, 188, 87, 0.5)' } as ViewStyle) : null,
          move,
        ]}
      />
    </>
  );
}

function RingName({ hours, at }: { hours: number; at: { x: number; y: number } | null }) {
  if (!at) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: at.x - 18, top: at.y - 9, width: 36, height: 18, borderRadius: 9, backgroundColor: NIGHT, alignItems: 'center', justifyContent: 'center' }}>
      <T v="label" c="#A9B9DE" style={{ fontSize: 12, lineHeight: 15 }}>{`${hours} h`}</T>
    </View>
  );
}

/** The emptiest spot on a ring for its name, or none when the ring is mostly outside the picture. */
function ringSpot(home: { x: number; y: number }, r: number, w: number, h: number, spots: Spot[]) {
  let best: { x: number; y: number; room: number } | null = null;
  for (let a = 0; a < 360; a += 15) {
    const x = home.x + Math.sin((a * Math.PI) / 180) * r;
    const y = home.y - Math.cos((a * Math.PI) / 180) * r;
    if (x < 22 || x > w - 22 || y < 12 || y > h - 12) continue;
    // Below the door is where most people look for it, so of two empty spots the lower one wins.
    const room = Math.min(60, ...spots.map((s) => Math.hypot(s.x - x, s.y - y))) + (y > home.y ? 4 : 0);
    if (!best || room > best.room) best = { x, y, room };
  }
  return best && best.room > 13 ? best : null;
}

/** Where on the picture the tap was. */
function where(e: GestureResponderEvent, el: View | null): { x: number; y: number } {
  const n = e.nativeEvent as unknown as { clientX?: number; clientY?: number; pageX: number; pageY: number; locationX: number; locationY: number };
  if (web && el) {
    const b = (el as unknown as HTMLElement).getBoundingClientRect();
    return { x: (n.clientX ?? n.pageX) - b.left, y: (n.clientY ?? n.pageY) - b.top };
  }
  return { x: n.locationX, y: n.locationY };
}
