import { router } from 'expo-router';
import { Fragment, useState } from 'react';
import { Pressable } from 'react-native';

import { Icon } from '@/components/Icon';
import { Button, Chip, Col, Field, Row, Screen, Sheet, T, useToast } from '@/components/ui';
import { Punched, RideTicket, StayTag, Stub } from '@/components/Wallet';
import { addBooking } from '@/lib/api';
import { track } from '@/lib/analytics';
import { bookingStatus, bookingTitle, kindIcon } from '@/lib/bookingMeta';
import { inr, range } from '@/lib/format';
import { rides } from '@/lib/journey';
import { currentPick, perPerson } from '@/lib/picks';
import { useTrip } from '@/lib/trip';
import type { Booking, BookingKind } from '@/lib/types';
import { priceText, waysOf } from '@/lib/ways';
import { useTheme } from '@/theme';
import { pages } from '@/theme/pages';

/** What pressing a blank ticket does. */
const FIND: Record<string, string> = { bus: 'Find buses', train: 'Find trains', flight: 'Find flights', cab: 'Find a cab' };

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
  const { trip, bookings, oldBookings, me, nameOf, canPost, refresh, put } = useTrip();
  const theme = useTheme();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<BookingKind>('activity');
  if (!trip) return null;
  const { dark } = theme;
  const on = pages[dark ? 'dark' : 'light'].bookings;
  const done = bookings.filter((b) => b.status !== 'to_book').length;
  const each = perPerson(trip, bookings)?.total ?? 0;
  const old = Array.from(new Set(oldBookings.map((b) => b.details.old!.label)));
  const { there, back } = rides(trip, bookings);
  const open = (b: Booking) => router.push(`/trip/${trip.id}/booking/${b.id}`);

  const ticket = (b: Booking) => {
    const title = bookingTitle(b, trip.plan);
    const cut = title.indexOf(' · ');
    const name = cut > 0 ? title.slice(cut + 3) : title;
    const status = bookingStatus(b, nameOf);
    const paid = b.amount && b.paid_by ? `Paid by ${b.paid_by === me ? 'you' : nameOf(b.paid_by)}` : '';
    // "Booked by Riya, from a ticket photo" and "To book, nobody yet": on a ticket the first word is already said.
    const who = b.status === 'booked' ? [status.label.split(',')[0], paid].filter(Boolean).join('. ') : status.label.replace('To book, nobody yet', 'Nobody’s on it yet').replace(/^To book, (.)/, (_, x: string) => x.toUpperCase());
    const ride = there?.booking?.id === b.id ? there : back?.booking?.id === b.id ? back : null;
    if (ride) {
      const legs = ride === back ? trip.plan?.getting_back : trip.plan?.getting_there;
      const pick = currentPick(legs, b);
      const way = waysOf(legs).find((w) => w.options.some((o) => o === pick)) ?? null;
      return <RideTicket key={b.id} trip={trip} b={b} ride={ride} back={ride === back} price={way ? priceText(way) : ''} who={who} on={on} call={FIND[ride.kind] ?? 'See options'} onPress={() => open(b)} />;
    }
    if (b.kind === 'stay') {
      const [a, z] = [trip.start_date, trip.end_date];
      const rooms = b.details.option && 'rooms' in b.details.option ? b.details.option.rooms : (trip.plan?.stays?.find((s) => s.best)?.rooms ?? null);
      const line = [a && z ? range(a, z) : null, rooms ? `${rooms} ${rooms === 1 ? 'room' : 'rooms'}` : null].filter(Boolean).join(', ');
      return <StayTag key={b.id} trip={trip} b={b} name={b.status === 'booked' ? name : `A ${name.charAt(0).toLowerCase()}${name.slice(1)}`.replace(/^A (hotel|homestay|hostel|resort|villa|cottage|guest ?house|houseboat|camp|tent|lodge|zostel)/i, 'A $1')} line={line} who={who} on={on} list={b.details.shortlist ?? []} onPress={() => open(b)} />;
    }
    return <Stub key={b.id} b={b} name={title.replace(' · ', ': ')} line={b.status === 'booked' && b.amount ? inr(b.amount) : undefined} who={who} on={on} call={FIND[b.kind] ?? 'Book it'} onPress={() => open(b)} />;
  };

  return (
    <Screen edges={[]} slim bg={on.bg} contentStyle={{ gap: 14 }}>
      <Col gap={10} style={{ paddingBottom: 4 }}>
        <Row between style={{ alignItems: 'baseline' }}>
          <T v="hero" c={on.ink} style={{ fontSize: 38, lineHeight: 40 }}>
            {!bookings.length ? 'Nothing to book' : done === bookings.length ? 'All booked' : done ? `${done} of ${bookings.length} booked` : `${bookings.length} to book`}
          </T>
          {each ? (
            <T c={on.ink} style={{ fontSize: 15, lineHeight: 20 }}>
              {`About ${inr(each)} each`}
            </T>
          ) : null}
        </Row>
        <Punched done={done} all={bookings.length} on={on} />
      </Col>

      {bookings.length ? bookings.map(ticket) : <T c={on.ink}>Add the bus, the stay or a jeep ride, and see who books what.</T>}

      {canPost ? (
        <Pressable accessibilityRole="button" onPress={() => setAdding(true)} style={({ pressed }) => [{ height: 50, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, { cursor: 'pointer' } as object, pressed && { opacity: 0.7 }]}>
          <Icon name="plus" size={19} color={on.ink} />
          <T v="bodyStrong" c={on.ink}>
            Add something to book
          </T>
        </Pressable>
      ) : null}
      <T v="caption" c={on.ink} center>
        You book and pay on the bus or hotel’s own site, never here.
      </T>

      {old.map((label) => (
        <Fragment key={label}>
          <Col gap={2} style={{ paddingTop: 12 }}>
            <T v="title" c={on.ink}>{`Booked ${label}`}</T>
            <T v="caption" c={on.ink}>
              The plan changed after these were booked. Cancel what you don&apos;t need.
            </T>
          </Col>
          {oldBookings
            .filter((b) => b.details.old!.label === label)
            .map((b) => (
              <Stub key={b.id} b={b} name={bookingTitle(b, trip.plan).replace(' · ', ': ')} line={b.amount ? inr(b.amount) : undefined} who={bookingStatus(b, nameOf).label} on={on} call="" onPress={() => open(b)} />
            ))}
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
