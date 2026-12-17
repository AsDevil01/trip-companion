// What Trip AI remembers about how you like to travel. New plans start from this; you can change or clear any of it.
import { router } from 'expo-router';
import { useState } from 'react';

import { forget } from '@/lib/foryou';
import { Back, Button, Card, Chip, Col, Field, Notice, Row, Screen, T, useToast } from '@/components/ui';
import { type Taste, useAuth } from '@/lib/auth';
import { inr } from '@/lib/format';
import { haptic } from '@/lib/haptics';

type Mode = NonNullable<Taste['modes']>[number];
const MODES: [Mode, string][] = [
  ['bus', 'Bus'],
  ['train', 'Train'],
  ['flight', 'Flight'],
  ['drive', 'Own car'],
];
const BUDGETS = [5000, 8000, 12000, 20000];

export default function Memory() {
  const { profile, setTaste } = useAuth();
  const toast = useToast();
  const t = profile?.taste ?? {};
  const [food, setFood] = useState<Taste['food']>(t.food ?? null);
  const [pace, setPace] = useState<Taste['pace']>(t.pace ?? null);
  const [modes, setModes] = useState<Mode[]>(t.modes ?? []);
  const [budget, setBudget] = useState<number | null>(t.budget ?? null);
  const [notes, setNotes] = useState(t.notes ?? '');
  const [saving, setSaving] = useState(false);

  const save = async (next: Taste, msg: string) => {
    setSaving(true);
    try {
      await setTaste(next);
      haptic.success();
      toast(msg);
      if (router.canGoBack()) router.back();
      else router.replace('/you');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setSaving(false);
    }
  };
  const empty = !food && !pace && !modes.length && !budget && !notes.trim();

  return (
    <Screen footer={<Button label="Save" grow={false} loading={saving} onPress={() => save({ food, pace, modes, budget, notes: notes.trim().slice(0, 300) || null }, 'Trip AI will plan with this from now on')} />}>
      <Back label="You" href="/you" />
      <Col gap={4}>
        <T v="display">What Trip AI remembers</T>
        <T v="body" c="textSecondary">
          New plans start from this, so you don&apos;t have to say it every time. What you type for a trip still wins.
        </T>
      </Col>

      <Card gap={10}>
        <T v="bodyStrong">Food</T>
        <Row gap={6} wrap>
          <Chip label="Vegetarian" selected={food === 'veg'} onPress={() => setFood(food === 'veg' ? null : 'veg')} />
          <Chip label="Anything" selected={food === 'any'} onPress={() => setFood(food === 'any' ? null : 'any')} />
        </Row>
        <T v="bodyStrong">Pace</T>
        <Row gap={6} wrap>
          <Chip label="Relaxed days" selected={pace === 'relaxed'} onPress={() => setPace(pace === 'relaxed' ? null : 'relaxed')} />
          <Chip label="Packed days" selected={pace === 'packed'} onPress={() => setPace(pace === 'packed' ? null : 'packed')} />
        </Row>
        <T v="bodyStrong">Getting there</T>
        <Row gap={6} wrap>
          {MODES.map(([m, label]) => (
            <Chip key={m} label={label} selected={modes.includes(m)} onPress={() => setModes((x) => (x.includes(m) ? x.filter((y) => y !== m) : [...x, m]))} />
          ))}
        </Row>
        <T v="bodyStrong">Budget each, all in</T>
        <Row gap={6} wrap>
          {BUDGETS.map((b) => (
            <Chip key={b} label={`About ${inr(b)}`} selected={budget === b} onPress={() => setBudget(budget === b ? null : b)} />
          ))}
        </Row>
      </Card>

      <Card gap={8}>
        <T v="bodyStrong">Anything else Trip AI should know</T>
        <Field value={notes} onChangeText={setNotes} multiline maxLength={300} placeholder="No early starts, we love waterfalls, one of us doesn't do long walks" />
      </Card>

      <Card gap={8}>
        <T v="bodyStrong">Recent searches</T>
        <T v="caption" c="textSecondary">
          The trips you type and the ideas you open are kept on this device to pick ideas for you on Home.
        </T>
        <Button
          label="Clear recent searches"
          kind="secondary"
          icon="trash"
          grow={false}
          onPress={async () => {
            await forget();
            toast('Recent searches cleared');
          }}
        />
      </Card>

      <Notice icon="lock">Only you see this. It is used for plans you make, not shown to the group.</Notice>
      {empty ? null : <Button label="Forget all of this" kind="ghost" icon="trash" grow={false} onPress={() => save({}, 'Trip AI forgot your preferences')} />}
    </Screen>
  );
}
