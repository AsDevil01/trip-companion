import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Glass, PhotoPager, PressScale } from '@/components/photo';
import { Heart } from '@/components/StayPick';
import { PlaceHead, SkyButton } from '@/components/TripHead';
import { Button, Card, Chip, Col, Empty, Field, Row, Screen, Sheet, Skeleton, T, useToast } from '@/components/ui';
import { hotelsAvailable, searchHotels, updateBooking } from '@/lib/api';
import { track } from '@/lib/analytics';
import { asStay, cleanBoard, ratingText, roomsFor, stayToBook, toggleStay } from '@/lib/hotels';
import { inr, nightsBetween, placeName, range } from '@/lib/format';
import { partnerLinks } from '@/lib/partners';
import { perPerson } from '@/lib/picks';
import { placeAt } from '@/lib/places';
import { useTrip } from '@/lib/trip';
import type { HotelResult, HotelSearch } from '@/lib/types';
import { useTheme } from '@/theme';

type Sort = 'top' | 'price' | 'rating';

export default function Stays() {
  const { bid } = useLocalSearchParams<{ bid?: string }>();
  const { trip, bookings, canPost, putBooking, refresh } = useTrip();
  const { c, dark } = useTheme();
  const toast = useToast();
  // What the person changed; until then the trip's own place and rooms (the trip may still be loading on first render).
  const [wherePick, setWhere] = useState<string | null>(null);
  const [roomsPick, setRooms] = useState<number | null>(null);
  const where = wherePick ?? trip?.destination ?? '';
  const rooms = roomsPick ?? (trip ? roomsFor(trip) : 1);
  const [whereDraft, setWhereDraft] = useState('');
  const [state, setState] = useState<'loading' | 'ready' | 'off' | 'error'>('loading');
  const [error, setError] = useState('');
  const [res, setRes] = useState<HotelSearch | null>(null);
  // When these prices were fetched, so the list can say how fresh they are.
  const [gotAt, setGotAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  // Filters asked for in Trip AI ("hotels under 3k with breakfast") are the starting point; taps here override them.
  const asked = ((trip?.request ?? {}) as { stay_filters?: { sort?: Sort; free_cancel?: boolean; breakfast?: boolean; max_price?: number } }).stay_filters ?? {};
  const [picks, setPicks] = useState<{ sort?: Sort; freeCancel?: boolean; breakfast?: boolean; noCap?: boolean }>({});
  const [seenAsked, setSeenAsked] = useState(JSON.stringify(asked));
  if (JSON.stringify(asked) !== seenAsked) {
    // Trip AI changed the filters while this screen was open: show what was asked.
    setSeenAsked(JSON.stringify(asked));
    setPicks({});
  }
  const sort: Sort = picks.sort ?? (['top', 'price', 'rating'].includes(String(asked.sort)) ? (asked.sort as Sort) : 'top');
  const freeCancel = picks.freeCancel ?? !!asked.free_cancel;
  const breakfast = picks.breakfast ?? !!asked.breakfast;
  const maxPrice = picks.noCap ? null : (asked.max_price ?? null);
  const setSort = (v: Sort) => setPicks((p) => ({ ...p, sort: v }));
  const fromChat = Object.keys(asked).length > 0;
  const [editing, setEditing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // A few places are up already while the search has another look.
  const [more, setMore] = useState(false);

  const checkin = trip?.start_date ?? null;
  const checkout = trip?.end_date ?? null;
  const people = Math.max(1, trip?.travellers ?? 2);

  useEffect(() => {
    if (!checkin || !checkout || !where.trim()) return;
    let live = true;
    // The search is a network call; loading state is set before it starts.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState('loading');
    setMore(false);
    const show = (r: HotelSearch, looking: boolean) => {
      if (!live) return;
      setRes(r);
      setGotAt(Date.now());
      setNow(Date.now());
      setState('ready');
      setMore(looking);
    };
    hotelsAvailable()
      .then((on) => {
        if (!on) throw new Error('switched on');
        const spot = placeAt(where);
        return searchHotels({ query: where.trim(), checkin, checkout, adults: people, rooms, ...(spot ? { lat: spot[0], lon: spot[1] } : {}) }, (some) => show(some, true));
      })
      .then((r) => show(r, false))
      .catch((e: Error) => {
        if (!live) return;
        setError(e.message);
        setState(/switched on/i.test(e.message) ? 'off' : 'error');
      });
    return () => {
      live = false;
    };
  }, [where, rooms, checkin, checkout, people, attempt]);

  // What the plan set aside for the stay, per night for the whole group.
  const planNights = Math.max(1, nightsBetween(trip?.start_date, trip?.end_date));
  const budgetNight = (((trip && perPerson(trip, bookings)?.stay) ?? 0) * people) / planNights;
  const list = useMemo(() => {
    let h = (res?.hotels ?? []).slice();
    if (freeCancel) h = h.filter((x) => x.refundable);
    if (breakfast) h = h.filter((x) => /breakfast|board|inclusive/i.test(x.board));
    if (maxPrice) h = h.filter((x) => x.perNight <= maxPrice);
    if (sort === 'price') h.sort((a, b) => a.perNight - b.perNight);
    if (sort === 'rating') h.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    if (sort === 'top' && budgetNight) {
      // Top picks: well-rated places in town that fit the plan's stay budget first, then the rest by price.
      const fits = (x: HotelResult) => x.perNight <= budgetNight * 1.25 && (x.km ?? 0) <= 12;
      h.sort((a, b) => Number(fits(b)) - Number(fits(a)) || (fits(a) ? (b.rating ?? 0) - (a.rating ?? 0) : a.perNight - b.perNight));
    }
    return h;
  }, [res, sort, freeCancel, breakfast, maxPrice, budgetNight]);

  if (!trip) return null;
  const nights = nightsBetween(checkin, checkout);
  const town = placeName(where || trip.destination) || 'town';
  // The search splits the group two to a room when nobody has one for three, so the prices can be for more rooms.
  const priced = (state === 'ready' && res?.occupancies.length) || rooms;
  const far = state === 'ready' && !!res?.wide && res.hotels.some((h) => (h.km ?? 0) > 6);
  const none = state === 'ready' && !res?.hotels.length;
  const summary = [range(checkin, checkout), `${people} ${people === 1 ? 'guest' : 'guests'}`, `${priced} ${priced === 1 ? 'room' : 'rooms'}`].join(', ');
  const links = partnerLinks('stay', { to: trip.destination, date: checkin, checkout, people, rooms, query: where });

  // Hotels put aside for the group live on the trip's stay booking.
  const stay = stayToBook(bookings, bid);
  const kept = stay?.details.shortlist ?? [];
  const heart = async (h: HotelResult) => {
    if (!stay) return;
    const patch = toggleStay(stay, asStay({ ...h, area: h.area || h.address }, priced));
    const on = (patch.details?.shortlist?.length ?? 0) > kept.length;
    track('hotel_shortlisted', { on, from: 'list' });
    putBooking(stay.id, patch);
    try {
      await updateBooking(stay.id, patch);
      if (on) toast({ text: `Put aside for ${people > 1 ? 'the group' : 'later'}`, action: { label: 'See them', onPress: () => router.push(`/trip/${trip.id}/booking/${stay.id}` as never) } });
    } catch (e) {
      putBooking(stay.id, null);
      toast((e as Error).message);
    }
    refresh();
  };

  const open = (h: HotelResult) => {
    track('hotel_opened', { rank: list.indexOf(h) + 1, refundable: h.refundable, sort });
    router.push({ pathname: '/trip/[id]/stay/[hid]', params: { id: trip.id, hid: h.id, ...(bid ? { bid } : {}), rooms: String(priced) } } as never);
  };

  return (
    <Screen bleed>
      <PlaceHead
        place={trip.destination ?? where}
        theme={trip.theme}
        hint={trip.title}
        picture={132}
        title={`Stays in ${town}`}
        line={summary}
        onBack={() => (router.canGoBack() ? router.back() : router.replace(`/trip/${trip.id}/bookings`))}
        right={
          state === 'off' ? null : (
            <SkyButton
              icon="pencil"
              label="Change"
              word="Change"
              onPress={() => {
                setWhereDraft(where);
                setEditing(true);
              }}
            />
          )
        }
      />

      {!checkin || !checkout ? <Empty icon="calendar" title="Pick the trip dates first" sub="Hotels need check-in and check-out dates." /> : null}

      {(state === 'ready' && !none) || state === 'loading' ? (
        <Row gap={6} wrap>
          <Chip label="Top picks" selected={sort === 'top'} onPress={() => setSort('top')} />
          <Chip label="Lowest price" selected={sort === 'price'} onPress={() => setSort('price')} />
          <Chip label="Best rated" selected={sort === 'rating'} onPress={() => setSort('rating')} />
          <Chip label="Free cancellation" icon="undo" selected={freeCancel} onPress={() => setPicks((p) => ({ ...p, freeCancel: !freeCancel }))} />
          <Chip label="Breakfast" icon="coffee" selected={breakfast} onPress={() => setPicks((p) => ({ ...p, breakfast: !breakfast }))} />
          {asked.max_price ? <Chip label={`Under ${inr(asked.max_price)}/night`} icon="wallet" selected={!!maxPrice} onPress={() => setPicks((p) => ({ ...p, noCap: !p.noCap }))} /> : null}
        </Row>
      ) : null}
      {fromChat && (state === 'ready' || state === 'loading') ? (
        <Row gap={5}>
          <Icon name="sparkles" size={13} color={c.aiIcon} />
          <T v="caption" c="textSecondary">
            Filters set from what you asked Trip AI
          </T>
        </Row>
      ) : null}

      {state === 'loading' ? [0, 1, 2].map((i) => <OnItsWay key={i} />) : null}

      {none ? (
        <Card gap={10}>
          <Col gap={2}>
            <T v="bodyStrong">{`No rooms around ${town} for these dates`}</T>
            <T v="caption" c="textSecondary">
              Try another town or more rooms, or book on the sites below.
            </T>
          </Col>
          <Button
            label="Change the search"
            icon="pencil"
            small
            grow={false}
            onPress={() => {
              setWhereDraft(where);
              setEditing(true);
            }}
          />
        </Card>
      ) : null}

      {state === 'ready' && !none ? (
        <>
          <Row between>
            <T v="caption" c="textSecondary" style={{ flex: 1 }}>
              {more ? `${list.length || 'None'} so far. Looking for more places…` : list.length ? `${list.length} ${list.length === 1 ? 'place' : 'places'} with rooms for your dates` : 'No rooms match these filters.'}
            </T>
            <Pressable accessibilityRole="button" accessibilityLabel="Check prices again" hitSlop={8} onPress={() => setAttempt((a) => a + 1)}>
              <Row gap={4}>
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: now - gotAt > 15 * 60_000 ? c.toBook : c.success }} />
                <T v="label" c="textSecondary">
                  {`Guide prices, ${ago(now - gotAt)}`}
                </T>
                <Icon name="refresh" size={12} color={c.textSecondary} />
              </Row>
            </Pressable>
          </Row>
          {priced !== rooms || far ? (
            <T v="caption" c="textSecondary">
              {[
                priced !== rooms ? `${people > rooms * 2 ? 'Nobody has a room for three' : `Nobody has ${rooms} ${rooms === 1 ? 'room' : 'rooms'} for ${people} free`}, so these prices are for ${priced} rooms.` : '',
                far ? `${town} has few places free, so some up to 30 km away are here too.` : '',
              ]
                .filter(Boolean)
                .join(' ')}
            </T>
          ) : null}
          {!more && !list.length && (res?.hotels.length ?? 0) > 0 ? (
            <Button label={res?.hotels.length === 1 ? 'Show the one place there is' : `Show all ${res?.hotels.length} places`} icon="x" kind="secondary" grow={false} onPress={() => setPicks({ sort: 'top', freeCancel: false, breakfast: false, noCap: true })} />
          ) : null}
          {list.map((h) => (
            <HotelCard
              key={h.id}
              h={h}
              nights={nights}
              rooms={priced}
              town={town}
              theme={trip.theme}
              onPress={() => open(h)}
              dark={dark}
              kept={kept.some((x) => x.id === h.id)}
              onKeep={stay && canPost && stay.status === 'to_book' ? () => heart(h) : undefined}
            />
          ))}
          {more ? <OnItsWay /> : null}
        </>
      ) : null}

      {state === 'error' ? (
        <Card gap={8}>
          <T v="bodyStrong">Couldn&apos;t load hotels</T>
          <T v="caption" c="textSecondary">
            {error}
          </T>
          <Button label="Try again" icon="refresh" grow={false} onPress={() => setAttempt((a) => a + 1)} />
        </Card>
      ) : null}

      {state === 'off' || state === 'error' || none ? (
        <>
          <T v="caption" c="textSecondary">
            {none ? 'What to look for:' : state === 'off' ? 'The kinds of stay that suit your group and budget. Compare prices and book on the sites below.' : 'Meanwhile, what to look for:'}
          </T>
          {(trip.plan?.stays ?? []).map((s) => (
            <Card key={s.name} gap={3}>
              <Row between>
                <T v="bodyStrong" style={{ flex: 1 }}>
                  {s.name}
                </T>
                <T v="bodyStrong">{`about ${inr(s.price_per_night)}`}</T>
              </Row>
              <T v="caption" c="textSecondary">{`${s.kind}, ${s.area}, a night for each room`}</T>
              {s.note ? (
                <T v="caption" c="textSecondary">
                  {s.note}
                </T>
              ) : null}
            </Card>
          ))}
        </>
      ) : null}

      {state === 'off' || state === 'error' || (state === 'ready' && !more && list.length < 3) ? (
        <Col gap={8}>
          <T v="caption" c="textSecondary">
            {state === 'off' ? 'Compare prices and book' : 'More places on other sites'}
          </T>
          {links.map((l) => (
            <Card key={l.name} onPress={() => Linking.openURL(l.url)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1, gap: 1 }}>
                <T v="bodyStrong">{`Open ${l.name}`}</T>
                <T v="caption" c="textSecondary">
                  {l.note}
                </T>
              </View>
              <Icon name="external-link" size={17} color={c.link} />
            </Card>
          ))}
        </Col>
      ) : null}

      <Sheet visible={editing} onClose={() => setEditing(false)} title="Change the search">
        <Field label="Area or town" value={whereDraft} onChangeText={setWhereDraft} placeholder={trip.destination ?? 'Madikeri'} />
        <Card flat style={{ backgroundColor: c.sunken, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Col gap={0}>
            <T v="bodyStrong">{`${rooms} ${rooms === 1 ? 'room' : 'rooms'}`}</T>
            <T v="caption" c="textSecondary">{`${people} ${people === 1 ? 'guest' : 'guests'} in total`}</T>
          </Col>
          <Row gap={12}>
            <Round icon="minus" label="Fewer rooms" disabled={rooms <= 1} onPress={() => setRooms(rooms - 1)} />
            <Round icon="plus" label="More rooms" disabled={rooms >= people} onPress={() => setRooms(rooms + 1)} />
          </Row>
        </Card>
        <Button
          label="Search"
          icon="search"
          grow={false}
          onPress={() => {
            setWhere(whereDraft.trim() || trip.destination || '');
            setEditing(false);
            track('hotels_search_changed', { rooms });
          }}
        />
      </Sheet>
    </Screen>
  );
}

/** Stands where a hotel will be. */
function OnItsWay() {
  const { c } = useTheme();
  return (
    <Card pad={false} style={{ overflow: 'hidden' }}>
      <View style={{ height: 190, backgroundColor: c.sunken }} />
      <View style={{ padding: 14, gap: 8 }}>
        <Skeleton w="60%" h={14} />
        <Skeleton w="40%" />
        <Skeleton w="30%" h={16} />
      </View>
    </Card>
  );
}

function HotelCard({ h, nights, rooms, town, theme, onPress, dark, kept, onKeep }: { h: HotelResult; nights: number; rooms: number; town: string; theme?: string | null; onPress: () => void; dark: boolean; kept: boolean; onKeep?: () => void }) {
  const { c } = useTheme();
  const board = cleanBoard(h.board);
  return (
    <View>
      <PressScale label={h.name} onPress={onPress} style={[{ backgroundColor: c.card, borderRadius: 10, overflow: 'hidden' }, { boxShadow: c.cardShadow } as object]}>
        <PhotoPager photos={h.photos} height={196} theme={theme} onPress={onPress}>
          <View pointerEvents="none" style={{ position: 'absolute', top: 10, left: 10, flexDirection: 'row', gap: 6 }}>
            {h.refundable ? <Glass label="Free cancellation" icon="undo" strong /> : null}
            {h.stars ? <Glass label={`${'★'.repeat(Math.round(h.stars))}`} /> : null}
          </View>
        </PhotoPager>
        <View style={{ padding: 14, gap: 4 }}>
          <T v="bodyStrong" lines={2} style={{ fontSize: 15.5 }}>
            {h.name}
          </T>
          {h.rating ? (
            <Row gap={6}>
              <View style={{ backgroundColor: '#1B7550', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1 }}>
                <T v="label" c="#FFFFFF">
                  {(h.rating > 5 ? h.rating : h.rating * 2).toFixed(1)}
                </T>
              </View>
              <T v="caption" c="textSecondary" lines={1} style={{ flex: 1 }}>
                {ratingText(h.rating, h.reviews).replace(/^[\d.\/]+ /, '')}
              </T>
            </Row>
          ) : null}
          {h.address || h.area || (h.km ?? 0) >= 4 ? (
            <Row gap={4}>
              <Icon name="map-pin" size={13} color={c.textSecondary} />
              <T v="caption" c="textSecondary" lines={1} style={{ flex: 1 }}>
                {[(h.km ?? 0) >= 4 ? `${h.km} km from ${town}` : '', h.address || h.area].filter(Boolean).join(', ')}
              </T>
            </Row>
          ) : null}
          <Row between center={false} style={{ marginTop: 6 }}>
            <Col gap={2} style={{ flex: 1 }}>
              {board ? (
                <Row gap={4}>
                  <Icon name={/room only/i.test(board) ? 'bed' : 'coffee'} size={13} color={/room only/i.test(board) ? c.textSecondary : c.success} />
                  <T v="caption" c={/room only/i.test(board) ? 'textSecondary' : 'success'}>
                    {board}
                  </T>
                </Row>
              ) : null}
              {h.roomName ? (
                <T v="caption" c="textSecondary" lines={1}>
                  {h.roomName}
                </T>
              ) : null}
            </Col>
            <Col gap={0} style={{ alignItems: 'flex-end' }}>
              <Row gap={3} style={{ alignItems: 'baseline' }}>
                <T v="title">{inr(h.perNight)}</T>
                <T v="caption" c="textSecondary">
                  /night
                </T>
              </Row>
              <T v="caption" c="textSecondary">{`${inr(Math.round(h.total))} for ${nights} night${nights === 1 ? '' : 's'}${rooms > 1 ? `, ${rooms} rooms` : ''}`}</T>
            </Col>
          </Row>
        </View>
      </PressScale>
      {/* Beside the card, not inside it: a button can't hold another one. */}
      {onKeep ? (
        <View style={{ position: 'absolute', top: 8, right: 8 }}>
          <Heart on={kept} name={h.name} onPress={onKeep} />
        </View>
      ) : null}
    </View>
  );
}

function Round({ icon, label, onPress, disabled }: { icon: 'plus' | 'minus'; label: string; onPress: () => void; disabled?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: c.borderStrong, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1 }}
    >
      <Icon name={icon} size={16} color={c.text} />
    </Pressable>
  );
}

/** "just now", "4 min ago", "1 hr ago" for how old a price is. */
function ago(ms: number): string {
  const m = Math.floor(ms / 60_000);
  if (m < 1) return 'checked just now';
  if (m < 60) return `checked ${m} min ago`;
  return `checked ${Math.floor(m / 60)} hr ago`;
}
