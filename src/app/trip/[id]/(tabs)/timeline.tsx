import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { SightPhoto } from '@/components/photo';
import { Button, Chip, Col, Empty, Pill, Row, Screen, Sheet, T } from '@/components/ui';
import { track } from '@/lib/analytics';
import { itemIcon } from '@/lib/bookingMeta';
import { inr, isoDay, shortDay } from '@/lib/format';
import { mapsSearch } from '@/lib/partners';
import { useTrip } from '@/lib/trip';
import type { PlanItem } from '@/lib/types';
import { useTheme } from '@/theme';

export default function Timeline() {
  const { trip } = useTrip();
  const { c } = useTheme();
  const days = trip?.plan?.days ?? [];
  const todayIdx = days.findIndex((d) => d.date === isoDay(new Date()));
  const [sel, setSel] = useState(Math.max(0, todayIdx));
  const [item, setItem] = useState<PlanItem | null>(null);
  if (!trip) return null;
  const d = days[sel];
  const where = trip.destination ?? '';

  return (
    <View style={{ flex: 1 }}>
      <Screen edges={[]}>
        {days.length === 0 ? (
          <Empty icon="calendar" title="No days yet" sub="Ask Trip AI to build the day-by-day plan." />
        ) : (
          <>
            <Row gap={6} wrap>
              {days.map((x, i) => (
                <Chip key={x.date + i} label={shortDay(x.date) || `Day ${i + 1}`} selected={i === sel} onPress={() => setSel(i)} />
              ))}
            </Row>
            {d?.label ? (
              <T v="bodyStrong" style={{ marginTop: 2 }}>
                {d.label}
              </T>
            ) : null}
            <Col gap={0}>
              {(d?.items ?? []).map((it, i) => (
                <Pressable
                  key={i}
                  onPress={() => {
                    setItem(it);
                    track('timeline_item_opened', { kind: it.kind });
                  }}
                  accessibilityRole="button"
                  style={{ flexDirection: 'row', gap: 12, paddingVertical: 10 }}>
                  <View style={{ width: 54 }}>
                    <T v="label" c="textSecondary">
                      {it.time}
                    </T>
                  </View>
                  <View style={{ alignItems: 'center' }}>
                    <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.border }}>
                      <Icon name={itemIcon[it.kind] ?? 'map-pin'} size={14} color={c.text} />
                    </View>
                    {i < (d?.items.length ?? 0) - 1 ? <View style={{ width: 1, flex: 1, backgroundColor: c.border, marginTop: 4 }} /> : null}
                  </View>
                  <View style={{ flex: 1, gap: 2, paddingBottom: 6 }}>
                    <T v="bodyStrong">{it.title}</T>
                    <T v="caption" c="textSecondary">
                      {[it.place, it.duration, it.cost_per_person ? `about ${inr(it.cost_per_person)} each` : null].filter(Boolean).join(' · ')}
                    </T>
                    {it.note ? (
                      <T v="caption" c="textSecondary">
                        {it.note}
                      </T>
                    ) : null}
                    {photoOf(it) ? <SightPhoto place={photoOf(it)!} near={where} height={128} style={{ marginTop: 6 }} /> : null}
                  </View>
                </Pressable>
              ))}
            </Col>
          </>
        )}
      </Screen>
      <View style={{ position: 'absolute', right: 20, bottom: 18 }}>
        <Pill label="Ask about this trip" icon="sparkles" dark onPress={() => router.push(`/trip/${trip.id}/chat?ai=1` as never)} />
      </View>

      <Sheet visible={!!item} onClose={() => setItem(null)} title={item?.title}>
        {item ? (
          <Col gap={10}>
            {photoOf(item) ? <SightPhoto place={photoOf(item)!} near={where} height={180} round={14} /> : null}
            <T v="caption" c="textSecondary">
              {[item.time, item.place, item.duration].filter(Boolean).join(' · ')}
            </T>
            {item.note ? <T v="body">{item.note}</T> : null}
            {item.cost_per_person ? (
              <T v="caption" c="textSecondary">
                {`About ${inr(item.cost_per_person)} each · AI estimate`}
              </T>
            ) : null}
            <Row gap={8}>
              <Button
                label="Open in Maps"
                icon="map-pin"
                kind="secondary"
                onPress={() => {
                  track('maps_opened', { from: 'timeline' });
                  Linking.openURL(mapsSearch(`${item.place || item.title}, ${where}`));
                }}
              />
              <Button
                label="Ask about it"
                icon="sparkles"
                kind="secondary"
                onPress={() => {
                  const q = `Tell me about ${item.title}${item.place ? ` (${item.place})` : ''}: timings, entry, and anything to know.`;
                  setItem(null);
                  router.push({ pathname: '/trip/[id]/chat', params: { id: trip.id, ai: '1', q } } as never);
                }}
              />
            </Row>
          </Col>
        ) : null}
      </Sheet>
    </View>
  );
}

/** Sights (and activities at a named place) get a photo. */
function photoOf(it: PlanItem): string | null {
  if (it.kind === 'sight') return (it.place || it.title).split(',')[0].trim();
  if (it.kind === 'activity' && it.place) return it.place.split(',')[0].trim();
  return null;
}
