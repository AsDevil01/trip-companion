// A small packing summary for the Plan tab and Today: how much of your bag is packed and what the group still needs.
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { T } from '@/components/ui';
import { awayTimes } from '@/lib/format';
import { daysToGo, packStats, usePacking } from '@/lib/packing';
import type { Trip } from '@/lib/types';
import { useTheme } from '@/theme';

/** Shows from two weeks before you leave until the trip ends; `always` shows it whenever there's a list. */
export function PackingCard({ trip, me, solo, always }: { trip: Trip; me: string; solo: boolean; always?: boolean }) {
  const { c } = useTheme();
  const { items, checks } = usePacking(trip.id);
  if (items === null) return null;
  const away = awayTimes(trip.plan, trip.start_date, trip.end_date);
  const toGo = daysToGo(trip, away.leave?.date);
  const soon = toGo != null && toGo <= 14;
  if (!items.length && !soon) return null;
  if (items.length && !soon && !always) return null;
  const st = packStats(items, checks, me, solo);
  if (always && items.length && st.mine && st.mineDone === st.mine && !st.groupOpen) return null;
  const pct = st.mine ? st.mineDone / st.mine : 0;
  const when = toGo === 0 ? 'Leaving today' : toGo === 1 ? 'Leaving tomorrow' : toGo != null ? `Leaving in ${toGo} days` : null;
  const title = !items.length ? 'Start your packing list' : st.mine && st.mineDone === st.mine ? 'Your bag is packed' : `${st.mine - st.mineDone} things left to pack`;
  const sub = !items.length
    ? 'Tickets, ID and clothes for the weather, made from your plan in one tap.'
    : [`${st.mineDone} of ${st.mine} packed`, st.docsLeft ? `${st.docsLeft} ${st.docsLeft === 1 ? 'ticket or ID' : 'tickets and ID'} to check` : null, st.groupOpen ? `${st.groupOpen} group ${st.groupOpen === 1 ? 'thing needs' : 'things need'} someone` : null]
        .filter(Boolean)
        .join(' · ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Packing: ${title}`}
      onPress={() => router.push(`/trip/${trip.id}/packing`)}
      style={({ pressed }) => ({ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 16, borderRadius: 20, backgroundColor: c.card, boxShadow: c.cardShadow, ...(st.groupOpen || (toGo != null && toGo <= 1 && pct < 1) ? { borderWidth: 1.5, borderColor: c.toBook } : {}), opacity: pressed ? 0.88 : 1 })}>
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: pct === 1 ? c.successSoft : c.sunSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={pct === 1 ? 'check' : 'luggage'} size={20} color={pct === 1 ? c.success : c.sunText} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        {when ? (
          <T v="label" c="sunText">
            {when.toUpperCase()}
          </T>
        ) : null}
        <T v="bodyStrong">{title}</T>
        {items.length ? (
          <View style={{ height: 5, borderRadius: 3, backgroundColor: c.sunken, overflow: 'hidden' }}>
            <View style={{ width: `${Math.round(pct * 100)}%`, height: 5, borderRadius: 3, backgroundColor: pct === 1 ? c.success : c.action }} />
          </View>
        ) : null}
        <T v="caption" c="textSecondary">
          {sub}
        </T>
      </View>
      <Icon name="chevron-right" size={18} color={c.mute} />
    </Pressable>
  );
}
