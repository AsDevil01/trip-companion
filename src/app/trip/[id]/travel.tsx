import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Back, Button, Card, Chip, Col, Empty, Row, Screen, Sheet, T } from '@/components/ui';
import { askTrip } from '@/lib/api';
import { track } from '@/lib/analytics';
import { itemIcon, kindIcon } from '@/lib/bookingMeta';
import { day, isoDay } from '@/lib/format';
import { mapsSearch } from '@/lib/partners';
import { useTrip } from '@/lib/trip';
import type { PlanItem, TicketFields } from '@/lib/types';
import { useTheme } from '@/theme';

// "9:30 AM", "21:45", "Morning" → minutes since midnight (or null when it isn't a clock time)
function minutes(t: string): number | null {
  const m = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i.exec(t);
  if (!m) return null;
  let h = Number(m[1]) % 24;
  const min = Number(m[2] ?? 0);
  const ap = m[3]?.toLowerCase();
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  return h * 60 + min;
}

export default function TravelMode() {
  const { trip, bookings, me } = useTrip();
  const { c } = useTheme();
  const [tickets, setTickets] = useState(false);
  const [asked, setAsked] = useState(false);
  if (!trip) return null;
  const days = trip.plan?.days ?? [];
  const today = isoDay(new Date());
  const idx = Math.max(0, days.findIndex((d) => d.date === today));
  const d = days[idx];
  const isToday = d?.date === today;
  const now = new Date().getHours() * 60 + new Date().getMinutes();
  const items = d?.items ?? [];
  const upcoming = isToday ? items.filter((it) => (minutes(it.time) ?? 0) >= now - 30) : items;
  const current: PlanItem | undefined = upcoming[0];
  const after = upcoming.slice(1, 4);
  const booked = bookings.filter((b) => b.status === 'booked');

  const hungry = async () => {
    setAsked(true);
    track('hungry_tapped');
    const where = current?.place || current?.title || trip.destination || '';
    await askTrip(trip.id, `We're near ${where}. Suggest 3 places to eat nearby that fit our plan${trip.request && 'food' in trip.request && trip.request.food === 'veg' ? ' (vegetarian)' : ''}, with distance, typical price per person and opening hours if you know them.`, true).catch(() => {});
    router.push(`/trip/${trip.id}/chat`);
  };

  if (!d)
    return (
      <Screen>
        <Back label={trip.title} href={`/trip/${trip.id}`} />
        <Empty icon="route" title="No days in the plan" sub="Ask Trip AI to build the day-by-day plan first." />
      </Screen>
    );

  return (
    <Screen>
      <Row between>
        <Back label={trip.title} href={`/trip/${trip.id}`} />
        <T v="label" c="success">
          {isToday ? 'Today' : `Preview · ${day(d.date)}`}
        </T>
      </Row>
      <T v="display">{`Travel Mode`}</T>
      <T v="caption" c="textSecondary">
        {d.label || day(d.date)}
      </T>

      {current ? (
        <Card accent gap={6}>
          <T v="caption" c="textSecondary">
            {isToday ? 'Now' : 'First up'}
          </T>
          <Row gap={8}>
            <Icon name={itemIcon[current.kind] ?? 'map-pin'} size={18} color={c.text} />
            <T v="bodyStrong" style={{ flex: 1 }}>
              {current.title}
            </T>
          </Row>
          <T v="amount">{current.time}</T>
          {current.place || current.note ? (
            <T v="caption" c="textSecondary">
              {[current.place, current.note].filter(Boolean).join(' · ')}
            </T>
          ) : null}
          <Button label="Navigate" icon="map-pin" onPress={() => { track('navigate_tapped'); Linking.openURL(mapsSearch(`${current.place || current.title}, ${trip.destination ?? ''}`)); }} />
        </Card>
      ) : (
        <Card gap={4}>
          <T v="bodyStrong">Nothing else planned today</T>
          <T v="caption" c="textSecondary">
            Ask Trip AI for ideas nearby.
          </T>
        </Card>
      )}

      {after.length ? (
        <Card gap={0} style={{ paddingVertical: 2 }}>
          {after.map((it, i) => (
            <Row key={i} gap={10} style={{ paddingVertical: 10, borderBottomWidth: i < after.length - 1 ? 1 : 0, borderBottomColor: c.border }}>
              <Icon name={itemIcon[it.kind] ?? 'map-pin'} size={16} color={c.textSecondary} />
              <Col gap={1} style={{ flex: 1 }}>
                <T v="caption" c="textSecondary">{`Next · ${it.time}`}</T>
                <T v="bodyStrong">{it.title}</T>
              </Col>
            </Row>
          ))}
        </Card>
      ) : null}

      {trip.plan?.watch?.[0] ? (
        <Card style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.toBook, marginTop: 6 }} />
          <Col gap={1} style={{ flex: 1 }}>
            <T v="caption" c="textSecondary">
              Watch
            </T>
            <T v="caption">{trip.plan.watch[0]}</T>
          </Col>
        </Card>
      ) : null}

      <Row gap={6} wrap>
        <Chip label="Show tickets" icon="ticket" onPress={() => setTickets(true)} />
        <Chip label={asked ? 'Asking…' : 'Hungry?'} icon="kitchen" onPress={asked ? undefined : hungry} />
        <Chip label="Add expense" icon="wallet" onPress={() => router.push(`/trip/${trip.id}/add-expense`)} />
      </Row>

      <Sheet visible={tickets} onClose={() => setTickets(false)} title="Tickets">
        {booked.length === 0 ? (
          <T v="caption" c="textSecondary">
            Nothing booked yet. Add tickets from the Bookings tab.
          </T>
        ) : (
          booked.map((b) => {
            const tk = b.details.ticket as TicketFields | undefined;
            return (
              <Card key={b.id} gap={4} onPress={() => { setTickets(false); router.push(`/trip/${trip.id}/booking/${b.id}`); }}>
                <Row gap={8}>
                  <Icon name={kindIcon[b.kind]} size={16} color={c.text} />
                  <T v="bodyStrong" style={{ flex: 1 }}>
                    {b.title}
                  </T>
                </Row>
                {tk ? (
                  <T v="caption" c="textSecondary" mask>
                    {[tk.depart && `Departs ${tk.depart}`, tk.seats && `Seats ${tk.seats}`, tk.pnr && `PNR ${tk.pnr}`].filter(Boolean).join(' · ')}
                  </T>
                ) : null}
                {b.paid_by === me ? (
                  <T v="label" c="textSecondary">
                    You booked this
                  </T>
                ) : null}
              </Card>
            );
          })
        )}
      </Sheet>
    </Screen>
  );
}
