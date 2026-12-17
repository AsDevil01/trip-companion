// "How it works" as a short film you scroll through: the frame pins in place while three scenes play
// (ask → a full plan → your group), each with layers moving at different depths, then a last call to start.
// Pure CSS scroll-driven animation (see public/index.html, "Scroll story"), so nothing runs in JavaScript
// while you scroll. Browsers without it, and people who ask for less motion, see the scenes one under another.
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Icon3D, type Icon3DName } from '@/components/Icon3D';
import { T } from '@/components/ui';
import { motionTag } from '@/lib/motion';
import { useTheme } from '@/theme';

function Scene({ n, eyebrow, title, children }: { n: number; eyebrow: string; title: string; children: ReactNode }) {
  const { c, dark } = useTheme();
  return (
    <View {...motionTag({ scene: String(n) })} style={{ gap: 18 }}>
      {/* A huge faint number and a soft colour glow drift behind each scene. */}
      <View pointerEvents="none" {...motionTag({ layer: 'num' })} style={{ position: 'absolute', top: -40, right: -16 }}>
        <T v="hero" style={{ fontSize: 220, lineHeight: 220, letterSpacing: -10, color: 'transparent', WebkitTextStroke: `1.5px ${dark ? 'rgba(143,176,245,0.22)' : 'rgba(36,87,197,0.14)'}` } as object}>
          {`0${n + 1}`}
        </T>
      </View>
      <View
        pointerEvents="none"
        {...motionTag({ layer: 'far' })}
        style={{ position: 'absolute', left: -60, right: -60, top: 60, height: 420, backgroundImage: `radial-gradient(closest-side, ${[c.action, '#1B6F73', '#F2A03D'][n] ?? c.action}${dark ? '33' : '22'}, transparent)` } as object}
      />
      <View {...motionTag({ layer: 'text' })} style={{ gap: 8 }}>
        <T v="label" c="action" style={{ letterSpacing: 1.6, textTransform: 'uppercase' }}>
          {eyebrow}
        </T>
        <T v="hero" style={{ fontSize: 40, lineHeight: 44, letterSpacing: -1 }}>
          {title}
        </T>
      </View>
      <View style={{ height: 300 }}>{children}</View>
    </View>
  );
}

function Float({ name, size, at, depth, delay = 0 }: { name: Icon3DName; size: number; at: { top?: number; left?: number; right?: number; bottom?: number }; depth: 'far' | 'mid' | 'near'; delay?: number }) {
  return (
    <View {...motionTag({ layer: depth })} style={{ position: 'absolute', ...at }}>
      <Icon3D name={name} size={size} float={delay} />
    </View>
  );
}

export function Story({ onStart }: { onStart: () => void }) {
  const { c, dark } = useTheme();
  const glass = {
    backgroundColor: dark ? 'rgba(22,32,56,0.78)' : 'rgba(255,255,255,0.86)',
    borderWidth: 0.5,
    borderColor: c.glassBorder,
    borderRadius: 22,
    padding: 16,
    backdropFilter: 'blur(18px)',
    boxShadow: dark ? '0 18px 40px rgba(0,0,0,0.45)' : '0 18px 40px rgba(20,33,61,0.14)',
  } as object;
  const card = (icon: Icon3DName, top: string, sub: string, n: number) => (
    <View {...motionTag({ fan: String(n) })} style={[glass, { position: 'absolute', left: 8, right: 8, top: 40, flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
      <Icon3D name={icon} size={44} />
      <View style={{ flex: 1, gap: 2 }}>
        <T v="bodyStrong">{top}</T>
        <T v="caption" c="textSecondary">
          {sub}
        </T>
      </View>
    </View>
  );
  return (
    <View {...motionTag({ story: '' })} style={{ marginHorizontal: -20 }}>
      <View {...motionTag({ storyPin: '' })} style={{ paddingHorizontal: 24, overflow: 'hidden' }}>
        <View {...motionTag({ storyBar: '' })} style={{ height: 3, borderRadius: 2, backgroundColor: c.action, marginBottom: 18, transformOrigin: 'left' } as object} />

        <Scene n={0} eyebrow="01 · Ask" title="Type it like you'd text a friend.">
          <Float name="chat" size={92} at={{ top: 0, right: 4 }} depth="far" />
          <Float name="sparkles" size={54} at={{ bottom: 18, left: 0 }} depth="near" delay={1.2} />
          <View {...motionTag({ layer: 'mid' })} style={[glass, { position: 'absolute', left: 10, right: 30, top: 96, borderBottomLeftRadius: 6 }]}>
            <View {...motionTag({ type: '' })} style={{ overflow: 'hidden' }}>
              <T v="title" style={{ fontFamily: 'Fraunces_400Regular', fontSize: 21, lineHeight: 28 }}>
                4 of us, hills, Christmas weekend, veg food, bus is fine
              </T>
            </View>
          </View>
        </Scene>

        <Scene n={1} eyebrow="02 · Plan" title="A whole trip, planned in under a minute.">
          <Float name="compass" size={70} at={{ top: -6, right: 0 }} depth="far" delay={0.6} />
          {card('calendar', 'Day 1 · Waterfalls and a sunset point', 'Easy pace, veg places nearby', 2)}
          {card('hotel', 'Coffee estate stay · 2 nights', 'Live prices, free cancellation', 1)}
          {card('bus', 'Night bus · about 7 h', 'Leaves Friday 10:30 pm', 0)}
        </Scene>

        <Scene n={2} eyebrow="03 · Together" title="Your group, the chat and the bill, in one place.">
          <Float name="family" size={96} at={{ top: 8, left: 6 }} depth="far" />
          <Float name="money" size={62} at={{ top: 40, right: 10 }} depth="near" delay={0.8} />
          <View {...motionTag({ layer: 'mid' })} style={[glass, { position: 'absolute', left: 10, right: 10, bottom: 40, gap: 10 }]}>
            <T v="bodyStrong">Dinner at the estate</T>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {['A', 'R', 'K', 'S'].map((x, i) => (
                <View key={x} {...motionTag({ chip: String(i) })} style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: ['#2457C5', '#1B6F73', '#A3473C', '#7E5622'][i] }}>
                  <T v="label" c="#FFFFFF">
                    {x}
                  </T>
                </View>
              ))}
            </View>
            <T v="caption" c="textSecondary">
              Split 4 ways · everyone sees who owes whom
            </T>
          </View>
        </Scene>

        <View {...motionTag({ scene: '3' })} style={{ gap: 18, alignItems: 'flex-start' }}>
          <View {...motionTag({ layer: 'text' })} style={{ gap: 10 }}>
            <Icon3D name="airplane" size={84} float />
            <T v="hero" style={{ fontSize: 46, lineHeight: 50, letterSpacing: -1 }}>
              Where to next?
            </T>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Start planning"
            onPress={onStart}
            {...motionTag({ press: '' })}
            style={{ backgroundColor: c.action, borderRadius: 999, paddingVertical: 14, paddingHorizontal: 22, cursor: 'pointer' } as object}>
            <T v="bodyStrong" c="#FFFFFF">
              Start planning
            </T>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
