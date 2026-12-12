import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Avatar, Button, Card, Checkbox, Chip, Col, Field, Row, Screen, T, useToast } from '@/components/ui';
import { addExpense, addTripPerson } from '@/lib/api';
import { inr } from '@/lib/format';
import { equalSplit } from '@/lib/settle';
import { useTrip } from '@/lib/trip';
import type { Expense } from '@/lib/types';
import { useTheme } from '@/theme';
import { type } from '@/theme/tokens';

const CATS: [Expense['category'], string][] = [
  ['food', 'Food'],
  ['travel', 'Travel'],
  ['stay', 'Stay'],
  ['activity', 'Activity'],
  ['other', 'Other'],
];

export default function AddExpense() {
  const { trip, members, me, nameOf, refresh, notJoined } = useTrip();
  const { c } = useTheme();
  const toast = useToast();
  const [amount, setAmount] = useState('');
  const [title, setTitle] = useState('');
  const [cat, setCat] = useState<Expense['category']>('food');
  const [payer, setPayer] = useState(me);
  // Everyone is in the split unless taken out; this keeps working when the people load after the screen opens.
  const [left, setLeft] = useState<string[]>([]);
  // Everyone who can share a cost: members, then people added before they joined.
  // Someone just added shows at once, before the trip's data reloads.
  const [added, setAdded] = useState<{ id: string; name: string }[]>([]);
  const everyone = useMemo(() => {
    const waiting = [...notJoined, ...added.filter((a) => !notJoined.some((p) => p.id === a.id))];
    return [...members.map((m) => ({ id: m.user_id, name: m.name, joined: true })), ...waiting.map((p) => ({ id: p.id, name: p.name, joined: false }))];
  }, [members, notJoined, added]);
  const people = useMemo(() => everyone.map((p) => p.id).filter((id) => !left.includes(id)), [everyone, left]);
  const [saving, setSaving] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [addBusy, setAddBusy] = useState(false);

  const amt = Number(amount.replace(/[^\d.]/g, '')) || 0;
  const split = useMemo(() => equalSplit(amt, people, payer), [amt, people, payer]);
  if (!trip) return null;
  const missing = Math.max(0, (trip.travellers ?? 0) - everyone.length);
  const addPerson = async () => {
    const n = (adding ?? '').trim();
    if (!n) return;
    setAddBusy(true);
    try {
      const p = await addTripPerson(trip.id, n);
      setAdded((a) => [...a, { id: p.id, name: p.name }]);
      setAdding(null);
      refresh();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setAddBusy(false);
    }
  };
  const close = () => (router.canGoBack() ? router.back() : router.replace(`/trip/${trip.id}/expenses`));

  const save = async () => {
    if (!amt || !people.length) return;
    setSaving(true);
    try {
      await addExpense({ trip_id: trip.id, title: title.trim() || (CATS.find(([k]) => k === cat)?.[1] ?? 'Expense'), category: cat, amount: amt, paid_by: payer, split });
      // Wait for the fresh numbers so the list never flashes "No expenses yet".
      await refresh();
      toast(`Added ${inr(amt)}`);
      close();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen keyboard footer={<Button label="Save expense" grow={false} loading={saving} disabled={!amt || !people.length} onPress={save} />}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={close} style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'flex-start' }, Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null]}>
        <Icon name="x" size={20} color={c.text} />
        <T v="bodyStrong">Add expense</T>
      </Pressable>
      <View style={{ alignItems: 'center', gap: 2, paddingVertical: 6 }}>
        <Row gap={2}>
          <T v="amount" c={amount ? 'text' : 'textSecondary'}>
            ₹
          </T>
          <TextInput
            value={amount}
            onChangeText={(v) => setAmount(v.replace(/[^\d.]/g, ''))}
            placeholder="0"
            placeholderTextColor={c.textSecondary}
            keyboardType="decimal-pad"
            autoFocus
            style={[type.amount, { color: c.text, width: Math.min(240, Math.max(28, (amount || '0').length * 21 + 6)), textAlign: 'left', outlineStyle: 'none', padding: 0 } as object]}
          />
        </Row>
      </View>
      <Field value={title} onChangeText={setTitle} placeholder="What was it for? Lunch, jeep, tickets…" maxLength={120} />
      <Row gap={6} wrap>
        {CATS.map(([k, l]) => (
          <Chip key={k} label={l} selected={cat === k} onPress={() => setCat(k)} />
        ))}
      </Row>
      <T v="caption" c="textSecondary">
        Paid by
      </T>
      <Row gap={6} wrap>
        {members.map((m) => (
          <Chip key={m.user_id} label={m.user_id === me ? 'You' : m.name} selected={payer === m.user_id} onPress={() => setPayer(m.user_id)} />
        ))}
      </Row>
      <T v="caption" c="textSecondary">
        Split equally between
      </T>
      <Card gap={0} style={{ paddingVertical: 2 }}>
        {everyone.map((m, i) => {
          const on = people.includes(m.id);
          const share = split.find((s) => s.user_id === m.id)?.share;
          return (
            <Pressable key={m.id} onPress={() => setLeft((l) => (on ? [...l, m.id] : l.filter((x) => x !== m.id)))} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.border }}>
              <Checkbox on={on} />
              <Avatar name={m.name} size={26} />
              <View style={{ flex: 1 }}>
                <T v="body">{m.joined ? nameOf(m.id) : m.name}</T>
                {!m.joined ? (
                  <T v="label" c="textSecondary">
                    Not joined yet
                  </T>
                ) : null}
              </View>
              <T v={on ? 'bodyStrong' : 'caption'} c={on ? 'text' : 'textSecondary'}>
                {on ? (amt ? inr(share ?? 0) : '–') : 'Skipped'}
              </T>
            </Pressable>
          );
        })}
        {adding === null ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setAdding('')}
            style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 }, Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null]}>
            <Icon name="user-plus" size={18} color={c.link} />
            <T v="body" c="link" style={{ flex: 1 }}>
              {missing ? `Add someone who hasn't joined (${missing} more going)` : "Add someone who hasn't joined"}
            </T>
          </Pressable>
        ) : (
          <Row gap={8} style={{ paddingVertical: 8 }}>
            <View style={{ flex: 1 }}>
              <Field value={adding} onChangeText={setAdding} placeholder="Their name" maxLength={40} autoFocus onSubmitEditing={addPerson} />
            </View>
            <Button label="Add" small grow={false} loading={addBusy} disabled={!adding.trim()} onPress={addPerson} />
          </Row>
        )}
      </Card>
      <Col gap={2}>
        <T v="caption" c="textSecondary">
          {amt ? `Rounded to the paisa · adds up to ${inr(amt)}` : 'Enter the amount to see each share'}
        </T>
      </Col>
    </Screen>
  );
}
