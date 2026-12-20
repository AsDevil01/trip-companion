// The app's own look beyond Home: the sunrise header band on the main tabs, the postcards that fill an empty
// screen, and the travel-pass card on You. Same sunrise and sea as the splash, so every tab feels like one app.
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Icon } from '@/components/Icon';
import { Photo } from '@/components/photo';
import { T } from '@/components/ui';
import { ideasFrom, type Idea } from '@/lib/ideas';
import { useTheme } from '@/theme';

const web = Platform.OS === 'web';

/** The sea at the foot of a header: three soft waves. */
function Waves({ dark, page, height = 46 }: { dark: boolean; page: string; height?: number }) {
  // The last wave is the page itself, so the sea runs straight into the screen below.
  const [a, b, c] = dark ? ['rgba(61,111,220,0.22)', 'rgba(142,197,194,0.14)', page] : ['rgba(36,87,197,0.12)', 'rgba(142,197,194,0.28)', page];
  return (
    <Svg width="100%" height={height} viewBox="0 0 400 60" preserveAspectRatio="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
      <Path d="M0 18 C 90 0, 190 6, 260 20 S 360 34, 400 14 L400 60 L0 60 Z" fill={a} />
      <Path d="M0 32 C 110 16, 210 22, 290 36 S 370 44, 400 30 L400 60 L0 60 Z" fill={b} />
      <Path d="M0 46 C 100 34, 220 38, 300 48 S 380 54, 400 42 L400 60 L0 60 Z" fill={c} />
    </Svg>
  );
}

/** A tab's title on a band of sunrise sky with the sea below it. */
export function TabHeader({ eyebrow, title, sub, right, inset = 20 }: { eyebrow: string; title: string; sub?: string; right?: ReactNode; inset?: number }) {
  const { c, dark } = useTheme();
  return (
    <View style={{ marginHorizontal: -20, marginTop: -inset, paddingHorizontal: 20, paddingTop: inset + 6, paddingBottom: sub ? 40 : 34, overflow: 'hidden' }}>
      <LinearGradient
        pointerEvents="none"
        colors={dark ? ['#1B2442', '#2A2540', c.page] : ['#FBE3C4', '#FBEFD9', c.page]}
        locations={[0, 0.55, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View
        pointerEvents="none"
        style={[
          { position: 'absolute', right: 26, top: inset - 4, width: 74, height: 74, borderRadius: 37, backgroundColor: dark ? 'rgba(244,199,123,0.85)' : '#F4C77B' },
          web ? ({ boxShadow: dark ? '0 0 50px 16px rgba(244,199,123,0.25)' : '0 0 50px 16px rgba(244,199,123,0.45)' } as object) : null,
        ]}
      />
      <Waves dark={dark} page={c.page} />
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <T v="eyebrow" c="sunText">
            {eyebrow}
          </T>
          <T v="hero" style={{ fontSize: 44, lineHeight: 48, letterSpacing: -1 }}>
            {title}
          </T>
          {sub ? (
            <T v="caption" c="textSecondary" style={{ marginTop: 4, maxWidth: 320 }}>
              {sub}
            </T>
          ) : null}
        </View>
        {right}
      </View>
    </View>
  );
}

/** An empty screen shows three postcards of places to go from your city; tap one to plan it. */
export function Postcards({ city, title, sub }: { city: string; title: string; sub: string }) {
  const { c, dark } = useTheme();
  // A different three each day.
  const [day] = useState(() => Math.floor(Date.now() / 86_400_000));
  const cards = useMemo(() => {
    const all = ideasFrom(city).filter((i) => i.length === 'weekend');
    return [0, 1, 2].map((k) => all[(day + k) % Math.max(1, all.length)]).filter((x): x is Idea => !!x);
  }, [city, day]);
  const tilt = ['-7deg', '4deg', '-2deg'];
  const shift = [-34, 30, 0];
  return (
    <View style={{ alignItems: 'center', gap: 14, paddingTop: 6 }}>
      <View style={{ height: 250, width: '100%', alignItems: 'center' }}>
        {cards.map((idea, k) => (
          <Pressable
            key={idea.place + k}
            accessibilityRole="button"
            accessibilityLabel={`Plan ${idea.place}`}
            onPress={() => router.push({ pathname: '/plan', params: { destination: idea.place, length: idea.length } })}
            style={[
              {
                position: 'absolute',
                top: k * 14,
                width: 210,
                height: 200,
                borderRadius: 18,
                backgroundColor: dark ? '#1B2639' : '#FFFFFF',
                padding: 8,
                paddingBottom: 30,
                transform: [{ translateX: shift[k] }, { rotate: tilt[k] }],
              },
              web ? ({ boxShadow: dark ? '0 14px 30px rgba(0,0,0,0.45)' : '0 14px 30px rgba(15,27,46,0.16)', cursor: 'pointer' } as object) : null,
            ]}
          >
            <Photo place={idea.place} theme={idea.theme} round={12} style={{ flex: 1 }} />
            <T v="label" style={{ position: 'absolute', left: 12, right: 12, bottom: 8, fontFamily: 'Fraunces_500Medium', fontSize: 15 }} lines={1}>
              {`${idea.place} →`}
            </T>
          </Pressable>
        ))}
      </View>
      <T v="title" center>
        {title}
      </T>
      <T v="caption" c="textSecondary" center style={{ maxWidth: 300 }}>
        {sub}
      </T>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/plan')}
        style={({ pressed }) => [
          { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.action, borderRadius: 999, paddingVertical: 13, paddingHorizontal: 22 },
          web ? ({ cursor: 'pointer', boxShadow: '0 8px 22px rgba(36,87,197,0.35)' } as object) : null,
          pressed && { transform: [{ scale: 0.97 }] },
        ]}
      >
        <Icon name="sparkles" size={16} color="#FFFFFF" />
        <T v="label" c="#FFFFFF" style={{ fontSize: 15 }}>
          Plan a trip
        </T>
      </Pressable>
    </View>
  );
}

/** You, as a travel pass: name, how far you've come, and stamps of the places you've planned. */
export function TravelPass({ name, line, trips, places, people, stamps, onEdit }: { name: string; line: string; trips: number; places: number; people: number; stamps: { place: string; theme?: string | null }[]; onEdit: () => void }) {
  const stats: [number, string][] = [
    [trips, trips === 1 ? 'trip' : 'trips'],
    [places, places === 1 ? 'place' : 'places'],
    [people, people === 1 ? 'travel buddy' : 'travel buddies'],
  ];
  return (
    <View style={[{ borderRadius: 24, overflow: 'hidden', padding: 18, gap: 16 }, web ? ({ boxShadow: '0 14px 34px rgba(15,27,46,0.28)' } as object) : null]}>
      <LinearGradient colors={['#0F1B2E', '#1D2A4A', '#5B3A52']} locations={[0, 0.6, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={[{ position: 'absolute', right: -30, bottom: -40, width: 150, height: 150, borderRadius: 75, backgroundColor: 'rgba(244,199,123,0.9)' }, web ? ({ boxShadow: '0 0 60px 20px rgba(244,199,123,0.35)' } as object) : null]} />
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <View style={{ gap: 2, flex: 1 }}>
          <T v="label" c="#F4C77B" style={{ letterSpacing: 1.4, textTransform: 'uppercase', fontSize: 11 }}>
            Travel pass
          </T>
          <T v="hero" c="#FFFFFF" lines={1} style={{ fontSize: 32, lineHeight: 38 }}>
            {name}
          </T>
          <T v="caption" c="rgba(255,255,255,0.75)">
            {line}
          </T>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Edit your name" onPress={onEdit} hitSlop={10} style={[{ backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 999, paddingVertical: 7, paddingHorizontal: 13 }, web ? ({ cursor: 'pointer' } as object) : null]}>
          <T v="label" c="#FFFFFF">
            Edit
          </T>
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: 18 }}>
        {stats.map(([n, label]) => (
          <View key={label} style={{ gap: 0 }}>
            <T v="hero" c="#FFFFFF" style={{ fontSize: 28, lineHeight: 32 }}>
              {String(n)}
            </T>
            <T v="label" c="rgba(255,255,255,0.72)">
              {label}
            </T>
          </View>
        ))}
      </View>
      {stamps.length ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {stamps.slice(0, 5).map((s, k) => (
            <View key={s.place + k} style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: 'rgba(244,199,123,0.9)', overflow: 'hidden', transform: [{ rotate: `${(k % 2 ? 6 : -6)}deg` }] }}>
              <Photo place={s.place} theme={s.theme} style={{ flex: 1 }} />
            </View>
          ))}
        </View>
      ) : (
        <T v="caption" c="rgba(255,255,255,0.75)">
          Plan a trip to get your first stamp.
        </T>
      )}
    </View>
  );
}
