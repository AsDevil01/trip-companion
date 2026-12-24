import { router } from 'expo-router';
import { Fragment, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Avatar, Button, Card, Chip, Col, Empty, Eyebrow, Field, Row, Screen, SectionTitle, Sheet, Status, T, useToast } from '@/components/ui';
import { addBooking } from '@/lib/api';
import { track } from '@/lib/analytics';
import { bookingStatus, bookingTitle, kindIcon } from '@/lib/bookingMeta';
import { inr } from '@/lib/format';
import { perPerson } from '@/lib/picks';
import { useTrip } from '@/lib/trip';
import type { Booking, BookingKind } from '@/lib/types';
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
  const { trip, bookings, oldBookings, me, nameOf, realName, canPost, refresh, put } = useTrip();
  const { c } = useTheme();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<BookingKind>('activity');
  if (!trip) return null;
  const done = bookings.filter((b) => b.status !== 'to_book').length;
  const pct = bookings.length ? done / bookings.length : 0;
  const each = perPerson(trip, bookings)?.total ?? 0;
  const old = Array.from(new Set(oldBookings.map((b) => b.details.old!.label)));

  const row = (b: Booking, i: number, all: Booking[]) => {
    const title = bookingTitle(b);
    const cut = title.indexOf(' · ');
    const group = cut > 0 ? title.slice(0, cut) : null;
    const name = cut > 0 ? title.slice(cut + 3) : title;
    const was = !!b.details.old;
    const booked = b.status !== 'to_book' && !was;
    const status = bookingStatus(b, nameOf);
    return (
      <View key={b.id}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${title}: ${status.label}`}
          onPress={() => router.push(`/trip/${trip.id}/booking/${b.id}`)}
          style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 }, pressed && { opacity: 0.7 }]}>
          <View style={{ width: 40, height: 40, borderRadius: 8, backgroundColor: booked ? c.successSoft : c.tint, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={booked ? 'check' : kindIcon[b.kind]} size={19} color={booked ? c.success : was ? c.textSecondary : c.text} />
          </View>
          <Col gap={2} style={{ flex: 1 }}>
            {group ? <Eyebrow>{group}</Eyebrow> : null}
            <T v="bodyStrong" lines={2}>
              {name}
            </T>
            <Status {...status} />
            {b.amount && (booked || was) ? (
              <T v="caption" c="textSecondary">
                {`${inr(b.amount)}${b.paid_by ? `, paid by ${b.paid_by === me ? 'you' : nameOf(b.paid_by)}` : ''}`}
              </T>
            ) : null}
          </Col>
          {b.assignee && !was ? <Avatar name={realName(b.assignee)} size={26} /> : null}
          <Icon name="chevron-right" size={18} color={c.textSecondary} />
        </Pressable>
        {i < all.length - 1 ? <View style={{ height: 1, backgroundColor: c.hairline, marginLeft: 52 }} /> : null}
      </View>
    );
  };

  return (
    <Screen edges={[]}>
      <Row between center={false} style={{ alignItems: 'flex-end' }}>
        <Col gap={2}>
          <Eyebrow>Bookings</Eyebrow>
          <T v="display" style={{ fontSize: 26, lineHeight: 31 }}>
            {bookings.length && done === bookings.length ? 'All booked' : `${done} of ${bookings.length} booked`}
          </T>
        </Col>
        {each ? (
          <T v="caption" c="textSecondary">
            {`About ${inr(each)} each`}
          </T>
        ) : null}
      </Row>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: c.segTrack, overflow: 'hidden' }}>
        <View style={{ width: `${Math.round(pct * 100)}%`, height: 6, borderRadius: 3, backgroundColor: c.booked }} />
      </View>

      {bookings.length === 0 ? (
        <Empty icon="ticket" title="Nothing to book yet" sub="Add things like the bus, stay or a jeep ride, and track who books what." />
      ) : (
        <Card gap={0} style={{ paddingVertical: 0 }}>
          {bookings.map(row)}
        </Card>
      )}

      {canPost ? <Button label="Add something to book" icon="plus" kind="secondary" grow={false} onPress={() => setAdding(true)} /> : null}
      <T v="caption" c="textSecondary">
        Tap a booking to compare options, then book on the partner&apos;s site.
      </T>

      {old.map((label) => (
        <Fragment key={label}>
          <SectionTitle>{`Booked ${label}`}</SectionTitle>
          <T v="caption" c="textSecondary" style={{ marginTop: -6 }}>
            The plan changed after these were booked. Cancel what you don&apos;t need.
          </T>
          <Card gap={0} style={{ paddingVertical: 0 }}>
            {oldBookings.filter((b) => b.details.old!.label === label).map(row)}
          </Card>
        </Fragment>
      ))}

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
                put('bookings', await addBooking({ trip_id: trip.id, kind, title: title.trim(), sort: bookings.length + 1, status_source: null }));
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
