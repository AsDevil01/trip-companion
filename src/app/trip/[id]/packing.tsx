// The trip's packing list. Everyone has their own list (their things, plus any group things they're bringing);
// group things (a first-aid kit, a speaker) need one person, who says "I'll bring it" or is picked by the planner.
// Tickets and photo ID come from the bookings, so nobody reaches the station without them.
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { useTripGeo } from '@/components/TripExtras';
import { Avatar, Back, Button, Card, Chip, Col, Eyebrow, Field, Loading, Notice, Row, Screen, Seg, Sheet, T, useToast } from '@/components/ui';
import { sendMessage } from '@/lib/api';
import { track } from '@/lib/analytics';
import { claimPacking, type PackingItem, packingList, removePacking, suggestPacking, tickPacking, tripWeather } from '@/lib/extras';
import { day, firstName, placeName } from '@/lib/format';
import { awayTimes } from '@/lib/journey';
import { savedAt } from '@/lib/offline';
import { bookingTitle } from '@/lib/bookingMeta';
import { addRows, CATS, checkedMap, daysToGo, docsFor, isMine, isPacked, packStats, starterFor, usePacking } from '@/lib/packing';
import { getItem, setItem } from '@/lib/storage';
import { useTrip } from '@/lib/trip';
import { useTheme } from '@/theme';

type Tab = 'mine' | 'group';

export default function Packing() {
  const { trip, bookings, me, canPost, canEdit, members, nameOf } = useTrip();
  const { c } = useTheme();
  const toast = useToast();
  const geo = useTripGeo(trip?.id, trip?.updated_at);
  const { items, checks, savedAt: offlineAt, load, setChecks } = usePacking(trip?.id);
  const [text, setText] = useState('');
  const [cat, setCat] = useState('other');
  const [shared, setShared] = useState(false);
  const [bringIt, setBringIt] = useState(true);
  const [view, setView] = useState<Tab>('mine');
  const [busy, setBusy] = useState<'start' | 'ai' | 'docs' | null>(null);
  const [pick, setPick] = useState<PackingItem | null>(null);
  const [asking, setAsking] = useState(false);
  const ck = useMemo(() => checkedMap(checks), [checks]);
  // Tickets or ID someone took off the list on purpose: don't offer them again on this phone.
  const [skipped, setSkipped] = useState<string[]>([]);
  const tid = trip?.id;
  useEffect(() => {
    if (!tid) return;
    let live = true;
    getItem<string[]>(`tc.packing.skip.${tid}`, []).then((x) => live && setSkipped(x));
    return () => {
      live = false;
    };
  }, [tid]);

  if (!trip) return null;
  const list = items ?? [];
  const solo = members.length <= 1;
  const st = packStats(list, checks, me, solo);
  const away = awayTimes(trip, bookings);
  const toGo = daysToGo(trip, away.leave?.date);
  const newDocs = docsFor(bookings, trip).filter((r) => !list.some((i) => i.source === r.source) && !skipped.includes(r.source ?? ''));
  const group = list.filter((i) => i.shared);
  const open = group.filter((i) => !i.bring_by);
  const fullName = (u?: string | null) => members.find((m) => m.user_id === u)?.name ?? nameOf(u);
  const place = placeName(trip.destination) || 'this trip';
  const real = (u?: string | null) => (u === me ? 'You' : firstName(nameOf(u)) || 'Someone');
  const fail = (e: unknown) => toast(offlineAt ? 'No signal. Try again when you are back online.' : (e as Error).message);
  const reload = () => load().catch(() => {});

  const toggle = async (it: PackingItem) => {
    if (offlineAt) return toast('No signal. Ticks need signal for now.');
    if (it.shared && it.bring_by && it.bring_by !== me) return toast(`${real(it.bring_by)} is bringing this.`);
    const on = !ck.get(it.id)?.has(me);
    setChecks((cs) => (on ? [...cs, { item_id: it.id, user_id: me }] : cs.filter((x) => !(x.item_id === it.id && x.user_id === me))));
    try {
      // Ticking a group thing nobody has claimed means you're bringing it.
      if (on && it.shared && !it.bring_by && !solo) await claimPacking(it.id, me);
      await tickPacking(trip.id, it.id, me, on);
      if (on) track('packing_ticked', { shared: it.shared });
    } catch (e) {
      fail(e);
    }
    reload();
  };

  const claim = async (it: PackingItem, user: string | null) => {
    setPick(null);
    try {
      await claimPacking(it.id, user);
      track('packing_claimed', { self: user === me, cleared: !user });
      toast(user === me ? `You're bringing ${it.title.toLowerCase()}` : user ? `${real(user)} is bringing it` : 'Nobody is bringing it now');
    } catch (e) {
      fail(e);
    }
    reload();
  };

  const start = async () => {
    setBusy('start');
    try {
      let weather: { max: number; min: number; rain: number }[] | null = null;
      if (geo?.centre && trip.start_date && trip.end_date) weather = (await tripWeather(geo.centre.lat, geo.centre.lon, trip.start_date, trip.end_date).catch(() => null))?.days ?? null;
      const n = await addRows(trip.id, me, starterFor(trip, bookings, weather), list);
      track('packing_starter', { added: n, weather: !!weather });
      toast(n ? `Added ${n} things for ${place}` : 'Everything is already on the list');
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
      reload();
    }
  };

  const addDocs = async () => {
    setBusy('docs');
    try {
      const n = await addRows(trip.id, me, newDocs, list);
      track('packing_docs_added', { added: n });
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
      reload();
    }
  };

  const suggest = async () => {
    setBusy('ai');
    try {
      const r = await suggestPacking(trip.id);
      track('packing_suggested', { added: r.added });
      toast(r.added ? `Added ${r.added} more ideas` : 'Nothing new to add');
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
      reload();
    }
  };

  const add = async () => {
    const t = text.trim();
    if (!t) return;
    try {
      const n = await addRows(trip.id, me, [{ title: t, category: shared && cat === 'documents' ? 'other' : cat, shared }], list);
      if (!n) return toast('That is already on the list');
      track('packing_added', { shared, bring: shared && bringIt });
      setText('');
      if (shared && bringIt && !solo) {
        const r = await packingList(trip.id);
        const it = r.items.filter((i) => i.title.toLowerCase() === t.toLowerCase() && i.created_by === me).pop();
        if (it) await claimPacking(it.id, me);
      }
    } catch (e) {
      fail(e);
    }
    reload();
  };

  const remove = async (it: PackingItem) => {
    try {
      await removePacking(it.id);
      if (it.source) {
        const next = [...skipped.filter((x) => x !== it.source), it.source];
        setSkipped(next);
        setItem(`tc.packing.skip.${trip.id}`, next);
      }
    } catch (e) {
      fail(e);
    }
    reload();
  };

  // My list, in the order people pack: documents first, then group things I bring, then the rest by kind. Packed ones sink.
  const sortDone = (a: PackingItem, b: PackingItem) => Number(isPacked(a, ck, me)) - Number(isPacked(b, ck, me));
  const mine = list.filter((i) => isMine(i, me, solo));
  const sections: { key: string; label: string; rows: PackingItem[] }[] = [
    { key: 'documents', label: 'Documents and tickets', rows: mine.filter((i) => i.category === 'documents').sort(sortDone) },
    { key: 'bring', label: solo ? 'For the group' : 'Group things you bring', rows: mine.filter((i) => i.shared && i.category !== 'documents').sort(sortDone) },
    ...CATS.filter((k) => k.value !== 'documents').map((k) => ({ key: k.value, label: k.label, rows: mine.filter((i) => !i.shared && i.category === k.value).sort(sortDone) })),
  ].filter((s) => s.rows.length);

  const ask = `Packing for ${trip.title}: can someone bring ${listWords(open.map((i) => i.title.toLowerCase()))}? Tap "I'll bring it" on the packing list.`;
  const ticketFor = (it: PackingItem) => (it.source?.startsWith('ticket:') ? bookings.find((b) => b.id === it.source!.slice(7)) : undefined);

  const row = (it: PackingItem, n: number, arr: PackingItem[], showWho: boolean) => {
    const packed = isPacked(it, ck, me);
    const theirs = it.shared && !!it.bring_by && it.bring_by !== me;
    const b = ticketFor(it);
    const sub = b
      ? b.status === 'booked'
        ? b.details.ticket
          ? 'Booked, ticket saved in the app'
          : 'Booked. Tap to save the ticket in the app'
        : 'Not booked yet'
      : it.shared && showWho && !solo
        ? it.bring_by
          ? `${it.bring_by === me ? 'You are' : `${real(it.bring_by)} is`} bringing it${packed ? ', packed' : ''}`
          : 'Nobody is bringing it yet'
        : it.source === 'id' || it.source === 'id:flight'
          ? 'Everyone needs their own'
          : '';
    const canPick = !solo && it.shared && canPost && (canEdit || !it.bring_by || it.bring_by === me);
    return (
      <View key={it.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderBottomWidth: n < arr.length - 1 ? 1 : 0, borderBottomColor: c.hairline }}>
        <Pressable
          accessibilityRole="checkbox"
          aria-checked={packed}
          aria-disabled={theirs || undefined}
          accessibilityLabel={it.title}
          onPress={() => toggle(it)}
          hitSlop={8}
          style={{ width: 26, height: 26, borderRadius: 6, borderWidth: packed ? 0 : 2, borderColor: theirs ? c.border : c.borderStrong, backgroundColor: packed ? c.success : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          {packed ? <Icon name="check" size={16} color="#fff" strokeWidth={2.5} /> : null}
        </Pressable>
        <Pressable accessibilityRole={b || (showWho && canPick) ? 'button' : undefined} style={{ flex: 1, gap: 2 }} disabled={!b && !(showWho && canPick)} onPress={() => (b ? router.push(`/trip/${trip.id}/booking/${b.id}`) : setPick(it))}>
          <T v="body" style={{ textDecorationLine: packed && !theirs ? 'line-through' : 'none', opacity: packed && !theirs ? 0.55 : 1 }}>
            {b ? bookingTitle(b, trip?.plan).replace(' · ', ': ') : it.title.replace(/^Ticket: /, '')}
          </T>
          {sub ? (
            <T v="label" c={(b && b.status !== 'booked') || (it.shared && showWho && !it.bring_by) ? 'sunText' : 'textSecondary'}>
              {sub}
            </T>
          ) : null}
        </Pressable>
        {showWho && !solo && it.shared && !it.bring_by && canPost ? (
          <Pressable accessibilityRole="button" onPress={() => claim(it, me)} style={({ pressed }) => ({ paddingHorizontal: 12, height: 32, borderRadius: 16, backgroundColor: c.tag, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}>
            <T v="label" c="tagText">
              I&apos;ll bring it
            </T>
          </Pressable>
        ) : showWho && !solo && it.bring_by ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Who brings ${it.title}`} onPress={() => setPick(it)} disabled={!canPick}>
            <Avatar name={fullName(it.bring_by)} size={28} />
          </Pressable>
        ) : null}
        {!showWho && (it.created_by === me || canEdit) ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${it.title}`} hitSlop={8} onPress={() => remove(it)}>
            <Icon name="x" size={16} color={c.mute} />
          </Pressable>
        ) : null}
      </View>
    );
  };

  const pct = st.mine ? st.mineDone / st.mine : 0;
  const leaving = toGo === 0 ? 'Leaving today' : toGo === 1 ? 'Leaving tomorrow' : toGo != null ? `Leaving in ${toGo} days, ${day(away.leave?.date ?? trip.start_date)}` : null;

  return (
    <Screen>
      <Back label={trip.title} href={`/trip/${trip.id}`} />
      <Col gap={2}>
        <T v="display">Packing</T>
        <T v="caption" c="textSecondary">
          {solo ? 'Your list for this trip. Invite friends and they each get their own, with group things shared out.' : 'Everyone has their own list. Group things need one person to bring them.'}
        </T>
      </Col>

      {offlineAt ? <Notice icon="wifi">{`No signal. Showing the list saved at ${savedAt(offlineAt)}.`}</Notice> : null}

      {items === null ? (
        <Loading label="Loading the list" />
      ) : list.length === 0 ? (
        <View style={{ backgroundColor: c.hero, borderRadius: 10, padding: 20, gap: 10 }}>
          <Eyebrow c="sun">{leaving ?? 'Packing'}</Eyebrow>
          <T v="title" c="heroText">
            {`Start a list for ${place}`}
          </T>
          <T v="caption" c="heroSub">
            Made from your plan: tickets and ID from your bookings, clothes for the days and the weather, and what your plans need, like trek shoes or a warm layer.
          </T>
          {canPost ? (
            <Pressable accessibilityRole="button" disabled={!!busy} onPress={start} style={({ pressed }) => [heroBtn(c.heroBtn), { marginTop: 4 }, (pressed || !!busy) && { opacity: 0.8 }]}>
              <Icon name="checklist" size={16} color={c.heroBtnText} />
              <T v="bodyStrong" c="heroBtnText">
                {busy === 'start' ? 'Making the list…' : 'Make my list'}
              </T>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <>
          <View style={{ backgroundColor: c.hero, borderRadius: 10, padding: 20, gap: 8 }}>
            <Eyebrow c="sun">{leaving ?? 'Your bag'}</Eyebrow>
            <Row gap={8} style={{ alignItems: 'baseline' }}>
              <T v="hero" c="heroText" style={{ fontSize: 40, lineHeight: 46 }}>
                {`${st.mineDone} of ${st.mine}`}
              </T>
              <T v="caption" c="heroSub">
                packed
              </T>
            </Row>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.16)', overflow: 'hidden' }}>
              <View style={{ width: `${Math.round(pct * 100)}%`, height: 8, borderRadius: 4, backgroundColor: pct === 1 ? c.success : c.sun }} />
            </View>
            <T v="caption" c="heroSub">
              {[
                st.mine && st.mineDone === st.mine ? 'All your things are packed' : st.docsLeft ? `${st.docsLeft} ${st.docsLeft === 1 ? 'document or ticket' : 'documents and tickets'} to check` : null,
                st.groupOpen ? `${st.groupOpen} group ${st.groupOpen === 1 ? 'thing needs' : 'things need'} someone` : null,
              ]
                .filter(Boolean)
                .join(', ') || 'Tick things off as they go in the bag.'}
            </T>
          </View>

          {newDocs.length && canPost && !offlineAt ? (
            <Card gap={8} accent>
              <Row gap={10}>
                <Icon name="ticket" size={18} color={c.link} />
                <T v="bodyStrong" style={{ flex: 1 }}>
                  {newDocs.length === 1 ? `${newDocs[0].title.replace(/^Ticket: /, 'The ticket for ')} isn't on the list` : `${newDocs.length} tickets and documents from your bookings aren't on the list`}
                </T>
              </Row>
              <Button label={busy === 'docs' ? 'Adding…' : newDocs.length === 1 ? 'Add it' : 'Add them'} kind="secondary" grow={false} loading={busy === 'docs'} onPress={addDocs} />
            </Card>
          ) : null}

          {!solo ? (
            <Seg
              items={[
                { value: 'mine', label: 'My list' },
                { value: 'group', label: open.length ? `The group, ${open.length} open` : 'The group' },
              ]}
              value={view}
              onChange={setView}
            />
          ) : null}

          {view === 'mine' || solo ? (
            sections.map((s) => (
              <Col key={s.key} gap={6}>
                <Row between>
                  <Eyebrow>{s.label}</Eyebrow>
                  <T v="label" c="mute">
                    {`${s.rows.filter((i) => isPacked(i, ck, me)).length}/${s.rows.length}`}
                  </T>
                </Row>
                <Card gap={0} style={{ paddingVertical: 2 }}>
                  {s.rows.map((it, n, arr) => row(it, n, arr, false))}
                </Card>
              </Col>
            ))
          ) : (
            <>
              <Col gap={6}>
                <Row between>
                  <Eyebrow>Group things</Eyebrow>
                  <T v="label" c="mute">
                    {group.length ? `${group.length - open.length} of ${group.length} have someone` : ''}
                  </T>
                </Row>
                {group.length ? (
                  <Card gap={0} style={{ paddingVertical: 2 }}>
                    {[...group].sort((a, b) => Number(!!a.bring_by) - Number(!!b.bring_by)).map((it, n, arr) => row(it, n, arr, true))}
                  </Card>
                ) : (
                  <T v="caption" c="textSecondary">
                    Nothing yet. Add things the group can share, like a speaker or a first-aid kit, below.
                  </T>
                )}
                {open.length && canPost && !offlineAt ? <Button label="Ask the group in chat" icon="message" kind="secondary" grow={false} onPress={() => setAsking(true)} /> : null}
              </Col>
              <Col gap={6}>
                <Eyebrow>Who has packed</Eyebrow>
                <Card gap={0} style={{ paddingVertical: 2 }}>
                  {members.map((m, n) => {
                    const own = list.filter((i) => isMine(i, m.user_id));
                    const done = own.filter((i) => isPacked(i, ck, m.user_id)).length;
                    const f = own.length ? done / own.length : 0;
                    return (
                      <View key={m.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderBottomWidth: n < members.length - 1 ? 1 : 0, borderBottomColor: c.hairline }}>
                        <Avatar name={m.name} size={32} />
                        <View style={{ flex: 1, gap: 5 }}>
                          <Row between>
                            <T v="bodyStrong">{m.user_id === me ? 'You' : firstName(m.name)}</T>
                            <T v="label" c={own.length && done === own.length ? 'success' : 'textSecondary'}>
                              {own.length && done === own.length ? 'All packed' : `${done} of ${own.length}`}
                            </T>
                          </Row>
                          <View style={{ height: 6, borderRadius: 3, backgroundColor: c.sunken, overflow: 'hidden' }}>
                            <View style={{ width: `${Math.round(f * 100)}%`, height: 6, borderRadius: 3, backgroundColor: f === 1 ? c.success : c.action }} />
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </Card>
                <T v="label" c="mute">
                  Counts their own things and the group things they bring.
                </T>
              </Col>
            </>
          )}

          {canPost && !offlineAt ? <Button label={busy === 'ai' ? 'Thinking of what else you need…' : 'Suggest more with AI'} icon="sparkles" kind="ghost" grow={false} loading={busy === 'ai'} onPress={suggest} /> : null}
        </>
      )}

      {canPost && items !== null && !offlineAt ? (
        <Card gap={10}>
          <T v="bodyStrong">Add something</T>
          <Field value={text} onChangeText={setText} placeholder={shared ? 'e.g. Bluetooth speaker' : 'e.g. Trek shoes'} maxLength={80} onSubmitEditing={add} returnKeyType="done" />
          <Row gap={6} wrap>
            <Chip label="Everyone brings one" selected={!shared} onPress={() => setShared(false)} />
            <Chip label="One for the group" selected={shared} onPress={() => setShared(true)} />
          </Row>
          {shared && !solo ? <Chip label="I'll bring it" icon={bringIt ? 'check' : undefined} selected={bringIt} onPress={() => setBringIt(!bringIt)} /> : null}
          <Row gap={6} wrap>
            {CATS.filter((k) => !shared || k.value !== 'documents').map((k) => (
              <Chip key={k.value} label={k.value === 'documents' ? 'Documents' : k.label} selected={cat === k.value} onPress={() => setCat(k.value)} />
            ))}
          </Row>
          <Button label="Add to list" icon="plus" grow={false} disabled={!text.trim()} onPress={add} />
        </Card>
      ) : null}

      <Sheet visible={!!pick} onClose={() => setPick(null)} title={pick ? `Who brings ${pick.title.toLowerCase()}?` : ''}>
        {pick ? (
          <Col gap={0}>
            {(canEdit ? members : members.filter((m) => m.user_id === me)).map((m) => (
              <Pressable key={m.user_id} accessibilityRole="button" onPress={() => claim(pick, m.user_id)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, opacity: pressed ? 0.7 : 1 })}>
                <Avatar name={m.name} size={32} />
                <T v="body" style={{ flex: 1 }}>
                  {m.user_id === me ? `You (${firstName(m.name)})` : m.name}
                </T>
                {pick.bring_by === m.user_id ? <Icon name="check" size={18} color={c.success} /> : null}
              </Pressable>
            ))}
            {pick.bring_by && (canEdit || pick.bring_by === me) ? <Button label={pick.bring_by === me ? "I can't bring it" : 'Nobody yet'} kind="ghost" grow={false} onPress={() => claim(pick, null)} /> : null}
            {!canEdit ? (
              <T v="label" c="mute">
                The planner can hand group things to anyone.
              </T>
            ) : null}
          </Col>
        ) : null}
      </Sheet>

      <Sheet visible={asking} onClose={() => setAsking(false)} title="Ask the group">
        <Col gap={12}>
          <T v="caption" c="textSecondary">
            This goes in the trip chat as your message:
          </T>
          <Card flat>
            <T v="body">{ask}</T>
          </Card>
          <Button
            label="Send in trip chat"
            icon="send"
            onPress={async () => {
              try {
                await sendMessage(trip.id, me, ask);
                track('packing_asked_group', { open: open.length });
                setAsking(false);
                toast('Asked in the trip chat');
              } catch (e) {
                fail(e);
              }
            }}
          />
        </Col>
      </Sheet>
    </Screen>
  );
}

function listWords(xs: string[]) {
  const a = xs.slice(0, 4);
  const more = xs.length - a.length;
  if (more > 0) return `${a.join(', ')} and ${more} more`;
  return a.length <= 1 ? (a[0] ?? '') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;
}

const heroBtn = (bg: string) => ({ height: 46, borderRadius: 10, backgroundColor: bg, flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 6, ...({ cursor: 'pointer' } as object) });
