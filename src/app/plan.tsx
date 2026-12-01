import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Back, Button, Card, Chip, Col, Field, Row, Screen, Seg, T } from '@/components/ui';
import { track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { addDays, compactRange, day, nextWeekend, parseDay } from '@/lib/format';
import { setPendingPlan } from '@/lib/pending';
import type { PlanRequest, TravelMode } from '@/lib/types';
import { useTheme } from '@/theme';

type Length = PlanRequest['length'];
const NIGHTS: Record<Length, number[]> = { weekend: [2], short: [3, 4, 5], week: [6, 7, 9] };

function upcomingStarts(length: Length): string[] {
  const [fri] = nextWeekend();
  // Weekends start on Fridays; longer trips can start any day, so offer the next few Fridays and Saturdays.
  const out: string[] = [];
  for (let w = 0; w < 6; w++) {
    out.push(addDays(fri, w * 7));
    if (length !== 'weekend') out.push(addDays(fri, w * 7 + 1));
  }
  return out.slice(0, length === 'weekend' ? 6 : 8);
}

export default function Plan() {
  const { c } = useTheme();
  const params = useLocalSearchParams<{ text?: string; destination?: string; length?: Length }>();
  const { profile, setName } = useAuth();

  const [text, setText] = useState(params.text ?? '');
  const [destination, setDestination] = useState(params.destination ?? '');
  const [from, setFrom] = useState(profile?.home_city || 'Bengaluru');
  const [length, setLength] = useState<Length>(params.length === 'short' || params.length === 'week' ? params.length : 'weekend');
  const starts = useMemo(() => upcomingStarts(length), [length]);
  const [start, setStart] = useState<string>(starts[0]);
  const [nights, setNights] = useState<number>(NIGHTS[length][0]);
  const [who, setWho] = useState<PlanRequest['who']>('friends');
  const [count, setCount] = useState(4);
  const [budget, setBudget] = useState<number | undefined>(undefined);
  const [food, setFood] = useState<'veg' | 'any'>('any');
  const [pace, setPace] = useState<'relaxed' | 'packed'>('relaxed');
  const [modes, setModes] = useState<TravelMode[]>([]);
  const [name, setNameText] = useState(profile?.name ?? '');
  const [otherDate, setOtherDate] = useState('');

  const changeLength = (l: Length) => {
    setLength(l);
    const s = upcomingStarts(l);
    setStart(s[0]);
    setNights(NIGHTS[l][0]);
  };

  const toggleMode = (m: TravelMode) => setModes((ms) => (ms.includes(m) ? ms.filter((x) => x !== m) : [...ms, m]));

  const customStart = (() => {
    const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(otherDate.trim());
    if (!m) return null;
    const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    return parseDay(iso) ? iso : null;
  })();
  const startDate = customStart ?? start;

  const submit = async () => {
    if (name.trim() && name.trim() !== profile?.name) await setName(name);
    const req: PlanRequest = {
      text: text.trim() || undefined,
      destination: destination.trim() || undefined,
      start_city: from.trim() || 'Bengaluru',
      length,
      start_date: startDate,
      end_date: addDays(startDate, nights),
      travellers: who === 'solo' ? 1 : who === 'couple' ? 2 : count,
      who,
      budget_per_person: budget,
      food,
      pace,
      modes: modes.length ? modes : undefined,
    };
    track('plan_form_submitted', { length, who, nights, budget: budget ?? 'unsure', food, pace, modes: modes.join(',') || 'any' });
    setPendingPlan(req);
    router.push('/planning');
  };

  return (
    <Screen keyboard footer={<Button label="Plan my trip" icon="sparkles" onPress={submit} grow={false} />}>
      <Back label="Discover" href="/" />
      <T v="display">Plan a trip</T>
      <T v="caption" c="textSecondary">
        Type it, pick options, or both. You can change everything after.
      </T>

      <Field label="In your words (optional)" value={text} onChangeText={setText} multiline placeholder="4 friends, hills, lots of coffee, not too much driving" />
      <Row gap={10} center={false}>
        <View style={{ flex: 1 }}>
          <Field label="Where to" value={destination} onChangeText={setDestination} placeholder="Leave empty for ideas" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="From" value={from} onChangeText={setFrom} placeholder="Bengaluru" />
        </View>
      </Row>

      <Col gap={6}>
        <T v="caption" c="textSecondary">
          How long
        </T>
        <Seg
          items={[
            { value: 'weekend', label: 'Weekend' },
            { value: 'short', label: '4–6 days' },
            { value: 'week', label: 'A week+' },
          ]}
          value={length}
          onChange={changeLength}
        />
      </Col>

      <Col gap={6}>
        <T v="caption" c="textSecondary">
          {length === 'weekend' ? 'Which weekend' : 'Start date'}
        </T>
        <Row gap={6} wrap>
          {starts.map((s) => (
            <Chip key={s} label={length === 'weekend' ? compactRange(s, addDays(s, 2)) : day(s)} selected={!customStart && start === s} onPress={() => { setOtherDate(''); setStart(s); }} />
          ))}
        </Row>
        <Field value={otherDate} onChangeText={setOtherDate} placeholder="Other date: DD/MM/YYYY" keyboardType="numbers-and-punctuation" />
        {length !== 'weekend' ? (
          <Row gap={6} wrap>
            {NIGHTS[length].map((n) => (
              <Chip key={n} label={`${n} nights`} selected={nights === n} onPress={() => setNights(n)} />
            ))}
          </Row>
        ) : null}
        <T v="caption" c="textSecondary">
          {`${day(startDate)} to ${day(addDays(startDate, nights))} · ${nights} night${nights === 1 ? '' : 's'}`}
        </T>
      </Col>

      <Col gap={6}>
        <T v="caption" c="textSecondary">
          Who&apos;s going
        </T>
        <Row gap={6} wrap>
          {(
            [
              ['solo', 'Solo'],
              ['couple', 'Couple'],
              ['friends', 'Friends'],
              ['family', 'Family'],
            ] as const
          ).map(([v, l]) => (
            <Chip key={v} label={l} selected={who === v} onPress={() => setWho(v)} />
          ))}
        </Row>
        {who === 'friends' || who === 'family' ? (
          <Card style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <T v="body">People</T>
            <Row gap={14}>
              <Stepper icon="x" label="Fewer people" onPress={() => setCount((n) => Math.max(2, n - 1))} disabled={count <= 2} />
              <T v="bodyStrong">{count}</T>
              <Stepper icon="plus" label="More people" onPress={() => setCount((n) => Math.min(20, n + 1))} disabled={count >= 20} />
            </Row>
          </Card>
        ) : null}
      </Col>

      <Col gap={6}>
        <T v="caption" c="textSecondary">
          Budget per person, all in
        </T>
        <Row gap={6} wrap>
          {(
            [
              [5000, 'Under ₹5k'],
              [10000, '₹5–10k'],
              [20000, '₹10–20k'],
              [40000, '₹20k+'],
            ] as const
          ).map(([v, l]) => (
            <Chip key={v} label={l} selected={budget === v} onPress={() => setBudget(budget === v ? undefined : v)} />
          ))}
          <Chip label="Not sure" selected={budget === undefined} onPress={() => setBudget(undefined)} />
        </Row>
      </Col>

      <Col gap={6}>
        <T v="caption" c="textSecondary">
          Getting there (pick any)
        </T>
        <Row gap={6} wrap>
          {(
            [
              ['bus', 'Bus', 'bus'],
              ['train', 'Train', 'train'],
              ['flight', 'Flight', 'plane'],
              ['drive', 'Own car', 'car'],
            ] as const
          ).map(([v, l, ic]) => (
            <Chip key={v} label={l} icon={ic} selected={modes.includes(v)} onPress={() => toggleMode(v)} />
          ))}
        </Row>
      </Col>

      <Row gap={10} center={false}>
        <Col gap={6} style={{ flex: 1 }}>
          <T v="caption" c="textSecondary">
            Food
          </T>
          <Seg items={[{ value: 'any', label: 'Any' }, { value: 'veg', label: 'Veg' }]} value={food} onChange={setFood} />
        </Col>
        <Col gap={6} style={{ flex: 1 }}>
          <T v="caption" c="textSecondary">
            Pace
          </T>
          <Seg items={[{ value: 'relaxed', label: 'Relaxed' }, { value: 'packed', label: 'Packed' }]} value={pace} onChange={setPace} />
        </Col>
      </Row>

      {!profile?.name ? <Field label="Your name, so friends know who planned it" value={name} onChangeText={setNameText} placeholder="Your name" maxLength={40} /> : null}

      <Row gap={6}>
        <Icon name="lock" size={14} color={c.textSecondary} />
        <T v="caption" c="textSecondary" style={{ flex: 1 }}>
          Costs are estimates. You book and pay on partner sites.
        </T>
      </Row>
    </Screen>
  );
}

function Stepper({ icon, label, onPress, disabled }: { icon: 'plus' | 'x'; label: string; onPress: () => void; disabled?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled} style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: c.borderStrong, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1 }}>
      {icon === 'plus' ? <Icon name="plus" size={16} color={c.text} /> : <View style={{ width: 12, height: 2, borderRadius: 1, backgroundColor: c.text }} />}
    </Pressable>
  );
}
