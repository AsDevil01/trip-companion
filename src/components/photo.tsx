import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode, useMemo, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import { motionTag } from '@/lib/motion';
import { whereIs } from '@/lib/paper/where';
import { usePhoto } from '@/lib/photos';
import { shareTo } from '@/lib/transitions';
import { useTheme } from '@/theme';

import { Icon, IconName } from './Icon';
import { PaperStill } from './PaperStill';
import { T } from './ui';

const web = Platform.OS === 'web';
const pointer: ViewStyle = web ? ({ cursor: 'pointer' } as ViewStyle) : {};

type Shade = 'none' | 'bottom' | 'top' | 'both' | 'full';
const SHADES: Record<Exclude<Shade, 'none'>, { colors: [string, string, ...string[]]; locations: [number, number, ...number[]] }> = {
  bottom: { colors: ['rgba(8,14,26,0)', 'rgba(8,14,26,0.08)', 'rgba(8,14,26,0.72)'], locations: [0, 0.45, 1] },
  top: { colors: ['rgba(8,14,26,0.55)', 'rgba(8,14,26,0)'], locations: [0, 0.45] },
  both: { colors: ['rgba(8,14,26,0.45)', 'rgba(8,14,26,0)', 'rgba(8,14,26,0.05)', 'rgba(8,14,26,0.78)'], locations: [0, 0.3, 0.5, 1] },
  full: { colors: ['rgba(8,14,26,0.45)', 'rgba(8,14,26,0.6)'], locations: [0, 1] },
};

/**
 * A photo of a place (looked up on Wikipedia) or a given image URL. Plain paper while it loads; when there is
 * no photo, a paper picture of the place, so the box never looks broken.
 */
export function Photo({
  place,
  near,
  uri,
  theme,
  style,
  round = 0,
  shade = 'none',
  credit,
  shareKey,
  shareId,
  children,
}: {
  /** Web: this is the top photo of a screen; if the photo just tapped showed the same place, it grows into this one. */
  shareKey?: string | null;
  /** Web: tags the photo so a tap can find it and grow it into the next screen. */
  shareId?: string;
  place?: string | null;
  near?: string | null;
  uri?: string | null;
  theme?: string | null;
  style?: StyleProp<ViewStyle>;
  round?: number;
  shade?: Shade;
  credit?: boolean | 'top';
  children?: ReactNode;
}) {
  const found = usePhoto(uri ? null : place, near);
  const src = uri ?? found?.url ?? null;
  const [failed, setFailed] = useState<string | null>(null);
  const show = src && failed !== src;
  const { c } = useTheme();
  return (
    <View
      ref={shareKey ? (el: unknown) => shareTo(el, shareKey) : undefined}
      {...(shareId ? motionTag({ share: shareId }) : {})}
      style={[{ overflow: 'hidden', borderRadius: round }, style]}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.sunken }]}>
        {show ? (
          <Image source={{ uri: src }} style={StyleSheet.absoluteFill} contentFit="cover" transition={220} cachePolicy="memory-disk" onError={() => setFailed(src)} accessible={false} accessibilityLabel="" />
        ) : found === null || failed ? (
          <PaperPlace place={place ?? near ?? ''} theme={theme} />
        ) : null}
      </View>
      {shade !== 'none' ? <LinearGradient pointerEvents="none" colors={SHADES[shade].colors} locations={SHADES[shade].locations} style={StyleSheet.absoluteFill} /> : null}
      {children}
      {credit && show && found?.page ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`Photo from Wikipedia: ${found.page}`}
          onPress={() => Linking.openURL(`https://en.wikipedia.org/wiki/${encodeURIComponent(found.page.replace(/ /g, '_'))}`)}
          style={[{ position: 'absolute', right: 10, opacity: 0.75 }, credit === 'top' ? { top: 60 } : { bottom: 6 }, pointer]}>
          <T v="label" c="#FFFFFF" style={{ fontSize: 9.5, lineHeight: 12 }}>
            Photo: Wikipedia
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A still paper picture that fills its box. */
export function PaperPlace({ place, theme, hint, people = 0, style }: { place: string; theme?: string | null; hint?: string | null; people?: number; style?: StyleProp<ViewStyle> }) {
  const w = useMemo(() => whereIs(place, theme, hint), [place, theme, hint]);
  return <PaperStill id={w.id} place={w.name} at={w.at} people={people} style={[StyleSheet.absoluteFill, style]} />;
}

/** A photo of a sight that only takes up room when one exists. */
export function SightPhoto({ place, near, height = 120, round = 12, style }: { place: string; near?: string | null; height?: number; round?: number; style?: StyleProp<ViewStyle> }) {
  const p = usePhoto(place, near);
  const { c } = useTheme();
  if (p === null) return null;
  if (p === undefined) return <View style={[{ height, borderRadius: round, backgroundColor: c.sunken }, style]} />;
  return <Photo uri={p.url} round={round} style={[{ height }, style]} />;
}

/** Swipeable photos with dots, for hotels and rooms. */
export function PhotoPager({ photos, height, round = 0, theme, children, onPress }: { photos: string[]; height: number; round?: number; theme?: string | null; children?: ReactNode; onPress?: () => void }) {
  const [w, setW] = useState(0);
  const [i, setI] = useState(0);
  const list = photos.length ? photos.slice(0, 8) : [''];
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height, borderRadius: round, overflow: 'hidden' }}>
      {w ? (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={32}
          onScroll={(e) => setI(Math.round(e.nativeEvent.contentOffset.x / Math.max(1, w)))}
          style={{ width: w, height }}>
          {list.map((u, k) => (
            // The card's own button says the same thing to a screen reader, so the photos stay out of its way.
            <Pressable key={k} onPress={onPress} disabled={!onPress} focusable={false} aria-hidden style={{ width: w, height }}>
              <Photo uri={u || null} theme={theme} style={{ width: w, height }} />
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <LinearGradient pointerEvents="none" colors={['rgba(8,14,26,0.35)', 'rgba(8,14,26,0)', 'rgba(8,14,26,0)', 'rgba(8,14,26,0.35)']} locations={[0, 0.3, 0.7, 1]} style={StyleSheet.absoluteFill} />
      {list.length > 1 ? (
        <View pointerEvents="none" style={{ position: 'absolute', bottom: 9, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 5 }}>
          {list.map((_, k) => (
            <View key={k} style={{ width: k === i ? 14 : 6, height: 6, borderRadius: 3, backgroundColor: k === i ? '#FFFFFF' : 'rgba(255,255,255,0.6)' }} />
          ))}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** A card you press flat. */
export function PressScale({ onPress, children, style, label, disabled }: { onPress?: () => void; children: ReactNode; style?: StyleProp<ViewStyle>; label?: string; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled || !onPress} onPress={onPress} style={({ pressed }) => [style, { transform: [{ translateY: pressed ? 1 : 0 }] }, onPress ? pointer : null]}>
      {children}
    </Pressable>
  );
}

/** Sideways list that runs to the screen edges and snaps to each card. */
export function Carousel({ children, itemWidth, gap = 12, bleed = 20 }: { children: ReactNode; itemWidth: number; gap?: number; bleed?: number }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={itemWidth + gap}
      decelerationRate="fast"
      style={{ marginHorizontal: -bleed, flexGrow: 0 }}
      contentContainerStyle={{ paddingHorizontal: bleed, paddingVertical: 4, gap }}>
      {children}
    </ScrollView>
  );
}

/** A photo print: the picture on white paper, with its name written underneath. */
export function PlaceCard({ place, near, title, theme, width, height, onPress }: { place?: string | null; near?: string | null; title: string; theme?: string | null; width?: number | `${number}%`; height: number; onPress?: () => void }) {
  const { c } = useTheme();
  return (
    <PressScale onPress={onPress} label={title} style={[{ width, backgroundColor: c.card, borderRadius: 5, padding: 6, paddingBottom: 9, gap: 7 }, { boxShadow: c.cardShadow } as ViewStyle]}>
      <Photo place={place} near={near} theme={theme} round={2} style={{ height }} />
      <T v="label" lines={2} style={{ paddingHorizontal: 3, minHeight: 34 }}>
        {title}
      </T>
    </PressScale>
  );
}

/** A slip of paper for use on top of photos: white, or ink for quieter facts. */
export function Glass({ label, icon, onPress, strong }: { label: string; icon?: IconName; onPress?: () => void; strong?: boolean }) {
  const inner = (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 6, paddingVertical: 5, paddingHorizontal: 9, backgroundColor: strong ? '#FFFFFF' : 'rgba(12, 22, 48, 0.82)', alignSelf: 'flex-start' }, strong ? ({ boxShadow: '0 1px 0 rgba(6, 18, 48, 0.5), 0 3px 8px -2px rgba(6, 18, 48, 0.4)' } as ViewStyle) : null]}>
      {icon ? <Icon name={icon} size={14} color={strong ? '#0F1B2E' : '#FFFFFF'} /> : null}
      <T v="label" c={strong ? '#0F1B2E' : '#FFFFFF'}>
        {label}
      </T>
    </View>
  );
  if (!onPress) return inner;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={({ pressed }) => [pointer, { transform: [{ translateY: pressed ? 1 : 0 }] }]}>
      {inner}
    </Pressable>
  );
}

/** Round paper icon button for use on photos (back, share). */
export function GlassIcon({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', transform: [{ translateY: pressed ? 1 : 0 }] }, { boxShadow: '0 1px 0 rgba(6, 18, 48, 0.5), 0 4px 10px -3px rgba(6, 18, 48, 0.45)' } as ViewStyle, pointer]}>
      <Icon name={icon} size={19} color="#0F1B2E" />
    </Pressable>
  );
}
