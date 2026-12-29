import { router, useLocalSearchParams } from 'expo-router';
import { ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { Button, Chip, Col, Field, MAX_W, Row, Sheet, T, useToast } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import { useHeadRoom } from '@/lib/head';
import { applySuggestion, askTrip, postSystem, setTripDates, type Replan, replanTrip, sendFeedback, sendMessage, undoChange, updateBooking, updatePlan, updateProposal } from '@/lib/api';
import { track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { clock, day, inr, niceDates } from '@/lib/format';
import type { FitPick } from '@/lib/go';
import { type BookingPoll, decideBookingPoll, pickPatch } from '@/lib/group';
import { useGrow } from '@/lib/grow';
import { newId } from '@/lib/id';
import { useTrip } from '@/lib/trip';
import type { Change, Member, Message, PlanItem, Proposal, StayOption, TravelOption, Trip } from '@/lib/types';
import { useDictation } from '@/lib/voice';
import { closePoll, createDatePoll, createPoll, type DatePoll, type Poll, voteDates, votePoll } from '@/lib/extras';
import { dateChoices, rangeLabel } from '@/lib/dates';
import { isTouch } from '@/lib/window';
import { useTheme } from '@/theme';
import { type } from '@/theme/tokens';

const pointer = Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null;
// Tapping a switch or Send in the message box leaves the keyboard up: the box you type in keeps the focus.
const keepTyping = {
  onMouseDown: (e: { target: unknown; preventDefault: () => void }) => {
    if ((e.target as HTMLElement).tagName !== 'TEXTAREA') e.preventDefault();
  },
} as object;
/** A slip of paper lying on the page. */
const lift = (shadow: string) => ({ boxShadow: shadow }) as object;

// Group messages that read like a change to the plan ("make it 4 people", "let's go by train", "Gokarna instead").
const LOOKS_LIKE_CHANGE = /\b(change|make it|instead|switch|move|shift|add|remove|cancel|go by|by (bus|train|flight|car)|fly|people|of us|budget|cheaper|dates?|extend|another day|veg)\b/i;

export default function Chat() {
  const { trip } = useTrip();
  // The trip layout only shows this tab once the trip has loaded.
  return trip ? <ChatScreen /> : null;
}

function ChatScreen() {
  const params = useLocalSearchParams<{ ai?: string; q?: string; poll?: string; go?: string }>();
  const { trip: loaded, members, messages, bookings, me, nameOf, canPost, canEdit, refresh, putMessage, dropMessage } = useTrip();
  const trip = loaded!;
  const { profile } = useAuth();
  const { tight, max } = useHeadRoom();
  const insets = useSafeAreaInsets();
  const box = useRef<unknown>(null);
  const { c, trip: themeOf } = useTheme();
  const toast = useToast();
  const [text, setText] = useState(params.go ? '' : (params.q ?? ''));
  // Grows to four lines as you write.
  useGrow(box, text, 112);
  // Trip AI starts on when nobody else is in the trip yet: there's no one else to message.
  const [aiPick, setAi] = useState<boolean | null>(params.ai === '1' || !!params.q ? true : null);
  const ai = aiPick ?? members.length <= 1;
  const [priv, setPriv] = useState(false);
  // What Trip AI still has to answer, oldest first, each with its message and the newest answer there was when it was asked.
  const [open, setOpen] = useState<{ id: string; q: string; msg?: string; after?: string }[]>([]);
  const lastAnswer = [...messages].reverse().find((m) => m.kind === 'ai');
  // An answer can show up in the chat a moment before its request finishes: from then on it isn't thinking any more.
  const thinking = open.length > 1 || (open.length === 1 && !(lastAnswer && lastAnswer.id !== open[0].after && lastAnswer.payload?.asked === open[0].q.slice(0, 200)));
  const [slowFor, setSlowFor] = useState<string | null>(null);
  // The last question Trip AI couldn't answer, so it can be asked again without retyping.
  const [failed, setFailed] = useState<{ q: string; priv: boolean; msg: string; replan?: { r: Replan; mid?: string } } | null>(null);
  // A new place asked for in chat: the trip is being planned again.
  const [replanning, setReplanning] = useState<string | null>(null);
  // A message to the group that reads like a change to the plan, with Trip AI off: offer to hand it over.
  const [handOver, setHandOver] = useState<string | null>(null);
  // Your messages go out one after another, so they arrive in the order you wrote them.
  const line = useRef<Promise<unknown>>(Promise.resolve());
  // The ones for Trip AI go out when it is done with the one before. Two at once would both change the plan as it was, and
  // it reads the chat to answer: with the next one already there, it would act on that too, and then again in its turn.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const inTurn = (job: () => Promise<unknown>) => {
    queue.current = queue.current.then(job).catch(() => {});
  };
  // One that couldn't be sent: sent again, it keeps its id, so it can't end up in the chat twice.
  const unsent = useRef<{ id: string; body: string } | null>(null);
  // "Wrong?" on an AI answer opens a short report.
  const [report, setReport] = useState<Message | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pollOpen, setPollOpen] = useState(params.poll === '1');
  // ?poll=dates-<time> opens the date poll (the time lets the same link open it again).
  const [datesOpen, setDatesOpen] = useState(!!params.poll?.startsWith('dates'));
  const [seenPoll, setSeenPoll] = useState(params.poll ?? '');
  if ((params.poll ?? '') !== seenPoll) {
    setSeenPoll(params.poll ?? '');
    if (params.poll === '1') setPollOpen(true);
    if (params.poll?.startsWith('dates')) setDatesOpen(true);
  }
  const dictation = useDictation((heard) => setText((t) => (t ? `${t} ${heard}` : heard)));
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // You're with the newest message until you scroll up to read. While you're reading, new ones wait behind a button
  // instead of pulling the page away.
  const atEnd = useRef(true);
  const lastY = useRef(0);
  const [below, setBelow] = useState(false);
  const follow = () => {
    if (atEnd.current) scroll.current?.scrollToEnd({ animated: false });
  };
  // A new question passed in from another tab (this tab stays mounted).
  const [seenParams, setSeenParams] = useState(`${params.q ?? ''}|${params.ai ?? ''}`);
  if (`${params.q ?? ''}|${params.ai ?? ''}` !== seenParams) {
    setSeenParams(`${params.q ?? ''}|${params.ai ?? ''}`);
    if (params.q && !params.go) setText(params.q);
    if (params.ai === '1' || params.q) setAi(true);
  }
  // Sent from the ask bar on another tab: ask Trip AI straight away, once per send.
  const asked = useRef<string | null>(null);


  useEffect(() => {
    const t = setTimeout(() => {
      if (atEnd.current) scroll.current?.scrollToEnd({ animated: true });
      else setBelow(true);
    }, 60);
    return () => clearTimeout(t);
  }, [messages.length, thinking, failed]);

  // The free AI sometimes needs a minute when it's busy; say so instead of spinning silently.
  const onIt = thinking ? open[0].id : null;
  useEffect(() => {
    if (!onIt) return;
    const t = setTimeout(() => setSlowFor(onIt), 20_000);
    return () => clearTimeout(t);
  }, [onIt]);

  const theme = themeOf(trip.theme);

  const replan = (r: Replan, mid?: string) => {
    const where = r.destination ? `for ${r.destination}` : `from ${r.start_city}`;
    setFailed(null);
    setReplanning(where);
    return replanTrip(trip.id, r, mid)
      .then(() => {
        refresh();
        haptic.success();
        toast(`New plan ${where} is ready`);
      })
      .catch((e) => setFailed({ q: '', priv: false, msg: (e as Error).message, replan: { r, mid } }))
      .finally(() => setReplanning(null));
  };

  /** Shows that Trip AI is on it, until the id this gives back is cleared. */
  const wait = (q: string, msg?: string) => {
    const id = newId();
    setOpen((o) => [...o, { id, q, msg, after: lastAnswer?.id }]);
    return id;
  };
  const clear = (id: string) => setOpen((o) => o.filter((x) => x.id !== id));

  const answer = async (q: string, isPriv: boolean, id: string) => {
    let again: Replan | null | undefined;
    try {
      const out = await askTrip(trip.id, q, isPriv);
      refresh();
      if (out.landing === 'applied') haptic.applied();
      else if (out.landing === 'suggested' || out.landing === 'conflict') haptic.warning();
      again = out.replan;
    } catch (e) {
      setFailed({ q, priv: isPriv, msg: (e as Error).message });
    }
    clear(id);
    // The next message is about the new plan, so it waits for it.
    if (again) await replan(again);
  };
  const ask = (q: string, isPriv: boolean) => {
    setFailed(null);
    setHandOver(null);
    const id = wait(q);
    inTurn(() => answer(q, isPriv, id));
  };

  // One-tap questions and changes, so nobody has to type the common ones.
  const last = messages[messages.length - 1];
  const lastHasChoices = last?.kind === 'ai' && !!last.payload?.choices?.length;
  const req = (trip.request ?? {}) as { food?: string; modes?: string[] };
  const thereMode = (trip.plan?.getting_there ?? []).find((o) => o.best)?.mode ?? trip.plan?.getting_there?.[0]?.mode;
  const quick: { label: string; ask: string; icon: 'rupee' | 'train' | 'bus' | 'leaf' | 'cloud' | 'luggage' | 'map-pin' }[] = [
    { label: 'Cheaper stay', ask: 'Show us a cheaper stay', icon: 'rupee' },
    thereMode === 'train' ? { label: 'Go by bus', ask: 'Can we go by bus instead?', icon: 'bus' } : { label: 'Go by train', ask: 'Can we go by train instead?', icon: 'train' },
    ...(req.food === 'veg' ? [] : [{ label: 'Veg food', ask: 'Make the food vegetarian', icon: 'leaf' as const }]),
    { label: 'Weather', ask: 'What will the weather be like on our dates?', icon: 'cloud' },
    { label: 'What to pack', ask: 'What should we pack for this trip?', icon: 'luggage' },
    { label: 'More to do', ask: 'What else is worth doing nearby?', icon: 'map-pin' },
  ];

  const send = async (typed?: string) => {
    const body = (typed ?? text).trim();
    if (!body) return;
    const isAi = typed ? true : ai || /^@trip\b/i.test(body);
    // Private only while the Trip AI switch shows "Only me"; an @trip message with the switch off goes to everyone.
    const isPriv = ai && priv;
    // It's in the chat at once and the box is free for the next one; "Sending" shows until the server has it.
    const id = unsent.current?.body === body ? unsent.current.id : newId();
    unsent.current = null;
    atEnd.current = true;
    putMessage({ id, trip_id: trip.id, user_id: me, kind: 'user', body, payload: null, visible_to: isPriv ? me : null, created_at: new Date().toISOString(), pending: true });
    if (!typed) setText('');
    setFailed(null);
    setHandOver(null);
    /** True when the server has it. */
    const deliver = async () => {
      const turn = line.current.then(() => sendMessage(trip.id, me, body, isPriv ? me : null, id));
      line.current = turn.catch(() => {});
      try {
        putMessage(await turn);
      } catch (e) {
        if (dropMessage(id)) {
          unsent.current = { id, body };
          // Back in the box, so nothing you wrote is lost.
          if (!typed) setText((t) => (t.trim() ? `${body} ${t}` : body));
          toast((e as Error).message);
          return false;
        }
      }
      track('chat_sent', { ai: isAi, private: isPriv });
      return true;
    };
    if (isAi) {
      const q = body.replace(/^@trip\s*/i, '');
      const waiting = wait(q, id);
      // The keyboard steps aside, so there's room for the answer.
      if (isTouch()) (box.current as { blur?: () => void } | null)?.blur?.();
      inTurn(async () => {
        if (await deliver()) await answer(q, isPriv, waiting);
        else clear(waiting);
      });
    } else if ((await deliver()) && LOOKS_LIKE_CHANGE.test(body)) setHandOver(body);
  };
  useEffect(() => {
    if (!params.go || !params.q || asked.current === params.go) return;
    asked.current = params.go;
    send(params.q);
    // send reads the latest state; this runs once per ask-bar send
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.go, params.q]);


  const applyProposal = async (m: Message) => {
    const p = m.payload as Proposal;
    if (!trip.plan || !trip.plan.days[p.day_index]) return toast('That day is no longer in the plan.');
    const plan = JSON.parse(JSON.stringify(trip.plan));
    const old: PlanItem[] = plan.days[p.day_index].items;
    plan.days[p.day_index].items = p.items;
    try {
      await updatePlan(trip.id, plan);
      await updateProposal(m.id, { ...p, status: 'applied', applied_by: me, old_items: old });
      await postSystem(trip.id, me, `${profile?.name || 'A planner'} changed ${day(plan.days[p.day_index].date) || 'the plan'}: ${p.summary}`);
      track('proposal_applied');
      toast({
        text: 'Plan updated',
        action: {
          label: 'Undo',
          onPress: async () => {
            const back = JSON.parse(JSON.stringify(plan));
            back.days[p.day_index].items = old;
            await updatePlan(trip.id, back);
            await updateProposal(m.id, { ...p, status: 'undone', old_items: old });
            track('proposal_undone');
          },
        },
      });
    } catch (e) {
      toast((e as Error).message);
    }
  };

  // New-style changes run on the server, which also keeps the record used for Undo.
  const applyV2 = async (m: Message) => {
    setBusyId(m.id);
    try {
      const out = await applySuggestion(m.id);
      const again = out.replan;
      if (again) {
        // Anything asked meanwhile is about the new plan, so it waits its turn too.
        inTurn(() => replan(again, out.message_id));
        return;
      }
      await refresh();
      haptic.applied();
      toast('Plan updated');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusyId(null);
    }
  };
  const undoV2 = async (m: Message) => {
    if (!m.payload?.op_id) return;
    setBusyId(m.id);
    try {
      await undoChange(m.payload.op_id);
      await refresh();
      haptic.select();
      toast('Change undone');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const dismiss = async (m: Message) => {
    await updateProposal(m.id, { ...(m.payload as Proposal), status: 'dismissed' });
    track('proposal_dismissed');
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.page, paddingTop: tight }}>
      <View style={{ flex: 1 }}>
      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 20, width: '100%', maxWidth: max ?? MAX_W, alignSelf: 'center' }}
        scrollEventThrottle={100}
        onScroll={(e) => {
          const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
          // Only scrolling up leaves the end; a card growing below the last line doesn't.
          if (contentOffset.y + layoutMeasurement.height > contentSize.height - 60) atEnd.current = true;
          else if (contentOffset.y < lastY.current - 2) atEnd.current = false;
          lastY.current = contentOffset.y;
          if (atEnd.current && below) setBelow(false);
        }}
        onLayout={follow}
        onContentSizeChange={follow}>
        {messages.length === 0 ? (
          <View style={{ backgroundColor: c.card, borderRadius: 10, padding: 14, gap: 6 }}>
            <Row gap={6}>
              <Icon name="sparkles" size={15} color={c.aiIcon} />
              <T v="bodyStrong">Your trip chat</T>
            </Row>
            <T v="caption" c="textSecondary">
              Talk with everyone here. Switch on Trip AI to ask about places, stays and travel, or to change the plan.
            </T>
          </View>
        ) : null}
        {messages.map((m, i) =>
          m.kind === 'poll' ? (
            (m.payload as { type?: string } | null)?.type === 'dates' ? (
              <DatePollCard key={m.id} m={m} me={me} trip={trip} members={members} who={nameOf(m.user_id)} nameOf={nameOf} canVote={canPost} canEdit={canEdit} canClose={m.user_id === me || canEdit} />
            ) : (
              <PollCard
                key={m.id}
                m={m}
                me={me}
                who={nameOf(m.user_id)}
                nameOf={nameOf}
                canVote={canPost}
                canClose={m.user_id === me || canEdit}
                onDecide={
                  canEdit && (m.payload as { type?: string } | null)?.type === 'booking'
                    ? async (i) => {
                        const p = m.payload as unknown as BookingPoll;
                        const b = bookings.find((x) => x.id === p.booking_id);
                        if (!b) throw new Error('That booking was removed');
                        if (b.status !== 'to_book') throw new Error('This is already booked');
                        await updateBooking(b.id, pickPatch(b, p.picks[i] as TravelOption | StayOption));
                        await decideBookingPoll(m.id, i);
                        track('booking_poll_decided');
                        await refresh();
                      }
                    : undefined
                }
              />
            )
          ) : m.payload?.v === 2 && (m.kind === 'action' || m.kind === 'proposal') ? (
            <ChangeCard
              key={m.id}
              m={m}
              me={me}
              who={nameOf(m.payload.requested_by ?? m.user_id)}
              canEdit={canEdit}
              busy={busyId === m.id}
              onApply={() => applyV2(m)}
              onUndo={() => undoV2(m)}
              onDismiss={() => dismiss(m)}
              onView={() => router.push(`/trip/${trip.id}/${viewFor(m.payload?.changes ?? [])}` as never)}
            />
          ) : (
            <Bubble
              key={m.id}
              m={m}
              me={me}
              name={nameOf(m.user_id)}
              accent={theme.accent}
              canEdit={canEdit}
              latest={i === messages.length - 1 || (i === messages.length - 2 && messages[i + 1].kind !== 'user')}
              queued={m.pending && (!!replanning || open.findIndex((o) => o.msg === m.id) > 0)}
              onChoice={canPost && !thinking ? (q) => send(q) : undefined}
              onApply={() => applyProposal(m)}
              onDismiss={() => dismiss(m)}
              onFlag={() => {
                track('ai_flagged', { message_id: m.id });
                setReport(m);
              }}
            />
          ),
        )}
        {handOver && !thinking ? (
          <View style={{ alignSelf: 'flex-start', maxWidth: '88%', backgroundColor: c.ai, borderRadius: 10, borderBottomLeftRadius: 4, padding: 12, gap: 8 }}>
            <T v="body">{`That went to the group. Want Trip AI to ${/\?\s*$/.test(handOver) && !/\b(can|could|let'?s)\b/i.test(handOver) ? 'answer it' : 'make the change in the plan'}?`}</T>
            <Row gap={8}>
              <Button
                label="Ask Trip AI"
                icon="sparkles"
                small
                grow={false}
                onPress={() => {
                  const q = handOver;
                  setAi(true);
                  ask(q, false);
                }}
              />
              <Button label="No" kind="ghost" small grow={false} onPress={() => setHandOver(null)} />
            </Row>
          </View>
        ) : null}
        {replanning ? (
          <Row gap={8} style={{ alignSelf: 'flex-start', maxWidth: '88%', backgroundColor: c.ai, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 12 }}>
            <ActivityIndicator size="small" color={c.aiIcon} />
            <T v="caption" c="textSecondary" style={{ flexShrink: 1 }}>
              {`Making a new plan ${replanning}: days, ways to travel and stays. This takes up to a minute.`}
            </T>
          </Row>
        ) : null}
        {thinking && !replanning ? (
          <Row gap={8} style={{ alignSelf: 'flex-start', maxWidth: '88%', backgroundColor: c.ai, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 12 }}>
            <ActivityIndicator size="small" color={c.aiIcon} />
            <T v="caption" c="textSecondary" style={{ flexShrink: 1 }}>
              {slowFor === onIt ? 'Still working on it. The free AI is busy right now, so this can take a minute.' : 'Trip AI is thinking…'}
            </T>
          </Row>
        ) : failed && !thinking ? (
          <View style={{ alignSelf: 'flex-start', maxWidth: '88%', backgroundColor: c.ai, borderRadius: 10, borderBottomLeftRadius: 4, padding: 12, gap: 8 }}>
            <Row gap={5}>
              <Icon name="alert" size={13} color={c.aiIcon} />
              <T v="label" c="textSecondary" lines={2} mask style={{ flexShrink: 1 }}>
                {`Trip AI couldn’t answer${failed.q ? ` “${failed.q}”` : ''}`}
              </T>
            </Row>
            <T v="body">{failed.msg}</T>
            <Row>
              <Button label="Try again" icon="refresh" small grow={false} onPress={() => (failed.replan ? replan(failed.replan.r, failed.replan.mid) : ask(failed.q, failed.priv))} />
            </Row>
          </View>
        ) : null}
      </ScrollView>
      {below ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 10, alignItems: 'center', pointerEvents: 'box-none' }}>
          <Chip selected label="New message" icon="arrow-down" onPress={() => scroll.current?.scrollToEnd({ animated: true })} />
        </View>
      ) : null}
      </View>

      {canPost ? (
        <View style={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: 12 + insets.bottom, gap: 8, backgroundColor: c.card, borderTopWidth: 1, borderTopColor: c.border, alignItems: 'center' }}>
          <View style={{ width: '100%', maxWidth: 620, gap: 8 }} {...keepTyping}>
          {ai && !text.trim() && !thinking && !replanning && !last?.pending && !lastHasChoices ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} accessibilityLabel="Quick questions for Trip AI">
              {quick.map((q) => (
                <Chip
                  key={q.label}
                  label={q.label}
                  icon={q.icon}
                  onPress={() => {
                    track('ai_quick_tapped', { label: q.label });
                    send(q.ask);
                  }}
                />
              ))}
            </ScrollView>
          ) : null}
          <Row gap={6}>
            <Toggle on={ai} icon="sparkles" label="Trip AI" onPress={() => setAi(!ai)} />
            {ai ? <Toggle on={priv} icon="lock" label="Only me" onPress={() => setPriv((v) => !v)} /> : <Toggle on={false} icon="poll" label="Poll" onPress={() => setPollOpen(true)} />}
            <T v="caption" c="textSecondary" style={{ flex: 1, textAlign: 'right' }} lines={1}>
              {ai ? (priv ? 'Only you see the answer' : 'Everyone sees the answer') : 'Message the group'}
            </T>
          </Row>
          <Row gap={8} style={{ alignItems: 'flex-end' }}>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', backgroundColor: c.tint, borderRadius: 10, borderWidth: 1.5, borderColor: ai ? c.sun : 'transparent', paddingHorizontal: 14 }}>
              <TextInput
                ref={box as never}
                value={text}
                onChangeText={setText}
                placeholder={dictation.listening ? 'Listening…' : ai ? 'Ask, or tell it what to change' : 'Message, or start with @trip'}
                placeholderTextColor={c.textSecondary}
                multiline
                rows={1}
                enterKeyHint="send"
                onKeyPress={(e) => {
                  // Enter sends; with Shift it starts a new line. Not while a word is still being put together (Hindi, Kannada…).
                  const ev = e.nativeEvent as { key: string; shiftKey?: boolean; isComposing?: boolean };
                  if (Platform.OS !== 'web' || ev.key !== 'Enter' || ev.shiftKey || ev.isComposing) return;
                  (e as unknown as { preventDefault?: () => void }).preventDefault?.();
                  send();
                }}
                style={[type.body, { flex: 1, minWidth: 0, color: c.text, paddingVertical: 10, outlineStyle: 'none' } as object]}
              />
              {dictation.available ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={dictation.listening ? 'Stop listening' : 'Speak your message'}
                  onPress={dictation.listening ? dictation.stop : dictation.start}
                  hitSlop={8}
                  style={[{ padding: 4, marginBottom: 8, borderRadius: 10, backgroundColor: dictation.listening ? c.selected : 'transparent' }, pointer]}>
                  <Icon name="microphone" size={18} color={dictation.listening ? c.onSelected : c.textSecondary} />
                </Pressable>
              ) : null}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Send" onPress={() => send()} disabled={!text.trim()} style={[{ width: 44, height: 44, borderRadius: 22, backgroundColor: text.trim() ? c.action : c.sunken, alignItems: 'center', justifyContent: 'center' }, pointer]}>
              <Icon name="arrow-up" size={20} color={text.trim() ? '#FFFFFF' : c.textSecondary} />
            </Pressable>
          </Row>
          </View>
        </View>
      ) : (
        <View style={{ padding: 14, backgroundColor: c.page }}>
          <T v="caption" c="textSecondary" center>
            You&apos;re a viewer in this trip, so you can read the chat but not post.
          </T>
        </View>
      )}
      <NewPoll
        visible={pollOpen}
        tripId={trip.id}
        onClose={() => setPollOpen(false)}
        onMade={() => toast('Poll posted')}
        onDates={() => {
          setPollOpen(false);
          setDatesOpen(true);
        }}
      />
      <NewDatePoll visible={datesOpen} trip={trip} onClose={() => setDatesOpen(false)} onMade={() => toast('Date poll posted. Share the invite so everyone can answer.')} />
      <ReportSheet m={report} tripId={trip.id} onClose={() => setReport(null)} onSent={() => toast('Thanks. We read every report and use them to fix Trip AI.')} />
    </View>
  );
}

function NewPoll({ visible, tripId, onClose, onMade, onDates }: { visible: boolean; tripId: string; onClose: () => void; onMade: () => void; onDates: () => void }) {
  const [q, setQ] = useState('');
  const [opts, setOpts] = useState(['', '']);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const close = () => {
    setQ('');
    setOpts(['', '']);
    setErr('');
    onClose();
  };
  const filled = opts.map((o) => o.trim()).filter(Boolean);
  return (
    <Sheet visible={visible} onClose={close} title="Ask the group">
      <Field value={q} onChangeText={setQ} placeholder="Which stay should we book?" maxLength={140} />
      <Row gap={6} wrap>
        <Chip label="Which dates work?" icon="calendar" onPress={onDates} />
        {['Which stay?', 'Train or bus?'].map((s) => (
          <Chip key={s} label={s} onPress={() => setQ(s)} />
        ))}
      </Row>
      {opts.map((o, i) => (
        <Field key={i} value={o} onChangeText={(v) => setOpts((x) => x.map((y, j) => (j === i ? v : y)))} placeholder={`Choice ${i + 1}`} maxLength={60} />
      ))}
      {opts.length < 6 ? <Button label="Add a choice" icon="plus" kind="ghost" grow={false} onPress={() => setOpts((x) => [...x, ''])} /> : null}
      {err ? (
        <T v="caption" c="danger">
          {err}
        </T>
      ) : null}
      <Button
        label="Post poll"
        grow={false}
        loading={busy}
        disabled={q.trim().length < 3 || filled.length < 2}
        onPress={async () => {
          setBusy(true);
          try {
            await createPoll(tripId, q.trim(), filled);
            track('poll_created', { options: filled.length });
            close();
            onMade();
          } catch (e) {
            setErr((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      />
    </Sheet>
  );
}

/** Offers date ranges the length of the trip (and long weekends); the planner ticks the ones to ask about. */
function NewDatePoll({ visible, trip, onClose, onMade }: { visible: boolean; trip: Trip; onClose: () => void; onMade: () => void }) {
  const { c } = useTheme();
  const choices = dateChoices(trip.start_date, trip.end_date);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const key = (x: { start: string; end: string }) => `${x.start}|${x.end}`;
  // The trip's own dates and the next two options start ticked.
  const sel = picked ?? choices.slice(0, 3).map(key);
  const close = () => {
    setPicked(null);
    setErr('');
    onClose();
  };
  const toggle = (k: string) => setPicked(sel.includes(k) ? sel.filter((x) => x !== k) : sel.length >= 6 ? sel : [...sel, k]);
  return (
    <Sheet visible={visible} onClose={close} title="Which dates work?">
      <T v="caption" c="textSecondary">
        Pick up to 6 options. Everyone ticks all the dates they can make, and you move the trip to the one that works for most.
      </T>
      <Col gap={6}>
        {choices.map((x) => {
          const k = key(x);
          const on = sel.includes(k);
          return (
            <Pressable
              key={k}
              accessibilityRole="checkbox"
              aria-checked={on}
              accessibilityLabel={`${x.label}${x.note ? `, ${x.note}` : ''}`}
              onPress={() => toggle(k)}
              style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 8, borderWidth: on ? 2 : 1, borderColor: on ? c.link : c.border, backgroundColor: c.card }, pointer]}>
              <View style={{ width: 20, height: 20, borderRadius: 4, borderWidth: on ? 0 : 1.5, borderColor: c.borderStrong, backgroundColor: on ? c.link : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                {on ? <Icon name="check" size={14} color={c.onSelected} /> : null}
              </View>
              <T v="body" style={{ flex: 1 }}>
                {x.label}
              </T>
              {x.note ? (
                <T v="label" c="textSecondary">
                  {x.note}
                </T>
              ) : null}
            </Pressable>
          );
        })}
      </Col>
      {err ? (
        <T v="caption" c="danger">
          {err}
        </T>
      ) : null}
      <Button
        label={sel.length < 2 ? 'Pick at least 2' : `Ask the group (${sel.length} options)`}
        grow={false}
        loading={busy}
        disabled={sel.length < 2}
        onPress={async () => {
          setBusy(true);
          setErr('');
          try {
            const ranges = choices.filter((x) => sel.includes(key(x))).map((x) => ({ start: x.start, end: x.end, label: x.note === 'Current dates' ? x.label : x.note ? `${x.label} (${x.note.replace(' long weekend', '')})` : x.label }));
            await createDatePoll(trip.id, ranges);
            track('date_poll_created', { options: ranges.length });
            close();
            onMade();
          } catch (e) {
            setErr((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      />
    </Sheet>
  );
}

/** Everyone ticks every range they can make; the one most can make is marked, and a planner moves the trip to it. */
function DatePollCard({ m, me, trip, members, who, nameOf, canVote, canEdit, canClose }: { m: Message; me: string; trip: Trip; members: Member[]; who: string; nameOf: (id: string | null) => string; canVote: boolean; canEdit: boolean; canClose: boolean }) {
  const { c } = useTheme();
  const toast = useToast();
  const [moving, setMoving] = useState(false);
  const p = m.payload as unknown as DatePoll;
  // Your tap counts straight away; the server's answer takes over when it arrives.
  const sent = useMemo(() => p.votes?.[me] ?? [], [p.votes, me]);
  const [tapped, setTapped] = useState<{ v: number[]; was: string } | null>(null);
  const mine = tapped && tapped.was === sent.join() ? tapped.v : sent;
  const votes = [...Object.entries(p.votes ?? {}).filter(([u, v]) => u !== me && Array.isArray(v) && v.length), ...(mine.length ? [[me, mine] as [string, number[]]] : [])];
  const counts = p.options.map((_, i) => votes.filter(([, v]) => v.includes(i)).length);
  const top = Math.max(0, ...counts);
  // Ties go to the soonest option.
  const best = top > 0 ? counts.indexOf(top) : -1;
  const bestRange = best >= 0 ? p.ranges[best] : null;
  const isCurrent = (i: number) => p.ranges[i]?.start === trip.start_date && p.ranges[i]?.end === trip.end_date;
  const voters = members.filter((x) => x.role !== 'viewer');
  const waiting = voters.filter((x) => !(x.user_id === me ? mine : (p.votes?.[x.user_id] ?? [])).length).map((x) => (x.user_id === me ? 'you' : nameOf(x.user_id)));
  // People going who haven't joined the app yet can't vote, but they still count.
  const notJoined = Math.max(0, (trip.travellers ?? 0) - voters.length);
  const outOf = Math.max(votes.length, voters.length + notJoined);
  const toggle = async (i: number) => {
    const next = mine.includes(i) ? mine.filter((x) => x !== i) : [...mine, i];
    setTapped({ v: next, was: sent.join() });
    haptic.select();
    try {
      await voteDates(m.id, next);
      track('date_poll_voted', { picked: next.length });
    } catch (e) {
      setTapped(null);
      toast((e as Error).message);
    }
  };
  const move = async () => {
    if (!bestRange) return;
    setMoving(true);
    try {
      await setTripDates(trip.id, bestRange.start, bestRange.end, m.id);
      toast(`Trip moved to ${rangeLabel(bestRange.start, bestRange.end)}`);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setMoving(false);
    }
  };
  return (
    <View style={[{ backgroundColor: c.card, borderRadius: 10, padding: 13, gap: 8, maxWidth: '92%' }, lift(c.cardShadow)]}>
      <Row gap={6}>
        <Icon name="calendar" size={14} color={c.link} />
        <T v="caption" c="textSecondary">{`${m.user_id === me ? 'You' : who} asked${p.closed ? ', closed' : ''}`}</T>
      </Row>
      <T v="bodyStrong">{p.question}</T>
      {!p.closed && canVote ? (
        <T v="label" c="textSecondary">
          Tick every option you can make.
        </T>
      ) : null}
      {p.options.map((o, i) => {
        const n = counts[i];
        const on = mine.includes(i);
        const chosen = p.closed && p.chosen === i;
        const lead = !p.closed && i === best;
        const names = votes.filter(([, v]) => v.includes(i)).map(([u]) => (u === me ? 'you' : nameOf(u)));
        return (
          <Pressable
            key={i}
            accessibilityRole="checkbox"
            aria-checked={on}
            accessibilityLabel={`${o}, ${n} can make it`}
            disabled={!canVote || p.closed}
            onPress={() => toggle(i)}
            style={{ borderRadius: 8, borderWidth: on || chosen ? 2 : 1, borderColor: chosen ? c.success : on ? c.link : c.border, paddingVertical: 9, paddingHorizontal: 12, gap: 3, backgroundColor: lead || chosen ? c.tag : 'transparent' }}>
            <Row gap={8}>
              <View style={{ width: 18, height: 18, borderRadius: 4, borderWidth: on ? 0 : 1.5, borderColor: c.borderStrong, backgroundColor: on ? c.link : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                {on ? <Icon name="check" size={12} color={c.onSelected} /> : null}
              </View>
              <T v="body" style={{ flex: 1 }}>
                {o}
              </T>
              <T v="caption" c={lead || chosen ? 'text' : 'textSecondary'}>
                {votes.length ? `${n} of ${outOf}` : ''}
              </T>
            </Row>
            {chosen || lead || isCurrent(i) ? (
              <T v="label" c={chosen && isCurrent(i) ? 'success' : 'textSecondary'} style={{ marginLeft: 26 }}>
                {[chosen ? (isCurrent(i) ? 'Trip moved to these dates' : 'Picked earlier') : lead ? 'Works for the most people' : null, isCurrent(i) && !chosen ? 'Current dates' : null].filter(Boolean).join(', ')}
              </T>
            ) : null}
            {names.length ? (
              <T v="label" c="textSecondary" style={{ marginLeft: 26 }}>
                {names.join(', ')}
              </T>
            ) : null}
          </Pressable>
        );
      })}
      {!p.closed ? (
        <T v="label" c="textSecondary">
          {[
            waiting.length ? `Waiting on ${waiting.slice(0, 4).join(', ')}${waiting.length > 4 ? ` and ${waiting.length - 4} more` : ''}.` : null,
            notJoined ? `${notJoined} more going ${notJoined === 1 ? "hasn't" : "haven't"} joined yet. Share the invite so they can answer.` : null,
            !waiting.length && !notJoined ? 'Everyone has answered.' : null,
          ]
            .filter(Boolean)
            .join(' ')}
        </T>
      ) : null}
      {!p.closed && canEdit && bestRange && best >= 0 && !isCurrent(best) ? (
        <Button label={`Move trip to ${rangeLabel(bestRange.start, bestRange.end)}`} icon="calendar" small grow={false} loading={moving} onPress={move} />
      ) : null}
      {!p.closed && canClose ? (
        <Row between>
          <T v="label" c="textSecondary" style={{ flex: 1 }}>
            {bestRange && best >= 0 && isCurrent(best) ? 'Most of you can make the current dates.' : ''}
          </T>
          <Button
            label="Close poll"
            kind="ghost"
            small
            grow={false}
            onPress={async () => {
              try {
                await closePoll(m.id);
              } catch (e) {
                toast((e as Error).message);
              }
            }}
          />
        </Row>
      ) : null}
    </View>
  );
}

/** A group vote; everyone sees the counts move as people vote. */
function PollCard({ m, me, who, nameOf, canVote, canClose, onDecide }: { m: Message; me: string; who: string; nameOf: (id: string | null) => string; canVote: boolean; canClose: boolean; onDecide?: (i: number) => Promise<void> }) {
  const [deciding, setDeciding] = useState(false);
  const { c } = useTheme();
  const toast = useToast();
  const p = m.payload as unknown as Poll;
  // Your tap counts straight away; the server's answer takes over when it arrives.
  const sent = p.votes?.[me] ?? null;
  const [tapped, setTapped] = useState<{ v: number | null; was: number | null } | null>(null);
  const mine = tapped && tapped.was === sent ? tapped.v : sent;
  const votes = [...Object.entries(p.votes ?? {}).filter(([u]) => u !== me), ...(mine === null ? [] : [[me, mine] as [string, number]])];
  const counts = p.options.map((_, i) => votes.filter(([, v]) => v === i).length);
  const top = Math.max(0, ...counts);
  // The three trips that fit everyone: when, and about how much.
  const trips = (p as { picks?: FitPick[] }).picks;
  const vote = async (i: number) => {
    const v = mine === i ? null : i;
    setTapped({ v, was: sent });
    haptic.select();
    try {
      await votePoll(m.id, v);
      track('poll_voted');
    } catch (e) {
      setTapped(null);
      toast((e as Error).message);
    }
  };
  return (
    <View style={[{ backgroundColor: c.card, borderRadius: 10, padding: 13, gap: 8, maxWidth: '92%' }, lift(c.cardShadow)]}>
      <Row gap={6}>
        <Icon name="poll" size={14} color={c.link} />
        <T v="caption" c="textSecondary">{`${m.user_id === me ? 'You' : who} asked${(p as { type?: string }).type === 'booking' ? ' the group to vote' : ''}${p.closed ? ', closed' : ''}`}</T>
      </Row>
      <T v="bodyStrong">{p.question}</T>
      {p.options.map((o, i) => {
        const n = counts[i];
        const pct = votes.length ? Math.round((n / votes.length) * 100) : 0;
        const chosen = mine === i;
        const names = votes.filter(([, v]) => v === i).map(([u]) => (u === me ? 'you' : nameOf(u)));
        return (
          <Pressable
            key={i}
            accessibilityRole="button"
            aria-pressed={chosen}
            accessibilityLabel={`${o.replace(/ · /g, ', ')}, ${n} ${n === 1 ? 'vote' : 'votes'}`}
            disabled={!canVote || p.closed}
            onPress={() => vote(i)}
            style={{ borderRadius: 8, borderWidth: chosen ? 2 : 1, borderColor: chosen ? c.link : c.border, overflow: 'hidden' }}>
            <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct}%`, backgroundColor: (p as { decided?: number }).decided === i || ((p as { decided?: number }).decided == null && p.closed && n === top && n > 0) ? c.tag : c.sunken }} />
            <Row between style={{ paddingVertical: 9, paddingHorizontal: 12 }}>
              <Row gap={6} style={{ flex: 1 }}>
                {chosen ? <Icon name="check" size={14} color={c.link} /> : null}
                <T v="body" style={{ flex: 1 }}>
                  {o.replace(/ · /g, ', ')}
                </T>
              </Row>
              <T v="caption" c="textSecondary">
                {votes.length ? `${n} (${pct}%)` : ''}
              </T>
            </Row>
            {trips?.[i] ? (
              <T v="caption" c="textSecondary" style={{ paddingHorizontal: 12, paddingBottom: 7, marginTop: -6 }}>
                {`${rangeLabel(trips[i].start, trips[i].end)}, about ${inr(trips[i].cost)} each`}
              </T>
            ) : null}
            {names.length ? (
              <T v="label" c="textSecondary" style={{ paddingHorizontal: 12, paddingBottom: 7, marginTop: -4 }}>
                {names.join(', ')}
              </T>
            ) : null}
          </Pressable>
        );
      })}
      <Row between>
        <T v="label" c="textSecondary">
          {votes.length ? `${votes.length} ${votes.length === 1 ? 'vote' : 'votes'}${!p.closed && canVote ? (mine === null ? '. Tap yours' : '. Tap again to take it back') : ''}` : 'No votes yet'}
        </T>
        {canClose && !p.closed ? (
          <Button
            label="Close poll"
            kind="ghost"
            small
            grow={false}
            onPress={async () => {
              try {
                await closePoll(m.id);
              } catch (e) {
                toast((e as Error).message);
              }
            }}
          />
        ) : null}
      </Row>
      {(() => {
        const decided = (p as { decided?: number }).decided;
        if (decided != null)
          return (
            <Row gap={6}>
              <Icon name="check" size={14} color={c.success} />
              <T v="label" c="success" style={{ flex: 1 }}>
                {`Going with ${p.options[decided]}`}
              </T>
            </Row>
          );
        if (!onDecide || p.closed || !votes.length) return null;
        const tied = counts.map((n, i) => (n === top ? i : -1)).filter((i) => i >= 0);
        const go = async (i: number) => {
          setDeciding(true);
          try {
            await onDecide(i);
          } catch (e) {
            toast((e as Error).message);
          } finally {
            setDeciding(false);
          }
        };
        return tied.length === 1 ? (
          <Button label={`Go with ${p.options[tied[0]].split(' · ')[0]}`} small grow={false} loading={deciding} onPress={() => go(tied[0])} />
        ) : (
          <Col gap={6}>
            <T v="label" c="textSecondary">
              {`It's a tie. As a planner, you pick:`}
            </T>
            <Row gap={6} wrap>
              {tied.map((i) => (
                <Chip key={i} label={p.options[i].split(' · ')[0]} onPress={deciding ? undefined : () => go(i)} />
              ))}
            </Row>
          </Col>
        );
      })()}
    </View>
  );
}

const REASONS = ['Wrong information', 'Didn’t do what I asked', 'Changed the wrong thing', 'Not helpful'];

function ReportSheet({ m, tripId, onClose, onSent }: { m: Message | null; tripId: string; onClose: () => void; onSent: () => void }) {
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const close = () => {
    setReason(null);
    setNote('');
    onClose();
  };
  return (
    <Sheet visible={!!m} onClose={close} title="What went wrong?">
      <Row gap={8} wrap>
        {REASONS.map((r) => (
          <Chip key={r} label={r} selected={reason === r} onPress={() => setReason(r)} />
        ))}
      </Row>
      <Field value={note} onChangeText={setNote} multiline placeholder="Anything else? (optional)" maxLength={1000} />
      <Button
        label="Send report"
        grow={false}
        loading={sending}
        disabled={!reason && note.trim().length < 3}
        onPress={async () => {
          if (!m) return;
          setSending(true);
          try {
            await sendFeedback([reason, note.trim()].filter(Boolean).join(': '), 'chat', {
              category: 'ai',
              rating: 1,
              trip_id: tripId,
              context: { message_id: m.id, asked: m.payload?.asked, answer: m.body?.slice(0, 600), model: m.payload?.model, reason },
            });
            track('feedback', { screen: 'chat', category: 'ai' });
            close();
            onSent();
          } catch {
            // keep the sheet open so nothing typed is lost
          } finally {
            setSending(false);
          }
        }}
      />
    </Sheet>
  );
}

/** A change Trip AI made (with Undo) or suggested (a planner applies it). */
/** Where a change shows best: stay filters on Stays, the way to travel on Bookings, the rest on the plan. */
const viewFor = (changes: string[]) => (changes.every((c) => /^Stay filters/.test(c)) ? 'stays' : changes.every((c) => /^(Getting (there|back)|Travel:|Stay:|People:)/.test(c)) ? 'bookings' : 'timeline');
const VIEW_LABEL: Record<string, string> = { stays: 'See stays', bookings: 'See bookings', timeline: 'View plan' };

function ChangeCard({ m, me, who, canEdit, busy, onApply, onUndo, onDismiss, onView }: { m: Message; me: string; who: string; canEdit: boolean; busy: boolean; onApply: () => void; onUndo: () => void; onDismiss: () => void; onView: () => void }) {
  const { c } = useTheme();
  const p = m.payload as unknown as Change;
  const pending = m.kind === 'proposal' && p.status === 'pending';
  const done = m.kind === 'action' && p.status === 'applied';
  const mine = p.requested_by === me;
  return (
    <View style={[{ backgroundColor: c.card, borderRadius: 10, padding: 13, gap: 8, maxWidth: '92%' }, lift(c.cardShadow)]}>
      <Row gap={5}>
        <Icon name={done ? 'check' : p.status === 'undone' ? 'undo' : 'sparkles'} size={13} color={done ? c.success : c.aiIcon} />
        <T v="caption" c="textSecondary">
          {pending ? `Suggested change${mine ? '' : ` from ${who}`}` : p.status === 'undone' ? 'Change undone' : p.status === 'dismissed' ? 'Suggestion not applied' : p.manual ? `${mine ? 'You' : who} changed the dates` : `Trip AI changed the plan${mine ? '' : ` for ${who}`}`}
        </T>
      </Row>
      <Col gap={3}>
        {(p.changes ?? []).map((line, i) => (
          <Row key={i} gap={6} center={false}>
            <T v="caption" c="textSecondary">
              •
            </T>
            <T v="caption" style={{ flex: 1, textDecorationLine: p.status === 'undone' || p.status === 'dismissed' ? 'line-through' : 'none' }}>
              {niceDates(line).replace(/ · /g, ', ')}
            </T>
          </Row>
        ))}
      </Col>
      {pending ? (
        canEdit ? (
          <Row gap={8}>
            <Button label="Apply change" small loading={busy} onPress={onApply} />
            <Button label="Not now" kind="secondary" small disabled={busy} onPress={onDismiss} />
          </Row>
        ) : (
          <T v="caption" c="textSecondary">
            A planner can apply this.
          </T>
        )
      ) : (
        <Row gap={8}>
          {done && (mine || canEdit) ? <Button label="Undo" icon="undo" kind="secondary" small grow={false} loading={busy} onPress={onUndo} /> : null}
          {p.status === 'applied' ? <Button label={VIEW_LABEL[viewFor(p.changes ?? [])]} kind="ghost" small grow={false} onPress={onView} /> : null}
        </Row>
      )}
    </View>
  );
}

function Toggle({ on, icon, label, onPress }: { on: boolean; icon: 'sparkles' | 'lock' | 'poll'; label: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="switch" aria-checked={on} accessibilityLabel={label} onPress={onPress} style={[{ flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 10, backgroundColor: on ? c.selected : c.card, borderWidth: on ? 0 : 1, borderColor: c.borderStrong }, pointer]}>
      <Icon name={icon} size={13} color={on ? c.onSelected : icon === 'sparkles' ? c.aiIcon : c.text} />
      <T v="label" c={on ? 'onSelected' : 'text'}>
        {label}
      </T>
    </Pressable>
  );
}

function Bubble({ m, me, name, accent, canEdit, latest, queued, onChoice, onApply, onDismiss, onFlag }: { m: Message; me: string; name: string; accent: string; canEdit: boolean; latest?: boolean; queued?: boolean; onChoice?: (q: string) => void; onApply: () => void; onDismiss: () => void; onFlag: () => void }) {
  const { c } = useTheme();
  if (m.kind === 'system')
    return (
      <T v="caption" c="textSecondary" center style={{ paddingVertical: 2 }}>
        {m.body}
      </T>
    );

  if (m.kind === 'proposal') {
    const p = m.payload as Proposal;
    return (
      <View style={[{ backgroundColor: c.card, borderRadius: 10, padding: 13, gap: 8, maxWidth: '92%' }, lift(c.cardShadow)]}>
        <Row gap={5}>
          <Icon name="sparkles" size={13} color={c.aiIcon} />
          <T v="caption" c="textSecondary">
            Suggested change
          </T>
        </Row>
        <T v="bodyStrong">{p.summary}</T>
        <Row gap={8} center={false}>
          <View style={{ flex: 1, backgroundColor: c.sunken, borderRadius: 8, padding: 8, gap: 3 }}>
            <T v="label" c="textSecondary">
              Before
            </T>
            {(p.before ?? []).map((b, i) => (
              <T key={i} v="caption" c="textSecondary" style={{ textDecorationLine: 'line-through' }}>
                {b}
              </T>
            ))}
          </View>
          <View style={{ flex: 1, backgroundColor: c.tag, borderRadius: 8, padding: 8, gap: 3 }}>
            <T v="label" c="tagText">
              After
            </T>
            {(p.after ?? []).map((b, i) => (
              <T key={i} v="caption">
                {b}
              </T>
            ))}
          </View>
        </Row>
        {p.status === 'pending' ? (
          canEdit ? (
            <Row gap={8}>
              <Button label="Apply change" small onPress={onApply} />
              <Button label="Not now" kind="secondary" small onPress={onDismiss} />
            </Row>
          ) : (
            <T v="caption" c="textSecondary">
              A planner can apply this.
            </T>
          )
        ) : (
          <T v="caption" c={p.status === 'applied' ? 'success' : 'textSecondary'}>
            {p.status === 'applied' ? 'Applied to the plan' : p.status === 'undone' ? 'Undone' : 'Not applied'}
          </T>
        )}
      </View>
    );
  }

  if (m.kind === 'ai') {
    const basis = m.payload?.basis;
    return (
      <View style={{ alignSelf: 'flex-start', maxWidth: '88%', backgroundColor: c.ai, borderRadius: 10, borderBottomLeftRadius: 4, padding: 12, gap: 6 }}>
        <Row gap={5}>
          <Icon name="sparkles" size={13} color={c.aiIcon} />
          <T v="label" c="textSecondary">
            {`Trip AI${m.visible_to ? ', only you' : ''}`}
          </T>
        </Row>
        <T v="body" selectable mask>
          {m.body}
        </T>
        {latest && onChoice && m.payload?.choices?.length ? (
          <Row gap={6} wrap>
            {m.payload.choices.map((q) => (
              <Chip key={q} label={q} onPress={() => onChoice(q)} />
            ))}
          </Row>
        ) : null}
        <Row gap={6}>
          <T v="caption" c="textSecondary">
            {basis === 'plan' ? 'From your plan' : basis === 'mixed' ? 'From your plan and general knowledge' : 'General knowledge. Check before you go.'}
          </T>
          <Pressable onPress={onFlag} style={pointer} accessibilityRole="button">
            <T v="caption" c="link">
              Wrong?
            </T>
          </Pressable>
        </Row>
      </View>
    );
  }

  const mine = m.user_id === me;
  return (
    <Col gap={3} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '82%' }}>
      {!mine ? (
        <T v="label" c="textSecondary">
          {name}
        </T>
      ) : null}
      <View style={{ backgroundColor: mine ? accent : c.card, borderRadius: 10, borderBottomRightRadius: mine ? 4 : 16, borderBottomLeftRadius: mine ? 16 : 4, paddingVertical: 9, paddingHorizontal: 12 }}>
        <T v="body" c={mine ? '#FFFFFF' : 'text'} selectable mask>
          {m.body}
        </T>
      </View>
      <T v="label" c="textSecondary" style={{ alignSelf: mine ? 'flex-end' : 'flex-start' }}>
        {queued ? 'Next in line' : m.pending ? 'Sending…' : `${clock(m.created_at)}${m.visible_to ? ', only you' : ''}`}
      </T>
    </Col>
  );
}
