// A road out of your city. Every stop is further than the last, so scrolling further takes you further:
// kilometre stones where you'd drive, station boards where you'd take the train, luggage tags where you'd fly.
import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, View, ViewStyle } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { Photo } from '@/components/photo';
import { Button, Row, T } from '@/components/ui';
import type { Stop } from '@/lib/foryou';
import type { Mode } from '@/lib/paper/kit';
import { localFace } from '@/lib/paper/letters';
import { whereIs } from '@/lib/paper/where';
import { useTheme } from '@/theme';

const web = Platform.OS === 'web';
const pointer: ViewStyle = web ? ({ cursor: 'pointer' } as ViewStyle) : {};
const LANE = 34;

// The airport most people land at for each place.
const CODE: Record<string, string> = {
  Coorg: 'CNN', Chikmagalur: 'IXE', Wayanad: 'CCJ', Ooty: 'CJB', Kodaikanal: 'IXM', Munnar: 'COK', Gokarna: 'GOI', Pondicherry: 'MAA', Varkala: 'TRV', Goa: 'GOI',
  Alibaug: 'BOM', Puri: 'BBI', Andaman: 'IXZ', Alleppey: 'COK', Hampi: 'VDY', Mysuru: 'MYQ', Mahabalipuram: 'MAA', Udaipur: 'UDR', Jaipur: 'JAI', Agra: 'AGR', Varanasi: 'VNS',
  Jaisalmer: 'JSA', Lonavala: 'PNQ', Mahabaleshwar: 'PNQ', Igatpuri: 'ISK', Rishikesh: 'DED', Mussoorie: 'DED', Shimla: 'IXC', Manali: 'KUU', Ladakh: 'IXL', Gangtok: 'IXB',
  Darjeeling: 'IXB', Shillong: 'SHL', 'Araku Valley': 'VTZ', Yercaud: 'SXV', Shantiniketan: 'CCU', Bali: 'DPS', Phuket: 'HKT', Bangkok: 'BKK', Singapore: 'SIN', Dubai: 'DXB',
  'Sri Lanka': 'CMB', Maldives: 'MLE', 'Kathmandu and Pokhara': 'KTM', Bhutan: 'PBH', Vietnam: 'HAN', Almaty: 'ALA', Langkawi: 'LGK',
};

const LANES: Record<Mode, ViewStyle> = {
  car: { backgroundColor: '#33425F', backgroundImage: 'linear-gradient(90deg, rgba(255,255,255,0.5) 0 1.5px, transparent 1.5px calc(100% - 1.5px), rgba(255,255,255,0.5) calc(100% - 1.5px)), repeating-linear-gradient(180deg, #F0A63C 0 14px, transparent 14px 28px)', backgroundSize: '100% 100%, 2.5px 100%', backgroundPosition: '0 0, 50% 0', backgroundRepeat: 'no-repeat, repeat-y' } as unknown as ViewStyle,
  bus: { backgroundColor: '#33425F', backgroundImage: 'linear-gradient(90deg, rgba(255,255,255,0.5) 0 1.5px, transparent 1.5px calc(100% - 1.5px), rgba(255,255,255,0.5) calc(100% - 1.5px)), repeating-linear-gradient(180deg, #F0A63C 0 14px, transparent 14px 28px)', backgroundSize: '100% 100%, 2.5px 100%', backgroundPosition: '0 0, 50% 0', backgroundRepeat: 'no-repeat, repeat-y' } as unknown as ViewStyle,
  train: { backgroundColor: '#C9BCA2', backgroundImage: 'linear-gradient(90deg, transparent 8px, #5B6780 8px 10.5px, transparent 10.5px calc(100% - 10.5px), #5B6780 calc(100% - 10.5px) calc(100% - 8px), transparent calc(100% - 8px)), repeating-linear-gradient(180deg, #7A6248 0 5px, transparent 5px 13px)', backgroundSize: '100% 100%, 26px 100%', backgroundPosition: '0 0, 50% 0', backgroundRepeat: 'no-repeat, repeat-y' } as unknown as ViewStyle,
  flight: { backgroundColor: '#BFDDF3', backgroundImage: 'repeating-linear-gradient(180deg, #FFFFFF 0 8px, transparent 8px 18px)', backgroundSize: '3px 100%', backgroundPosition: '50% 0', backgroundRepeat: 'repeat-y' } as unknown as ViewStyle,
};
const WAY: Record<Mode, string> = { car: 'by road', bus: 'by overnight bus', train: 'by train', flight: 'by air' };

export function Road({ city, stops, onPick, wide, gutter, onTop, onPlan }: { city: string; stops: Stop[]; onPick: (s: Stop) => void; wide: boolean; gutter: number; onTop: (from: unknown) => void; onPlan: () => void }) {
  const root = useRef<View | null>(null);
  const marks = useRef<(View | null)[]>([]);
  const home = whereIs(city, 'city');
  // How tall the end is, so the plane stops short of the sign.
  const [tail, setTail] = useState(200);
  if (!stops.length) return null;
  return (
    <View ref={root as never} style={{ marginHorizontal: -gutter }}>
      <Dash root={root} marks={marks} stops={stops} city={city} gutter={gutter} tail={tail} />

      <Leg mode="car" gutter={gutter} tall={128} start>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 10 }}>
          <Stone local={home.local} name={city} km={0} />
          <T v="caption" c="textSecondary" style={{ flex: 1, maxWidth: 320, fontSize: 15, lineHeight: 20, paddingRight: gutter }}>
            {`The road starts at your door. Each place is a little further from ${city} than the one before.`}
          </T>
        </View>
      </Leg>

      {stops.map((s, i) => {
        const w = whereIs(s.place, s.theme);
        return (
          <View key={s.place} ref={((el: View | null) => { marks.current[i] = el; }) as never}>
            <Leg mode={s.mode} gutter={gutter} tall={wide ? 292 : 236}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Plan a trip to ${s.place}. ${s.line}. ${s.text}`}
                onPress={() => onPick(s)}
                style={({ pressed }) => [{ flexDirection: 'row', gap: 14, flex: 1, transform: [{ translateY: pressed ? 1 : 0 }] }, pointer]}>
                <View style={{ width: 88, alignItems: 'center', paddingTop: 26 }}>
                  {s.mode === 'flight' ? <Tag code={CODE[s.place] ?? ''} km={s.km} /> : s.mode === 'train' ? <Board local={w.local} name={s.place} km={s.km} /> : <Stone local={w.local} name={s.place} km={s.km} />}
                </View>
                <View style={{ flex: 1, gap: 8 }}>
                  <Near height={wide ? 200 : 148} style={wide ? { borderRadius: 8, marginRight: gutter } : { borderTopLeftRadius: 8, borderBottomLeftRadius: 8 }}>
                    <Photo place={s.place} theme={s.theme} style={{ flex: 1 }} />
                  </Near>
                  <View style={{ paddingRight: gutter, gap: 1 }}>
                    <T v="display" style={{ fontSize: 27, lineHeight: 28 }}>
                      {s.place}
                    </T>
                    <T v="caption" c="textSecondary" style={{ fontSize: 15, lineHeight: 19 }}>
                      {s.abroad && s.abroad !== s.place ? `${s.line}, in ${s.abroad}` : s.line}
                    </T>
                  </View>
                </View>
              </Pressable>
            </Leg>
          </View>
        );
      })}

      {/* The end, said the way roads say it. */}
      <View onLayout={(e) => setTail(Math.round(e.nativeEvent.layout.height))} style={{ flexDirection: 'row', paddingHorizontal: gutter, gap: 26, paddingBottom: 34 }}>
        <View style={{ width: LANE, alignItems: 'flex-start' }}>
          <View style={[{ width: LANE, height: 34, borderBottomLeftRadius: 4, borderBottomRightRadius: 4 }, LANES[stops[stops.length - 1].mode]]} />
          <NoThrough />
        </View>
        <View style={{ flex: 1, gap: 10, paddingTop: 22 }}>
          <View style={{ gap: 2 }}>
            <T v="display" style={{ fontSize: 27, lineHeight: 28 }}>
              End of the road
            </T>
            <T v="caption" c="textSecondary" style={{ fontSize: 15, lineHeight: 19 }}>
              {'That’s everything for today. Tomorrow it goes somewhere new.'}
            </T>
          </View>
          <Row gap={8} wrap>
            <Button label={`Back to ${city}`} kind="secondary" small grow={false} onPress={() => onTop(root.current)} />
            <Button label="Plan a trip" small grow={false} onPress={onPlan} />
          </Row>
        </View>
      </View>
    </View>
  );
}

/** One stretch of road down the left, and what stands beside it. */
function Leg({ mode, gutter, tall, start, children }: { mode: Mode; gutter: number; tall: number; start?: boolean; children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', minHeight: tall, paddingLeft: gutter, gap: 12 }}>
      <View style={[{ width: LANE, ...({ boxShadow: '0 1px 0 rgba(6,18,48,0.35), 1px 0 2px rgba(6,18,48,0.18)' } as ViewStyle) }, start && { borderTopLeftRadius: 4, borderTopRightRadius: 4 }, LANES[mode]]} />
      <View style={{ flex: 1, paddingBottom: 30 }}>{children}</View>
    </View>
  );
}

const paper: ViewStyle = { boxShadow: '0 1px 0 rgba(6, 18, 48, 0.35), 0 5px 10px -3px rgba(6, 18, 48, 0.35)' } as ViewStyle;
const kmFit = (km: number) => (km > 9999 ? 19 : km > 999 ? 21 : 25);

/** An Indian kilometre stone: yellow cap, white face, the place in its own script. */
function Stone({ local, name, km }: { local?: string; name: string; km: number }) {
  return (
    <View style={[{ width: 74, height: 98, borderTopLeftRadius: 37, borderTopRightRadius: 37, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, backgroundColor: '#FBF8F0', overflow: 'hidden' }, paper]}>
      <View style={{ height: 33, backgroundColor: '#F2B233' }} />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
        <T c="#0F1B2E" lines={1} style={{ fontFamily: local ? localFace() : 'Anek_600', fontSize: local ? 13 : 12, lineHeight: 18 }}>
          {local ?? name}
        </T>
        <T c="#0F1B2E" style={{ fontFamily: 'AnekTight_800', fontSize: kmFit(km), lineHeight: 25 }}>
          {km.toLocaleString('en-IN')}
        </T>
        <T c="#44526A" style={{ fontFamily: 'Anek_500', fontSize: 11, lineHeight: 12 }}>
          km
        </T>
      </View>
    </View>
  );
}

/** A railway station board on its two posts. */
function Board({ local, name, km }: { local?: string; name: string; km: number }) {
  // The longest word has to fit on one line, with a little to spare for screens that space letters wider.
  const size = Math.min(15, 147 / Math.max(...name.split(' ').map((x) => x.length)));
  return (
    <View style={{ width: 88, alignItems: 'center' }}>
      <View style={[{ width: 88, minHeight: 74, backgroundColor: '#FFD84A', borderRadius: 3, borderWidth: 2, borderColor: '#1A1A1A', alignItems: 'center', justifyContent: 'center', paddingVertical: 4, paddingHorizontal: 3 }, paper]}>
        {local ? (
          <T c="#1A1A1A" lines={1} style={{ fontFamily: localFace(), fontSize: 14, lineHeight: 19 }}>
            {local}
          </T>
        ) : null}
        <T c="#1A1A1A" center lines={name.includes(' ') ? 2 : 1} style={{ fontFamily: 'AnekTight_800', fontSize: size, lineHeight: 16 }}>
          {name}
        </T>
        <T c="#1A1A1A" style={{ fontFamily: 'AnekTight_800', fontSize: 19, lineHeight: 22 }}>{`${km.toLocaleString('en-IN')} km`}</T>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', width: 58 }}>
        <View style={{ width: 5, height: 24, backgroundColor: '#5B6780' }} />
        <View style={{ width: 5, height: 24, backgroundColor: '#5B6780' }} />
      </View>
    </View>
  );
}

/** A luggage tag with the airport you'd fly to. */
function Tag({ code, km }: { code: string; km: number }) {
  return (
    <View style={{ width: 78, alignItems: 'center' }}>
      <View style={{ width: 2, height: 16, backgroundColor: '#D9553F', marginBottom: -6, zIndex: 1 }} />
      <View style={[{ width: 74, height: 102, backgroundColor: '#FFFFFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, alignItems: 'center', overflow: 'hidden' }, paper]}>
        <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: '#1F5CC2', marginTop: 8, borderWidth: 3, borderColor: '#D5E3F7' }} />
        <T c="#0F1B2E" style={{ fontFamily: 'AnekTight_800', fontSize: 33, lineHeight: 36, marginTop: 2 }}>
          {code}
        </T>
        <T c="#44526A" style={{ fontFamily: 'Anek_600', fontSize: 12, lineHeight: 14 }}>{`${km.toLocaleString('en-IN')} km`}</T>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 12, backgroundColor: '#1F5CC2' }} />
      </View>
    </View>
  );
}

/** The blue "no through road" sign. */
function NoThrough() {
  return (
    <View style={{ width: LANE, alignItems: 'center' }}>
      <Svg width={56} height={92} viewBox="0 0 56 92">
        <Rect x={25.5} y={50} width={5} height={42} fill="#7A879E" />
        <Rect x={3} y={3} width={50} height={50} rx={5} fill="#0C2A66" opacity={0.35} />
        <Rect x={3} y={1} width={50} height={50} rx={5} fill="#1F5CC2" />
        <Rect x={6} y={4} width={44} height={44} rx={3} fill="none" stroke="#FFFFFF" strokeWidth={1.6} />
        <Rect x={23} y={21} width={10} height={24} fill="#FFFFFF" />
        <Rect x={13} y={11} width={30} height={10} fill="#D9553F" stroke="#FFFFFF" strokeWidth={1.4} />
      </Svg>
    </View>
  );
}

/** Mounts what's inside only when it is about to come into view, so photos far down the road cost nothing. */
function Near({ height, style, children }: { height: number; style?: ViewStyle; children: ReactNode }) {
  const { c } = useTheme();
  const box = useRef<View | null>(null);
  const [near, setNear] = useState(!web);
  useEffect(() => {
    const el = box.current as unknown as Element | null;
    if (!web || !el || typeof IntersectionObserver === 'undefined') return;
    const eye = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      setNear(true);
      eye.disconnect();
    }, { rootMargin: '700px' });
    eye.observe(el);
    return () => eye.disconnect();
  }, []);
  return (
    <View ref={box as never} style={[{ height, backgroundColor: c.sunken, overflow: 'hidden' }, style]}>
      {near ? children : null}
    </View>
  );
}

/** What you'd be sitting in at this point of the road, and how far you've come. */
function Dash({ root, marks, stops, city, gutter, tail }: { root: RefObject<View | null>; marks: RefObject<(View | null)[]>; stops: Stop[]; city: string; gutter: number; tail: number }) {
  const { c } = useTheme();
  const [at, setAt] = useState<{ km: number; mode: Mode }>({ km: 0, mode: 'car' });
  useEffect(() => {
    const el = root.current as unknown as HTMLElement | null;
    if (!web || !el || typeof window === 'undefined') return;
    let scroller: Element | null = el.parentElement;
    while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    if (!scroller) return;
    let raf = 0;
    const read = () => {
      raf = 0;
      const y = window.innerHeight * 0.46 - el.getBoundingClientRect().top;
      let km = 0;
      let mode: Mode = 'car';
      let py = 60;
      let pk = 0;
      for (let i = 0; i < stops.length; i++) {
        const m = marks.current?.[i] as unknown as HTMLElement | null;
        if (!m) continue;
        const top = m.offsetTop;
        const my = top + 80;
        if (y >= top) mode = stops[i].mode;
        if (y >= my) km = stops[i].km;
        else if (y > py) {
          km = pk + ((y - py) / (my - py)) * (stops[i].km - pk);
          break;
        } else break;
        py = my;
        pk = stops[i].km;
      }
      const step = km > 999 ? 25 : km > 199 ? 10 : 5;
      const n = Math.max(0, Math.round(km / step) * step);
      setAt((a) => (a.km === n && a.mode === mode ? a : { km: n, mode }));
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    on();
    scroller.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => {
      scroller.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [root, marks, stops]);
  if (!web) return null;
  return (
    <>
      <View style={[{ zIndex: 3, height: 44, backgroundColor: c.page, borderBottomWidth: 1, borderColor: c.border, paddingHorizontal: gutter, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, { position: 'sticky', top: 0 } as unknown as ViewStyle]} accessibilityElementsHidden>
        <T v="bodyStrong" style={{ fontSize: 15, lineHeight: 20, fontVariant: ['tabular-nums'] }}>{at.km ? `${at.km.toLocaleString('en-IN')} km from ${city}` : `Leaving ${city}`}</T>
        <T v="caption" c="textSecondary">
          {WAY[at.mode]}
        </T>
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', zIndex: 2, left: gutter - 12, width: LANE + 24, top: 56, bottom: tail - 26 }}>
        <View style={{ position: 'sticky', top: 'calc(46vh - 36px)', alignItems: 'center' } as unknown as ViewStyle}>
          <Ride mode={at.mode} />
        </View>
      </View>
    </>
  );
}

/** Seen from above, heading down the road. */
function Ride({ mode }: { mode: Mode }) {
  const drop: ViewStyle = { filter: 'drop-shadow(0 3px 2px rgba(6,18,48,0.45))' } as unknown as ViewStyle;
  return (
    <View style={drop}>
      <Svg width={58} height={72} viewBox="0 0 58 72">
        {mode === 'car' ? (
          <G>
            <Rect x={18} y={14} width={22} height={44} rx={8} fill="#D9553F" />
            <Rect x={16.4} y={42} width={3} height={5} rx={1.5} fill="#B8392B" />
            <Rect x={38.6} y={42} width={3} height={5} rx={1.5} fill="#B8392B" />
            <Rect x={21} y={21} width={16} height={24} rx={4} fill="#E9705B" />
            <Path d="M20.5 44h17l-1.6 6.4a2 2 0 0 1-2 1.6h-9.8a2 2 0 0 1-2-1.6z" fill="#CFE6F5" />
            <Rect x={22} y={17.5} width={14} height={3.4} rx={1.4} fill="#CFE6F5" />
            <Circle cx={22} cy={56} r={1.6} fill="#FFE9B0" />
            <Circle cx={36} cy={56} r={1.6} fill="#FFE9B0" />
          </G>
        ) : mode === 'bus' ? (
          <G>
            <Rect x={17} y={3} width={24} height={66} rx={5} fill="#1F5CC2" />
            <Rect x={20} y={7} width={18} height={50} rx={3} fill="#3A78DE" />
            <Rect x={24} y={14} width={10} height={8} rx={1.5} fill="#1F5CC2" />
            <Rect x={24} y={36} width={10} height={8} rx={1.5} fill="#1F5CC2" />
            <Rect x={19.5} y={60} width={19} height={5.4} rx={1.6} fill="#CFE6F5" />
            <Circle cx={21} cy={67} r={1.5} fill="#FFE9B0" />
            <Circle cx={37} cy={67} r={1.5} fill="#FFE9B0" />
          </G>
        ) : mode === 'train' ? (
          <G>
            <Rect x={18} y={-4} width={22} height={34} rx={2} fill="#17407F" />
            <Rect x={21} y={0} width={16} height={26} rx={1} fill="#265AA8" />
            <Rect x={27} y={29} width={4} height={6} fill="#0F1B2E" />
            <Path d="M18 34h22v26a11 10 0 0 1-22 0z" fill="#D9553F" />
            <Rect x={21} y={38} width={16} height={18} rx={1.5} fill="#F0A63C" />
            <Path d="M21.5 60h15a7.5 6 0 0 1-15 0z" fill="#CFE6F5" />
          </G>
        ) : (
          <G>
            <Path d="M25 4c0-3 8-3 8 0l1 20 21 15v6l-21-7-1 17c0 8-1.6 13-4 13s-4-5-4-13l-1-17-21 7v-6l21-15z" fill="#FFFFFF" />
            <Path d="M25.4 5l-9.4 7v4l10-3zM32.6 5l9.4 7v4l-10-3z" fill="#1F5CC2" />
            <Path d="M26.4 60h5.2l-1 4.4h-3.2z" fill="#12244A" />
            <Path d="M3 45v-6l2-1.4v6.6zM55 45v-6l-2-1.4v6.6z" fill="#D9553F" />
          </G>
        )}
      </Svg>
    </View>
  );
}
