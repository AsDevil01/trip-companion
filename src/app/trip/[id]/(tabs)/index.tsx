import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, View, type ViewStyle } from 'react-native';

import { Gather } from '@/components/Gather';
import { GoCard } from '@/components/Go';
import { GroupCard } from '@/components/Group';
import { Icon } from '@/components/Icon';
import { Carousel, PlaceCard } from '@/components/photo';
import { RemindersCard } from '@/components/RemindersCard';
import { PackingCard } from '@/components/PackingCard';
import { MapCard, TripTools, useTripGeo, WeatherCard } from '@/components/TripExtras';
import { Faces } from '@/components/TripHead';
import { Button, Card, Col, Eyebrow, HeroCard, Notice, Row, Screen, SectionTitle, Sheet, T, useToast } from '@/components/ui';
import { deleteTrip, removeMember } from '@/lib/api';
import { track } from '@/lib/analytics';
import { bookingStatus, bookingTitle, kindIcon } from '@/lib/bookingMeta';
import { addDays, day, firstName, inr, isoDay, nightsBetween, placeName } from '@/lib/format';
import { inviteLink } from '@/lib/invite';
import { atTime, awayTimes, inBy, partOfDay, phaseOf, ticketLine } from '@/lib/journey';
import { perPerson } from '@/lib/picks';
import { sayings } from '@/lib/sayings';
import { balances, myShare } from '@/lib/settle';
import { nextIndex } from '@/lib/today';
import { useTrip } from '@/lib/trip';
import { sightPlace } from '@/lib/photos';
import { useTheme } from '@/theme';

/** What people can do in the trip, said only when it isn't the usual. */
const ROLE: Record<string, string> = { owner: 'owner', planner: 'co-planner', viewer: 'can view' };

export default function Overview() {
  const { trip, bookings, expenses, settlements, members, messages, me, canEdit, canPost, myRole, nameOf } = useTrip();
  const geo = useTripGeo(trip?.id, trip?.updated_at);
  const { c } = useTheme();
  const toast = useToast();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  if (!trip) return null;
  const plan = trip.plan;
  const pp = perPerson(trip, bookings);
  const base = `/trip/${trip.id}`;
  const todo = bookings.filter((b) => b.status === 'to_book');
  const done = bookings.filter((b) => b.status !== 'to_book').length;
  const next = todo[0];
  const today = isoDay(new Date());
  // Travelling, from the day you leave (often the evening before day 1) until you're home.
  const phase = phaseOf(trip, bookings);
  const over = phase.k === 'over';
  const live = !over && phase.k !== 'none' && phase.k !== 'ahead';
  const ride = phase.k === 'leaving' || phase.k === 'going' || phase.k === 'home' ? phase.ride : null;
  const unbooked = phase.k === 'leaving' && ride?.booking?.status === 'to_book' ? ride.booking : null;
  // On the trip: which day it is and what's next, for the card at the top.
  const todayNo = Math.max(0, (plan?.days ?? []).findIndex((d) => d.date === today));
  const todayItems = plan?.days?.[todayNo]?.items ?? [];
  const nowMins = new Date().getHours() * 60 + new Date().getMinutes();
  const todayNext = phase.k === 'there' ? todayItems[nextIndex(todayItems, nowMins)] : undefined;
  const spent = myShare(expenses, me);
  const link = inviteLink(trip);
  // Overnight journeys mean leaving before the first day or getting home after the last.
  const away = awayTimes(trip, bookings);
  const sights = Array.from(new Set((plan?.days ?? []).flatMap((d) => d.items.filter((i) => i.kind === 'sight' || i.kind === 'activity').map((i) => sightPlace(i))))).slice(0, 8);

  // Saving tastes writes a line in the chat, so the card looks again when one changes.
  const version = `${messages.length}:${messages.filter((m) => (m.payload as { type?: string } | null)?.type === 'prefs').map((m) => m.body).join('|')}`;
  const booked = bookings.some((b) => b.status === 'booked');
  const group = trip.travellers > 1 || members.length > 1;

  const people = (
    <Card onPress={() => router.push(`${base}/invite`)}>
      <Row gap={12}>
        <Faces people={members} ring={c.card} size={30} />
        <Col gap={1} style={{ flex: 1 }}>
          <T v="bodyStrong">{members.length === 1 ? 'Just you so far' : `${members.length} in this trip`}</T>
          <T v="caption" c="textSecondary">
            {members.map((m) => `${m.user_id === me ? 'You' : firstName(m.name) || 'Guest'}${ROLE[m.role] ? ` (${ROLE[m.role]})` : ''}`).join(', ')}
          </T>
        </Col>
        <Icon name="chevron-right" size={18} color={c.mute} />
      </Row>
    </Card>
  );
  const ends = (
    <>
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
    </>
  );

  // No place yet: who's in, which dates suit them, and three trips that fit.
  if (!plan)
    return (
      <Screen edges={[]}>
        <Gather />
        {group ? <GroupCard trip={trip} members={members} me={me} canEdit={canEdit} version={version} /> : null}
        {people}
        {ends}
      </Screen>
    );

  return (
    <Screen edges={[]}>
      {!live && !over && group ? <GoCard booked={booked} /> : null}
      {!live && !over && canPost ? <SayStrip list={sayings(trip, bookings)} onSay={(q) => router.push(`${base}/chat?ai=1&q=${encodeURIComponent(q)}&go=${Date.now()}` as never)} /> : null}
      {ride ? (
        <HeroCard
          eyebrow={phase.k === 'leaving' ? `You leave ${partOfDay(ride.at)}` : phase.k === 'going' ? 'On the way' : 'On the way home'}
          icon={kindIcon[ride.kind]}
          title={phase.k === 'leaving' ? [ride.title, atTime(ride)].filter(Boolean).join(' ') : `In ${placeName(phase.k === 'going' ? trip.destination : trip.start_city) || 'town'} ${inBy(ride) ? `by ${inBy(ride)}` : 'soon'}`}
          sub={phase.k === 'leaving' ? (ticketLine(ride) ?? 'Today has your packing list and tomorrow’s plan.') : phase.k === 'going' ? [ride.title, ride.booking?.status === 'booked' ? ticketLine(ride) : null].filter(Boolean).join('. ') : 'Add the last spends while everyone remembers them.'}
          action={unbooked ? 'Compare and book' : 'Open today'}
          onAction={() => router.push(unbooked ? `${base}/booking/${unbooked.id}` : `${base}/travel`)}
          secondary={unbooked ? 'Today' : phase.k === 'home' ? 'Settle up' : undefined}
          onSecondary={() => router.push(unbooked ? `${base}/travel` : `${base}/settle`)}
        />
      ) : live ? (
        <HeroCard
          eyebrow={`Today, day ${todayNo + 1} of ${plan?.days.length ?? 1}`}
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
          title={bookingTitle(next, plan).replace(' · ', ': ')}
          sub={bookingStatus(next, nameOf).label}
          action="Compare and book"
          onAction={() => router.push(`${base}/booking/${next.id}`)}
          secondary="All"
          onSecondary={() => router.push(`${base}/bookings`)}
        />
      ) : bookings.length ? (
        <HeroCard eyebrow="All booked" icon="check" done={bookings.length} total={bookings.length} title="Everything's booked" sub="On the trip, Today shows what's next, when to leave and your tickets." action="Preview today" onAction={() => router.push(`${base}/travel`)} />
      ) : null}

      {plan && pp ? (
        <Glance
          total={pp.total}
          parts={[
            ['Travel', pp.travel, c.action],
            ['Stay', pp.stay, c.sun],
            ['Food', pp.food, c.success],
            ['Local', pp.local, c.neutral],
          ]}
          days={Math.max(1, nightsBetween(trip.start_date, trip.end_date) + 1)}
          people={trip.travellers}
          spent={spent}
          away={!over && (away.leave || away.home) ? [away.leave ? `Leave ${[day(away.leave.date), `${away.leave.sure ? '' : 'around '}${away.leave.time ?? ''}`.trim()].filter(Boolean).join(', ')}` : null, away.home ? `Back ${[day(away.home.inDate), away.home.inTime].filter(Boolean).join(', ')}` : null].filter(Boolean).join('. ') : null}
        />
      ) : null}

      {plan?.summary || sights.length ? <SectionTitle>The plan</SectionTitle> : null}
      {plan?.summary ? (
        <T v="body" c="textSecondary" style={{ marginTop: -4 }}>
          {plan.summary}
        </T>
      ) : null}
      {sights.length ? (
        <Carousel itemWidth={156} gap={10}>
          {sights.map((s) => (
            <PlaceCard key={s} place={s} near={trip.destination} theme={trip.theme} title={s.charAt(0).toUpperCase() + s.slice(1)} width={156} height={104} onPress={() => router.push(`${base}/timeline`)} />
          ))}
        </Carousel>
      ) : null}
      <MapCard trip={trip} geo={geo} bare />

      {/* On the trip the group is settled: tastes, invites and date polls belong to planning. */}
      {!over && !live ? <SectionTitle>Your group</SectionTitle> : null}
      {!over && !live && group ? <GroupCard trip={trip} members={members} me={me} canEdit={canEdit} version={version} /> : null}
      {!over ? (
        <Row gap={8}>
          {live ? <Button label="Today" icon="route" kind="secondary" onPress={() => router.push(`${base}/travel`)} /> : <Button label="Invite friends" icon="user-plus" kind="secondary" onPress={() => router.push(`${base}/invite` as never)} />}
          <Button label="Group chat" icon="message" kind="secondary" onPress={() => router.push(`${base}/chat` as never)} />
        </Row>
      ) : null}

      <SectionTitle>{over ? 'Keep the memories' : live ? 'On the trip' : 'Get ready'}</SectionTitle>
      {!live && !over ? <PackingCard trip={trip} bookings={bookings} me={me} solo={members.length <= 1} /> : null}
      {!over && (live || (trip.start_date != null && trip.start_date <= addDays(today, 14))) ? <RemindersCard /> : null}
      {!over ? <WeatherCard trip={trip} geo={geo} /> : null}
      <TripTools trip={trip} link={link} canPost={canPost} over={over} />

      {plan?.watch?.length || plan?.tips?.length ? (
        <>
          <SectionTitle>Good to know</SectionTitle>
          <Card gap={12}>
            {(plan?.watch ?? []).map((w, i) => (
              <Row key={`w${i}`} gap={10} center={false}>
                <View style={{ width: 22, height: 22, borderRadius: 6, backgroundColor: c.sunSoft, alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
                  <Icon name="alert" size={13} color={c.sunText} />
                </View>
                <T v="caption" style={{ flex: 1, color: c.text }}>
                  {w}
                </T>
              </Row>
            ))}
            {(plan?.tips ?? []).map((w, i) => (
              <Row key={`t${i}`} gap={10} center={false}>
                <View style={{ width: 22, height: 22, borderRadius: 6, backgroundColor: c.tag, alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
                  <Icon name="sparkles" size={13} color={c.tagText} />
                </View>
                <T v="caption" style={{ flex: 1, color: c.text }}>
                  {w}
                </T>
              </Row>
            ))}
          </Card>
        </>
      ) : null}

      {people}

      <T v="caption" c="textSecondary">
        Trip AI made this plan from what usually runs, how long things take and what they cost. The cost each gets exact as you book.
      </T>

      {ends}
    </Screen>
  );
}

/** The trip at a glance: the cost each, where it goes, and how long. */
function Glance({ total, parts, days, people, spent, away }: { total: number; parts: [string, number, string][]; days: number; people: number; spent: number; away: string | null }) {
  const { c } = useTheme();
  const sum = parts.reduce((s, p) => s + p[1], 0) || 1;
  return (
    <Card gap={12}>
      <Row between center={false}>
        <Col gap={2}>
          <Eyebrow>All-in, each</Eyebrow>
          <T v="amount" style={{ fontSize: 34, lineHeight: 40 }}>
            {inr(total)}
          </T>
        </Col>
        <Row gap={14} center={false}>
          <Col gap={0} style={{ alignItems: 'flex-end' }}>
            <T v="title" style={{ fontSize: 22, lineHeight: 28 }}>
              {String(days)}
            </T>
            <T v="label" c="mute">
              {days === 1 ? 'day' : 'days'}
            </T>
          </Col>
          <View style={{ width: 1, alignSelf: 'stretch', backgroundColor: c.hairline }} />
          <Col gap={0} style={{ alignItems: 'flex-end' }}>
            <T v="title" style={{ fontSize: 22, lineHeight: 28 }}>
              {String(people)}
            </T>
            <T v="label" c="mute">
              {people === 1 ? 'person' : 'people'}
            </T>
          </Col>
        </Row>
      </Row>
      <View style={{ flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', gap: 2 }}>
        {parts
          .filter((p) => p[1] > 0)
          .map(([k, v, col]) => (
            <View key={k} style={{ flex: v / sum, backgroundColor: col }} />
          ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 }}>
        {parts
          .filter((p) => p[1] > 0)
          .map(([k, v, col]) => (
            <Row key={k} gap={6} style={{ width: '50%' }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: col }} />
              <T v="caption" c="textSecondary">
                {k}
              </T>
              <T v="caption" style={{ fontFamily: 'Anek_600', marginLeft: 'auto', paddingRight: 14 }}>
                {inr(v)}
              </T>
            </Row>
          ))}
      </View>
      {away || spent > 0 ? <View style={{ height: 1, backgroundColor: c.hairline }} /> : null}
      {away ? (
        <Row gap={8}>
          <Icon name="clock" size={14} color={c.textSecondary} />
          <T v="caption" c="textSecondary" style={{ flex: 1 }}>
            {away}
          </T>
        </Row>
      ) : null}
      {spent > 0 ? (
        <Row gap={8}>
          <Icon name="wallet" size={14} color={c.success} />
          <T v="caption" c="success" style={{ flex: 1 }}>
            {`Your share so far: ${inr(spent)}`}
          </T>
        </Row>
      ) : null}
    </Card>
  );
}

/** One tap and Trip AI changes the plan; the answer in the chat has an Undo. */
function SayStrip({ list, onSay }: { list: { say: string; q: string }[]; onSay: (q: string) => void }) {
  const { c } = useTheme();
  if (!list.length) return null;
  return (
    <Col gap={9} style={{ marginVertical: 2 }}>
      <Row gap={8}>
        <Icon name="sparkles" size={18} color={c.aiIcon} />
        <T v="bodyStrong" style={{ fontSize: 16, lineHeight: 21 }}>
          Say it, and the plan changes
        </T>
      </Row>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -20 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingBottom: 3 }}>
        {list.map((x) => (
          <Pressable
            key={x.say}
            accessibilityRole="button"
            onPress={() => {
              track('saying_tapped', { say: x.say });
              onSay(x.q);
            }}
            style={({ pressed }) => [
              { minHeight: 42, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 14, borderBottomRightRadius: 3, backgroundColor: c.card, transform: [{ translateY: pressed ? 1 : 0 }], ...({ boxShadow: c.cardShadow } as ViewStyle) },
              Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
            ]}>
            <T v="bodyStrong" style={{ fontSize: 15.5, lineHeight: 20 }}>
              {x.say}
            </T>
          </Pressable>
        ))}
      </ScrollView>
    </Col>
  );
}
