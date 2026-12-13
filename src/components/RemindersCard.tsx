// A one-line nudge on the Plan tab, near the trip, to turn on phone reminders. Hidden once they're on or dismissed.
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { T } from '@/components/ui';
import { track } from '@/lib/analytics';
import { PushState, pushState } from '@/lib/push';
import { useTheme } from '@/theme';

const HIDE = 'tc.reminders.nudge.hidden';

export function RemindersCard() {
  const { c } = useTheme();
  const [state, setState] = useState<PushState | null>(null);
  const [hidden, setHidden] = useState(() => typeof localStorage !== 'undefined' && localStorage.getItem(HIDE) === '1');
  useEffect(() => {
    let on = true;
    pushState()
      .then((s) => on && setState(s))
      .catch(() => {});
    return () => {
      on = false;
    };
  }, []);
  if (hidden || (state !== 'off' && state !== 'ios-home')) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Get reminders on this phone"
      onPress={() => {
        track('reminders_nudge_tapped');
        router.push('/reminders');
      }}
      style={({ pressed }) => ({ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 16, borderRadius: 20, backgroundColor: c.card, boxShadow: c.cardShadow, opacity: pressed ? 0.94 : 1, transform: [{ scale: pressed ? 0.985 : 1 }] })}>
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.tag, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="bell" size={20} color={c.tagText} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="bodyStrong">Get reminders on this phone</T>
        <T v="caption" c="textSecondary">
          When to leave, packing and settling up. Only for your trips.
        </T>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Hide this"
        hitSlop={10}
        onPress={() => {
          try {
            localStorage.setItem(HIDE, '1');
          } catch {
            // private mode: hide for now
          }
          track('reminders_nudge_hidden');
          setHidden(true);
        }}>
        <Icon name="x" size={16} color={c.textSecondary} />
      </Pressable>
    </Pressable>
  );
}
