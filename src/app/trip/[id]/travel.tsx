import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { PackingCard } from '@/components/PackingCard';
import { useTripGeo } from '@/components/TripExtras';
import { Back, Button, Card, Chip, Col, Empty, Eyebrow, Row, Screen, Sheet, T, useToast } from '@/components/ui';
import { askTrip, sendMessage, updatePlan } from '@/lib/api';
import { track } from '@/lib/analytics';
import { itemIcon, kindIcon, TRAVEL_KINDS } from '@/lib/bookingMeta';
import { tripWeather, weatherLabel, type DayWeather } from '@/lib/extras';
import { day, inr, isoDay } from '@/lib/format';
import { mapsSearch } from '@/lib/partners';
import { legMinutes, stopPoints } from '@/lib/route';
import { clockText, greeting, inText, itemMinutes, nextIndex, shiftRest } from '@/lib/today';
import { useTrip } from '@/lib/trip';
import type { TicketFields, TravelOption, TripPlan } from '@/lib/types';
import { useTheme } from '@/theme';

const LATE = [15, 30, 60];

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
        ? `Leave now · ${how}`
        : `Leave by ${clockText(leaveAt)} · ${how}`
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
  const w = weather ? weatherLabel(weather.code) : null;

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
      await sendMessage(trip.id, me, `Running about ${lateBy === 60 ? 'an hour' : `${lateBy} min`} late${next ? ` for ${next.title}` : ''}.`);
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
      <Row between>
        <Back label={trip.title} href={`/trip/${trip.id}`} exact />
        {w && weather ? (
          <Row gap={6}>
            <Icon name={w.icon === 'storm' ? 'rain' : w.icon === 'fog' || w.icon === 'snow' ? 'cloud' : w.icon} size={16} color={c.sun} />
            <T v="caption" c="textSecondary">{`${weather.max}° ${w.label}`}</T>
          </Row>
        ) : null}
      </Row>
      <Eyebrow c="sunText">{`${isToday ? '' : 'Preview · '}Day ${idx + 1} of ${days.length} · ${day(d.date)}`}</Eyebrow>
      <T v="hero" style={{ fontSize: 31, lineHeight: 35 }}>
        {!isToday
          ? `Here’s how day ${idx + 1} will look.`
          : next
            ? next.title.length <= 32 && next.kind !== 'travel' && next.kind !== 'food'
              ? `${greeting(now)} ${next.title} is next.`
              : `${greeting(now)} Here’s your day.`
            : `${greeting(now)} That’s the plan done for today.`}
      </T>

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

      {next ? (
        <View style={{ backgroundColor: c.hero, borderRadius: 24, padding: 20, gap: 10, ...({ boxShadow: '0 14px 34px rgba(15, 27, 46, 0.22)' } as object) }}>
          <Eyebrow c="sun">{`${isToday ? 'Next stop' : 'Up first'}${next.time ? ` · ${next.time}` : ''}`}</Eyebrow>
          <Row gap={10} center={false}>
            <Icon name={itemIcon[next.kind] ?? 'map-pin'} size={22} color={c.heroSub} />
            <T v="display" c="heroText" style={{ flex: 1, fontSize: 26, lineHeight: 31 }}>
              {next.title}
            </T>
          </Row>
          {(next.place && next.place !== next.title) || next.note ? (
            <T v="caption" c="heroSub">
              {[next.place && next.place !== next.title ? next.place : null, next.note].filter(Boolean).join(' · ')}
            </T>
          ) : null}
          {leaveLine ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 }}>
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

      {wet && outdoorLeft && canPost && !rainHidden ? (
        <View style={{ backgroundColor: c.sunSoft, borderRadius: 20, padding: 16, gap: 10 }}>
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

      {isToday && idx === 0 ? <PackingCard trip={trip} me={me} solo={members.length <= 1} always /> : null}

      {later.length ? (
        <Card gap={0} style={{ paddingVertical: 4 }}>
          <T v="bodyStrong" style={{ paddingTop: 8, paddingBottom: 2 }}>
            {isToday ? 'Later today' : 'Then'}
          </T>
          {later.slice(0, 5).map((it, i) => (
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
          {later.length > 5 ? (
            <Pressable accessibilityRole="button" onPress={() => router.push(`/trip/${trip.id}/timeline`)} style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.hairline }}>
              <T v="label" c="link">{`See all ${items.length} for the day`}</T>
            </Pressable>
          ) : null}
        </Card>
      ) : null}

      {back ? (
        <Card onPress={() => router.push(`/trip/${trip.id}/booking/${back.id}`)}>
          <Row gap={12}>
            <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: back.status === 'booked' ? c.successSoft : c.sunSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={kindIcon[back.kind]} size={20} color={back.status === 'booked' ? c.success : c.sunText} />
            </View>
            <Col gap={1} style={{ flex: 1 }}>
              <T v="bodyStrong" lines={1}>
                {back.title}
              </T>
              <T v="caption" c="textSecondary">
                {[backOpt?.depart_date || trip.end_date ? day(backOpt?.depart_date || trip.end_date) : null, backTicket?.depart || backOpt?.depart, back.status === 'booked' ? (backTicket ? 'ticket saved' : 'booked') : 'not booked yet'].filter(Boolean).join(' · ')}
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
          {perDay ? <T v="label" c="mute">{`of about ${inr(perDay)} planned`}</T> : null}
        </Row>
        <Row between>
          <T v="display" style={{ fontSize: 26, lineHeight: 31 }}>
            {inr(spentToday)}
          </T>
          {canPost ? <Button label="Add a spend" icon="plus" small kind="secondary" grow={false} onPress={() => router.push(`/trip/${trip.id}/add-expense`)} /> : null}
        </Row>
        {perDay ? (
          <View style={{ height: 6, borderRadius: 3, backgroundColor: c.sunken }}>
            <View style={{ width: `${Math.min(100, (spentToday / perDay) * 100)}%`, height: 6, borderRadius: 3, backgroundColor: spentToday > perDay ? c.alert : c.action }} />
          </View>
        ) : null}
        {perDay ? (
          <T v="label" c="textSecondary">
            Food and getting around for the group, from the plan
          </T>
        ) : null}
      </Card>

      <Row gap={6} wrap>
        <Chip label="Show tickets" icon="ticket" onPress={() => setTickets(true)} />
        <Chip label={asked ? 'Asking…' : 'Hungry?'} icon="kitchen" onPress={asked ? undefined : hungry} />
        <Chip label="Whole day" icon="route" onPress={() => router.push(`/trip/${trip.id}/timeline`)} />
      </Row>

      <Sheet visible={late} onClose={() => setLate(false)} title="Running late?">
        <Col gap={12}>
          <T v="body">How late will you be?</T>
          <Row gap={6}>
            {LATE.map((m) => (
              <Chip key={m} label={m === 60 ? '1 hour' : `${m} min`} selected={lateBy === m} onPress={() => setLateBy(m)} />
            ))}
          </Row>
          {canEdit ? <Button label={`Move the rest of today ${lateBy === 60 ? '1 hour' : `${lateBy} min`} later`} loading={busy} grow={false} onPress={moveRest} /> : null}
          <Button label="Just tell the group" kind={canEdit ? 'secondary' : 'primary'} loading={busy && !canEdit} grow={false} onPress={tellGroup} />
          <T v="caption" c="textSecondary">
            {canEdit ? 'Buses and trains keep their times, and you can undo the move.' : 'A planner can move the rest of the day.'}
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

const heroBtn = (bg: string) => ({ flex: 1, height: 46, borderRadius: 14, backgroundColor: bg, flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 6, ...({ cursor: 'pointer' } as object) });
const heroGhost = { flex: 1, height: 46, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)', alignItems: 'center' as const, justifyContent: 'center' as const, ...({ cursor: 'pointer' } as object) };
