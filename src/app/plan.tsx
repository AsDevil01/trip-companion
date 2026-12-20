import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, TextInput, View } from 'react-native';

import { Icon3D, type Icon3DName } from '@/components/Icon3D';
import { Icon, IconName } from '@/components/Icon';
import { GlassIcon, Hero, shadow } from '@/components/photo';
import { Button, Card, Chip, Col, Field, Notice, Row, Screen, Seg, Sheet, Skeleton, T } from '@/components/ui';
import { parseTrip } from '@/lib/api';
import { track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { useDictation } from '@/lib/voice';
import { longWeekends } from '@/lib/dates';
import { addDays, day, inr, isoDay, nextWeekend, nightsBetween, parseDay, range } from '@/lib/format';
import { CITIES, ideasFrom, themeForPlace } from '@/lib/ideas';
import { setPendingPlan, takePendingShot } from '@/lib/pending';
import { pickTicketImage } from '@/lib/image';
import type { ParsedTrip, PlanRequest, TravelMode } from '@/lib/types';
import { useTheme } from '@/theme';

type Who = PlanRequest['who'];
type Draft = {
  destination: string;
  from: string;
  start: string;
  end: string;
  dateLabel: string;
  datesAssumed: boolean;
  travellers: number;
  who: Who;
  peopleAssumed: boolean;
  budget: number | null;
  food: 'veg' | 'any';
  pace: 'relaxed' | 'packed';
  modes: TravelMode[];
  wishes: string;
};
type EditKey = 'where' | 'when' | 'who' | 'budget' | 'modes' | 'style' | 'wishes' | 'words';

const LINK = /https?:\/\/[^\s<>"']+/i;
const MODE_LABEL: Record<string, [string, IconName]> = { bus: ['Bus', 'bus'], train: ['Train', 'train'], flight: ['Flight', 'plane'], drive: ['Own car', 'car'], cab: ['Cab', 'car'] };
const BUDGETS: [number, string][] = [
  [5000, '₹5k'],
  [8000, '₹8k'],
  [12000, '₹12k'],
  [20000, '₹20k'],
  [35000, '₹35k'],
];

const peopleLine = (d: Draft) =>
  d.who === 'solo' ? 'Just you' : d.who === 'couple' ? 'The two of you' : d.who === 'family' ? `Family of ${d.travellers}` : `${d.travellers} of you`;

export default function Plan() {
  const { c, dark } = useTheme();
  const params = useLocalSearchParams<{ text?: string; destination?: string; length?: PlanRequest['length']; start?: string; end?: string; label?: string; shot?: string }>();
  const { profile, setName } = useAuth();
  const home = profile?.home_city || 'Bengaluru';
  const taste = profile?.taste ?? {};
  const remembered = !!(taste.food || taste.pace || taste.modes?.length || taste.budget || taste.notes);
  const [wkStart, wkEnd] = nextWeekend();
  const today = isoDay(new Date());

  const initial = (): Draft => {
    const len = params.length;
    const start = params.start && parseDay(params.start) ? params.start : wkStart;
    const end = params.end && parseDay(params.end) ? params.end : len === 'short' ? addDays(start, 4) : len === 'week' ? addDays(start, 6) : wkEnd;
    return {
      destination: params.destination ?? '',
      from: home,
      start,
      end,
      dateLabel: params.label ?? (params.start ? '' : 'next weekend'),
      datesAssumed: !params.start,
      travellers: 4,
      who: 'friends',
      peopleAssumed: true,
      // Start from what Trip AI remembers about them (You → What Trip AI remembers); anything typed wins.
      budget: taste.budget ?? null,
      food: taste.food ?? 'any',
      pace: taste.pace ?? 'relaxed',
      modes: (taste.modes ?? []) as TravelMode[],
      wishes: taste.notes ?? '',
    };
  };

  const [d, setD] = useState<Draft>(initial);
  const [words, setWords] = useState(params.text ?? '');
  // A screenshot of a travel post picked on Discover, and what came of reading a shared link or picture.
  const [shot, setShot] = useState(() => (params.shot === '1' ? takePendingShot() : null));
  const [source, setSource] = useState<ParsedTrip['source']>(null);
  const [reading, setReading] = useState(!!params.text || !!shot);
  const [readFailed, setReadFailed] = useState(false);
  const [edited, setEdited] = useState(false);
  const [editing, setEditing] = useState<EditKey | null>(null);
  const [name, setNameText] = useState(profile?.name ?? '');
  const [otherDate, setOtherDate] = useState('');
  const [draftWords, setDraftWords] = useState(words);
  const readId = useRef(0);
  // Follow-up messages ("make it 5 of us, by train") that change the details above.
  const [more, setMore] = useState('');
  const [changing, setChanging] = useState(false);
  const [lastChange, setLastChange] = useState<{ said: string; changed: string[] } | null>(null);
  const dictation = useDictation((heard) => setMore((t) => (t ? `${t} ${heard}` : heard)));

  const change = (patch: Partial<Draft>) => {
    setD((x) => {
      const meta = ['datesAssumed', 'peopleAssumed', 'dateLabel'];
      if (Object.entries(patch).some(([k, v]) => !meta.includes(k) && JSON.stringify(x[k as keyof Draft]) !== JSON.stringify(v))) setEdited(true);
      return { ...x, ...patch };
    });
  };

  // Read what they typed and fill in everything it says.
  const read = (text: string, picture = shot) => {
    const id = ++readId.current;
    setReading(true);
    setReadFailed(false);
    parseTrip(text, home, today, picture)
      .then((p: ParsedTrip) => {
        if (id !== readId.current) return;
        setSource(p.source ?? null);
        setD((x) => {
          const fromParams = !!params.start;
          const start = fromParams ? x.start : p.start_date ?? x.start;
          const end = fromParams ? x.end : p.end_date ?? (p.start_date ? addDays(p.start_date, 2) : x.end);
          const travellers = p.travellers ?? (p.who === 'solo' ? 1 : p.who === 'couple' ? 2 : x.travellers);
          const who: Who = p.who ?? (travellers === 1 ? 'solo' : travellers === 2 ? 'couple' : x.who);
          return {
            ...x,
            destination: p.destination || x.destination,
            from: p.start_city || x.from,
            start,
            end,
            dateLabel: fromParams ? x.dateLabel : p.start_date ? p.date_label || '' : x.dateLabel,
            datesAssumed: fromParams ? false : !p.start_date,
            travellers,
            who,
            peopleAssumed: !p.travellers && !p.who,
            budget: p.budget_per_person ?? x.budget,
            food: p.food ?? x.food,
            pace: p.pace ?? x.pace,
            modes: p.modes?.length ? p.modes : x.modes,
            wishes: p.wishes || x.wishes,
          };
        });
        setEdited(false);
      })
      .catch(() => {
        if (id === readId.current) setReadFailed(true);
      })
      .finally(() => {
        if (id === readId.current) setReading(false);
      });
  };

  // Reads a follow-up and changes only what it mentions; the rest stays as it is.
  const followUp = (said: string) => {
    const text = said.trim();
    if (!text || changing) return;
    const id = ++readId.current;
    setChanging(true);
    setMore('');
    parseTrip(text, home, today)
      .then((p: ParsedTrip) => {
        if (id !== readId.current) return;
        const changed: string[] = [];
        // The details as they were when the change was sent (the box is locked meanwhile).
        const x = d;
        {
          const n: Draft = { ...x };
          if (p.destination && p.destination.toLowerCase() !== x.destination.toLowerCase()) {
            n.destination = p.destination;
            changed.push(`Where: ${p.destination}`);
          }
          if (p.start_city && p.start_city.toLowerCase() !== x.from.toLowerCase()) {
            n.from = p.start_city;
            changed.push(`From ${p.start_city}`);
          }
          // "Make it 4 days" keeps the start they already have; named dates or months move the trip.
          const len = /\b(\d{1,2})\s*(day|night)s?\b/i.exec(text);
          const namesWhen = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|weekend|christmas|diwali|holi|new year|next week|month|\d{1,2}(st|nd|rd|th)\b|\d{1,2}[/.-]\d{1,2}/i.test(text);
          if (len && !namesWhen) {
            const n2 = Math.min(14, Math.max(1, Number(len[1]) - (len[2].toLowerCase() === 'day' ? 1 : 0)));
            n.end = addDays(x.start, n2);
          } else if (p.start_date && (p.start_date !== x.start || (p.end_date ?? '') !== x.end)) {
            n.start = p.start_date;
            n.end = p.end_date ?? addDays(p.start_date, Math.max(1, nightsBetween(x.start, x.end)));
            n.dateLabel = p.date_label || '';
          }
          if (n.start !== x.start || n.end !== x.end) {
            n.datesAssumed = false;
            changed.push(`When: ${range(n.start, n.end)}`);
          }
          const people = p.travellers ?? (p.who === 'solo' ? 1 : p.who === 'couple' ? 2 : null);
          if (people && people !== x.travellers) {
            n.travellers = people;
            n.who = p.who ?? (people === 1 ? 'solo' : people === 2 ? 'couple' : x.who === 'family' ? 'family' : 'friends');
            changed.push(`Who: ${peopleLine(n)}`);
          } else if (p.who && p.who !== x.who) {
            n.who = p.who;
            changed.push(`Who: ${peopleLine(n)}`);
          }
          if (people || p.who) n.peopleAssumed = false;
          if (p.budget_per_person && p.budget_per_person !== x.budget) {
            n.budget = p.budget_per_person;
            changed.push(`Budget: about ${inr(p.budget_per_person)} each`);
          }
          if (p.modes?.length && JSON.stringify(p.modes) !== JSON.stringify(x.modes)) {
            n.modes = p.modes;
            changed.push(`Getting there: ${p.modes.map((m) => MODE_LABEL[m]?.[0] ?? m).join(' or ')}`);
          }
          if (p.food && p.food !== x.food) {
            n.food = p.food;
            changed.push(p.food === 'veg' ? 'Vegetarian food' : 'Any food');
          }
          if (p.pace && p.pace !== x.pace) {
            n.pace = p.pace;
            changed.push(p.pace === 'packed' ? 'Packed days' : 'Relaxed pace');
          }
          if (p.wishes && !changed.length && !x.wishes.toLowerCase().includes(p.wishes.toLowerCase())) {
            n.wishes = x.wishes ? `${x.wishes}, ${p.wishes}` : p.wishes;
            changed.push(`Also: ${p.wishes}`);
          }
          setD(n);
        }
        setLastChange({ said: text, changed });
        setEdited(true);
        setWords((w) => (w.trim() ? `${w.trim().replace(/[.,]?$/, '.')} ${text}` : text));
        track('plan_form_followup', { changed: changed.length });
      })
      .catch(() => {
        if (id === readId.current) setLastChange({ said: text, changed: [] });
      })
      .finally(() => {
        if (id === readId.current) setChanging(false);
      });
  };

  useEffect(() => {
    // Only on arrival; later reads happen when they change their words. The read itself is a network call.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (params.text || shot) read(params.text ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const nights = Math.max(1, nightsBetween(d.start, d.end));
  const length: PlanRequest['length'] = nights <= 2 ? 'weekend' : nights <= 5 ? 'short' : 'week';
  const weekends = useMemo(() => longWeekends(today, 5), [today]);
  const fridays = useMemo(() => [0, 1, 2, 3].map((w) => addDays(wkStart, w * 7)), [wkStart]);
  const ideas = ideasFrom(d.from);

  const submit = async () => {
    if (name.trim() && name.trim() !== profile?.name) await setName(name);
    const req: PlanRequest = {
      // Their words add colour; the planner follows the details below where the two differ.
      text: words.replace(LINK, ' ').replace(/\s+/g, ' ').trim() || undefined,
      destination: d.destination.trim() || undefined,
      start_city: d.from.trim() || home,
      length,
      start_date: d.start,
      end_date: d.end,
      travellers: d.who === 'solo' ? 1 : d.who === 'couple' ? 2 : d.travellers,
      who: d.who,
      budget_per_person: d.budget ?? undefined,
      food: d.food,
      pace: d.pace,
      modes: d.modes.length ? d.modes : undefined,
      wishes: d.wishes || undefined,
    };
    track('plan_form_submitted', { typed: !!words.trim(), edited, nights, travellers: req.travellers, who: d.who, budget: d.budget ?? 'flexible', modes: d.modes.join(',') || 'any', dates_assumed: d.datesAssumed, people_assumed: d.peopleAssumed });
    setPendingPlan(req);
    router.push('/planning');
  };

  const customStart = (() => {
    const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(otherDate.trim());
    if (!m) return null;
    const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    return parseDay(iso) && iso >= today ? iso : null;
  })();

  const place = d.destination.trim();
  // "Ooty or Kodaikanal": the planner picks one; the person can also pick here.
  const choices = place.split(/\s+or\s+|\s*\/\s*/i).map((x) => x.trim()).filter(Boolean);
  const choosing = choices.length >= 2 && choices.length <= 4;

  return (
    <Screen keyboard footer={<Button label={reading ? 'Reading your trip…' : 'Plan my trip'} icon="sparkles" loading={reading} disabled={reading} onPress={submit} />}>
      <Hero
        place={choosing ? null : place || null}
        theme={themeForPlace(choosing ? choices[0] : place)}
        height={230}
        top={
          <GlassIcon
            icon="arrow-left"
            label="Back"
            onPress={() => {
              if (router.canGoBack()) router.back();
              else router.replace('/');
            }}
          />
        }>
        <T v="label" c="rgba(255,255,255,0.85)">
          {reading ? 'Reading your trip…' : `From ${d.from}`}
        </T>
        <T v="display" c="#FFFFFF" style={{ fontSize: 30, lineHeight: 36, marginBottom: words.trim() ? 30 : 0 }} lines={2}>
          {reading && !place ? 'Your trip' : place || 'Anywhere good'}
        </T>
      </Hero>

      {words.trim() ? (
        <Pressable onPress={() => { setDraftWords(words); setEditing('words'); }} accessibilityRole="button" accessibilityLabel="Change what you typed">
          <Card gap={6} style={{ marginTop: -36, ...shadow(dark ? 0.4 : 0.12) }}>
            <Row gap={8} center={false}>
              <Icon name="message" size={16} color={c.aiIcon} />
              <T v="body" style={{ flex: 1, fontStyle: 'italic' }} lines={3}>
                {`“${words.trim()}”`}
              </T>
              <Icon name="pencil" size={15} color={c.textSecondary} />
            </Row>
          </Card>
        </Pressable>
      ) : null}

      {shot ? (
        <Card gap={8} style={!words.trim() ? { marginTop: -36, ...shadow(dark ? 0.4 : 0.12) } : undefined}>
          <Row gap={10}>
            <Image source={{ uri: `data:${shot.mime};base64,${shot.data}` }} style={{ width: 56, height: 56, borderRadius: 10 }} accessibilityLabel="Your screenshot" />
            <Col gap={2} style={{ flex: 1 }}>
              <T v="bodyStrong">Your screenshot</T>
              <T v="caption" c="textSecondary">
                {reading ? 'Reading the place and spots in it…' : source?.ok === false ? 'I couldn’t read much from it. Fill in the place below.' : 'I used the place and spots in it. Dates and people come from you.'}
              </T>
            </Col>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove the screenshot"
              onPress={() => {
                setShot(null);
                setSource(null);
              }}
              hitSlop={10}>
              <Icon name="x" size={16} color={c.textSecondary} />
            </Pressable>
          </Row>
        </Card>
      ) : null}

      {!shot && LINK.test(words) && !reading && source?.kind === 'link' ? (
        source.ok ? (
          <Row gap={6}>
            <Icon name="external-link" size={13} color={c.textSecondary} />
            <T v="caption" c="textSecondary" style={{ flex: 1 }} lines={2}>
              {`Read from the link${source.title ? `: ${source.title}` : ''}. Dates and people come from you.`}
            </T>
          </Row>
        ) : (
          <Notice icon="info">
            I couldn&apos;t open that link. Instagram and some sites keep posts behind a sign-in. A screenshot of the post works instead.
          </Notice>
        )
      ) : null}
      {!shot && LINK.test(words) && !reading && source?.kind === 'link' && !source.ok ? (
        <Button
          label="Use a screenshot"
          icon="photo"
          kind="secondary"
          grow={false}
          onPress={async () => {
            const pic = await pickTicketImage().catch(() => null);
            if (!pic) return;
            track('plan_screenshot_added', { from: 'link_failed' });
            setShot(pic);
            read(words, pic);
          }}
        />
      ) : null}

      {readFailed ? <Notice icon="info">I couldn&apos;t read all of that just now. Check the details below; I&apos;ll still use your words.</Notice> : null}

      <Row between>
        <T v="title">{words.trim() ? 'Here’s what I got' : 'Your trip'}</T>
        {!reading && words.trim() && !readFailed ? (
          <Row gap={4}>
            <Icon name="sparkles" size={13} color={c.aiIcon} />
            <T v="label" c="textSecondary">
              Filled from your words
            </T>
          </Row>
        ) : null}
      </Row>

      <Card gap={0} pad={false} style={{ paddingHorizontal: 14 }}>
        <Line
          icon="map-pin"
          label="Where"
          loading={reading}
          value={place || 'Suggest a place for me'}
          sub={choosing ? 'I’ll pick the better fit, or tap to choose' : `Starting from ${d.from}`}
          onPress={() => setEditing('where')}
        />
        <Line
          icon="calendar"
          label="When"
          loading={reading}
          value={`${range(d.start, d.end)} · ${nights} night${nights === 1 ? '' : 's'}`}
          sub={d.datesAssumed ? 'You didn’t say, so I picked the next weekend' : d.dateLabel ? dateLabel(d.dateLabel) : undefined}
          flag={d.datesAssumed}
          onPress={() => setEditing('when')}
        />
        <Line icon="users" label="Who" loading={reading} value={peopleLine(d)} sub={d.peopleAssumed ? 'You didn’t say how many, tap to change' : undefined} flag={d.peopleAssumed} onPress={() => setEditing('who')} />
        <Line icon="wallet" label="Budget" loading={reading} value={d.budget ? `About ${inr(d.budget)} each, all in` : 'Flexible'} onPress={() => setEditing('budget')} />
        <Line icon="route" pic={({ train: 'train', flight: 'airplane', drive: 'car', bus: 'bus' } as Record<string, Icon3DName>)[d.modes[0] ?? ''] ?? 'compass'} label="Getting there" loading={reading} value={d.modes.length ? d.modes.map((m) => MODE_LABEL[m]?.[0] ?? m).join(' or ') : 'Whatever works best'} onPress={() => setEditing('modes')} />
        <Line icon="leaf" label="Food and pace" loading={reading} value={`${d.food === 'veg' ? 'Vegetarian' : 'Any food'} · ${d.pace === 'packed' ? 'Packed days' : 'Relaxed'}`} onPress={() => setEditing('style')} />
        <Line icon="heart" label="Also" loading={reading} value={d.wishes ? cap(d.wishes) : 'Anything else? (optional)'} muted={!d.wishes} onPress={() => setEditing('wishes')} last />
      </Card>
      {remembered ? (
        <Pressable accessibilityRole="link" onPress={() => router.push('/memory' as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -6 }}>
          <Icon name="sparkles" size={13} color={c.aiIcon} />
          <T v="caption" c="textSecondary" style={{ flex: 1 }}>
            Started from what Trip AI remembers about you. Change it in You.
          </T>
        </Pressable>
      ) : null}

      <Card gap={8}>
        <Row gap={8}>
          <Icon name="sparkles" size={15} color={c.aiIcon} />
          <T v="bodyStrong" style={{ flex: 1 }}>
            Want to change something? Just type it
          </T>
        </Row>
        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.sunken, borderRadius: 22, paddingLeft: 14, paddingRight: 4, minHeight: 44 }}>
          <TextInput
            value={more}
            onChangeText={setMore}
            onSubmitEditing={() => followUp(more)}
            placeholder={dictation.listening ? 'Listening…' : 'Make it 5 of us, by train, Gokarna instead'}
            placeholderTextColor={c.textSecondary}
            returnKeyType="send"
            editable={!changing && !reading}
            accessibilityLabel="Type a change to the trip"
            style={{ flex: 1, color: c.text, fontSize: 15, paddingVertical: 10 }}
          />
          {dictation.available && !more.trim() ? (
            <Pressable accessibilityRole="button" accessibilityLabel={dictation.listening ? 'Stop listening' : 'Speak a change'} onPress={dictation.listening ? dictation.stop : dictation.start} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="microphone" size={18} color={dictation.listening ? c.danger : c.textSecondary} />
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Change the trip"
              disabled={!more.trim() || changing || reading}
              onPress={() => followUp(more)}
              style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: more.trim() ? c.action : c.border, alignItems: 'center', justifyContent: 'center' }}>
              {changing ? <ActivityIndicator size="small" color={c.onAction} /> : <Icon name="send" size={16} color={c.onAction} />}
            </Pressable>
          )}
        </View>
        {changing ? (
          <T v="caption" c="textSecondary">
            Updating your trip…
          </T>
        ) : lastChange ? (
          lastChange.changed.length ? (
            <Row gap={6} center={false}>
              <Icon name="check" size={14} color={c.success} />
              <T v="caption" c="textSecondary" style={{ flex: 1 }}>
                {`Changed: ${lastChange.changed.join(' · ')}`}
              </T>
            </Row>
          ) : (
            <T v="caption" c="textSecondary">
              {`I couldn't spot a change in “${lastChange.said}”. Try “4 of us” or “by train”, or tap a detail above.`}
            </T>
          )
        ) : null}
      </Card>

      {!profile?.name ? <Field label="Your name, so friends know who planned it" value={name} onChangeText={setNameText} placeholder="Your name" maxLength={40} /> : null}

      <Row gap={6}>
        <Icon name="lock" size={14} color={c.textSecondary} />
        <T v="caption" c="textSecondary" style={{ flex: 1 }}>
          Costs are estimates. You can change anything after the plan is made.
        </T>
      </Row>

      <Sheet visible={editing === 'words'} onClose={() => setEditing(null)} title="Your trip in your words">
        <Field value={draftWords} onChangeText={setDraftWords} multiline autoFocus placeholder="3 of us, Coorg, Christmas long weekend, veg food, bus" />
        <Button
          label="Read it again"
          icon="sparkles"
          grow={false}
          disabled={!draftWords.trim()}
          onPress={() => {
            setWords(draftWords);
            setEditing(null);
            track('trip_words_changed');
            read(draftWords);
          }}
        />
      </Sheet>

      <Sheet visible={editing === 'where'} onClose={() => setEditing(null)} title="Where to?">
        <Field label="Place" value={d.destination} onChangeText={(v) => change({ destination: v })} placeholder="Leave empty and I'll suggest one" />
        {choosing ? (
          <Row gap={6} wrap>
            {choices.map((x) => (
              <Chip key={x} label={x} onPress={() => change({ destination: x })} />
            ))}
          </Row>
        ) : null}
        {ideas.length && !choosing ? (
          <Row gap={6} wrap>
            {ideas.map((i) => (
              <Chip key={i.place} label={i.place} selected={d.destination === i.place} onPress={() => change({ destination: i.place })} />
            ))}
          </Row>
        ) : null}
        <Field label="Starting from" value={d.from} onChangeText={(v) => change({ from: v })} placeholder="Bengaluru" />
        <Row gap={6} wrap>
          {CITIES.map((cty) => (
            <Chip key={cty} label={cty} selected={d.from === cty} onPress={() => change({ from: cty })} />
          ))}
        </Row>
        <Button label="Done" grow={false} onPress={() => setEditing(null)} />
      </Sheet>

      <Sheet visible={editing === 'when'} onClose={() => setEditing(null)} title="When?">
        {weekends.length ? (
          <Col gap={6}>
            <T v="caption" c="textSecondary">
              Long weekends
            </T>
            <Row gap={6} wrap>
              {weekends.map((w) => (
                <Chip key={w.start} label={`${w.label} · ${range(w.start, w.end)}`} selected={d.start === w.start && d.end === w.end} onPress={() => change({ start: w.start, end: w.end, dateLabel: `${w.label} long weekend`, datesAssumed: false })} />
              ))}
            </Row>
          </Col>
        ) : null}
        <Col gap={6}>
          <T v="caption" c="textSecondary">
            Weekends
          </T>
          <Row gap={6} wrap>
            {fridays.map((f, i) => (
              <Chip key={f} label={range(f, addDays(f, 2))} selected={d.start === f && d.end === addDays(f, 2)} onPress={() => change({ start: f, end: addDays(f, 2), dateLabel: i === 0 ? 'next weekend' : '', datesAssumed: false })} />
            ))}
          </Row>
        </Col>
        <Field
          label="Or another start date"
          value={otherDate}
          onChangeText={(v) => {
            setOtherDate(v);
            const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v.trim());
            if (m) {
              const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
              if (parseDay(iso) && iso >= today) change({ start: iso, end: addDays(iso, nights), dateLabel: '', datesAssumed: false });
            }
          }}
          placeholder="DD/MM/YYYY"
          keyboardType="numbers-and-punctuation"
        />
        {otherDate && !customStart ? (
          <T v="caption" c="danger">
            Use a future date like 24/12/2026
          </T>
        ) : null}
        <Card flat style={{ backgroundColor: c.sunken, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Col gap={0}>
            <T v="bodyStrong">{`${nights} night${nights === 1 ? '' : 's'}`}</T>
            <T v="caption" c="textSecondary">{`${day(d.start)} to ${day(d.end)}`}</T>
          </Col>
          <Row gap={12}>
            <Step icon="minus" label="One night less" disabled={nights <= 1} onPress={() => change({ end: addDays(d.start, nights - 1), datesAssumed: false })} />
            <Step icon="plus" label="One night more" disabled={nights >= 14} onPress={() => change({ end: addDays(d.start, nights + 1), datesAssumed: false })} />
          </Row>
        </Card>
        <Button label="Done" grow={false} onPress={() => setEditing(null)} />
      </Sheet>

      <Sheet visible={editing === 'who'} onClose={() => setEditing(null)} title="Who's going?">
        <Seg<Who>
          items={[
            { value: 'solo', label: 'Solo' },
            { value: 'couple', label: 'Couple' },
            { value: 'friends', label: 'Friends' },
            { value: 'family', label: 'Family' },
          ]}
          value={d.who}
          onChange={(w) => change({ who: w, travellers: w === 'solo' ? 1 : w === 'couple' ? 2 : Math.max(3, d.travellers), peopleAssumed: false })}
        />
        {d.who === 'friends' || d.who === 'family' ? (
          <Card flat style={{ backgroundColor: c.sunken, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <T v="body">People, including you</T>
            <Row gap={14}>
              <Step icon="minus" label="Fewer people" disabled={d.travellers <= 2} onPress={() => change({ travellers: d.travellers - 1, peopleAssumed: false })} />
              <T v="title">{d.travellers}</T>
              <Step icon="plus" label="More people" disabled={d.travellers >= 20} onPress={() => change({ travellers: d.travellers + 1, peopleAssumed: false })} />
            </Row>
          </Card>
        ) : null}
        <Button label="Done" grow={false} onPress={() => { change({ peopleAssumed: false }); setEditing(null); }} />
      </Sheet>

      <Sheet visible={editing === 'budget'} onClose={() => setEditing(null)} title="Budget per person, all in">
        <Row gap={6} wrap>
          {BUDGETS.map(([v, l]) => (
            <Chip key={v} label={`About ${l}`} selected={d.budget === v} onPress={() => change({ budget: v })} />
          ))}
          <Chip label="Flexible" selected={d.budget === null} onPress={() => change({ budget: null })} />
        </Row>
        <Field
          label="Or an amount (₹)"
          value={d.budget && !BUDGETS.some(([v]) => v === d.budget) ? String(d.budget) : ''}
          onChangeText={(v) => {
            const n = Number(v.replace(/[^\d]/g, ''));
            change({ budget: n >= 500 ? n : null });
          }}
          keyboardType="number-pad"
          placeholder="15000"
        />
        <Button label="Done" grow={false} onPress={() => setEditing(null)} />
      </Sheet>

      <Sheet visible={editing === 'modes'} onClose={() => setEditing(null)} title="Getting there">
        <T v="caption" c="textSecondary">
          Pick any. Leave all off and I&apos;ll suggest the best.
        </T>
        <Row gap={6} wrap>
          {(['bus', 'train', 'flight', 'drive'] as const).map((m) => (
            <Chip key={m} label={MODE_LABEL[m][0]} icon={MODE_LABEL[m][1]} selected={d.modes.includes(m)} onPress={() => change({ modes: d.modes.includes(m) ? d.modes.filter((x) => x !== m) : [...d.modes, m] })} />
          ))}
        </Row>
        <Button label="Done" grow={false} onPress={() => setEditing(null)} />
      </Sheet>

      <Sheet visible={editing === 'style'} onClose={() => setEditing(null)} title="Food and pace">
        <T v="caption" c="textSecondary">
          Food
        </T>
        <Seg items={[{ value: 'any', label: 'Any food' }, { value: 'veg', label: 'Vegetarian' }]} value={d.food} onChange={(v) => change({ food: v })} />
        <T v="caption" c="textSecondary">
          Pace
        </T>
        <Seg items={[{ value: 'relaxed', label: 'Relaxed' }, { value: 'packed', label: 'Packed days' }]} value={d.pace} onChange={(v) => change({ pace: v })} />
        <Button label="Done" grow={false} onPress={() => setEditing(null)} />
      </Sheet>

      <Sheet visible={editing === 'wishes'} onClose={() => setEditing(null)} title="Anything else?">
        <Field value={d.wishes} onChangeText={(v) => change({ wishes: v })} multiline placeholder="Coffee estates, not too much driving, a stay with a pool" />
        <Button label="Done" grow={false} onPress={() => setEditing(null)} />
      </Sheet>
    </Screen>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "feb" -> "February", "next weekend" -> "Next weekend". */
const dateLabel = (s: string) => MONTHS.find((m) => m.slice(0, 3).toLowerCase() === s.trim().toLowerCase().slice(0, 3) && s.trim().length <= m.length && m.toLowerCase().startsWith(s.trim().toLowerCase())) ?? cap(s);

// The review rows use 3D pictures for each kind of detail.
const LINE_3D: Partial<Record<IconName, Icon3DName>> = {
  'map-pin': 'pin',
  calendar: 'calendar',
  users: 'people',
  wallet: 'money',
  route: 'bus',
  leaf: 'food',
  heart: 'sparkles',
};

function Line({ icon, pic, label, value, sub, onPress, loading, flag, muted, last }: { icon: IconName; pic?: Icon3DName; label: string; value: string; sub?: string; onPress: () => void; loading?: boolean; flag?: boolean; muted?: boolean; last?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value}${flag ? ', assumed' : ''}. Change`} onPress={onPress} disabled={loading} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: c.hairline }, pressed && { opacity: 0.6 }]}>
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: flag ? c.ai : c.sunken, alignItems: 'center', justifyContent: 'center' }}>
        {pic || LINE_3D[icon] ? <Icon3D name={pic ?? LINE_3D[icon]!} size={28} /> : <Icon name={icon} size={17} color={flag ? c.aiIcon : c.tagText} />}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Row gap={6}>
          <T v="label" c="textSecondary">
            {label}
          </T>
          {flag && !loading ? (
            <View style={{ backgroundColor: c.ai, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 }}>
              <T v="label" c="aiIcon" style={{ fontSize: 10.5, letterSpacing: 0.3 }}>
                ASSUMED
              </T>
            </View>
          ) : null}
        </Row>
        {loading ? (
          <Skeleton w="70%" h={14} />
        ) : (
          <T v="bodyStrong" c={muted ? 'textSecondary' : 'text'} lines={2}>
            {value}
          </T>
        )}
        {sub && !loading ? (
          <T v="caption" c={flag ? 'aiIcon' : 'textSecondary'} lines={2}>
            {sub}
          </T>
        ) : null}
      </View>
      <Icon name="chevron-right" size={16} color={c.textSecondary} />
    </Pressable>
  );
}

function Step({ icon, label, onPress, disabled }: { icon: 'plus' | 'minus'; label: string; onPress: () => void; disabled?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled} style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: c.borderStrong, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1 }}>
      <Icon name={icon} size={16} color={c.text} />
    </Pressable>
  );
}
