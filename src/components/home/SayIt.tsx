// On Home: a sample day that changes when you say something, with Undo, the way the chat does it in a real trip.
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { Icon } from '@/components/Icon';
import { T } from '@/components/ui';
import { track } from '@/lib/analytics';
import { haptic } from '@/lib/haptics';
import { motionTag } from '@/lib/motion';

const pointer: ViewStyle = Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : {};
const INK = '#0F1B2E';

type Stop = { id: string; at: string; what: string };
const DAY: Stop[] = [
  { id: 'falls', at: '7:00 AM', what: 'Abbey Falls' },
  { id: 'coffee', at: '9:30 AM', what: 'Walk through a coffee estate' },
  { id: 'lunch', at: '1:00 PM', what: 'Lunch in Madikeri' },
  { id: 'sunset', at: '5:45 PM', what: 'Sunset at Raja’s Seat' },
];
const SAID: { say: string; done: string; day: Stop[] }[] = [
  {
    say: 'Start later',
    done: 'Saturday starts at 10 AM now. I moved three stops.',
    day: [
      { id: 'falls', at: '10:00 AM', what: 'Abbey Falls' },
      { id: 'coffee', at: '11:45 AM', what: 'Walk through a coffee estate' },
      { id: 'lunch', at: '2:00 PM', what: 'Lunch in Madikeri' },
      { id: 'sunset', at: '5:45 PM', what: 'Sunset at Raja’s Seat' },
    ],
  },
  {
    say: 'It might rain',
    done: 'I swapped the falls for a coffee tasting, so the morning is under a roof.',
    day: [
      { id: 'taste', at: '9:30 AM', what: 'Coffee tasting, indoors' },
      { id: 'fort', at: '11:30 AM', what: 'Madikeri Fort and its museum' },
      { id: 'lunch', at: '1:00 PM', what: 'Lunch in Madikeri' },
      { id: 'sunset', at: '5:45 PM', what: 'Sunset at Raja’s Seat' },
    ],
  },
  {
    say: 'Fewer stops',
    done: 'I took out the estate walk. You have the afternoon to yourselves.',
    day: [
      { id: 'falls', at: '8:30 AM', what: 'Abbey Falls' },
      { id: 'lunch', at: '1:00 PM', what: 'Long lunch in Madikeri' },
      { id: 'sunset', at: '5:45 PM', what: 'Sunset at Raja’s Seat' },
    ],
  },
];

export function SayIt({ wide }: { wide: boolean }) {
  const [said, setSaid] = useState<number | null>(null);
  const now = said === null ? DAY : SAID[said].day;
  const was = new Map(DAY.map((s) => [s.id, `${s.at}${s.what}`]));
  const say = (i: number) => {
    haptic.tap();
    setSaid(i);
    track('sample_change_tapped', { say: SAID[i].say });
  };
  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 6 }}>
        <T v="display" style={{ fontSize: 40, lineHeight: 38, maxWidth: 330 }}>
          Change the plan by saying so
        </T>
        <T c="textSecondary" style={{ fontSize: 16, lineHeight: 22, maxWidth: 460 }}>
          Try it on this sample Saturday. In your own trip, anyone can say it in the chat, and there’s always an Undo.
        </T>
      </View>

      <View style={wide ? { maxWidth: 520 } : undefined}>
        {/* The day runs down the card as the light does: morning blue, noon, sunset. */}
        <View style={[{ borderRadius: 12, overflow: 'hidden' }, { boxShadow: '0 1px 0 rgba(18, 36, 74, 0.25), 0 8px 18px -8px rgba(18, 36, 74, 0.45)' } as ViewStyle]}>
          <LinearGradient pointerEvents="none" colors={['#B9DCF4', '#E3EFF3', '#FBE6BE', '#F2A673']} locations={[0, 0.38, 0.68, 1]} style={StyleSheet.absoluteFill} />
          <View style={{ padding: 16, paddingTop: 14, gap: 12 }}>
            <View style={{ flexDirection: 'row', gap: 7, flexWrap: 'wrap' }}>
              {SAID.map((x, i) => {
                const on = said === i;
                return (
                  <Pressable
                    key={x.say}
                    accessibilityRole="button"
                    aria-pressed={on}
                    accessibilityLabel={`Say: ${x.say}`}
                    onPress={() => say(i)}
                    style={({ pressed }) => [{ minHeight: 42, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 14, borderBottomRightRadius: 3, backgroundColor: on ? '#1F5CC2' : '#FFFFFF', transform: [{ translateY: pressed ? 1 : 0 }] }, pointer]}>
                    <T v="bodyStrong" c={on ? '#FFFFFF' : INK} style={{ fontSize: 15.5, lineHeight: 20 }}>
                      {x.say}
                    </T>
                  </Pressable>
                );
              })}
            </View>

            <View style={{ minHeight: 178 }}>
              {now.map((s) => {
                const fresh = said !== null && was.get(s.id) !== `${s.at}${s.what}`;
                const [t, half] = s.at.split(' ');
                return (
                  <View key={`${said}${s.id}`} {...(fresh ? motionTag({ turn: 'next' }) : {})} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingVertical: 7 }}>
                    <View style={{ width: 82, flexDirection: 'row', alignItems: 'baseline', gap: 3 }}>
                      <T v="display" c={INK} style={{ fontSize: 24, lineHeight: 28, fontVariant: ['tabular-nums'] }}>
                        {t}
                      </T>
                      <T v="label" c="#33425F" style={{ fontSize: 12.5, lineHeight: 15 }}>
                        {half}
                      </T>
                    </View>
                    <View style={{ flex: 1, flexDirection: 'row' }}>
                      <View style={{ backgroundColor: fresh ? '#FFCB57' : 'transparent', borderRadius: 5, paddingHorizontal: 7, paddingVertical: 2, marginLeft: -7 }}>
                        <T v="bodyStrong" c={INK} style={{ fontSize: 17, lineHeight: 23 }}>
                          {s.what}
                        </T>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>

            <View accessibilityLiveRegion="polite" style={{ minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(255, 255, 255, 0.92)', borderRadius: 9, paddingVertical: 9, paddingLeft: 13, paddingRight: 9 }}>
              <Icon name={said === null ? 'sparkles' : 'check'} size={18} color={said === null ? '#8A5A00' : '#1B7550'} strokeWidth={2.2} />
              <T c={INK} style={{ flex: 1, fontSize: 15.5, lineHeight: 21 }}>
                {said === null ? 'Tap one of the three above.' : SAID[said].done}
              </T>
              {said !== null ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    haptic.tap();
                    setSaid(null);
                    track('sample_change_undone', {});
                  }}
                  style={({ pressed }) => [{ minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 13, borderRadius: 8, borderWidth: 1.4, borderColor: INK, opacity: pressed ? 0.7 : 1 }, pointer]}>
                  <Icon name="undo" size={16} color={INK} />
                  <T v="bodyStrong" c={INK} style={{ fontSize: 15.5, lineHeight: 20 }}>
                    Undo
                  </T>
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}
