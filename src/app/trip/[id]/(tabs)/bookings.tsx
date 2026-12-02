import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Avatar, Button, Card, Chip, Col, Empty, Field, Row, Screen, Sheet, Status, T, useToast } from '@/components/ui';
import { addBooking } from '@/lib/api';
import { track } from '@/lib/analytics';
import { bookingStatus, kindIcon } from '@/lib/bookingMeta';
import { inr } from '@/lib/format';
import { useTrip } from '@/lib/trip';
import type { BookingKind } from '@/lib/types';
import { useTheme } from '@/theme';

const KINDS: [BookingKind, string][] = [
  ['bus', 'Bus'],
  ['train', 'Train'],
  ['flight', 'Flight'],
  ['cab', 'Cab'],
  ['stay', 'Stay'],
  ['activity', 'Activity'],
  ['other', 'Other'],
];

export default function Bookings() {
  const { trip, bookings, me, nameOf, realName, canPost, refresh } = useTrip();
  const { c } = useTheme();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<BookingKind>('activity');
  if (!trip) return null;
  const done = bookings.filter((b) => b.status !== 'to_book').length;
  const pct = bookings.length ? done / bookings.length : 0;
  const base = `/trip/${trip.id}`;

  return (
    <Screen edges={[]}>
      <Row between center={false} style={{ alignItems: 'baseline' }}>
        <T v="title">{`${done} of ${bookings.length} done`}</T>
        {trip.plan ? (
          <T v="caption" c="textSecondary">
            {`${inr(trip.plan.per_person.total)} each`}
          </T>
        ) : null}
      </Row>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: c.sunken, overflow: 'hidden' }}>
        <View style={{ width: `${Math.round(pct * 100)}%`, height: 6, backgroundColor: c.booked }} />
      </View>

      {bookings.length === 0 ? (
        <Empty icon="ticket" title="Nothing to book yet" sub="Add things like the bus, stay or a jeep ride, and track who books what." />
      ) : (
        <Card gap={0} style={{ paddingVertical: 2 }}>
          {bookings.map((b, i) => (
            <View key={b.id}>
              <Row gap={12} style={{ paddingVertical: 11 }}>
                <Icon name={kindIcon[b.kind]} size={18} color={c.text} />
                <Col gap={2} style={{ flex: 1 }}>
                  <T v="bodyStrong" lines={2}>
                    {b.title}
                  </T>
                  <Status {...bookingStatus(b, nameOf)} />
                  {b.amount ? (
                    <T v="caption" c="textSecondary">
                      {`${inr(b.amount)}${b.paid_by ? ` · paid by ${b.paid_by === me ? 'you' : nameOf(b.paid_by)}` : ''}`}
                    </T>
                  ) : null}
                </Col>
                {b.assignee ? <Avatar name={realName(b.assignee)} size={26} /> : null}
                <Button label={b.status === 'booked' ? 'View' : 'Open'} kind="secondary" small grow={false} onPress={() => router.push(`${base}/booking/${b.id}`)} />
              </Row>
              {i < bookings.length - 1 ? <View style={{ height: 1, backgroundColor: c.border }} /> : null}
            </View>
          ))}
        </Card>
      )}

      {canPost ? <Button label="Add something to book" icon="plus" kind="secondary" grow={false} onPress={() => setAdding(true)} /> : null}
      <T v="caption" c="textSecondary">
        Tap a booking to compare options and book. Buses, trains and flights open the partner&apos;s own site.
      </T>

      <Sheet visible={adding} onClose={() => setAdding(false)} title="Add something to book">
        <Col gap={10}>
          <Field value={title} onChangeText={setTitle} placeholder="Jeep to Mandalpatti" autoFocus maxLength={120} />
          <Row gap={6} wrap>
            {KINDS.map(([k, l]) => (
              <Chip key={k} label={l} icon={kindIcon[k]} selected={kind === k} onPress={() => setKind(k)} />
            ))}
          </Row>
          <Button
            label="Add"
            grow={false}
            disabled={!title.trim()}
            onPress={async () => {
              try {
                await addBooking({ trip_id: trip.id, kind, title: title.trim(), sort: bookings.length + 1, status_source: null });
                track('booking_added', { kind });
                setTitle('');
                setAdding(false);
                refresh();
              } catch (e) {
                toast((e as Error).message);
              }
            }}
          />
        </Col>
      </Sheet>
    </Screen>
  );
}
