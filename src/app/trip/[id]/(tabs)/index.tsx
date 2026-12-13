import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Carousel, PlaceCard } from '@/components/photo';
import { GroupCard } from '@/components/Group';
import { RemindersCard } from '@/components/RemindersCard';
import { PackingCard } from '@/components/PackingCard';
import { MapCard, TripTools, useTripGeo, WeatherCard } from '@/components/TripExtras';
import { Button, Card, Col, Eyebrow, HeroCard, Notice, Row, Screen, SectionTitle, Sheet, T, useToast } from '@/components/ui';
import { deleteTrip, removeMember } from '@/lib/api';
import { track } from '@/lib/analytics';
import { bookingStatus, kindIcon } from '@/lib/bookingMeta';
import { addDays, awayTimes, day, inr, isoDay, nightsBetween } from '@/lib/format';
import { whatsappShare } from '@/lib/partners';
import { balances, myShare } from '@/lib/settle';
import { nextIndex } from '@/lib/today';
import { useTrip } from '@/lib/trip';
import { sightPlace } from '@/lib/photos';
import { useTheme } from '@/theme';

export default function Overview() {
  const { trip, bookings, expenses, settlements, members, messages, me, canEdit, canPost, myRole, nameOf } = useTrip();
  const geo = useTripGeo(trip?.id, trip?.updated_at);
  const { c } = useTheme();
  const toast = useToast();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  if (!trip) return null;
  const plan = trip.plan;
  const base = `/trip/${trip.id}`;
  const todo = bookings.filter((b) => b.status === 'to_book');
  const done = bookings.filter((b) => b.status !== 'to_book').length;
  const next = todo[0];
  const today = isoDay(new Date());
  const live = !!trip.start_date && !!trip.end_date && trip.start_date <= today && today <= trip.end_date;
  const over = !!trip.end_date && trip.end_date < today;
  // On the trip: which day it is and what's next, for the card at the top.
  const todayNo = Math.max(0, (plan?.days ?? []).findIndex((d) => d.date === today));
  const todayItems = plan?.days?.[todayNo]?.items ?? [];
  const nowMins = new Date().getHours() * 60 + new Date().getMinutes();
  const todayNext = live ? todayItems[nextIndex(todayItems, nowMins)] : undefined;
  const spent = myShare(expenses, me);
  const link = `${typeof window !== 'undefined' ? window.location.origin : 'https://trip-companion.expo.app'}/join/${trip.invite_token}`;
  // Overnight journeys mean leaving before the first day or getting home after the last.
  const away = awayTimes(plan, trip.start_date, trip.end_date);
  const sights = Array.from(new Set((plan?.days ?? []).flatMap((d) => d.items.filter((i) => i.kind === 'sight' || i.kind === 'activity').map((i) => sightPlace(i))))).slice(0, 8);

  const invite = () => {
    track('invite_shared', { via: 'whatsapp', from: 'overview' });
    Linking.openURL(whatsappShare(`Join my trip "${trip.title}" (${nightsBetween(trip.start_date, trip.end_date)} nights). Plan, chat and split costs here: ${link}`));
  };

  return (
    <Screen edges={[]}>
      {live ? (
        <HeroCard
          eyebrow={`Day ${todayNo + 1} of ${plan?.days.length ?? 1} · today`}
          icon="route"
          title={todayNext ? `${todayNext.title}${todayNext.time ? ` at ${todayNext.time}` : ''}` : "That's the plan done for today"}
          sub={todayNext ? 'Next stop. Today shows when to leave, your tickets and what you have spent.' : 'Today shows your tickets and what you have spent.'}
          action="Open today"
          onAction={() => router.push(`${base}/travel`)}
        />
      ) : over ? (
        <HeroCard eyebrow="That's a wrap" icon="heart" title="Look back and settle up" sub="Make a recap picture for the group and clear who owes whom." action="Trip story" onAction={() => router.push(`${base}/story`)} secondary="Settle up" onSecondary={() => router.push(`${base}/settle`)} />
      ) : next ? (
        <HeroCard
          eyebrow="Next step"
          icon={kindIcon[next.kind]}
          done={done}
          total={bookings.length}
          title={next.title}
          sub={bookingStatus(next, nameOf).label}
          action="Compare and book"
          onAction={() => router.push(`${base}/booking/${next.id}`)}
          secondary="All"
          onSecondary={() => router.push(`${base}/bookings`)}
        />
      ) : bookings.length ? (
        <HeroCard eyebrow="All booked" icon="check" done={bookings.length} total={bookings.length} title="Everything's booked" sub="On the trip, Today shows what's next, when to leave and your tickets." action="Preview today" onAction={() => router.push(`${base}/travel`)} />
      ) : null}

      {plan ? (
        <Row gap={10} center={false}>
          <Card gap={2} style={{ flex: 1.5 }}>
            <Eyebrow>All-in cost</Eyebrow>
            <Row gap={6} center={false} style={{ alignItems: 'baseline', marginTop: 2 }}>
              <T v="amount" style={{ fontSize: 30, lineHeight: 36 }}>
                {inr(plan.per_person.total)}
              </T>
              <T v="caption" c="textSecondary">
                each
              </T>
            </Row>
            <T v="label" c="mute">
              AI estimate · check when you book
            </T>
            {spent > 0 ? (
              <T v="caption" c="success" style={{ marginTop: 2 }}>
                {`Your share so far: ${inr(spent)}`}
              </T>
            ) : null}
          </Card>
          <Card gap={2} style={{ flex: 1 }}>
            <Eyebrow>Trip</Eyebrow>
            <T v="amount" style={{ fontSize: 30, lineHeight: 36, marginTop: 2 }}>
              {String(Math.max(1, nightsBetween(trip.start_date, trip.end_date) + 1))}
            </T>
            <T v="label" c="mute">
              {`days · ${trip.travellers} ${trip.travellers === 1 ? 'person' : 'people'}`}
            </T>
          </Card>
        </Row>
      ) : null}
      {plan ? (
        <T v="caption" c="textSecondary" style={{ marginTop: -6 }}>
          {`Travel ${inr(plan.per_person.travel)} · stay ${inr(plan.per_person.stay)} · food ${inr(plan.per_person.food)} · local ${inr(plan.per_person.local)}`}
        </T>
      ) : null}

      {plan?.summary ? <T v="body">{plan.summary}</T> : null}
      {!over && (away.leave || away.home) ? (
        <Row gap={8} style={{ marginTop: -4 }}>
          <Icon name="clock" size={14} color={c.textSecondary} />
          <T v="caption" c="textSecondary" style={{ flex: 1 }}>
            {[away.leave ? `Leave ${day(away.leave.date)}, ${away.leave.time}` : null, away.home ? `back ${day(away.home.date)}, ${away.home.time}` : null]
              .filter(Boolean)
              .join(' · ')
              .replace(/^back/, 'Back')}
          </T>
        </Row>
      ) : null}

      {!over && (trip.travellers > 1 || members.length > 1) ? <GroupCard trip={trip} members={members} me={me} canEdit={canEdit} version={`${messages.length}:${messages.filter((m) => (m.payload as { type?: string } | null)?.type === "prefs").map((m) => m.body).join("|")}`} /> : null}

      {sights.length ? (
        <>
          <SectionTitle>Places on the plan</SectionTitle>
          <Carousel itemWidth={156} gap={10}>
            {sights.map((s) => (
              <PlaceCard key={s} place={s} near={trip.destination} theme={trip.theme} title={s.charAt(0).toUpperCase() + s.slice(1)} width={156} height={118} onPress={() => router.push(`${base}/timeline`)} />
            ))}
          </Carousel>
        </>
      ) : null}

      {canEdit && !live && !over && trip.travellers > 1 && !bookings.some((b) => b.status === 'booked') && !messages.some((m) => m.kind === 'poll' && (m.payload as { type?: string } | null)?.type === 'dates') ? (
        <Card gap={8}>
          <Row gap={8}>
            <Icon name="calendar" size={18} color={c.link} />
            <T v="bodyStrong" style={{ flex: 1 }}>
              Not sure everyone&apos;s free?
            </T>
          </Row>
          <T v="caption" c="textSecondary">
            Ask the group which dates work. Everyone ticks the weekends they can make, and you move the trip in one tap.
          </T>
          <Button
            label="Ask which dates work"
            kind="secondary"
            grow={false}
            onPress={() => {
              track('date_poll_prompt_tapped');
              router.push(`${base}/chat?poll=dates-${Date.now()}` as never);
            }}
          />
        </Card>
      ) : null}

      {!live && !over ? <PackingCard trip={trip} me={me} solo={members.length <= 1} /> : null}
      {!over && (live || (trip.start_date != null && trip.start_date <= addDays(today, 14))) ? <RemindersCard /> : null}

      <TripTools trip={trip} link={link} canPost={canPost} over={over} />

      <WeatherCard trip={trip} geo={geo} />

      <MapCard trip={trip} geo={geo} />

      <Row gap={8}>
        <Button label="Invite friends" icon="whatsapp" kind="secondary" onPress={invite} />
        <Button label="Ask Trip AI" icon="sparkles" kind="secondary" onPress={() => router.push(`${base}/chat?ai=1` as never)} />
      </Row>

      {plan?.watch?.length ? (
        <>
          <SectionTitle>Watch out for</SectionTitle>
          <Card gap={8}>
            {plan.watch.map((w, i) => (
              <Row key={i} gap={10} center={false}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.toBook, marginTop: 6 }} />
                <T v="caption" style={{ flex: 1 }}>
                  {w}
                </T>
              </Row>
            ))}
          </Card>
        </>
      ) : null}

      {plan?.tips?.length ? (
        <>
          <SectionTitle>Good to know</SectionTitle>
          <Card gap={8}>
            {plan.tips.map((w, i) => (
              <Row key={i} gap={10} center={false}>
                <Icon name="sparkles" size={14} color={c.aiIcon} />
                <T v="caption" style={{ flex: 1 }}>
                  {w}
                </T>
              </Row>
            ))}
          </Card>
        </>
      ) : null}

      <Notice icon="info">{`Planned by AI from ${trip.start_city ?? 'your city'}. Times and prices are estimates; check them on the booking site.`}</Notice>

      <Row gap={6} wrap>
        {members.map((m) => (
          <View key={m.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.card, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12, borderWidth: 1, borderColor: c.border }}>
            <T v="caption">{m.user_id === me ? 'You' : m.name}</T>
            <T v="label" c="textSecondary">
              {m.role}
            </T>
          </View>
        ))}
      </Row>

      {myRole === 'owner' ? <Button label="Delete this trip" kind="ghost" icon="trash" grow={false} onPress={() => setConfirmDelete(true)} /> : null}
      {myRole && myRole !== 'owner' ? <Button label="Leave this trip" kind="ghost" icon="x" grow={false} onPress={() => setConfirmLeave(true)} /> : null}
      {!canEdit ? (
        <T v="caption" c="textSecondary">
          You can chat, add expenses and book things. Planners change the plan.
        </T>
      ) : null}

      <Sheet visible={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete this trip?">
        <Col gap={10}>
          <T v="body">It goes away for everyone in it, with its chat, bookings and expenses.</T>
          <Button
            label="Delete trip"
            kind="danger"
            grow={false}
            onPress={async () => {
              try {
                await deleteTrip(trip.id);
                track('trip_deleted');
                setConfirmDelete(false);
                router.replace('/trips');
              } catch (e) {
                toast(String((e as Error).message));
              }
            }}
          />
          <Button label="Keep it" kind="secondary" grow={false} onPress={() => setConfirmDelete(false)} />
        </Col>
      </Sheet>

      <Sheet visible={confirmLeave} onClose={() => setConfirmLeave(false)} title="Leave this trip?">
        <Col gap={10}>
          <T v="body">You won&apos;t see the plan, chat or expenses any more. You can join again with the invite link.</T>
          {(() => {
            const mine = balances(expenses, settlements).get(me) ?? 0;
            return Math.abs(mine) > 0.004 ? <Notice icon="wallet">{`You still ${mine < 0 ? 'owe' : 'get back'} ${inr(Math.abs(mine))}. Settle up first if you can; it stays in the trip either way.`}</Notice> : null;
          })()}
          <Button
            label="Leave trip"
            kind="danger"
            grow={false}
            onPress={async () => {
              try {
                await removeMember(trip.id, me);
                track('trip_left');
                setConfirmLeave(false);
                router.replace('/trips');
              } catch (e) {
                toast(String((e as Error).message));
              }
            }}
          />
          <Button label="Stay" kind="secondary" grow={false} onPress={() => setConfirmLeave(false)} />
        </Col>
      </Sheet>
    </Screen>
  );
}
