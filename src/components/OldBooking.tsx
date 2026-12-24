// Something booked before the plan changed (a bus to Madikeri on a trip that now goes to Gokarna): cancel it, or keep
// it in the trip if it still works.
import { router } from 'expo-router';
import { useState } from 'react';

import { Button, Card, T, useToast } from '@/components/ui';
import { track } from '@/lib/analytics';
import { updateBooking } from '@/lib/api';
import { inr } from '@/lib/format';
import { useTrip } from '@/lib/trip';
import type { Booking } from '@/lib/types';

export function OldBooking({ b }: { b: Booking }) {
  const { trip, bookings, canPost, refresh } = useTrip();
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const old = b.details.old;
  if (!old || !trip) return null;

  const run = async (what: 'cancel' | 'keep') => {
    setBusy(what);
    try {
      if (what === 'cancel') {
        await updateBooking(b.id, { details: { ...b.details, old: { ...old, cancelled: true } } });
        toast({
          text: b.amount ? `Taken off the trip. ${inr(b.amount)} is still in Money; change it there if you got some back.` : 'Taken off the trip.',
          action: { label: 'Undo', onPress: () => updateBooking(b.id, { details: b.details }).then(refresh, () => {}) },
        });
      } else {
        const { old: _old, ...details } = b.details;
        const leg = b.title.split(' · ');
        // The new plan's own bus or stay steps aside for the one that's paid for.
        const twin = leg.length > 1 ? bookings.find((x) => x.status === 'to_book' && x.title.startsWith(`${leg[0]} ·`)) : undefined;
        await updateBooking(b.id, { status: 'booked', details });
        if (twin) await updateBooking(twin.id, { status: 'not_needed' });
        toast('Back in this trip.');
      }
      track('old_booking', { what, kind: b.kind });
      await refresh();
      router.replace(`/trip/${trip.id}/bookings`);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy('');
    }
  };

  return (
    <Card gap={8}>
      <T v="bodyStrong">The plan changed after this was booked</T>
      <T v="caption" c="textSecondary">
        {`It was booked ${old.label}. If you don't need it, cancel it where you booked it, then tick it off here.`}
      </T>
      {canPost ? (
        <>
          <Button label="I've cancelled it" grow={false} loading={busy === 'cancel'} onPress={() => run('cancel')} />
          <Button label="We're still using it" kind="secondary" grow={false} loading={busy === 'keep'} onPress={() => run('keep')} />
        </>
      ) : null}
    </Card>
  );
}
