import * as Clipboard from 'expo-clipboard';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Glass, Photo, PressScale } from '@/components/photo';
import { OldBooking } from '@/components/OldBooking';
import { Ticket } from '@/components/Ticket';
import { Back, Button, Card, Checkbox, Chip, Col, Empty, Field, Notice, Row, Screen, SectionTitle, Status, T, useToast } from '@/components/ui';
import { addExpense, appConfig, moreOptions, postSystem, readTicket, updateBooking } from '@/lib/api';
import { track } from '@/lib/analytics';
import { bookingStatus, bookingTitle, kindIcon, TRAVEL_KINDS } from '@/lib/bookingMeta';
import { ago, day, duration, inr, niceDates, placeName } from '@/lib/format';
import { cleanBoard, useHotelsAvailable } from '@/lib/hotels';
import { pickTicketImage } from '@/lib/image';
import { inviteLink } from '@/lib/invite';
import { ticketCheck } from '@/lib/journey';
import { partnerLinks, whatsappTo } from '@/lib/partners';
import { currentPick, sameOption } from '@/lib/picks';
import { equalSplit } from '@/lib/settle';
import { departDay } from '@/lib/travelDates';
import { createBookingPoll, pickPatch } from '@/lib/group';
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

/** Where an option's times and price come from, so nobody mistakes an estimate for a quote. */
function priceLabel(t: TravelOption) {
  if (t.rail) {
    const when = new Date(t.rail.checked_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    if (t.rail.ahead) return `Real train from RailCore's current timetable, ${when} Check again when bookings open.`;
    return t.rail.fare_real ? `Real train and fare from RailCore, ${when}. Check seats on IRCTC.` : `Real train from RailCore, fare estimated. Check IRCTC.`;
  }
  return t.mode === 'train' ? 'AI estimate. Check seats on IRCTC.' : t.mode === 'drive' ? 'Fuel and tolls, estimated' : 'AI estimate. Check the live fare.';
}

export default function BookingScreen() {
  const { bid } = useLocalSearchParams<{ bid: string }>();
  const { trip, bookings, oldBookings, members, me, nameOf, realName, canPost, refresh, putBooking, messages } = useTrip();
  const [asking, setAsking] = useState(false);
  const { c } = useTheme();
  // Live hotel search only shows when the hotel partner accepts our key; otherwise the AI picks and partner sites cover stays.
  const hotelsOn = useHotelsAvailable();
  const [concierge, setConcierge] = useState<{ number: string; name: string } | null>(null);

  // The organiser's WhatsApp number lives in the database, not in the app's code.
  useEffect(() => {
    appConfig()
      .then((cfg) => cfg.concierge_whatsapp && setConcierge({ number: cfg.concierge_whatsapp, name: cfg.concierge_name || 'Abhi' }))
      .catch(() => {});
  }, []);
  const toast = useToast();
  const b = bookings.find((x) => x.id === bid) ?? oldBookings.find((x) => x.id === bid);
  const [stage, setStage] = useState<Stage>('idle');
  const [ticket, setTicket] = useState<TicketFields>({});
  const [amount, setAmount] = useState('');
  const [payer, setPayer] = useState(me);
  const [split, setSplit] = useState(true);
  const [saving, setSaving] = useState(false);
  // undefined: follow the way to travel asked for in Trip AI or on the plan form ("by train").
  const [modePick, setModeFilter] = useState<string | null | undefined>(undefined);
  const [finding, setFinding] = useState(false);
  const opened = useRef(false);
  // The kind of ride it was when this screen opened: its options come first, and picking a train doesn't reshuffle them.
  const [firstKind, setFirstKind] = useState<Booking['kind'] | null>(null);
  if (b && !firstKind) setFirstKind(b.kind);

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
  // Only a journey can be the way back ("Getting back · …", "Return train", "Bus home"); a "Homestay" is not.
  const isBack = isTravel && /\b(back|return|home)\b/i.test(b.title);
  // The main journeys ("Getting there · …") offer every way to go, same mode first; other trips (a cab to a
  // waterfall) only their own mode.
  const mainLeg = isTravel && /^getting (there|back)\b/i.test(b.title);
  const kind = mainLeg ? (firstKind ?? b.kind) : b.kind;
  const sameMode = (o: TravelOption) => o.mode === kind || (kind === 'cab' && o.mode === 'drive') || (kind === 'drive' && o.mode === 'cab');
  const legs = isBack ? plan?.getting_back ?? [] : plan?.getting_there ?? [];
  const allOptions: (TravelOption | StayOption)[] =
    b.kind === 'stay' ? plan?.stays ?? [] : isTravel ? (mainLeg ? [...legs.filter(sameMode), ...legs.filter((o) => !sameMode(o))] : legs.filter(sameMode)) : [];
  const modes = mainLeg ? Array.from(new Set(legs.map((o) => o.mode))) : [];
  const askedModes = ((trip.request ?? {}) as { modes?: string[] }).modes ?? [];
  const askedMode = askedModes.length === 1 && modes.includes(askedModes[0] as TravelOption['mode']) ? askedModes[0] : null;
  const modeFilter = modePick === undefined ? askedMode : modePick;
  const options = modeFilter ? allOptions.filter((o) => 'mode' in o && o.mode === modeFilter) : allOptions;
  const chosen = currentPick(allOptions, b);
  const openVote = messages.find((m) => m.kind === 'poll' && (m.payload as { type?: string; booking_id?: string; closed?: boolean } | null)?.booking_id === b.id && !(m.payload as { closed?: boolean }).closed);
  const from = isBack ? trip.destination : trip.start_city;
  const to = isBack ? trip.start_city : trip.destination;
  const travelOpt = isTravel && chosen && 'depart' in chosen ? (chosen as TravelOption) : null;
  // An overnight bus that arrives on the first morning leaves the evening before the trip starts.
  const date = travelOpt ? departDay(plan, trip.start_date, trip.end_date, isBack, travelOpt) : isBack ? trip.end_date : trip.start_date;
  const when = travelOpt && date ? `${day(date)}, ${travelOpt.depart}` : b.kind === 'stay' && trip.start_date && trip.end_date && /^\d{4}-\d{2}-\d{2}$/.test(b.details.when ?? '') ? `${day(trip.start_date)} to ${day(trip.end_date)}` : niceDates(b.details.when);
  // A stay is check-in to check-out; a journey is the day it leaves.
  const dateText = b.kind === 'stay' && trip.start_date && trip.end_date ? `${day(trip.start_date)} to ${day(trip.end_date)}` : date ? day(date) : null;
  const links = partnerLinks(b.kind, { from, to, date, checkout: trip.end_date, people: trip.travellers, rooms: (chosen as StayOption | undefined)?.rooms, query: b.kind === 'stay' ? (chosen as StayOption | undefined)?.area || trip.destination : b.title });
  const details = [
    isTravel ? `${from ?? ''} to ${to ?? ''}` : trip.destination,
    dateText,
    `${trip.travellers} ${trip.travellers === 1 ? 'person' : 'people'}`,
    chosen ? ('depart' in chosen ? `${chosen.title}, ${chosen.depart}` : chosen.name) : null,
  ].filter(Boolean) as string[];

  const save = async (patch: Partial<Booking>) => {
    // Shown at once; if it can't be saved, the refresh puts the screen back.
    putBooking(b.id, patch);
    let ok = true;
    try {
      await updateBooking(b.id, patch);
    } catch (e) {
      ok = false;
      putBooking(b.id, null);
      toast((e as Error).message);
    }
    refresh();
    return ok;
  };

  const openPartner = async (name: string, url: string) => {
    opened.current = true;
    track('partner_opened', { partner: name, kind: b.kind });
    try {
      await Clipboard.setStringAsync(details.join('\n'));
      toast(`Trip details copied. Paste them on ${name} if it asks.`);
    } catch {
      // copying is a nice-to-have
    }
    Linking.openURL(url);
  };

  const requested = b.details.requested;
  const askConcierge = async () => {
    if (!concierge) return;
    const opt = chosen && 'depart' in chosen ? (chosen as TravelOption) : null;
    const stay = chosen && !('depart' in chosen) ? (chosen as StayOption) : null;
    const text = [
      `Hi ${concierge.name}! Can you book this for our trip "${trip.title}"?`,
      isTravel ? `${b.title}: ${from ?? ''} to ${to ?? ''}` : `${b.title}${stay ? `: ${stay.name}, ${stay.area}` : ''}`,
      date ? `${day(date)}${opt ? `, ${opt.depart} to ${opt.arrive} (${opt.title})` : ''}${b.kind === 'stay' && trip.end_date ? ` to ${day(trip.end_date)}` : ''}` : null,
      `${trip.travellers} ${trip.travellers === 1 ? 'person' : 'people'}${opt ? `, about ${inr(opt.price_per_person)} each` : stay ? `, ${stay.rooms} room${stay.rooms === 1 ? '' : 's'}, about ${inr(stay.price_per_night)} a night` : ''}`,
      `Trip: ${inviteLink(trip)}`,
      `– ${realName(me) || 'a friend'}`,
    ]
      .filter(Boolean)
      .join('\n');
    track('book_for_me_tapped', { kind: b.kind, again: !!requested });
    Linking.openURL(whatsappTo(concierge.number, text));
    try {
      await updateBooking(b.id, { details: { ...b.details, requested: { by: me, at: new Date().toISOString(), to: concierge.name } } });
      if (!requested) await postSystem(trip.id, me, `${realName(me) || 'Someone'} asked ${concierge.name} to book "${b.title}" on WhatsApp.`);
      refresh();
    } catch (e) {
      toast((e as Error).message);
    }
  };

  // A ticket added to something already booked fills in the details; a cost already recorded isn't added again.
  const booked = b.status === 'booked';
  const paid = booked && !!b.amount;
  const confirmBooked = async (source: string) => {
    const amt = paid ? 0 : Number(amount.replace(/[^\d.]/g, ''));
    setSaving(true);
    try {
      await updateBooking(b.id, {
        status: 'booked',
        status_source: source,
        ...(paid ? {} : { amount: amt || null, paid_by: amt ? payer : null }),
        details: { ...b.details, ticket: Object.keys(ticket).length ? ticket : b.details.ticket, booked_by: b.details.booked_by ?? me },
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
      toast(amt && split ? `Booked, and ${inr(amt)} added to expenses` : booked ? 'Ticket saved' : 'Marked as booked');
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
      setStage(booked ? 'idle' : 'asked');
      toast((e as Error).message);
    }
  };

  // Not booked after all: the ticket and what was paid come off. The cost stays in Money until someone removes it.
  const unbook = async () => {
    const before: Partial<Booking> = { title: b.title, status: b.status, status_source: b.status_source, amount: b.amount, paid_by: b.paid_by, details: b.details };
    const { ticket: _ticket, hotel: _hotel, booked_by: _by, ...details } = b.details;
    if (!(await save({ status: 'to_book', status_source: null, amount: null, paid_by: null, details }))) return;
    track('booking_unbooked', { kind: b.kind });
    setTicket({});
    setAmount('');
    toast({ text: b.amount ? `Back on the list. ${inr(b.amount)} is still in Money; remove it there if you got it back.` : 'Back on the list to book.', action: { label: 'Undo', onPress: () => save(before) } });
  };

  const tk = b.details.ticket as TicketFields | undefined;
  const planned = b.kind === 'stay' ? trip.start_date : mainLeg ? date : null;
  const verb = b.kind === 'stay' ? 'check in' : isBack ? 'head home' : 'leave';
  const paidLine = b.amount ? `${inr(b.amount)}${b.paid_by ? `, paid by ${b.paid_by === me ? 'you' : nameOf(b.paid_by)}` : ''}` : undefined;
  const offDay = booked && tk ? ticketCheck(tk.date, planned, verb) : null;

  const ticketButtons = canPost ? (
    <Row gap={8}>
      {b.details.hotel?.bookingId ? null : <Button label={stage === 'reading' ? 'Reading…' : tk ? 'Scan again' : 'Add ticket photo'} icon="scan" kind="secondary" small loading={stage === 'reading'} onPress={addPhoto} />}
      <Button label="Not booked" kind="ghost" small onPress={unbook} />
    </Row>
  ) : null;

  const checking = ticketCheck(ticket.date, planned, verb);
  const ticketForm =
    stage === 'check' || stage === 'manual' ? (
      <Card accent gap={10}>
        <T v="bodyStrong">{stage === 'check' ? 'Check your ticket' : 'Booking details'}</T>
        {stage === 'check' ? (
          <Notice icon="sparkles" tone="ai">
            Read from your photo by AI. Fix anything that&apos;s off. We don&apos;t keep the photo.
          </Notice>
        ) : null}
        {checking ? <Notice icon="alert" tone="warn">{checking}</Notice> : null}
        {FIELDS.map(([k, l]) => (
          <Field key={k} label={l} value={String(ticket[k] ?? '')} onChangeText={(v) => setTicket((t) => ({ ...t, [k]: v }))} />
        ))}
        {paid ? null : (
          <>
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
                {members.length === 1 ? 'Add to expenses' : `Add to expenses, split ${members.length} ways`}
              </T>
            </Row>
          </>
        )}
        <Button label={booked ? 'Save ticket' : 'Looks right'} loading={saving} grow={false} onPress={() => confirmBooked(stage === 'check' ? 'from a ticket photo' : 'added by hand')} />
        <Button label="Cancel" kind="ghost" grow={false} onPress={() => setStage('idle')} />
      </Card>
    ) : null;

  return (
    <Screen keyboard>
      <Back label="Bookings" href={`/trip/${trip.id}/bookings`} />
      <Row gap={10}>
        <T v="display" style={{ flex: 1, fontSize: 30, lineHeight: 32 }}>
          {bookingTitle(b).replace(' · ', ': ')}
        </T>
      </Row>
      <Status {...bookingStatus(b, nameOf)} />
      {!b.details.old && (when || b.details.note) ? (
        <T v="caption" c="textSecondary">
          {[when, b.details.note].filter(Boolean).join(', ')}
        </T>
      ) : null}

      {b.kind === 'stay' && b.status === 'to_book' && hotelsOn ? (
        <PressScale label="See hotels with photos" onPress={() => { track('stays_opened', { from: 'booking' }); router.push({ pathname: '/trip/[id]/stays', params: { id: trip.id, bid: b.id } } as never); }} style={[{ borderRadius: 10, overflow: 'hidden', backgroundColor: c.card }, { boxShadow: c.cardShadow } as object]}>
          <Photo place={trip.destination} theme={trip.theme} shade="bottom" style={{ height: 150 }}>
            <View style={{ position: 'absolute', top: 10, left: 10 }}>
              <Glass label="Real hotels, live prices" icon="bed" />
            </View>
            <View style={{ position: 'absolute', left: 14, right: 14, bottom: 12 }}>
              <T v="title" c="#FFFFFF">{`Find a stay in ${placeName(trip.destination) || 'town'}`}</T>
            </View>
          </Photo>
          <Row gap={8} style={{ padding: 14 }}>
            <T v="caption" c="textSecondary" style={{ flex: 1 }}>
              Photos, ratings and prices for your dates. Book right here.
            </T>
            <Icon name="chevron-right" size={18} color={c.link} />
          </Row>
        </PressScale>
      ) : null}

      {b.details.hotel ? (
        <Card pad={false} style={{ overflow: 'hidden' }}>
          <Photo uri={b.details.hotel.photo ?? null} place={b.details.hotel.photo ? null : trip.destination} theme={trip.theme} style={{ height: 140 }} />
          <View style={{ padding: 14, gap: 3 }}>
            <T v="bodyStrong">{b.details.hotel.name}</T>
            <T v="caption" c="textSecondary">
              {[b.details.hotel.room, cleanBoard(b.details.hotel.board), niceDates(b.details.when)].filter(Boolean).join(', ')}
            </T>
            {b.details.hotel.bookingId ? (
              <T v="caption" c="textSecondary" mask>
                {`Booking ID ${b.details.hotel.bookingId}${b.details.hotel.mode === 'sandbox' ? ', test booking' : ''}`}
              </T>
            ) : null}
          </View>
        </Card>
      ) : null}

      {(booked || b.details.old) && tk?.from && tk.to ? <Ticket kind={b.kind} t={tk} foot={paidLine} /> : null}
      {offDay ? <Notice icon="alert" tone="warn">{offDay}</Notice> : null}
      {booked && tk?.from && tk.to ? ticketButtons : null}

      {(booked || b.details.old) && !(tk?.from && tk.to) ? (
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
          ) : b.details.hotel || !booked ? null : (
            <T v="caption" c="textSecondary">
              Marked as booked. Add a ticket photo to keep the details here.
            </T>
          )}
          {paidLine ? (
            <T v="caption" c="textSecondary">
              {paidLine}
            </T>
          ) : null}
          {booked ? ticketButtons : null}
        </Card>
      ) : null}
      {booked ? ticketForm : null}
      {b.details.old ? <OldBooking b={b} /> : null}

      {allOptions.length && b.status === 'to_book' ? (
        <>
          <SectionTitle>{b.kind === 'stay' ? 'AI picks to compare' : `${placeName(from)} to ${placeName(to)}`}</SectionTitle>
          {modes.length > 1 ? (
            <Row gap={6} wrap>
              <Chip label={`All ${allOptions.length}`} selected={!modeFilter} onPress={() => setModeFilter(null)} />
              {modes.map((m) => (
                <Chip key={m} icon={kindIcon[m] ?? 'route'} label={`${MODE_NAME[m] ?? m} ${legs.filter((o) => o.mode === m).length}`} selected={modeFilter === m} onPress={() => setModeFilter(modeFilter === m ? null : m)} />
              ))}
            </Row>
          ) : null}
          {options.map((o, i) => {
            const sel = sameOption(chosen, o);
            const pick = canPost
              ? () => {
                  // Picking a train for "Getting there · <bus>" makes it a train booking; the title follows the pick.
                  const t = 'mode' in o ? (o as TravelOption) : null;
                  const switchMode = mainLeg && t && t.mode !== b.kind && TRAVEL_KINDS.includes(t.mode as never);
                  save(pickPatch(b, o));
                  track('option_chosen', { kind: b.kind, best: !!o.best, switched: !!switchMode });
                }
              : undefined;
            if ('depart' in o) {
              const t = o as TravelOption;
              return (
                <Card key={i} accent={sel} onPress={pick} gap={10} style={{ padding: 14 }}>
                  <Row gap={12}>
                    <View style={{ width: 40, height: 40, borderRadius: 8, backgroundColor: c.tag, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name={kindIcon[t.mode] ?? 'route'} size={20} color={c.tagText} />
                    </View>
                    <View style={{ flex: 1, gap: 1 }}>
                      <T v="bodyStrong" lines={2}>
                        {t.title}
                      </T>
                      <T v="caption" c="textSecondary">
                        {duration(t.duration)}
                      </T>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <T v="title">{inr(t.price_per_person)}</T>
                      <T v="caption" c="textSecondary">
                        each
                      </T>
                    </View>
                  </Row>
                  <Row gap={8}>
                    <T v="bodyStrong">{t.depart}</T>
                    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
                      <View style={{ width: 7, height: 7, borderRadius: 4, borderWidth: 1.5, borderColor: c.textSecondary }} />
                      <View style={{ flex: 1, height: 1.5, backgroundColor: c.border }} />
                      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.textSecondary }} />
                    </View>
                    <T v="bodyStrong">{t.arrive}</T>
                  </Row>
                  {t.note ? (
                    <T v="caption" c="textSecondary">
                      {t.note}
                    </T>
                  ) : null}
                  <Row between>
                    {t.best ? <Chip label="Best for your plan" icon="star" tag /> : <T v="label" c="textSecondary">{priceLabel(t)}</T>}
                    <T v="caption" c="textSecondary">{`${inr(t.price_per_person * Math.max(1, trip.travellers ?? 1))} for ${trip.travellers}`}</T>
                  </Row>
                  {t.best ? (
                    <T v="label" c="textSecondary" style={{ marginTop: -4 }}>
                      {priceLabel(t)}
                    </T>
                  ) : null}
                  {sel ? (
                    <Row gap={4}>
                      <Icon name="check" size={14} color={c.link} />
                      <T v="label" c="link">
                        Your pick
                      </T>
                    </Row>
                  ) : null}
                </Card>
              );
            }
            const st = o as StayOption;
            return (
              <Card key={i} accent={sel} onPress={pick} gap={3}>
                <Row between>
                  <T v="bodyStrong" style={{ flex: 1 }}>
                    {st.name}
                  </T>
                  <T v="bodyStrong">{inr(st.price_per_night)}</T>
                </Row>
                <T v="caption" c="textSecondary">
                  {`${st.kind}, ${st.area}, per night, ${st.rooms} room${st.rooms === 1 ? '' : 's'}`}
                </T>
                <Status kind="neutral" label="AI estimate. Check the live price." />
                {st.note ? (
                  <T v="caption" c="textSecondary">
                    {st.note}
                  </T>
                ) : null}
                {st.best ? <Chip label="Best fit for your plan" tag /> : null}
              </Card>
            );
          })}
          {canPost && (b.kind === 'stay' || mainLeg) && allOptions.length < 10 && !(modeFilter === 'train' && legs.some((o) => o.mode === 'train' && o.rail)) ? (
            <Button
              label={finding ? 'Finding more…' : b.kind === 'stay' ? 'Show more stays' : modeFilter ? `Show more ${(MODE_NAME[modeFilter] ?? modeFilter).toLowerCase()}` : 'Show more ways to go'}
              icon="sparkles"
              kind="secondary"
              grow={false}
              loading={finding}
              onPress={async () => {
                setFinding(true);
                try {
                  const r = await moreOptions(trip.id, b.kind === 'stay' ? 'stay' : isBack ? 'back' : 'there', modeFilter);
                  await refresh();
                  toast(r.added ? `Added ${r.added} more` : 'No new options found');
                } catch (e) {
                  toast((e as Error).message);
                } finally {
                  setFinding(false);
                }
              }}
            />
          ) : null}
          {canPost && trip.travellers > 1 && options.length >= 2 ? (
            openVote ? (
              <Card gap={6} onPress={() => router.push(`/trip/${trip.id}/chat` as never)}>
                <Row gap={8}>
                  <Icon name="poll" size={16} color={c.link} />
                  <T v="bodyStrong" style={{ flex: 1 }}>
                    The group is voting on this
                  </T>
                  <Icon name="chevron-right" size={16} color={c.mute} />
                </Row>
                <T v="caption" c="textSecondary">
                  {(() => {
                    const n = Object.keys((openVote.payload as { votes?: Record<string, number> }).votes ?? {}).length;
                    return `${n} of ${trip.travellers} voted so far. A planner picks the winner in the chat.`;
                  })()}
                </T>
              </Card>
            ) : (
              <Button
                label="Ask the group to vote"
                icon="poll"
                kind="secondary"
                grow={false}
                loading={asking}
                onPress={async () => {
                  setAsking(true);
                  try {
                    // The current pick first, then the first of each other way to go (a train beside the buses), then the rest, up to four.
                    const sorted = [...options].sort((x, y) => Number(y === chosen) - Number(x === chosen) || Number(!!y.best) - Number(!!x.best));
                    const modeOf = (o: (typeof options)[number]) => ('mode' in o ? (o as TravelOption).mode : 'stay');
                    const firsts = sorted.filter((o, i) => sorted.findIndex((x) => modeOf(x) === modeOf(o)) === i);
                    const ranked = [...firsts, ...sorted.filter((o) => !firsts.includes(o))].slice(0, 4);
                    const labels = ranked.map((o) =>
                      'depart' in o ? `${(o as TravelOption).title} · ${(o as TravelOption).depart} · ${inr((o as TravelOption).price_per_person)}` : `${(o as StayOption).name} · ${inr((o as StayOption).price_per_night)} a night`,
                    );
                    const q = b.kind === 'stay' ? 'Which stay should we book?' : isBack ? 'How should we get back?' : 'How should we get there?';
                    await createBookingPoll(b.id, q, labels, ranked);
                    track('booking_poll_created', { kind: b.kind, options: ranked.length });
                    router.push(`/trip/${trip.id}/chat` as never);
                  } catch (e) {
                    toast((e as Error).message);
                  } finally {
                    setAsking(false);
                  }
                }}
              />
            )
          ) : null}
        </>
      ) : null}

      {b.status === 'to_book' && canPost ? (
        <>
          <SectionTitle>Book it</SectionTitle>
          {links[0] ? (
            <PressScale label={`Book on ${links[0].name}`} onPress={() => openPartner(links[0].name, links[0].url)} style={{ backgroundColor: c.action, borderRadius: 10, paddingVertical: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Icon name="external-link" size={20} color={c.onAction} />
              <View style={{ flex: 1, gap: 1 }}>
                <T v="bodyStrong" c="onAction">{`Book on ${links[0].name}`}</T>
                <T v="caption" c="#FFFFFF">
                  {[isTravel ? `${placeName(from)} to ${placeName(to)}` : placeName(trip.destination), dateText, 'details copied for you'].filter(Boolean).join(', ')}
                </T>
              </View>
            </PressScale>
          ) : null}
          {concierge ? (
            <Card onPress={askConcierge} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
              <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: '#25D366', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="whatsapp" size={22} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1, gap: 1 }}>
                <T v="bodyStrong">{requested ? `Asked ${requested.to} ${ago(requested.at)}` : `Ask ${concierge.name} to book it`}</T>
                <T v="caption" c="textSecondary">
                  {requested ? 'Tap to send the details again on WhatsApp.' : `Sends the details on WhatsApp. ${concierge.name} books it and shares the ticket; pay back in Expenses.`}
                </T>
              </View>
              <Icon name="chevron-right" size={16} color={c.textSecondary} />
            </Card>
          ) : null}
          {links.slice(1).map((l) => (
            <Card key={l.name} onPress={() => openPartner(l.name, l.url)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1, gap: 1 }}>
                <T v="bodyStrong">{`Or open ${l.name}`}</T>
                <T v="caption" c="textSecondary">
                  {l.note}
                </T>
              </View>
              <Icon name="external-link" size={17} color={c.link} />
            </Card>
          ))}
          <Card gap={6}>
            <Row between>
              <T v="caption" c="textSecondary">
                Trip details to paste
              </T>
              <Pressable
                onPress={async () => {
                  await Clipboard.setStringAsync(details.join('\n'));
                  toast('Copied');
                }}
                accessibilityRole="button"
                hitSlop={8}>
                <Row gap={4}>
                  <Icon name="copy" size={14} color={c.link} />
                  <T v="label" c="link">
                    Copy
                  </T>
                </Row>
              </Pressable>
            </Row>
            {details.map((d) => (
              <T key={d} v="body">
                {d}
              </T>
            ))}
          </Card>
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

          {ticketForm}

          <Button label="We don't need this" kind="ghost" icon="x" grow={false} onPress={() => { save({ status: 'not_needed' }); track('booking_not_needed', { kind: b.kind }); }} />
        </>
      ) : null}

      {b.status === 'not_needed' && !b.details.old && canPost ? <Button label="We need it after all" kind="secondary" grow={false} onPress={() => save({ status: 'to_book' })} /> : null}
    </Screen>
  );
}

const MODE_NAME: Record<string, string> = { flight: 'Flights', train: 'Trains', bus: 'Buses', drive: 'Drive', cab: 'Cab' };
