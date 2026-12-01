import * as Clipboard from 'expo-clipboard';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState, Linking, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Back, Button, Card, Checkbox, Chip, Col, Empty, Field, Notice, Row, Screen, SectionTitle, Status, T, useToast } from '@/components/ui';
import { addExpense, readTicket, updateBooking } from '@/lib/api';
import { track } from '@/lib/analytics';
import { bookingStatus, kindIcon, TRAVEL_KINDS } from '@/lib/bookingMeta';
import { day, inr } from '@/lib/format';
import { pickTicketImage } from '@/lib/image';
import { partnerLinks } from '@/lib/partners';
import { equalSplit } from '@/lib/settle';
import { useTrip } from '@/lib/trip';
import type { Booking, StayOption, TicketFields, TravelOption } from '@/lib/types';
import { useTheme } from '@/theme';

type Stage = 'idle' | 'asked' | 'reading' | 'check' | 'manual';

const FIELDS: [keyof TicketFields, string][] = [
  ['operator', 'Operator'],
  ['from', 'From'],
  ['to', 'To'],
  ['date', 'Date'],
  ['depart', 'Departs'],
  ['arrive', 'Arrives'],
  ['seats', 'Seats / room'],
  ['pnr', 'Booking ID'],
];

export default function BookingScreen() {
  const { bid } = useLocalSearchParams<{ bid: string }>();
  const { trip, bookings, members, me, nameOf, canPost, refresh } = useTrip();
  const { c } = useTheme();
  const toast = useToast();
  const b = bookings.find((x) => x.id === bid);
  const [stage, setStage] = useState<Stage>('idle');
  const [ticket, setTicket] = useState<TicketFields>({});
  const [amount, setAmount] = useState('');
  const [payer, setPayer] = useState(me);
  const [split, setSplit] = useState(true);
  const [saving, setSaving] = useState(false);
  const opened = useRef(false);

  // Coming back from a partner site: ask if they booked.
  useFocusEffect(
    useCallback(() => {
      if (opened.current) setStage((s) => (s === 'idle' ? 'asked' : s));
      const sub = AppState.addEventListener('change', (st) => {
        if (st === 'active' && opened.current) setStage((s) => (s === 'idle' ? 'asked' : s));
      });
      const onVis = () => {
        if (typeof document !== 'undefined' && document.visibilityState === 'visible' && opened.current) setStage((s) => (s === 'idle' ? 'asked' : s));
      };
      if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);
      return () => {
        sub.remove();
        if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis);
      };
    }, []),
  );

  if (!trip) return null;
  if (!b)
    return (
      <Screen>
        <Back label="Bookings" href={`/trip/${trip.id}/bookings`} />
        <Empty icon="ticket" title="This booking was removed" />
      </Screen>
    );

  const plan = trip.plan;
  const isTravel = TRAVEL_KINDS.includes(b.kind);
  const isBack = /back|return|home/i.test(b.title);
  const options: (TravelOption | StayOption)[] =
    b.kind === 'stay'
      ? plan?.stays ?? []
      : isTravel
        ? (isBack ? plan?.getting_back ?? [] : plan?.getting_there ?? []).filter((o) => o.mode === b.kind || (b.kind === 'cab' && o.mode === 'drive') || (b.kind === 'drive' && o.mode === 'cab'))
        : [];
  const chosen = (b.details.option as TravelOption | StayOption | undefined) ?? options.find((o) => o.best) ?? options[0];
  const from = isBack ? trip.destination : trip.start_city;
  const to = isBack ? trip.start_city : trip.destination;
  const date = isBack ? trip.end_date : trip.start_date;
  const links = partnerLinks(b.kind, { from, to, date, checkout: trip.end_date, people: trip.travellers, rooms: (chosen as StayOption | undefined)?.rooms, query: b.kind === 'stay' ? (chosen as StayOption | undefined)?.area || trip.destination : b.title });
  const details = [
    isTravel ? `${from ?? ''} → ${to ?? ''}` : trip.destination,
    date ? day(date) : null,
    `${trip.travellers} ${trip.travellers === 1 ? 'person' : 'people'}`,
    chosen ? ('depart' in chosen ? `${chosen.title} · ${chosen.depart}` : chosen.name) : null,
  ].filter(Boolean) as string[];

  const save = async (patch: Partial<Booking>) => {
    try {
      await updateBooking(b.id, patch);
      refresh();
    } catch (e) {
      toast((e as Error).message);
    }
  };

  const openPartner = (name: string, url: string) => {
    opened.current = true;
    track('partner_opened', { partner: name, kind: b.kind });
    Linking.openURL(url);
  };

  const confirmBooked = async (source: string) => {
    const amt = Number(amount.replace(/[^\d.]/g, ''));
    setSaving(true);
    try {
      await updateBooking(b.id, {
        status: 'booked',
        status_source: source,
        amount: amt || null,
        paid_by: amt ? payer : null,
        details: { ...b.details, ticket: Object.keys(ticket).length ? ticket : b.details.ticket },
      });
      if (amt && split) {
        await addExpense({
          trip_id: trip.id,
          title: b.title,
          category: b.kind === 'stay' ? 'stay' : isTravel ? 'travel' : 'activity',
          amount: amt,
          paid_by: payer,
          split: equalSplit(amt, members.map((m) => m.user_id), payer),
        });
      }
      track('booking_marked_booked', { kind: b.kind, source, with_amount: !!amt, split });
      setStage('idle');
      opened.current = false;
      toast(amt && split ? `Booked, and ${inr(amt)} added to expenses` : 'Marked as booked');
      refresh();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const addPhoto = async () => {
    try {
      const img = await pickTicketImage();
      if (!img) return;
      setStage('reading');
      const fields = await readTicket(trip.id, img.data, img.mime);
      setTicket(fields);
      if (fields.amount) setAmount(String(fields.amount));
      setStage('check');
    } catch (e) {
      setStage('asked');
      toast((e as Error).message);
    }
  };

  const tk = b.details.ticket as TicketFields | undefined;

  return (
    <Screen keyboard>
      <Back label="Bookings" href={`/trip/${trip.id}/bookings`} />
      <Row gap={10}>
        <Icon name={kindIcon[b.kind]} size={22} color={c.text} />
        <T v="title" style={{ flex: 1 }}>
          {b.title}
        </T>
      </Row>
      <Status {...bookingStatus(b, nameOf)} />
      {b.details.when || b.details.note ? (
        <T v="caption" c="textSecondary">
          {[b.details.when, b.details.note].filter(Boolean).join(' · ')}
        </T>
      ) : null}

      {b.status === 'booked' ? (
        <Card gap={8}>
          <Row between>
            <T v="bodyStrong">Your booking</T>
            <Row gap={4}>
              <Icon name="check" size={14} color={c.success} />
              <T v="label" c="success">
                Saved
              </T>
            </Row>
          </Row>
          {tk ? (
            <Col gap={4}>
              {FIELDS.filter(([k]) => tk[k]).map(([k, l]) => (
                <Row key={k} gap={10}>
                  <T v="caption" c="textSecondary" style={{ width: 92, paddingTop: 2 }}>
                    {l}
                  </T>
                  <T v="body" style={{ flex: 1 }} mask={k === 'pnr'}>
                    {String(tk[k])}
                  </T>
                </Row>
              ))}
            </Col>
          ) : (
            <T v="caption" c="textSecondary">
              Marked as booked. Add a ticket photo to keep the details here.
            </T>
          )}
          {b.amount ? (
            <T v="caption" c="textSecondary">
              {`${inr(b.amount)}${b.paid_by ? ` · paid by ${b.paid_by === me ? 'you' : nameOf(b.paid_by)}` : ''}`}
            </T>
          ) : null}
          {canPost ? (
            <Row gap={8}>
              <Button label="Add ticket photo" icon="scan" kind="secondary" small onPress={addPhoto} />
              <Button label="Not booked" kind="ghost" small onPress={() => save({ status: 'to_book', status_source: null })} />
            </Row>
          ) : null}
        </Card>
      ) : null}

      {options.length && b.status === 'to_book' ? (
        <>
          <SectionTitle>{b.kind === 'stay' ? 'Where to stay' : 'Options'}</SectionTitle>
          {options.map((o, i) => {
            const sel = chosen === o || JSON.stringify(chosen) === JSON.stringify(o);
            const travel = 'depart' in o;
            return (
              <Card key={i} accent={sel} onPress={canPost ? () => { save({ details: { ...b.details, option: o } }); track('option_chosen', { kind: b.kind, best: !!o.best }); } : undefined} gap={3}>
                <Row between>
                  <T v="bodyStrong" style={{ flex: 1 }}>
                    {travel ? `${(o as TravelOption).depart} → ${(o as TravelOption).arrive}` : (o as StayOption).name}
                  </T>
                  <T v="bodyStrong">{inr(travel ? (o as TravelOption).price_per_person : (o as StayOption).price_per_night)}</T>
                </Row>
                <T v="caption" c="textSecondary">
                  {travel ? `${(o as TravelOption).title} · ${(o as TravelOption).duration} · per person` : `${(o as StayOption).kind} · ${(o as StayOption).area} · per night, ${(o as StayOption).rooms} room${(o as StayOption).rooms === 1 ? '' : 's'}`}
                </T>
                <Status kind="neutral" label="AI estimate · check the live price" />
                {o.note ? (
                  <T v="caption" c="textSecondary">
                    {o.note}
                  </T>
                ) : null}
                {o.best ? <Chip label="Best fit for your plan" tag /> : null}
              </Card>
            );
          })}
        </>
      ) : null}

      {b.status === 'to_book' && canPost ? (
        <>
          <SectionTitle>Book it</SectionTitle>
          <Card gap={8}>
            <T v="caption" c="textSecondary">
              Paste these into the site
            </T>
            {details.map((d) => (
              <T key={d} v="body">
                {d}
              </T>
            ))}
            <Button
              label="Copy details"
              icon="copy"
              kind="secondary"
              small
              grow={false}
              onPress={async () => {
                await Clipboard.setStringAsync(details.join('\n'));
                toast('Copied');
              }}
            />
          </Card>
          {links.map((l) => (
            <Card key={l.name} onPress={() => openPartner(l.name, l.url)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1, gap: 1 }}>
                <T v="bodyStrong">{`Open ${l.name}`}</T>
                <T v="caption" c="textSecondary">
                  {l.note}
                </T>
              </View>
              <Icon name="external-link" size={17} color={c.link} />
            </Card>
          ))}
          <Row gap={6}>
            <Icon name="lock" size={14} color={c.textSecondary} />
            <T v="caption" c="textSecondary" style={{ flex: 1 }}>
              You pay on their site. We never take your payment.
            </T>
          </Row>

          {stage === 'idle' ? (
            <Row gap={8}>
              <Button label="I've booked it" kind="secondary" onPress={() => setStage('asked')} />
              <Button label={b.assignee === me ? "I won't book it" : "I'll book this"} kind="ghost" onPress={() => save({ assignee: b.assignee === me ? null : me })} />
            </Row>
          ) : null}

          {stage === 'asked' || stage === 'reading' ? (
            <Card accent gap={8}>
              <T v="bodyStrong">Did you book it?</T>
              <T v="caption" c="textSecondary">
                Add your ticket and we&apos;ll fill in the details. We only mark it booked once you confirm.
              </T>
              <Button label="Add ticket photo" icon="scan" grow={false} loading={stage === 'reading'} onPress={addPhoto} />
              <Button label="Enter it myself" kind="secondary" grow={false} onPress={() => setStage('manual')} />
              <Button label="Not yet" kind="ghost" grow={false} onPress={() => { opened.current = false; setStage('idle'); track('booking_not_yet'); }} />
            </Card>
          ) : null}

          {stage === 'check' || stage === 'manual' ? (
            <Card accent gap={10}>
              <T v="bodyStrong">{stage === 'check' ? 'Check your ticket' : 'Booking details'}</T>
              {stage === 'check' ? (
                <Notice icon="sparkles" tone="ai">
                  Read from your photo by AI. Fix anything that&apos;s off. We don&apos;t keep the photo.
                </Notice>
              ) : null}
              {FIELDS.map(([k, l]) => (
                <Field key={k} label={l} value={String(ticket[k] ?? '')} onChangeText={(v) => setTicket((t) => ({ ...t, [k]: v }))} />
              ))}
              <Field label="Total paid (₹)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="3120" />
              <T v="caption" c="textSecondary">
                Paid by
              </T>
              <Row gap={6} wrap>
                {members.map((m) => (
                  <Chip key={m.user_id} label={m.user_id === me ? 'You' : m.name} selected={payer === m.user_id} onPress={() => setPayer(m.user_id)} />
                ))}
              </Row>
              <Row gap={10}>
                <Checkbox on={split} onChange={setSplit} label="Add to expenses" />
                <T v="caption" style={{ flex: 1 }}>
                  {`Add to expenses, split ${members.length} ways`}
                </T>
              </Row>
              <Button label="Looks right" loading={saving} grow={false} onPress={() => confirmBooked(stage === 'check' ? 'from your ticket' : `added by ${nameOf(me) === 'You' ? 'you' : nameOf(me)}`)} />
              <Button label="Cancel" kind="ghost" grow={false} onPress={() => setStage('idle')} />
            </Card>
          ) : null}

          <Button label="We don't need this" kind="ghost" icon="x" grow={false} onPress={() => { save({ status: 'not_needed' }); track('booking_not_needed', { kind: b.kind }); }} />
        </>
      ) : null}

      {b.status === 'not_needed' && canPost ? <Button label="We need it after all" kind="secondary" grow={false} onPress={() => save({ status: 'to_book' })} /> : null}
    </Screen>
  );
}
