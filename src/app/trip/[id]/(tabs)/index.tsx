import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Carousel, PlaceCard } from '@/components/photo';
import { MapCard, TripTools, useTripGeo, WeatherCard } from '@/components/TripExtras';
import { Button, Card, Col, Notice, Row, Screen, SectionTitle, Sheet, Status, T, useToast } from '@/components/ui';
import { deleteTrip, removeMember } from '@/lib/api';
import { track } from '@/lib/analytics';
import { bookingStatus, kindIcon } from '@/lib/bookingMeta';
import { awayTimes, day, inr, isoDay, nightsBetween } from '@/lib/format';
import { whatsappShare } from '@/lib/partners';
import { balances, myShare } from '@/lib/settle';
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

      {plan ? (
        <Card gap={2}>
          <Row between>
            <T v="caption" c="textSecondary">
              All-in cost
            </T>
            <T v="label" c="textSecondary">
              AI estimate
            </T>
          </Row>
          <Row gap={6} center={false} style={{ alignItems: 'baseline' }}>
            <T v="amount">{inr(plan.per_person.total)}</T>
            <T v="caption" c="textSecondary">
              each
            </T>
          </Row>
          <T v="caption" c="textSecondary">
            {`Travel ${inr(plan.per_person.travel)} · stay ${inr(plan.per_person.stay)} · food ${inr(plan.per_person.food)} · local ${inr(plan.per_person.local)}`}
          </T>
          {spent > 0 ? (
            <T v="caption" c="success" style={{ marginTop: 4 }}>
              {`Your share so far: ${inr(spent)}`}
            </T>
          ) : null}
        </Card>
      ) : null}

      {live ? (
        <Card accent gap={6} onPress={() => router.push(`${base}/travel`)}>
          <Row gap={8}>
            <Icon name="route" size={18} color={c.link} />
            <T v="bodyStrong">You&apos;re on the trip</T>
          </Row>
          <T v="caption" c="textSecondary">
            Open Travel Mode for what&apos;s next, tickets and food nearby.
          </T>
          <Button label="Open Travel Mode" grow={false} onPress={() => router.push(`${base}/travel`)} />
        </Card>
      ) : over ? (
        <Card accent gap={6}>
          <T v="bodyStrong">That&apos;s a wrap</T>
          <T v="caption" c="textSecondary">
            Settle up and look back at the trip.
          </T>
          <Row gap={8}>
            <Button label="Trip story" onPress={() => router.push(`${base}/story`)} />
            <Button label="Settle up" kind="secondary" onPress={() => router.push(`${base}/settle`)} />
          </Row>
        </Card>
      ) : next ? (
        <Card accent gap={8}>
          <T v="caption" c="textSecondary">
            {`Next step · ${done} of ${bookings.length} done`}
          </T>
          <Row gap={8}>
            <Icon name={kindIcon[next.kind]} size={18} color={c.text} />
            <T v="bodyStrong" style={{ flex: 1 }}>
              {next.title}
            </T>
          </Row>
          <Status {...bookingStatus(next, nameOf)} />
          <Button label="Compare and book" grow={false} onPress={() => router.push(`${base}/booking/${next.id}`)} />
        </Card>
      ) : bookings.length ? (
        <Card accent gap={6}>
          <T v="bodyStrong">Everything&apos;s booked</T>
          <T v="caption" c="textSecondary">
            Travel Mode opens on the day with tickets and what&apos;s next.
          </T>
          <Button label="Preview Travel Mode" kind="secondary" grow={false} onPress={() => router.push(`${base}/travel`)} />
        </Card>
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

      <TripTools trip={trip} link={link} canPost={canPost} />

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
          <View key={m.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.card, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 10 }}>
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
