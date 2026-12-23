import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Children, ReactNode, useId, useMemo, useRef, useState } from 'react';
import { Animated, Linking, Platform, Pressable, ScrollView, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import { motionTag, useReduceMotion } from '@/lib/motion';
import { whereIs } from '@/lib/paper/where';
import { usePhoto } from '@/lib/photos';
import { useTilt } from '@/lib/tilt';
import { shareFrom, shareTo } from '@/lib/transitions';
import { useTheme } from '@/theme';
import { radius as R } from '@/theme/tokens';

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
          <Image source={{ uri: src }} style={StyleSheet.absoluteFill} contentFit="cover" transition={220} cachePolicy="memory-disk" onError={() => setFailed(src)} accessible={false} />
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
            <Pressable key={k} onPress={onPress} disabled={!onPress} style={{ width: w, height }}>
              <Photo uri={u || null} theme={theme} style={{ width: w, height }} />
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <LinearGradient pointerEvents="none" colors={['rgba(8,14,26,0.35)', 'rgba(8,14,26,0)', 'rgba(8,14,26,0)', 'rgba(8,14,26,0.35)']} locations={[0, 0.3, 0.7, 1]} style={StyleSheet.absoluteFill} />
      {list.length > 1 ? (
        <View pointerEvents="none" style={{ position: 'absolute', bottom: 8, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 5 }}>
          {list.map((_, k) => (
            <View key={k} style={{ width: k === i ? 14 : 6, height: 6, borderRadius: 3, backgroundColor: k === i ? '#FFFFFF' : 'rgba(255,255,255,0.6)' }} />
          ))}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** Pressable that gives a little squeeze when pressed. */
export function PressScale({
  onPress,
  children,
  style,
  label,
  disabled,
  tilt,
}: {
  onPress?: () => void;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  label?: string;
  disabled?: boolean;
  /** Lean in 3D toward the finger or pointer, with a shine (web). Give the card's corner radius. */
  tilt?: number;
}) {
  const [scale] = useState(() => new Animated.Value(1));
  const still = useReduceMotion();
  const tiltRef = useRef<HTMLElement | null>(null);
  useTilt(tiltRef, tilt !== undefined);
  const to = (v: number) => !still && Animated.spring(scale, { toValue: v, useNativeDriver: !web, speed: 40, bounciness: 4 }).start();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled || !onPress} onPress={onPress} onPressIn={() => to(0.97)} onPressOut={() => to(1)} style={onPress ? pointer : undefined}>
      <Animated.View style={[style, { transform: [{ scale }] }]}>
        {tilt !== undefined && web ? (
          <View ref={tiltRef as never} {...motionTag({ tilt: '' })} style={{ flex: 1, borderRadius: tilt }}>
            {children}
            <View pointerEvents="none" {...motionTag({ shine: '' })} style={[StyleSheet.absoluteFill, { borderRadius: tilt }]} />
          </View>
        ) : (
          children
        )}
      </Animated.View>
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
      contentContainerStyle={{ paddingHorizontal: bleed, gap }}>
      {web
        ? Children.map(children, (child) =>
            child ? (
              <View {...motionTag({ cover: '' })} style={{ flexShrink: 0 }}>
                {child}
              </View>
            ) : null,
          )
        : children}
    </ScrollView>
  );
}

/** A big photo card with the name over the picture. */
export function PlaceCard({
  place,
  near,
  photo,
  uri,
  title,
  sub,
  badge,
  badgeIcon,
  theme,
  width,
  height,
  small,
  onPress,
}: {
  place?: string | null;
  near?: string | null;
  photo?: string | null;
  uri?: string | null;
  title: string;
  sub?: string;
  badge?: string;
  badgeIcon?: IconName;
  theme?: string | null;
  width?: number | `${number}%`;
  height: number;
  /** For narrow cards: smaller title so it fits. */
  small?: boolean;
  onPress?: () => void;
}) {
  const shareId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <PressScale
      onPress={
        onPress
          ? () => {
              shareFrom(typeof document !== 'undefined' ? document.querySelector(`[data-share="${shareId}"]`) : null, photo ?? place ?? title);
              onPress();
            }
          : undefined
      }
      label={title}
      tilt={R.card + 4} style={[{ width, height, borderRadius: R.card + 4 }, shadow(0.16)]}>
      <Photo shareId={shareId} place={photo ?? place} near={near} uri={uri} theme={theme} round={R.card + 4} shade="bottom" style={{ flex: 1 }}>
        {badge ? (
          <View style={{ position: 'absolute', top: 10, left: 10 }}>
            <Glass label={badge} icon={badgeIcon} />
          </View>
        ) : null}
        <View style={{ position: 'absolute', left: small ? 10 : 14, right: small ? 10 : 14, bottom: small ? 10 : 12, gap: 2 }}>
          <T v={small ? 'bodyStrong' : 'title'} c="#FFFFFF" lines={small ? 3 : 2} style={{ textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 6 }}>
            {title}
          </T>
          {sub ? (
            <T v="caption" c="rgba(255,255,255,0.88)" lines={2}>
              {sub}
            </T>
          ) : null}
        </View>
      </Photo>
    </PressScale>
  );
}

/** A frosted label for use on top of photos. */
export function Glass({ label, icon, onPress, strong }: { label: string; icon?: IconName; onPress?: () => void; strong?: boolean }) {
  const inner = (
    <View
      style={[
        { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 10, backgroundColor: strong ? 'rgba(255,255,255,0.92)' : 'rgba(10,16,28,0.42)', alignSelf: 'flex-start' },
        web && !strong ? ({ backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)' } as object) : null,
      ]}>
      {icon ? <Icon name={icon} size={13} color={strong ? '#16243B' : '#FFFFFF'} /> : null}
      <T v="label" c={strong ? '#16243B' : '#FFFFFF'}>
        {label}
      </T>
    </View>
  );
  if (!onPress) return inner;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={({ pressed }) => [pointer, pressed && { opacity: 0.8 }]}>
      {inner}
    </Pressable>
  );
}

/** Round frosted icon button for use on photos (back, share). */
export function GlassIcon({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [
        { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(10,16,28,0.42)' },
        web ? ({ backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)' } as object) : null,
        pointer,
        pressed && { opacity: 0.8 },
      ]}>
      <Icon name={icon} size={19} color="#FFFFFF" />
    </Pressable>
  );
}

/** Soft drop shadow (light mode look; harmless in dark mode). */
export function shadow(strength = 0.1): ViewStyle {
  return { boxShadow: `0 6px 22px rgba(16, 26, 44, ${strength})` } as ViewStyle;
}

/** Full-width photo header that runs to the screen edges. Children sit at the bottom, over the shade. */
export function Hero({ place, near, uri, theme, height = 300, top, children, bleed = true }: { place?: string | null; near?: string | null; uri?: string | null; theme?: string | null; height?: number; top?: ReactNode; children?: ReactNode; bleed?: boolean }) {
  return (
    <Photo shareKey={place} place={place} near={near} uri={uri} theme={theme} shade="both" credit="top" style={[{ height }, bleed && { marginHorizontal: -20, marginTop: -16 }]}>
      {top ? <View style={{ position: 'absolute', top: 14, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>{top}</View> : null}
      <View style={{ position: 'absolute', left: 20, right: 20, bottom: 18, gap: 4 }}>{children}</View>
    </Photo>
  );
}
