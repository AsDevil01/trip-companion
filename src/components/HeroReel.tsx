// The Home screen's first impression: full-bleed photos of places you could go this weekend, one after another,
// with the question over them. Tap the place to plan it. Photos come from Wikipedia; the illustrated hills show
// while one loads, so the stage is never blank.
import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode, useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Photo } from '@/components/photo';
import { T } from '@/components/ui';
import type { Idea } from '@/lib/ideas';
import { useReduceMotion } from '@/lib/motion';

const web = Platform.OS === 'web';
const EVERY = 5200;

export function HeroReel({
  ideas,
  height,
  page,
  onPick,
  children,
}: {
  ideas: Idea[];
  height: number;
  /** The page colour the bottom of the photo fades into. */
  page: string;
  onPick: (idea: Idea) => void;
  /** The greeting, headline and city, drawn over the photo. */
  children?: ReactNode;
}) {
  const still = useReduceMotion();
  const [i, setI] = useState(0);
  const list = ideas.slice(0, 5);
  const n = list.length;

  useEffect(() => {
    if (still || n < 2) return;
    const t = setInterval(() => setI((k) => (k + 1) % n), EVERY);
    return () => clearInterval(t);
  }, [still, n]);

  const now = list[i % Math.max(1, n)];
  const [what] = (now?.line ?? '').split(' · ');

  return (
    <View style={{ height, marginHorizontal: -20, marginTop: -16 }}>
      <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
        {list.map((idea, k) => (
          <View
            key={idea.place}
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              { opacity: k === i ? 1 : 0 },
              web ? ({ transition: 'opacity 1400ms cubic-bezier(.2,0,0,1)' } as object) : null,
            ]}
          >
            {/* Each photo drifts in slowly while it's on, like a film. */}
            <View
              style={[
                StyleSheet.absoluteFill,
                web && !still
                  ? ({
                      transform: k === i ? 'scale(1.12) translateY(-6px)' : 'scale(1.0)',
                      transition: k === i ? `transform ${EVERY + 1600}ms linear` : 'transform 0ms linear 1400ms',
                    } as object)
                  : null,
              ]}
            >
              <Photo place={idea.place} theme={idea.theme} style={StyleSheet.absoluteFill} />
            </View>
          </View>
        ))}
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(8,14,26,0.62)', 'rgba(8,14,26,0.18)', 'rgba(8,14,26,0.12)', 'rgba(8,14,26,0.55)']}
          locations={[0, 0.38, 0.6, 1]}
          style={StyleSheet.absoluteFill}
        />
        {/* The last strip melts into the page so the trip box can sit across the edge. */}
        <LinearGradient
          pointerEvents="none"
          colors={[`${page}00`, page]}
          style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 70 }}
        />
      </View>

      <View pointerEvents="box-none" style={{ paddingHorizontal: 20, paddingTop: 22, gap: 6 }}>
        {children}
      </View>

      {now ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 20, right: 20, bottom: 104, gap: 10 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Plan ${now.place}`}
            onPress={() => onPick(now)}
            style={({ pressed }) => [{ alignSelf: 'flex-start', gap: 2 }, web ? ({ cursor: 'pointer' } as object) : null, pressed && { opacity: 0.85 }]}
          >
            <T v="label" c="rgba(255,255,255,0.82)" style={{ letterSpacing: 1.2, textTransform: 'uppercase', fontSize: 11 }}>
              {now.length === 'weekend' ? 'This weekend?' : 'A few days?'}
            </T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <T
                v="hero"
                c="#F4C77B"
                lines={1}
                style={[{ fontSize: 40, lineHeight: 46, letterSpacing: -0.8 }, web ? ({ textShadow: '0 2px 18px rgba(0,0,0,0.35)' } as object) : null]}
              >
                {now.place}
              </T>
              <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="arrow-right" size={17} color="#FFFFFF" strokeWidth={2.4} />
              </View>
            </View>
            {what ? (
              <T v="caption" c="rgba(255,255,255,0.92)">
                {what}
              </T>
            ) : null}
          </Pressable>
          {n > 1 ? (
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {list.map((idea, k) => (
                <Pressable
                  key={idea.place}
                  accessibilityRole="button"
                  accessibilityLabel={`Show ${idea.place}`}
                  onPress={() => setI(k)}
                  hitSlop={8}
                  style={[
                    { height: 4, borderRadius: 2, width: k === i ? 26 : 10, backgroundColor: k === i ? '#FFFFFF' : 'rgba(255,255,255,0.45)' },
                    web ? ({ cursor: 'pointer', transition: 'width 400ms cubic-bezier(.2,0,0,1)' } as object) : null,
                  ]}
                />
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
