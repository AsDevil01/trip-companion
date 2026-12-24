import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { Glass, GlassIcon, PhotoPager } from '@/components/photo';
import { Button, Card, Chip, Col, Notice, Row, Screen, SectionTitle, Skeleton, T } from '@/components/ui';
import { hotelDetails } from '@/lib/api';
import { track } from '@/lib/analytics';
import { cleanBoard, ratingText, roomsFor } from '@/lib/hotels';
import { day, inr, nightsBetween, range } from '@/lib/format';
import { mapsSearch } from '@/lib/partners';
import { useTrip } from '@/lib/trip';
import type { HotelDetails, RoomOffer } from '@/lib/types';
import { useTheme } from '@/theme';

export default function Hotel() {
  const { hid, bid, rooms: roomsParam } = useLocalSearchParams<{ hid: string; bid?: string; rooms?: string }>();
  const { trip } = useTrip();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<HotelDetails | null>(null);
  const [error, setError] = useState('');
  const [more, setMore] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [asking, setAsking] = useState(false);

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

  if (!trip) return null;
  const h = data?.hotel;
  const nights = nightsBetween(checkin, checkout);

  const choose = (r: RoomOffer) => {
    track('hotel_room_chosen', { refundable: r.refundable, board: cleanBoard(r.board), price: r.total });
    router.push({
      pathname: '/trip/[id]/stay/checkout',
      params: { id: trip.id, hid, offerId: r.offerId, room: r.name, board: r.board, total: String(r.total), currency: r.currency, refundable: r.refundable ? '1' : '0', name: h?.name ?? '', photo: h?.photos?.[0] ?? '', rooms: String(rooms), ...(bid ? { bid } : {}) },
    } as never);
  };

  return (
    <Screen padded={false} contentStyle={{ paddingBottom: 28 + insets.bottom }}>
      <PhotoPager photos={h?.photos ?? []} height={290} theme={trip.theme}>
        <View style={{ position: 'absolute', top: 12, left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between' }}>
          <GlassIcon icon="arrow-left" label="Back to stays" onPress={() => (router.canGoBack() ? router.back() : router.replace(`/trip/${trip.id}/stays`))} />
          {h?.photos?.length ? <Glass label={`${h.photos.length} photos`} icon="camera" /> : null}
        </View>
      </PhotoPager>

      <View style={{ paddingHorizontal: 20, gap: 12 }}>
        <Card gap={6} style={{ marginTop: -30, padding: 16}}>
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
                  <View style={{ backgroundColor: c.success, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1 }}>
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

        {data?.mode === 'sandbox' ? <Notice icon="info">Test booking: nothing is reserved and no money is taken.</Notice> : null}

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
        {data?.rooms.map((r) => {
          const board = cleanBoard(r.board);
          return (
            <Card key={r.offerId} pad={false} style={{ overflow: 'hidden' }}>
              {r.photos.length ? <PhotoPager photos={r.photos} height={150} theme={trip.theme} /> : null}
              <View style={{ padding: 14, gap: 4 }}>
                <T v="bodyStrong">{r.name}</T>
                <Row gap={10} wrap>
                  {board ? (
                    <Row gap={4}>
                      <Icon name={/room only/i.test(board) ? 'bed' : 'coffee'} size={13} color={/room only/i.test(board) ? c.textSecondary : c.success} />
                      <T v="caption" c={/room only/i.test(board) ? 'textSecondary' : 'success'}>
                        {board}
                      </T>
                    </Row>
                  ) : null}
                  <Row gap={4}>
                    <Icon name={r.refundable ? 'undo' : 'lock'} size={13} color={r.refundable ? c.success : c.textSecondary} />
                    <T v="caption" c={r.refundable ? 'success' : 'textSecondary'}>
                      {r.refundable ? (r.cancelBy ? `Free cancellation till ${day(r.cancelBy.slice(0, 10))}` : 'Free cancellation') : 'Non-refundable'}
                    </T>
                  </Row>
                </Row>
                <Row between style={{ marginTop: 6 }}>
                  <Col gap={0}>
                    <Row gap={3} style={{ alignItems: 'baseline' }}>
                      <T v="title">{inr(r.perNight)}</T>
                      <T v="caption" c="textSecondary">
                        /night
                      </T>
                    </Row>
                    <T v="caption" c="textSecondary">{`${inr(r.total)} total, ${nights} night${nights === 1 ? '' : 's'}, taxes in`}</T>
                  </Col>
                  <Button label="Choose" grow={false} onPress={() => choose(r)} />
                </Row>
              </View>
            </Card>
          );
        })}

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
      </View>
    </Screen>
  );
}
