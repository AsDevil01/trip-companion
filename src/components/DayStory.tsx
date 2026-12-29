// The pieces of a trip day. The page behind them is the sky over the place: night blue before dawn, pale by noon, orange
// at sunset, and each photo melts into it, so a day reads as one long picture.
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, ViewStyle } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { T } from '@/components/ui';
import { blend, type Tone } from '@/lib/daylight';
import { day as dayText, shortDay } from '@/lib/format';
import { motionTag } from '@/lib/motion';
import { usePhoto } from '@/lib/photos';
import { clockText } from '@/lib/today';
import type { PlanDay } from '@/lib/types';

const web = Platform.OS === 'web';
const pointer: ViewStyle = web ? ({ cursor: 'pointer' } as ViewStyle) : {};
/** Times stand in a column of their own down the left. */
const LEFT = 20;
const TIMES = 72;

/** Each stretch laps a hair over the one above, or phones with odd pixel ratios show a line between them. */
const LAP: ViewStyle = { marginTop: -1 };

/** A stretch of the page that runs from the colour of this hour to the colour of the next. */
export function Sky({ from, to, stars, children, style }: { from: string; to: string; stars?: number; children?: ReactNode; style?: ViewStyle }) {
  return (
    <View style={[LAP, style]}>
      <LinearGradient pointerEvents="none" colors={[from, from, to]} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFill} />
      {stars != null ? <Stars seed={stars} /> : null}
      {children}
    </View>
  );
}

/** A few stars, always the same ones for the same stretch. */
function Stars({ seed }: { seed: number }) {
  const dots = Array.from({ length: 11 }, (_, i) => {
    const r = (n: number) => ((Math.sin(seed * 91.7 + i * 37.3 + n * 11.1) * 43758.5453) % 1 + 1) % 1;
    // To the right, where the words of a stop seldom reach.
    return { x: 64 + r(1) * 36, y: r(2) * 100, s: 1 + r(3) * 1.6, o: 0.25 + r(4) * 0.55 };
  });
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {dots.map((d, i) => (
        <View key={i} style={{ position: 'absolute', left: `${d.x}%`, top: `${d.y}%`, width: d.s, height: d.s, borderRadius: d.s, backgroundColor: '#FFFFFF', opacity: d.o }} />
      ))}
    </View>
  );
}

/** Room for the light around it, which a scrolling strip would cut off. */
const GLOW = 26;

/** The trip's days in a row. The sun stands over the one that's open; before dawn it is the moon. */
export function DaySwitch({ days, sel, tone, onPick }: { days: PlanDay[]; sel: number; tone: Tone; onPick: (i: number) => void }) {
  const [w, setW] = useState(0);
  const each = w ? Math.max(66, w / days.length) : 0;
  const disc = tone.up ? '#FFCB57' : '#E8ECF7';
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} onLayout={(e) => setW(e.nativeEvent.layout.width - LEFT)} style={{ flexGrow: 0, marginVertical: -GLOW }} contentContainerStyle={{ paddingHorizontal: LEFT / 2, paddingVertical: GLOW }}>
      {each ? (
        <View {...motionTag({ pill: '' })} pointerEvents="none" style={{ position: 'absolute', left: LEFT / 2 + each / 2 - 31, top: GLOW + 3, width: 62, height: 62, borderRadius: 31, backgroundColor: disc, transform: [{ translateX: sel * each }], ...({ boxShadow: `0 0 26px 4px ${!tone.up ? 'rgba(232, 236, 247, 0.28)' : tone.dark ? 'rgba(255, 190, 70, 0.3)' : 'rgba(255, 190, 70, 0.55)'}` } as ViewStyle) }} />
      ) : null}
      {days.map((d, i) => {
        const on = i === sel;
        const [wd, dn] = (shortDay(d.date) || `Day ${i + 1}`).split(' ');
        const ink = on && each ? '#0F1B2E' : tone.ink;
        return (
          <Pressable
            key={d.date + i}
            accessibilityRole="button"
            accessibilityLabel={`Day ${i + 1}, ${shortDay(d.date)}`}
            aria-pressed={on}
            onPress={() => onPick(i)}
            style={({ pressed }) => [{ width: each || 66, height: 68, alignItems: 'center', justifyContent: 'center' }, pointer, pressed && { opacity: 0.7 }]}>
            <T v="label" c={ink} style={{ fontSize: 13, lineHeight: 15, opacity: on ? 1 : 0.8 }}>
              {wd}
            </T>
            <T v="display" c={ink} style={{ fontSize: 26, lineHeight: 28 }}>
              {dn ?? String(i + 1)}
            </T>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** One row of the day: when on the left, what on the right. */
export function Hour({ at, icon, tone, children, style }: { at?: string; icon?: IconName; tone: Tone; children: ReactNode; style?: ViewStyle }) {
  const m = /^(\d{1,2}(?::\d{2})?)\s*([AP]M)$/i.exec(at ?? '');
  return (
    <View style={[{ flexDirection: 'row', paddingLeft: LEFT, paddingRight: 20 }, style]}>
      <View style={{ width: TIMES, gap: 7 }}>
        {m ? (
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 2 }}>
            <T v="display" c={tone.ink} style={{ fontSize: 21, lineHeight: 25, letterSpacing: 0, fontVariant: ['tabular-nums'] }}>
              {m[1]}
            </T>
            <T v="label" c={tone.sub} style={{ fontSize: 11.5, lineHeight: 14 }}>
              {m[2].toUpperCase()}
            </T>
          </View>
        ) : at ? (
          <T v="label" c={tone.ink} lines={2} style={{ fontSize: 14, lineHeight: 25, paddingRight: 6 }}>
            {at}
          </T>
        ) : null}
        {icon ? <Icon name={icon} size={19} color={tone.sub} strokeWidth={1.7} /> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>{children}</View>
    </View>
  );
}

/** A sight's photo, edge to edge, with its top and foot melting into the sky. Takes no room when there is none. */
export function Scene({ place, near, height, dim }: { place: string; near?: string | null; height: number; /** After dark. */ dim?: boolean }) {
  const p = usePhoto(place, near);
  if (p === null) return null;
  const melt = web
    ? ({
        maskImage: 'linear-gradient(180deg, transparent 0, rgba(0,0,0,0.55) 9%, #000 20%, #000 64%, rgba(0,0,0,0.5) 84%, transparent 100%)',
        WebkitMaskImage: 'linear-gradient(180deg, transparent 0, rgba(0,0,0,0.55) 9%, #000 20%, #000 64%, rgba(0,0,0,0.5) 84%, transparent 100%)',
        ...(dim ? { filter: 'brightness(0.72) saturate(0.9)' } : null),
      } as unknown as ViewStyle)
    : null;
  return (
    <View style={[{ height, marginBottom: -46 }, melt]}>
      {p ? <Image source={{ uri: p.url }} style={StyleSheet.absoluteFill} contentFit="cover" transition={260} cachePolicy="memory-disk" accessible={false} accessibilityLabel="" /> : null}
    </View>
  );
}

/** The sun on the horizon, between the last stop of the light and the first of the dark. */
export function SunLine({ up, at, from, to, note }: { up: boolean; at: number; from: Tone; to: Tone; note?: string }) {
  // Two dark sides (dark mode): only a glow. Otherwise the whole change of light.
  const glow = from.dark && to.dark ? ['#7A4233', '#4A2A47'] : up ? ['#C98A8C', '#F3C9AA'] : ['#F0A070', '#9A5872'];
  const colors = up ? [from.bg, blend(from.bg, glow[0], 0.55), glow[0], glow[1], to.bg] : [from.bg, glow[0], glow[1], blend(glow[1], to.bg, 0.6), to.bg];
  const above = up ? '#FFFFFF' : from.dark ? '#FFFFFF' : '#0F1B2E';
  return (
    <View accessibilityLabel={`${up ? 'Sunrise' : 'Sunset'} ${clockText(at)}`} style={[LAP, { height: 168 }]}>
      <LinearGradient pointerEvents="none" colors={colors as [string, string, ...string[]]} locations={[0, 0.34, 0.52, 0.76, 1]} style={StyleSheet.absoluteFill} />
      {/* The horizon, with half the sun above it. */}
      <View pointerEvents="none" style={{ position: 'absolute', left: LEFT + 2, top: 60, width: 48, height: 24, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: up ? '#FFE3A3' : '#FFD98A', ...({ boxShadow: '0 -4px 34px 8px rgba(255, 214, 130, 0.55)' } as ViewStyle) }} />
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 84, height: 1.5, backgroundColor: '#FFFFFF', opacity: 0.55 }} />
      <View style={{ position: 'absolute', left: LEFT + TIMES, right: 20, bottom: 168 - 80 }}>
        <T v="bodyStrong" c={above} style={{ fontSize: 17, lineHeight: 22 }}>
          {`${up ? 'Sunrise' : 'Sunset'} ${clockText(at)}`}
        </T>
        {note ? (
          <T v="caption" c={above}>
            {note}
          </T>
        ) : null}
      </View>
    </View>
  );
}

/** What comes after: the next day's first picture, at the foot of this one. */
export function NextDay({ d, n, place, near, tone, onPress }: { d: PlanDay; n: number; place: string | null; near: string; tone: Tone; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Next: day ${n}, ${dayText(d.date)}`} onPress={onPress} style={({ pressed }) => [LAP, { backgroundColor: tone.bg, paddingBottom: 26 }, pointer, pressed && { opacity: 0.9 }]}>
      {place ? <Scene place={place} near={near} height={230} dim={tone.dark} /> : <View style={{ height: 24 }} />}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingHorizontal: LEFT }}>
        <View style={{ flex: 1, gap: 1 }}>
          <T v="bodyStrong" c={tone.sub}>
            {`Next, ${dayText(d.date)}`}
          </T>
          <T v="display" c={tone.ink} lines={2} style={{ fontSize: 27, lineHeight: 29 }}>
            {d.label || `Day ${n}`}
          </T>
        </View>
        <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: '#FFCB57', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="chevron-right" size={24} color="#0F1B2E" strokeWidth={2.2} />
        </View>
      </View>
    </Pressable>
  );
}
