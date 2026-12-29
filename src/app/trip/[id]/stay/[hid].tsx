import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, View, ViewStyle } from 'react-native';

import { Icon } from '@/components/Icon';
import { Glass, GlassIcon, PhotoPager } from '@/components/photo';
import { Heart } from '@/components/StayPick';
import { Button, Card, Checkbox, Chip, Col, Field, Row, Screen, SectionTitle, Sheet, Skeleton, T, useToast } from '@/components/ui';
import { addBooking, addExpense, hotelDetails, postSystem, updateBooking } from '@/lib/api';
import { track } from '@/lib/analytics';
import { useCameBack } from '@/lib/away';
import { asStay, cleanBoard, ratingText, roomsFor, stayToBook, toggleStay } from '@/lib/hotels';
import { compactRange, day, inr, nightsBetween, range } from '@/lib/format';
import { hotelLinks, mapsSearch } from '@/lib/partners';
import { equalSplit } from '@/lib/settle';
import { useTrip } from '@/lib/trip';
import type { Booking, HotelDetails, RoomOffer } from '@/lib/types';
import { useTheme } from '@/theme';

/** The offers for one kind of room, cheapest first: with breakfast, without, refundable or not. */
type RoomKind = { name: string; photos: string[]; offers: RoomOffer[] };

export default function Hotel() {
  const { hid, bid, rooms: roomsParam } = useLocalSearchParams<{ hid: string; bid?: string; rooms?: string }>();
  const { trip, bookings, members, me, nameOf, realName, canPost, putBooking, refresh } = useTrip();
  const { c } = useTheme();
  const toast = useToast();
  const [data, setData] = useState<HotelDetails | null>(null);
  const [error, setError] = useState('');
  const [more, setMore] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [asking, setAsking] = useState(false);
  const away = useCameBack();
  const [form, setForm] = useState(false);
  const [amount, setAmount] = useState('');
  const [payer, setPayer] = useState<string | null>(null);
  const [split, setSplit] = useState(true);
  const [saving, setSaving] = useState(false);

  const checkin = trip?.start_date ?? '';
  const checkout = trip?.end_date ?? '';
  const people = Math.max(1, trip?.travellers ?? 2);
  const rooms = Number(roomsParam) || (trip ? roomsFor(trip) : 1);

  const tripId = trip?.id;
  useEffect(() => {
    if (!tripId || !hid) return;
    let live = true;
    hotelDetails({ hotelId: hid, checkin, checkout, adults: people, rooms })
      .then((d) => {
        if (live) {
          setData(d);
          setError('');
        }
      })
      .catch((e: Error) => live && setError(e.message))
      .finally(() => live && setAsking(false));
    return () => {
      live = false;
    };
  }, [tripId, hid, checkin, checkout, people, rooms, attempt]);

  const kinds = useMemo(() => {
    const out: RoomKind[] = [];
    for (const r of [...(data?.rooms ?? [])].sort((a, b) => a.perNight - b.perNight)) {
      const same = out.find((k) => k.name === r.name);
      if (same) {
        if (!same.offers.some((o) => cleanBoard(o.board) === cleanBoard(r.board) && o.refundable === r.refundable)) same.offers.push(r);
      } else out.push({ name: r.name, photos: r.photos, offers: [r] });
    }
    return out;
  }, [data]);

  if (!trip) return null;
  const h = data?.hotel;
  const nights = nightsBetween(checkin, checkout);
  // Paying inside the app is only there once real bookings are switched on.
  const inApp = data?.mode === 'live';
  const cheapest = kinds[0]?.offers[0];
  const stay = stayToBook(bookings, bid);
  const open = stay?.status === 'to_book';
  const mine = stay?.details.option && 'name' in stay.details.option ? stay.details.option : null;
  const kept = !!stay?.details.shortlist?.some((s) => s.id === hid);
  const links = h ? hotelLinks({ name: h.name, town: h.city || trip.destination, date: checkin, checkout, people, rooms }) : [];
  const asOption = () => asStay({ id: hid, name: h!.name, area: h!.city, perNight: cheapest?.perNight ?? 0, photo: h!.photos[0], rating: h!.rating }, rooms);

  const change = async (patch: Partial<Booking>) => {
    if (!stay) return false;
    putBooking(stay.id, patch);
    try {
      await updateBooking(stay.id, patch);
      return true;
    } catch (e) {
      putBooking(stay.id, null);
      toast((e as Error).message);
      return false;
    } finally {
      refresh();
    }
  };

  const goBook = (l: { name: string; url: string }) => {
    track('partner_opened', { partner: l.name, kind: 'stay', hotel: true });
    away.go(l.name, l.url);
  };

  const choose = (r: RoomOffer) => {
    track('hotel_room_chosen', { refundable: r.refundable, board: cleanBoard(r.board), price: r.total });
    router.push({
      pathname: '/trip/[id]/stay/checkout',
      params: { id: trip.id, hid, offerId: r.offerId, room: r.name, board: r.board, total: String(r.total), currency: r.currency, refundable: r.refundable ? '1' : '0', name: h?.name ?? '', photo: h?.photos?.[0] ?? '', rooms: String(rooms), ...(bid ? { bid } : {}) },
    } as never);
  };

  const site = away.back ?? 'the booking site';
  const saveBooked = async () => {
    const amt = Number(amount.replace(/[^\d.]/g, '')) || 0;
    const by = payer ?? me;
    setSaving(true);
    try {
      const patch: Partial<Booking> = {
        title: `Stay · ${h!.name}`.slice(0, 160),
        status: 'booked',
        status_source: away.back ? `booked on ${away.back}` : 'added by hand',
        amount: amt || null,
        paid_by: amt ? by : null,
        details: { ...(stay?.details ?? {}), hotel: { id: hid, name: h!.name, photo: h!.photos[0] ?? null }, when: range(checkin, checkout), booked_by: me },
      };
      if (stay) await updateBooking(stay.id, patch);
      else await addBooking({ trip_id: trip.id, kind: 'stay', title: patch.title!, ...patch });
      if (amt && split) await addExpense({ trip_id: trip.id, title: h!.name, category: 'stay', amount: amt, paid_by: by, split: equalSplit(amt, members.map((m) => m.user_id), by) });
      const who = realName(me);
      await postSystem(trip.id, me, `${who && who !== 'Guest' ? who : 'Someone'} booked ${h!.name} for ${compactRange(checkin, checkout)}${amt && split && members.length > 1 ? `. ${inr(amt)} split ${members.length} ways` : ''}.`);
      track('booking_marked_booked', { kind: 'stay', source: 'hotel page', with_amount: !!amt, split });
      away.done();
      setForm(false);
      await refresh();
      router.replace(`/trip/${trip.id}/bookings`);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen
        padded={false}
        contentStyle={{ paddingBottom: 28 }}
        footer={
          h && !inApp && canPost && links[0] ? (
            <Row gap={14}>
              <Col gap={0} style={{ flex: 1 }}>
                {cheapest ? (
                  <>
                    <T v="title" lines={1}>{`about ${inr(cheapest.perNight)}`}</T>
                    <T v="caption" c="textSecondary" lines={1}>
                      {rooms > 1 ? `a night, ${rooms} rooms` : 'a night'}
                    </T>
                  </>
                ) : (
                  <T v="caption" c="textSecondary">
                    See the price there
                  </T>
                )}
              </Col>
              <Button label={`Book on ${links[0].name}`} icon="external-link" grow={false} onPress={() => goBook(links[0])} />
            </Row>
          ) : null
        }>
        <PhotoPager photos={h?.photos ?? []} height={290} theme={trip.theme}>
          <View style={{ position: 'absolute', top: 12, left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between' }}>
            <GlassIcon icon="arrow-left" label="Back to stays" onPress={() => (router.canGoBack() ? router.back() : router.replace(`/trip/${trip.id}/stays`))} />
            <Row gap={8}>
              {h?.photos?.length ? <Glass label={`${h.photos.length} photos`} icon="camera" /> : null}
              {h && stay && open && canPost ? (
                <Heart
                  on={kept}
                  name={h.name}
                  onPress={() => {
                    track('hotel_shortlisted', { on: !kept, from: 'hotel' });
                    change(toggleStay(stay, asOption())).then((ok) => ok && !kept && toast({ text: `Put aside for ${people > 1 ? 'the group' : 'later'}`, action: { label: 'See them', onPress: () => router.push(`/trip/${trip.id}/booking/${stay.id}` as never) } }));
                  }}
                />
              ) : null}
            </Row>
          </View>
        </PhotoPager>

        <View style={{ paddingHorizontal: 20, gap: 12 }}>
          <Card gap={6} style={{ marginTop: -30, padding: 16 }}>
            {h ? (
              <>
                {h.stars ? (
                  <T v="label" c="toBook">
                    {'★'.repeat(Math.round(h.stars))}
                  </T>
                ) : null}
                <T v="title">{h.name}</T>
                {h.rating ? (
                  <Row gap={6}>
                    <View style={{ backgroundColor: '#1B7550', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1 }}>
                      <T v="label" c="#FFFFFF">
                        {(h.rating > 5 ? h.rating : h.rating * 2).toFixed(1)}
                      </T>
                    </View>
                    <T v="caption" c="textSecondary">
                      {ratingText(h.rating, h.reviews).replace(/^[\d.\/]+ /, '')}
                    </T>
                  </Row>
                ) : null}
                {h.address ? (
                  <Pressable accessibilityRole="link" onPress={() => Linking.openURL(mapsSearch(`${h.name}, ${h.address}`))} style={{ flexDirection: 'row', gap: 4, alignItems: 'flex-start' }}>
                    <Icon name="map-pin" size={14} color={c.link} />
                    <T v="caption" c="link" style={{ flex: 1 }}>
                      {h.address}
                    </T>
                  </Pressable>
                ) : null}
                <T v="caption" c="textSecondary">{`${range(checkin, checkout)}, ${people} ${people === 1 ? 'guest' : 'guests'}, ${rooms} ${rooms === 1 ? 'room' : 'rooms'}`}</T>
              </>
            ) : error ? (
              <Col gap={8}>
                <T v="bodyStrong">Couldn&apos;t open this hotel</T>
                <T v="caption" c="textSecondary">
                  {error}
                </T>
                <Button label="Try again" icon="refresh" grow={false} onPress={() => setAttempt((a) => a + 1)} />
              </Col>
            ) : (
              <Col gap={8}>
                <Skeleton w="30%" h={10} />
                <Skeleton w="75%" h={18} />
                <Skeleton w="50%" />
              </Col>
            )}
          </Card>

          {h && stay && open && canPost && cheapest ? (
            mine?.id === hid ? (
              <Row gap={6}>
                <Icon name="check" size={16} color={c.link} />
                <T v="label" c="link">
                  This is the trip&apos;s pick
                </T>
              </Row>
            ) : (
              <Button
                label="Make it our pick"
                icon="check"
                kind="secondary"
                grow={false}
                onPress={() => {
                  track('stay_picked', { from: 'hotel' });
                  const s = asOption();
                  return change({ title: `Stay · ${s.name}`.slice(0, 160), details: { ...stay.details, option: s } }).then((ok) => ok && toast('It’s the trip’s pick now. The cost each follows it.'));
                }}
              />
            )
          ) : null}

          <SectionTitle>Rooms for your dates</SectionTitle>
          {(!data && !error) || asking
            ? [0, 1].map((i) => (
                <Card key={i} gap={8}>
                  <Skeleton w="55%" h={14} />
                  <Skeleton w="35%" />
                  <Skeleton w="25%" h={16} />
                </Card>
              ))
            : null}
          {data && !data.rooms.length && !asking ? (
            <Card gap={10}>
              <T v="body">No rooms came back for these dates. They may be sold out, or the hotel didn&apos;t answer in time.</T>
              <Row gap={8}>
                <Button
                  label="Try again"
                  icon="refresh"
                  kind="secondary"
                  small
                  onPress={() => {
                    setAsking(true);
                    setAttempt((a) => a + 1);
                  }}
                />
                <Button label="Other places" small onPress={() => (router.canGoBack() ? router.back() : router.replace(`/trip/${trip.id}/stays`))} />
              </Row>
            </Card>
          ) : null}
          {data?.rooms.length && !inApp ? (
            <T v="caption" c="textSecondary" style={{ marginTop: -6 }}>
              {`Guide prices for ${nights} night${nights === 1 ? '' : 's'}, taxes in. The booking site has today's.`}
            </T>
          ) : null}
          {kinds.map((k) => (
            <Card key={k.name} pad={false} style={{ overflow: 'hidden' }}>
              {k.photos.length ? <PhotoPager photos={k.photos} height={150} theme={trip.theme} /> : null}
              <View style={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: inApp ? 14 : 6 }}>
                <T v="bodyStrong" style={{ fontSize: 17 }}>
                  {k.name}
                </T>
                {k.offers.map((r, i) => (
                  <Offer key={r.offerId} r={r} nights={nights} first={i === 0} onChoose={inApp ? () => choose(r) : undefined} />
                ))}
              </View>
            </Card>
          ))}

          {h?.facilities.length ? (
            <>
              <SectionTitle>What&apos;s there</SectionTitle>
              <Row gap={6} wrap>
                {h.facilities.slice(0, 12).map((f) => (
                  <Chip key={f} label={f} tag icon={/wifi|internet/i.test(f) ? 'wifi' : /breakfast|restaurant|coffee/i.test(f) ? 'coffee' : /parking/i.test(f) ? 'car' : undefined} />
                ))}
              </Row>
            </>
          ) : null}

          {h?.description ? (
            <>
              <SectionTitle>About this place</SectionTitle>
              <T v="body" lines={more ? undefined : 5}>
                {h.description}
              </T>
              <Pressable accessibilityRole="button" onPress={() => setMore((m) => !m)} style={{ alignSelf: 'flex-start' }}>
                <T v="label" c="link">
                  {more ? 'Show less' : 'Read more'}
                </T>
              </Pressable>
            </>
          ) : null}

          {h && (h.checkinTime || h.checkoutTime) ? (
            <Card gap={4}>
              {h.checkinTime ? <T v="caption" c="textSecondary">{`Check-in from ${h.checkinTime}`}</T> : null}
              {h.checkoutTime ? <T v="caption" c="textSecondary">{`Check-out by ${h.checkoutTime}`}</T> : null}
            </Card>
          ) : null}

          {!inApp && links[1] ? (
            <Card onPress={() => goBook(links[1])} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1, gap: 1 }}>
                <T v="bodyStrong">{`Compare on ${links[1].name}`}</T>
                <T v="caption" c="textSecondary">
                  {links[1].note}
                </T>
              </View>
              <Icon name="external-link" size={17} color={c.link} />
            </Card>
          ) : null}
          {!inApp && h && canPost ? <Button label="We've booked it" kind="ghost" grow={false} onPress={() => setForm(true)} /> : null}
        </View>
      </Screen>

      <Sheet visible={!!h && (!!away.back || form)} onClose={() => { away.done(); setForm(false); }} title={form ? 'What did you pay?' : `Did you book it on ${site}?`}>
        {form ? (
          <Col gap={12}>
            <Field label="Total paid (₹)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder={cheapest ? String(Math.round(cheapest.total)) : '6400'} />
            {members.length > 1 ? (
              <>
                <T v="caption" c="textSecondary">
                  Paid by
                </T>
                <Row gap={6} wrap>
                  {members.map((m) => (
                    <Chip key={m.user_id} label={m.user_id === me ? 'You' : nameOf(m.user_id)} selected={(payer ?? me) === m.user_id} onPress={() => setPayer(m.user_id)} />
                  ))}
                </Row>
              </>
            ) : null}
            <Row gap={10}>
              <Checkbox on={split} onChange={setSplit} label="Add to expenses" />
              <T v="caption" style={{ flex: 1 }}>
                {members.length === 1 ? 'Add it to Money' : `Add it to Money, split ${members.length} ways`}
              </T>
            </Row>
            <Button label="Save" loading={saving} grow={false} onPress={saveBooked} />
            <T v="caption" c="textSecondary">
              Leave the amount empty if you haven&apos;t paid yet.
            </T>
          </Col>
        ) : (
          <Col gap={10}>
            <T v="body">{h?.name ?? ''}</T>
            <Button label="Yes, it's booked" icon="check" grow={false} onPress={() => setForm(true)} />
            <Button
              label="Not yet"
              kind="secondary"
              grow={false}
              onPress={() => {
                track('booking_not_yet');
                away.done();
              }}
            />
          </Col>
        )}
      </Sheet>
    </View>
  );
}

/** One price for a room: what's in it, whether it can be cancelled, and about how much. */
function Offer({ r, nights, first, onChoose }: { r: RoomOffer; nights: number; first: boolean; onChoose?: () => void }) {
  const { c } = useTheme();
  const board = cleanBoard(r.board);
  const plain = /room only/i.test(board);
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 }, first ? null : ({ borderTopWidth: 1, borderColor: c.hairline } as ViewStyle)]}>
      <Col gap={2} style={{ flex: 1 }}>
        {board ? (
          <Row gap={5}>
            <Icon name={plain ? 'bed' : 'coffee'} size={14} color={plain ? c.textSecondary : c.success} />
            <T v="caption" c={plain ? 'textSecondary' : 'success'}>
              {board}
            </T>
          </Row>
        ) : null}
        <Row gap={5}>
          <Icon name={r.refundable ? 'undo' : 'lock'} size={14} color={r.refundable ? c.success : c.textSecondary} />
          <T v="caption" c={r.refundable ? 'success' : 'textSecondary'}>
            {r.refundable ? (r.cancelBy ? `Free to cancel till ${day(r.cancelBy.slice(0, 10))}` : 'Free to cancel') : 'Non-refundable'}
          </T>
        </Row>
      </Col>
      <Col gap={0} style={{ alignItems: 'flex-end' }}>
        <T v="bodyStrong" style={{ fontSize: 17 }}>{`${inr(r.perNight)}`}</T>
        <T v="caption" c="textSecondary">{nights > 1 ? `a night, ${inr(Math.round(r.total))} in all` : 'a night'}</T>
      </Col>
      {onChoose ? <Button label="Choose" small grow={false} onPress={onChoose} /> : null}
    </View>
  );
}
