import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Avatar, Button, Card, Checkbox, Chip, Col, Field, Row, Screen, T, useToast } from '@/components/ui';
import { addExpense } from '@/lib/api';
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
  const { trip, members, me, nameOf, refresh } = useTrip();
  const { c } = useTheme();
  const toast = useToast();
  const [amount, setAmount] = useState('');
  const [title, setTitle] = useState('');
  const [cat, setCat] = useState<Expense['category']>('food');
  const [payer, setPayer] = useState(me);
  // Everyone is in the split unless taken out; this keeps working when the people load after the screen opens.
  const [left, setLeft] = useState<string[]>([]);
  const people = useMemo(() => members.map((m) => m.user_id).filter((id) => !left.includes(id)), [members, left]);
  const [saving, setSaving] = useState(false);

  const amt = Number(amount.replace(/[^\d.]/g, '')) || 0;
  const split = useMemo(() => equalSplit(amt, people, payer), [amt, people, payer]);
  if (!trip) return null;
  const close = () => (router.canGoBack() ? router.back() : router.replace(`/trip/${trip.id}/expenses`));

  const save = async () => {
    if (!amt || !people.length || !title.trim()) return;
    setSaving(true);
    try {
      await addExpense({ trip_id: trip.id, title: title.trim(), category: cat, amount: amt, paid_by: payer, split });
      toast(`Added ${inr(amt)}`);
      refresh();
      close();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen keyboard footer={<Button label="Save expense" grow={false} loading={saving} disabled={!amt || !people.length || !title.trim()} onPress={save} />}>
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
        {members.map((m, i) => {
          const on = people.includes(m.user_id);
          const share = split.find((s) => s.user_id === m.user_id)?.share;
          return (
            <Pressable key={m.user_id} onPress={() => setLeft((l) => (on ? [...l, m.user_id] : l.filter((x) => x !== m.user_id)))} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: i < members.length - 1 ? 1 : 0, borderBottomColor: c.border }}>
              <Checkbox on={on} />
              <Avatar name={m.name} size={26} />
              <T v="body" style={{ flex: 1 }}>
                {nameOf(m.user_id)}
              </T>
              <T v={on ? 'bodyStrong' : 'caption'} c={on ? 'text' : 'textSecondary'}>
                {on ? (amt ? inr(share ?? 0, true) : '–') : 'Skipped'}
              </T>
            </Pressable>
          );
        })}
      </Card>
      <Col gap={2}>
        <T v="caption" c="textSecondary">
          {amt ? `Rounded to the paisa · adds up to ${inr(amt)}` : 'Enter the amount to see each share'}
        </T>
      </Col>
    </Screen>
  );
}
