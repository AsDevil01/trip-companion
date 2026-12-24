import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { PackingCard } from '@/components/PackingCard';
import { useTripGeo } from '@/components/TripExtras';
import { PlaceHead } from '@/components/TripHead';
import { Back, Button, Card, Chip, Col, Empty, Eyebrow, Row, Screen, Sheet, T, useToast } from '@/components/ui';
import { askTrip, sendMessage, updatePlan } from '@/lib/api';
import { track } from '@/lib/analytics';
import { bookingTitle, itemIcon, kindIcon, TRAVEL_KINDS } from '@/lib/bookingMeta';
import { tripWeather, weatherLabel, type DayWeather } from '@/lib/extras';
import { addDays, compactRange, day, inr, isoDay, placeName } from '@/lib/format';
import { inBy, partOfDay, phaseOf, rides, ticketLine } from '@/lib/journey';
import { vehicle } from '@/lib/mode';
import { mapsSearch } from '@/lib/partners';
import { legMinutes, stopPoints } from '@/lib/route';
import { clockText, greeting, inText, itemMinutes, nextIndex, shiftRest } from '@/lib/today';
import { useTrip } from '@/lib/trip';
import type { Ride } from '@/lib/journey';
import type { TicketFields, TravelOption, TripPlan } from '@/lib/types';
import { useTheme } from '@/theme';

const LATE = [15, 30, 60];
const VEHICLE: Record<string, string> = { bus: 'bus', train: 'train', flight: 'flight', cab: 'cab', drive: 'drive' };

export default function Today() {
  const { trip, bookings, expenses, me, members, canEdit, canPost, showPlan } = useTrip();
  const { c } = useTheme();
  const toast = useToast();
  const geo = useTripGeo(trip?.id, trip?.updated_at);
  const [tickets, setTickets] = useState(false);
  const [asked, setAsked] = useState(false);
  const [late, setLate] = useState(false);
  const [lateBy, setLateBy] = useState(30);
  const [busy, setBusy] = useState(false);
  const [undo, setUndo] = useState<{ plan: TripPlan; moved: number; mins: number } | null>(null);
  const [rainHidden, setRainHidden] = useState(false);
  const [weather, setWeather] = useState<DayWeather | null>(null);
  const [now, setNow] = useState(() => new Date());
  // Keep "next" and "leave by" current while the screen is open.
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  const today = isoDay(now);
  const lat = geo?.centre?.lat;
  const lon = geo?.centre?.lon;
  useEffect(() => {
    if (lat == null || lon == null) return;
    let live = true;
    tripWeather(lat, lon, today, today).then((w) => live && setWeather(w?.kind === 'forecast' ? (w.days.find((d) => d.date === today) ?? null) : null));
    return () => {
      live = false;
    };
  }, [lat, lon, today]);
  if (!trip) return null;

  const days = trip.plan?.days ?? [];
  const found = days.findIndex((d) => d.date === today);
  const idx = Math.max(0, found);
  const d = days[idx];
  const isToday = found >= 0;
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const items = d?.items ?? [];
  const ni = isToday ? nextIndex(items, nowMins) : items.length ? 0 : -1;
  const next = ni >= 0 ? items[ni] : undefined;
  const later = ni >= 0 ? items.slice(ni + 1) : [];
  const nextMins = itemMinutes(next?.time);
  const area = trip.destination ?? '';

  // The evening you leave, the night on the way, and the ride home: the ride is the day.
  const phase = phaseOf(trip, bookings, now);
  const ride = phase.k === 'leaving' || phase.k === 'going' || phase.k === 'home' ? phase.ride : null;
  const leaving = phase.k === 'leaving';
  const over = phase.k === 'over';
  const homeCity = placeName(trip.start_city) || 'home';
  const there = placeName(trip.destination) || 'there';
  // The ride home gets the same card when it's the next thing on the last day: that's when the ticket matters.
  const homeward = rides(trip, bookings).back;
  const heading = phase.k === 'there' && next?.kind === 'travel' && homeward?.date === today && homeward.at != null && nextMins != null && Math.abs(nextMins - homeward.at) <= 45 ? { ...homeward, from: homeward.from ?? (next.place || null) } : null;
  // What comes after the ride there: the rest of today, or day 1.
  const after = !ride || phase.k === 'home' ? later : isToday ? items.slice(Math.max(0, ni)).filter((it) => !(it.kind === 'travel' && ride.at != null && Math.abs((itemMinutes(it.time) ?? -999) - ride.at) <= 45)) : items;

  // Leave by: from the last stop before this one that's on the map, if both are.
  const pts = stopPoints(items, (geo?.points ?? []).filter((p) => p.day === idx + 1));
  const prev = ni > 0 ? pts.slice(0, ni).reverse().find(Boolean) : null;
  const here = ni >= 0 ? pts[ni] : null;
  const leg = prev && here ? legMinutes(prev, here) : null;
  const leaveAt = leg && nextMins != null ? Math.floor((nextMins - leg.mins) / 5) * 5 : null;
  const how = leg ? `about ${leg.mins} min ${leg.walk ? 'walk' : 'by road'}` : null;
  const leaveLine = !isToday
    ? null
    : leaveAt != null
      ? leaveAt <= nowMins
        ? `Leave now, ${how}`
        : `Leave by ${clockText(leaveAt)}, ${how}`
      : nextMins != null && nextMins > nowMins
        ? `Starts ${inText(nextMins - nowMins)}`
        : null;

  // The journey home: the ticket matters most on the trip.
  const travel = bookings.filter((b) => TRAVEL_KINDS.includes(b.kind));
  const back = travel.find((b) => /back|return|home/i.test(b.title)) ?? travel[travel.length - 1];
  const backOpt = back?.details.option as TravelOption | undefined;
  const backTicket = back?.details.ticket as TicketFields | undefined;

  // Spent today against what the plan set aside for food and getting around each day.
  const spentToday = expenses.filter((e) => isoDay(new Date(e.created_at)) === today).reduce((s, e) => s + Number(e.amount), 0);
  const pp = trip.plan?.per_person;
  const perDay = pp && days.length ? Math.round(((pp.food + pp.local) * (trip.travellers || 1)) / days.length / 50) * 50 : 0;

  const wet = !!weather && (weather.code >= 51 || weather.rain >= 2);
  const outdoorLeft = [next, ...later].filter((it) => it && (it.kind === 'sight' || it.kind === 'activity')).length;
  const w = isToday && !ride && weather ? weatherLabel(weather.code) : null;

  const hungry = async () => {
    setAsked(true);
    track('hungry_tapped');
    const where = next?.place || next?.title || area;
    await askTrip(trip.id, `We're near ${where}. Suggest 3 places to eat nearby that fit our plan${trip.request && 'food' in trip.request && trip.request.food === 'veg' ? ' (vegetarian)' : ''}, with distance, typical price per person and opening hours if you know them.`, true).catch(() => {});
    router.push(`/trip/${trip.id}/chat`);
  };

  const tellGroup = async () => {
    setBusy(true);
    try {
      await sendMessage(trip.id, me, `Running about ${lateBy === 60 ? 'an hour' : `${lateBy} min`} late${ride ? ` for the ${ride.time ?? ''} ${VEHICLE[ride.kind] ?? 'ride'}`.replace('  ', ' ') : next ? ` for ${next.title}` : ''}.`);
      track('running_late', { mins: lateBy, moved: false });
      toast('Told the group');
      setLate(false);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const moveRest = async () => {
    if (!trip.plan || ni < 0) return;
    setBusy(true);
    try {
      const before = trip.plan;
      const { plan, moved } = shiftRest(before, idx, ni, lateBy);
      if (!moved) {
        toast('Nothing left today has a time to move');
        return;
      }
      await updatePlan(trip.id, plan);
      showPlan(plan);
      const by = lateBy === 60 ? 'an hour' : `${lateBy} min`;
      await sendMessage(trip.id, me, `Running about ${by} late, so I moved the rest of today ${by} later.`).catch(() => {});
      track('running_late', { mins: lateBy, moved: true });
      setUndo({ plan: before, moved, mins: lateBy });
      setLate(false);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const undoMove = async () => {
    if (!undo) return;
    try {
      await updatePlan(trip.id, undo.plan);
      showPlan(undo.plan);
      setUndo(null);
      toast('Times put back');
    } catch (e) {
      toast((e as Error).message);
    }
  };

  if (!d)
    return (
      <Screen>
        <Back label={trip.title} href={`/trip/${trip.id}`} exact />
        <Empty icon="route" title="No days in the plan" sub="Ask Trip AI to build the day-by-day plan first." />
      </Screen>
    );

  return (
    <Screen>
      <PlaceHead
        // Leaving and coming home happen in your own city, so that's the picture, with the bus waiting.
        {...(ride && phase.k !== 'going' && trip.start_city ? { place: trip.start_city, theme: 'city' } : { place: trip.destination ?? trip.title, theme: trip.theme, hint: trip.title })}
        mode={ride ? vehicle(ride.kind) : null}
        people={trip.travellers}
        onBack={() => (router.canGoBack() ? router.back() : router.replace(`/trip/${trip.id}`))}
        backLabel={`Back to ${trip.title}`}
        title={leaving ? `You leave ${partOfDay(ride!.at)}` : phase.k === 'going' ? `On the way to ${there}` : phase.k === 'home' ? 'On the way home' : over ? 'That’s a wrap' : !isToday ? `Day ${idx + 1} will look like this` : next ? greeting(now).replace(/\.$/, '') : 'That’s today done'}
        line={over ? `${compactRange(trip.start_date, trip.end_date)}, ${members.length === 1 ? 'just you' : `${members.length} of you`}` : ride ? (leaving ? `${day(today)}, ${homeCity} to ${there}` : `${phase.k === 'going' ? there : homeCity} by ${inBy(ride, now) ?? 'morning'}`) : [`${isToday ? 'Day' : 'Preview of day'} ${idx + 1} of ${days.length}, ${day(d.date)}`, w && weather ? `up to ${weather.max}°, ${w.label.toLowerCase()}` : null].filter(Boolean).join('. ').replace('. up', '. Up')}
      />

      {undo ? (
        <Card gap={6} style={{ backgroundColor: c.successSoft, borderColor: c.successSoft }}>
          <Row gap={8}>
            <Icon name="check" size={16} color={c.success} />
            <T v="body" style={{ flex: 1 }}>{`Moved ${undo.moved} ${undo.moved === 1 ? 'stop' : 'stops'} ${undo.mins === 60 ? 'an hour' : `${undo.mins} min`} later and told the group.`}</T>
            <Pressable accessibilityRole="button" onPress={undoMove}>
              <T v="label" c="link">
                Undo
              </T>
            </Pressable>
          </Row>
        </Card>
      ) : null}

      {ride ? (
        <RideCard ride={ride} leaving={leaving} now={now} city={homeCity} onOpen={() => router.push(`/trip/${trip.id}/booking/${ride.booking?.id}`)} onLate={canPost && members.length > 1 ? () => setLate(true) : undefined} />
      ) : heading ? (
        <RideCard ride={heading} leaving now={now} city={there} onOpen={() => router.push(`/trip/${trip.id}/booking/${heading.booking?.id}`)} onLate={canPost ? () => setLate(true) : undefined} />
      ) : over ? null : next ? (
        <View style={{ backgroundColor: c.hero, borderRadius: 10, padding: 20, gap: 10, ...({ boxShadow: '0 14px 34px rgba(15, 27, 46, 0.22)' } as object) }}>
          <Eyebrow c="sun">{`${isToday ? 'Next stop' : 'Up first'}${next.time ? `, ${next.time}` : ''}`}</Eyebrow>
          <Row gap={10} center={false}>
            <Icon name={itemIcon[next.kind] ?? 'map-pin'} size={22} color={c.heroSub} />
            <T v="display" c="heroText" style={{ flex: 1, fontSize: 26, lineHeight: 31 }}>
              {next.title}
            </T>
          </Row>
          {(next.place && next.place !== next.title) || next.note ? (
            <T v="caption" c="heroSub">
              {[next.place && next.place !== next.title ? next.place : null, next.note].filter(Boolean).join(', ')}
            </T>
          ) : null}
          {leaveLine ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 12 }}>
              <Icon name="clock" size={17} color={c.sun} />
              <T v="bodyStrong" c="heroText" style={{ flex: 1 }}>
                {leaveLine}
              </T>
            </View>
          ) : null}
          <Row gap={10} style={{ marginTop: 2 }}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                track('navigate_tapped');
                Linking.openURL(mapsSearch(`${next.place || next.title}, ${area}`));
              }}
              style={({ pressed }) => [heroBtn(c.heroBtn), pressed && { opacity: 0.85 }]}>
              <Icon name="map-pin" size={16} color={c.heroBtnText} />
              <T v="bodyStrong" c="heroBtnText">
                Directions
              </T>
            </Pressable>
            {isToday && canPost ? (
              <Pressable accessibilityRole="button" onPress={() => setLate(true)} style={({ pressed }) => [heroGhost, pressed && { opacity: 0.85 }]}>
                <T v="bodyStrong" c="heroText">
                  Running late
                </T>
              </Pressable>
            ) : null}
          </Row>
        </View>
      ) : (
        <Card gap={6}>
          <T v="bodyStrong">Nothing else planned today</T>
          <T v="caption" c="textSecondary">
            Ask Trip AI for ideas nearby, or take the evening easy.
          </T>
          <Button label="Ask Trip AI" icon="sparkles" small kind="secondary" grow={false} onPress={() => router.push({ pathname: '/trip/[id]/chat', params: { id: trip.id, ai: '1' } })} />
        </Card>
      )}

      {wet && isToday && !ride && outdoorLeft && canPost && !rainHidden ? (
        <View style={{ backgroundColor: c.sunSoft, borderRadius: 10, padding: 16, gap: 10 }}>
          <Row gap={8} center={false}>
            <Icon name="rain" size={18} color={c.sunText} />
            <T v="body" style={{ flex: 1 }}>
              {`Rain is likely today${weather && weather.rain >= 1 ? ` (about ${Math.round(weather.rain)} mm)` : ''}. Should Trip AI swap the outdoor stops for indoor ones? You can undo it.`}
            </T>
          </Row>
          <Row gap={8} style={{ paddingLeft: 26 }}>
            <Button
              label="Ask Trip AI"
              small
              grow={false}
              onPress={() => router.push({ pathname: '/trip/[id]/chat', params: { id: trip.id, q: `It may rain today in ${area}. Swap today's outdoor stops for indoor ones nearby, keep the same times, and tell me what changed.` } })}
            />
            <Button label="Keep the plan" small kind="secondary" grow={false} onPress={() => setRainHidden(true)} />
          </Row>
        </View>
      ) : null}

      {leaving || (isToday && idx === 0 && phase.k === 'there') ? <PackingCard trip={trip} bookings={bookings} me={me} solo={members.length <= 1} always /> : null}

      {phase.k === 'home' || over ? (
        <Card gap={10}>
          <Col gap={2}>
            <T v="bodyStrong">While everyone remembers</T>
            <T v="caption" c="textSecondary">
              Add the last spends, then see who owes whom.
            </T>
          </Col>
          <Row gap={8} wrap>
            <Button label="Settle up" small grow={false} onPress={() => router.push(`/trip/${trip.id}/settle`)} />
            <Button label="Trip story" small kind="secondary" grow={false} onPress={() => router.push(`/trip/${trip.id}/story`)} />
          </Row>
        </Card>
      ) : null}

      {after.length && !over ? (
        <Card gap={0} style={{ paddingVertical: 4 }}>
          <T v="bodyStrong" style={{ paddingTop: 8, paddingBottom: 2 }}>
            {isToday ? 'Later today' : !ride ? 'Then' : d.date === addDays(today, 1) ? 'Tomorrow, day 1' : `Day 1, ${day(d.date)}`}
          </T>
          {after.slice(0, 5).map((it, i) => (
            <Row key={i} gap={12} style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.hairline }}>
              <T v="label" c="textSecondary" style={{ width: 64 }}>
                {it.time || ''}
              </T>
              <Icon name={itemIcon[it.kind] ?? 'map-pin'} size={16} color={c.textSecondary} />
              <T v="body" style={{ flex: 1 }} lines={1}>
                {it.title}
              </T>
            </Row>
          ))}
          {after.length > 5 ? (
            <Pressable accessibilityRole="button" onPress={() => router.push(`/trip/${trip.id}/timeline`)} style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.hairline }}>
              <T v="label" c="link">{`See all ${items.length} for the day`}</T>
            </Pressable>
          ) : null}
        </Card>
      ) : null}

      {back && phase.k !== 'home' && !heading && !over ? (
        <Card onPress={() => router.push(`/trip/${trip.id}/booking/${back.id}`)}>
          <Row gap={12}>
            <View style={{ width: 40, height: 40, borderRadius: 8, backgroundColor: back.status === 'booked' ? c.successSoft : c.sunSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={kindIcon[back.kind]} size={20} color={back.status === 'booked' ? c.success : c.sunText} />
            </View>
            <Col gap={1} style={{ flex: 1 }}>
              <T v="bodyStrong" lines={1}>
                {back.title.replace(' · ', ': ')}
              </T>
              <T v="caption" c="textSecondary">
                {[backOpt?.depart_date || trip.end_date ? day(backOpt?.depart_date || trip.end_date) : null, backTicket?.depart || backOpt?.depart, back.status === 'booked' ? (backTicket ? 'ticket saved' : 'booked') : 'not booked yet'].filter(Boolean).join(', ')}
              </T>
            </Col>
            <T v="label" c="link">
              Open
            </T>
          </Row>
        </Card>
      ) : null}

      <Card gap={10}>
        <Row between>
          <T v="caption" c="textSecondary">
            Spent today
          </T>
          {perDay && isToday ? <T v="label" c="mute">{`of about ${inr(perDay)} planned`}</T> : null}
        </Row>
        <Row between>
          <T v="display" style={{ fontSize: 26, lineHeight: 31 }}>
            {inr(spentToday)}
          </T>
          {canPost ? <Button label="Add a spend" icon="plus" small kind="secondary" grow={false} onPress={() => router.push(`/trip/${trip.id}/add-expense`)} /> : null}
        </Row>
        {perDay && isToday ? (
          <View style={{ height: 6, borderRadius: 3, backgroundColor: c.sunken }}>
            <View style={{ width: `${Math.min(100, (spentToday / perDay) * 100)}%`, height: 6, borderRadius: 3, backgroundColor: spentToday > perDay ? c.alert : c.action }} />
          </View>
        ) : null}
        {perDay && isToday ? (
          <T v="label" c="textSecondary">
            Food and getting around for the group, from the plan
          </T>
        ) : null}
      </Card>

      <Row gap={6} wrap>
        <Chip label="Show tickets" icon="ticket" onPress={() => setTickets(true)} />
        {isToday && !ride ? <Chip label={asked ? 'Asking…' : 'Hungry?'} icon="kitchen" onPress={asked ? undefined : hungry} /> : null}
        <Chip label={ride || over ? 'The whole plan' : 'Whole day'} icon="route" onPress={() => router.push(`/trip/${trip.id}/timeline`)} />
      </Row>

      <Sheet visible={late} onClose={() => setLate(false)} title="Running late?">
        <Col gap={12}>
          <T v="body">How late will you be?</T>
          <Row gap={6}>
            {LATE.map((m) => (
              <Chip key={m} label={m === 60 ? '1 hour' : `${m} min`} selected={lateBy === m} onPress={() => setLateBy(m)} />
            ))}
          </Row>
          {canEdit && !ride ? <Button label={`Move the rest of today ${lateBy === 60 ? '1 hour' : `${lateBy} min`} later`} loading={busy} grow={false} onPress={moveRest} /> : null}
          <Button label={ride ? 'Tell the group' : 'Just tell the group'} kind={canEdit && !ride ? 'secondary' : 'primary'} loading={busy && (!canEdit || !!ride)} grow={false} onPress={tellGroup} />
          <T v="caption" c="textSecondary">
            {ride ? 'Goes to the group chat. The bus or train won’t wait, so call them too.' : canEdit ? 'Buses and trains keep their times, and you can undo the move.' : 'A planner can move the rest of the day.'}
          </T>
        </Col>
      </Sheet>

      <Sheet visible={tickets} onClose={() => setTickets(false)} title="Tickets">
        {bookings.filter((b) => b.status === 'booked').length === 0 ? (
          <T v="caption" c="textSecondary">
            Nothing booked yet. Add tickets from the Book tab.
          </T>
        ) : (
          bookings
            .filter((b) => b.status === 'booked')
            .map((b) => {
              const tk = b.details.ticket as TicketFields | undefined;
              return (
                <Card
                  key={b.id}
                  gap={4}
                  onPress={() => {
                    setTickets(false);
                    router.push(`/trip/${trip.id}/booking/${b.id}`);
                  }}>
                  <Row gap={8}>
                    <Icon name={kindIcon[b.kind]} size={16} color={c.text} />
                    <T v="bodyStrong" style={{ flex: 1 }}>
                      {bookingTitle(b).replace(' · ', ': ')}
                    </T>
                  </Row>
                  {tk ? (
                    <T v="caption" c="textSecondary" mask>
                      {[tk.depart && `Departs ${tk.depart}`, tk.seats && `Seats ${tk.seats}`, tk.pnr && `PNR ${tk.pnr}`].filter(Boolean).join(', ')}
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

/** The ride that is the day: when it goes, your seat, how long is left, and the way to the stop. */
function RideCard({ ride, leaving, now, city, onOpen, onLate }: { ride: Ride; leaving: boolean; now: Date; city: string; onOpen: () => void; onLate?: () => void }) {
  const { c } = useTheme();
  const mins = now.getHours() * 60 + now.getMinutes();
  const today = isoDay(now);
  const booked = ride.booking?.status === 'booked';
  const toBook = leaving && ride.booking?.status === 'to_book';
  const left = leaving && ride.at != null ? ride.at - mins : null;
  const toGo = !leaving && ride.inAt != null ? ride.inAt - mins + (Date.parse(ride.inDate) - Date.parse(today)) / 60_000 : null;
  const clock = left != null ? (left <= 0 ? 'It should be leaving now' : `Leaves ${inText(left)}`) : toGo != null && toGo > 0 ? `About ${inText(toGo).slice(3)} to go` : null;
  const ticket = leaving || booked ? ticketLine(ride) : null;
  // A car leaves from your door; a bus, train or flight from somewhere you have to get to.
  const stop = ride.from ?? ({ bus: 'bus stand', train: 'railway station', flight: 'airport' } as Record<string, string>)[ride.kind] ?? null;
  const main = !leaving ? null : toBook ? 'book' : stop ? 'way' : null;
  const more = booked ? 'ticket' : leaving && onLate ? 'late' : null;
  return (
    <View style={{ backgroundColor: c.hero, borderRadius: 10, padding: 20, gap: 10, ...({ boxShadow: c.heroShadow } as object) }}>
      <Eyebrow c="sun">{leaving ? (ride.time ? `Leaves at ${ride.time}` : 'Leaves today') : `Gets in at ${inBy(ride, now) ?? 'its own time'}`}</Eyebrow>
      <Row gap={10} center={false}>
        <Icon name={kindIcon[ride.kind]} size={22} color={c.heroSub} />
        <T v="display" c="heroText" style={{ flex: 1, fontSize: 26, lineHeight: 31 }}>
          {ride.title}
        </T>
      </Row>
      {ticket ? (
        <T v="caption" c="heroSub" mask={!!ride.ticket}>
          {ticket}
        </T>
      ) : null}
      {clock ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 12 }}>
          <Icon name="clock" size={17} color={c.sun} />
          <T v="bodyStrong" c="heroText" style={{ flex: 1 }}>
            {clock}
          </T>
        </View>
      ) : null}
      {main || more ? (
        <Row gap={10} style={{ marginTop: 2 }}>
          {main === 'book' ? <HeroButton label="Compare and book" onPress={onOpen} /> : null}
          {main === 'way' ? (
            <HeroButton
              label="Directions"
              icon="map-pin"
              onPress={() => {
                track('navigate_tapped');
                Linking.openURL(mapsSearch(`${stop}, ${city}`));
              }}
            />
          ) : null}
          {more === 'ticket' ? <HeroButton label={ride.ticket ? 'Show ticket' : 'Open booking'} ghost={!!main} onPress={onOpen} /> : null}
          {more === 'late' ? <HeroButton label="Running late" ghost onPress={onLate!} /> : null}
        </Row>
      ) : null}
    </View>
  );
}

function HeroButton({ label, icon, ghost, onPress }: { label: string; icon?: 'map-pin'; ghost?: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [ghost ? heroGhost : heroBtn(c.heroBtn), pressed && { opacity: 0.85 }]}>
      {icon ? <Icon name={icon} size={16} color={c.heroBtnText} /> : null}
      <T v="bodyStrong" c={ghost ? 'heroText' : 'heroBtnText'}>
        {label}
      </T>
    </Pressable>
  );
}

const heroBtn = (bg: string) => ({ flex: 1, height: 46, borderRadius: 10, backgroundColor: bg, flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 6, ...({ cursor: 'pointer' } as object) });
const heroGhost = { flex: 1, height: 46, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)', alignItems: 'center' as const, justifyContent: 'center' as const, ...({ cursor: 'pointer' } as object) };
