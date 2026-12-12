import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Button, Card, Chip, Col, Eyebrow, Row, Sheet, T, useToast } from '@/components/ui';
import { track } from '@/lib/analytics';
import { BUDGET, FOOD, groupSummary, loadPrefs, type MemberPrefs, PACE, prefLabels, type Prefs, RHYTHM, savePrefs } from '@/lib/group';
import type { Member, Trip } from '@/lib/types';
import { useTheme } from '@/theme';

export const EMPTY_PREFS: Prefs = { food: null, pace: null, budget: null, rhythm: null };

function Pick<V extends string>({ title, items, value, onChange }: { title: string; items: { value: V; label: string }[]; value: V | null; onChange: (v: V) => void }) {
  return (
    <Col gap={8}>
      <T v="label" c="textSecondary">
        {title}
      </T>
      <Row gap={6} wrap>
        {items.map((it) => (
          <Chip key={it.value} label={it.label} selected={value === it.value} onPress={() => onChange(it.value)} />
        ))}
      </Row>
    </Col>
  );
}

/** Four quick taps: food, pace, budget, mornings. */
export function PrefsForm({ value, onChange }: { value: Prefs; onChange: (p: Prefs) => void }) {
  return (
    <Col gap={14}>
      <Pick title="Food" items={FOOD} value={value.food} onChange={(food) => onChange({ ...value, food })} />
      <Pick title="Pace" items={PACE} value={value.pace} onChange={(pace) => onChange({ ...value, pace })} />
      <Pick title="Budget for you, all in" items={BUDGET} value={value.budget} onChange={(budget) => onChange({ ...value, budget })} />
      <Pick title="Mornings" items={RHYTHM} value={value.rhythm} onChange={(rhythm) => onChange({ ...value, rhythm })} />
    </Col>
  );
}

export const prefsReady = (p: Prefs) => !!(p.food || p.pace || p.budget || p.rhythm);

/** The group's tastes on the trip page, with a way to add or change yours. */
export function GroupCard({ trip, members, me, canEdit, version }: { trip: Trip; members: Member[]; me: string; canEdit: boolean; version: string }) {
  const { c } = useTheme();
  const toast = useToast();
  const [all, setAll] = useState<MemberPrefs[] | null>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Prefs>(EMPTY_PREFS);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    loadPrefs(trip.id)
      .then(setAll)
      .catch(() => setAll([]));
  }, [trip.id]);
  // Reload when the chat changes, since saving answers posts a line there.
  useEffect(() => {
    load();
  }, [load, version]);

  if (all === null) return null;
  const inTrip = all.filter((p) => members.some((m) => m.user_id === p.user_id));
  const mine = inTrip.find((p) => p.user_id === me);
  const sum = groupSummary(inTrip);
  const missing = Math.max(0, trip.travellers - inTrip.length);
  const request = (trip.request ?? {}) as { food?: string };
  const askVeg = canEdit && sum.vegMajority && request.food !== 'veg';

  const save = async () => {
    setBusy(true);
    try {
      await savePrefs(trip.id, draft);
      track('prefs_saved', { from: 'trip' });
      setOpen(false);
      load();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Card gap={10}>
        <Row between>
          <Eyebrow>What the group likes</Eyebrow>
          <T v="label" c="mute">
            {`${inTrip.length} of ${trip.travellers} answered`}
          </T>
        </Row>
        {sum.lines.length ? (
          <T v="title" style={{ fontSize: 19, lineHeight: 25 }}>
            {sum.lines.join(' · ')}
          </T>
        ) : (
          <T v="body" c="textSecondary">
            Nobody has said what they like yet. Food, pace and budget take four taps.
          </T>
        )}
        {inTrip.map((p) => {
          const m = members.find((x) => x.user_id === p.user_id);
          return (
            <Row key={p.user_id} gap={10} center={false}>
              <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: c.tag, alignItems: 'center', justifyContent: 'center' }}>
                <T v="label" c="tagText" style={{ fontSize: 11 }}>
                  {(m?.name || '?').charAt(0).toUpperCase()}
                </T>
              </View>
              <View style={{ flex: 1, gap: 1 }}>
                <T v="bodyStrong" style={{ fontSize: 14 }}>
                  {p.user_id === me ? 'You' : m?.name || 'Guest'}
                </T>
                <T v="caption" c="textSecondary">
                  {prefLabels(p).join(' · ')}
                </T>
              </View>
            </Row>
          );
        })}
        {askVeg ? (
          <Row gap={8} style={{ backgroundColor: c.sunSoft, borderRadius: 14, padding: 10 }}>
            <Icon name="leaf" size={16} color={c.sunText} />
            <T v="caption" c="sunText" style={{ flex: 1 }}>
              {inTrip.length === 1 ? (mine ? 'You eat veg' : 'The one person who answered eats veg') : sum.vegCount === inTrip.length ? 'Everyone who answered eats veg' : `${sum.vegCount} of ${inTrip.length} who answered eat veg`}, and the plan isn&apos;t set to veg yet.
            </T>
            <Button label="Fix it" small grow={false} onPress={() => router.push(`/trip/${trip.id}/chat?q=${encodeURIComponent('Make the food veg-friendly for the whole trip')}` as never)} />
          </Row>
        ) : null}
        <Row gap={8}>
          <Button
            label={mine ? 'Change yours' : 'Add yours'}
            kind={mine ? 'secondary' : 'primary'}
            icon={mine ? 'pencil' : 'plus'}
            onPress={() => {
              setDraft(mine ? { food: mine.food, pace: mine.pace, budget: mine.budget, rhythm: mine.rhythm } : EMPTY_PREFS);
              setOpen(true);
            }}
          />
          {missing ? <Button label="Ask the others" kind="secondary" icon="user-plus" onPress={() => router.push(`/trip/${trip.id}/invite`)} /> : null}
        </Row>
      </Card>
      <Sheet visible={open} onClose={() => setOpen(false)} title="What do you like?">
        <T v="caption" c="textSecondary">
          Everyone in the trip sees this, and Trip AI uses it when it changes the plan.
        </T>
        <PrefsForm value={draft} onChange={setDraft} />
        <Button label="Save" loading={busy} disabled={!prefsReady(draft)} grow={false} onPress={save} />
      </Sheet>
    </>
  );
}
