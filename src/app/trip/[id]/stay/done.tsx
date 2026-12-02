import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Photo, shadow } from '@/components/photo';
import { Button, Card, Col, Notice, Row, Screen, Skeleton, T } from '@/components/ui';
import { addBooking, addExpense, bookHotel, postSystem, updateBooking } from '@/lib/api';
import { track } from '@/lib/analytics';
import { bookedResult, cleanBoard, loadCheckout, markBooked } from '@/lib/hotels';
import { inr, range } from '@/lib/format';
import { equalSplit } from '@/lib/settle';
import { useTrip } from '@/lib/trip';
import type { HotelBooking } from '@/lib/types';
import { useTheme } from '@/theme';

export default function StayDone() {
  const { pid, tid } = useLocalSearchParams<{ pid?: string; tid?: string }>();
  const { trip, bookings, members, me, realName, refresh } = useTrip();
  const { c, dark } = useTheme();
  const [result, setResult] = useState<HotelBooking | null>(() => (pid ? bookedResult<HotelBooking>(pid) : null));
  const [error, setError] = useState('');
  const ran = useRef(false);
  const co = pid ? loadCheckout(pid) : null;

  useEffect(() => {
    if (!trip || !pid || !tid || ran.current || result) return;
    ran.current = true;
    if (!co) {
      // Shown only when the details from before the payment page are gone (another browser, private mode).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setError("We couldn't find this booking's details on this device. If you paid, nothing was taken for a test booking. Please try again.");
      return;
    }
    (async () => {
      try {
        const out = await bookHotel({ prebookId: pid, transactionId: tid, rooms: co.rooms, reference: trip.id.slice(0, 8), holder: co.holder });
        markBooked(pid, out);
        setResult(out);
        track('hotel_booked', { mode: out.mode, price: out.price, rooms: co.rooms });
        // Record it on the trip: the stay booking, the cost split, and a note in the chat.
        const details = {
          hotel: { id: co.hotelId, name: co.hotelName, photo: co.photo, room: co.room, board: co.board, bookingId: out.bookingId, confirmation: out.confirmation, mode: out.mode, refundable: co.refundable },
          when: range(co.checkin, co.checkout),
          booked_by: me,
        };
        const existing = (co.bookingId && bookings.find((b) => b.id === co.bookingId)) || bookings.find((b) => b.kind === 'stay' && b.status === 'to_book');
        const amount = out.price || co.total;
        if (existing) {
          await updateBooking(existing.id, { status: 'booked', status_source: out.mode === 'sandbox' ? 'test booking in the app' : 'booked in the app', amount, paid_by: me, details: { ...existing.details, ...details } });
        } else {
          await addBooking({ trip_id: trip.id, kind: 'stay', title: `Stay · ${co.hotelName}`, status: 'booked', status_source: 'booked in the app', amount, paid_by: me, details });
        }
        await addExpense({ trip_id: trip.id, title: `${co.hotelName}${out.mode === 'sandbox' ? ' (test)' : ''}`, category: 'stay', amount, paid_by: me, split: equalSplit(amount, members.map((m) => m.user_id), me) });
        const who = realName(me);
        await postSystem(trip.id, me, `${who && who !== 'Guest' ? who : 'Someone'} booked ${co.hotelName} for ${range(co.checkin, co.checkout)}${out.mode === 'sandbox' ? ' (test booking)' : ''}. ${inr(amount)} added to expenses.`);
        refresh();
      } catch (e) {
        setError((e as Error).message);
        track('hotel_book_failed', { reason: (e as Error).message.slice(0, 80) });
      }
    })();
  }, [trip, pid, tid, co, result, bookings, members, me, realName, refresh]);

  if (!trip) return null;

  return (
    <Screen>
      <Card pad={false} style={{ overflow: 'hidden', ...shadow(dark ? 0.4 : 0.12) }}>
        <Photo uri={co?.photo || null} place={co?.photo ? null : trip.destination} theme={trip.theme} shade="bottom" style={{ height: 200 }}>
          <View style={{ position: 'absolute', left: 16, right: 16, bottom: 14, gap: 2 }}>
            <T v="label" c="rgba(255,255,255,0.85)">
              {co ? range(co.checkin, co.checkout) : ''}
            </T>
            <T v="title" c="#FFFFFF" lines={2}>
              {co?.hotelName ?? 'Your stay'}
            </T>
          </View>
        </Photo>
        <View style={{ padding: 16, gap: 10 }}>
          {result ? (
            <>
              <Row gap={8}>
                <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c.success, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="check" size={18} color="#FFFFFF" />
                </View>
                <T v="title">{result.mode === 'sandbox' ? 'Test booking confirmed' : 'Booked'}</T>
              </Row>
              <Col gap={3}>
                <T v="body">{[co?.room, cleanBoard(co?.board)].filter(Boolean).join(' · ')}</T>
                <T v="caption" c="textSecondary">{`Booking ID ${result.bookingId}${result.confirmation ? ` · Hotel ref ${result.confirmation}` : ''}`}</T>
                <T v="caption" c="textSecondary">{`${inr(result.price || co?.total || 0)} added to the trip's expenses${members.length > 1 ? `, split ${members.length} ways` : ''}`}</T>
              </Col>
              {result.mode === 'sandbox' ? <Notice icon="info">This was a test. No room is reserved and no money was taken.</Notice> : null}
            </>
          ) : error ? (
            <>
              <T v="title">That didn&apos;t go through</T>
              <T v="body">{error}</T>
            </>
          ) : (
            <Col gap={8}>
              <T v="bodyStrong">Confirming with the hotel…</T>
              <Skeleton w="70%" />
              <Skeleton w="45%" />
            </Col>
          )}
        </View>
      </Card>
      <Button label="Back to the trip" icon="arrow-left" grow={false} onPress={() => router.replace(`/trip/${trip.id}/bookings`)} />
      {error ? <Button label="Look at other stays" kind="secondary" grow={false} onPress={() => router.replace(`/trip/${trip.id}/stays`)} /> : null}
    </Screen>
  );
}
