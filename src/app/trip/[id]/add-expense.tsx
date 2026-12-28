import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Avatar, Button, Card, Checkbox, Chip, Col, Field, Row, Screen, Seg, T, useToast } from '@/components/ui';
import { addExpense, addTripPerson, readReceipt } from '@/lib/api';
import { haptic } from '@/lib/haptics';
import { pickTicketImage } from '@/lib/image';
import { inr } from '@/lib/format';
import { equalSplit, sharesSplit } from '@/lib/settle';
import { useTrip } from '@/lib/trip';
import type { Expense } from '@/lib/types';
import { useTheme } from '@/theme';
import { type } from '@/theme/tokens';

type SplitKind = NonNullable<Expense['split_kind']>;
const KINDS: { value: SplitKind; label: string }[] = [
  { value: 'equal', label: 'Equally' },
  { value: 'shares', label: 'By shares' },
  { value: 'exact', label: 'Exact amounts' },
];
const money = (v: string) => Number(v.replace(/[^\d.]/g, '')) || 0;

const CATS: [Expense['category'], string][] = [
  ['food', 'Food'],
  ['travel', 'Travel'],
  ['stay', 'Stay'],
  ['activity', 'Activity'],
  ['other', 'Other'],
];

export default function AddExpense() {
  const { trip, members, me, nameOf, refresh, put, notJoined } = useTrip();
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
  // A bill photo fills in the amount, what it was for and the kind of spend; everything stays editable.
  const [scan, setScan] = useState<'idle' | 'reading' | 'done'>('idle');
  const [scanNote, setScanNote] = useState('');

  const [kind, setKind] = useState<SplitKind>('equal');
  // By shares: everyone starts at 1; 2 for a couple or someone who had more; 0 leaves them out.
  const [shares, setShares] = useState<Record<string, number>>({});
  // Exact amounts: what each person's part came to.
  const [exact, setExact] = useState<Record<string, string>>({});
  const amt = money(amount);
  const split = useMemo(() => {
    if (kind === 'shares') return sharesSplit(amt, everyone.map((p) => ({ user_id: p.id, n: shares[p.id] ?? 1 })), payer);
    if (kind === 'exact') return everyone.map((p) => ({ user_id: p.id, share: Math.round(money(exact[p.id] ?? '') * 100) / 100 })).filter((x) => x.share > 0);
    return equalSplit(amt, people, payer);
  }, [kind, amt, everyone, shares, exact, people, payer]);
  const assigned = Math.round(split.reduce((s, x) => s + x.share, 0) * 100) / 100;
  const leftToAssign = Math.round((amt - assigned) * 100) / 100;
  const splitOk = split.length > 0 && (kind !== 'exact' || Math.abs(leftToAssign) < 0.005);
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
  const scanBill = async () => {
    try {
      const img = await pickTicketImage();
      if (!img) return;
      setScan('reading');
      const r = await readReceipt(trip.id, img.data, img.mime);
      if (r.amount) setAmount(Number.isInteger(r.amount) ? String(r.amount) : r.amount.toFixed(2));
      if (r.title) setTitle(r.title);
      if (r.category) setCat(r.category);
      haptic.success();
      setScanNote(r.amount ? `Read from the bill${r.merchant ? ` at ${r.merchant}` : ''}. Check the amount before saving.` : 'Couldn’t see a total on that bill. Type the amount.');
      setScan('done');
    } catch (e) {
      setScan('idle');
      toast((e as Error).message);
    }
  };
  const close = () => (router.canGoBack() ? router.back() : router.replace(`/trip/${trip.id}/expenses`));

  const save = async () => {
    if (!amt || !splitOk) return;
    setSaving(true);
    try {
      const saved = await addExpense({ trip_id: trip.id, title: title.trim() || (CATS.find(([k]) => k === cat)?.[1] ?? 'Expense'), category: cat, amount: amt, paid_by: payer, split, split_kind: kind });
      // It's in the list before that screen shows; everything else catches up behind it.
      put('expenses', saved);
      refresh();
      toast(`Added ${inr(amt)}`);
      close();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen keyboard footer={<Button label="Save expense" grow={false} loading={saving} disabled={!amt || !splitOk} onPress={save} />}>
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
      <Button
        label={scan === 'reading' ? 'Reading the bill…' : scan === 'done' ? 'Scan another bill' : 'Scan a bill or UPI screenshot'}
        icon="scan"
        kind="secondary"
        loading={scan === 'reading'}
        onPress={scanBill}
      />
      {scan === 'done' && scanNote ? (
        <Row gap={6}>
          <Icon name="sparkles" size={13} color={c.aiIcon} />
          <T v="caption" c="textSecondary" style={{ flex: 1 }}>
            {scanNote}
          </T>
        </Row>
      ) : null}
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
        Split
      </T>
      <Seg items={KINDS} value={kind} onChange={setKind} />
      {kind === 'shares' ? (
        <T v="caption" c="textSecondary">
          Give 2 to a couple or someone who had more. 0 leaves them out.
        </T>
      ) : null}
      <Card gap={0} style={{ paddingVertical: 2 }}>
        {everyone.map((m) => {
          const share = split.find((s) => s.user_id === m.id)?.share;
          const who = (
            <View style={{ flex: 1 }}>
              <T v="body">{m.joined ? nameOf(m.id) : m.name}</T>
              {!m.joined ? (
                <T v="label" c="textSecondary">
                  Not joined yet
                </T>
              ) : null}
            </View>
          );
          if (kind === 'shares') {
            const n = shares[m.id] ?? 1;
            const step = (d: number) => setShares((s) => ({ ...s, [m.id]: Math.max(0, Math.min(9, n + d)) }));
            return (
              <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.hairline }}>
                <Avatar name={m.name} size={26} />
                {who}
                <T v={n ? 'bodyStrong' : 'caption'} c={n ? 'text' : 'textSecondary'} style={{ minWidth: 64, textAlign: 'right' }}>
                  {n ? (amt ? inr(share ?? 0) : '–') : 'Skipped'}
                </T>
                <Row gap={4}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Fewer shares for ${m.name}`} onPress={() => step(-1)} style={[stepStyle(c), Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null]}>
                    <Icon name="minus" size={16} color={c.text} />
                  </Pressable>
                  <T v="bodyStrong" style={{ minWidth: 18, textAlign: 'center' }}>
                    {String(n)}
                  </T>
                  <Pressable accessibilityRole="button" accessibilityLabel={`More shares for ${m.name}`} onPress={() => step(1)} style={[stepStyle(c), Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null]}>
                    <Icon name="plus" size={16} color={c.text} />
                  </Pressable>
                </Row>
              </View>
            );
          }
          if (kind === 'exact')
            return (
              <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.hairline }}>
                <Avatar name={m.name} size={26} />
                {who}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, borderWidth: 1, borderColor: c.borderStrong, borderRadius: 8, paddingHorizontal: 10, height: 40, width: 112 }}>
                  <T v="body" c="textSecondary">
                    ₹
                  </T>
                  <TextInput
                    value={exact[m.id] ?? ''}
                    onChangeText={(v) => setExact((e) => ({ ...e, [m.id]: v.replace(/[^\d.]/g, '') }))}
                    placeholder="0"
                    placeholderTextColor={c.textSecondary}
                    keyboardType="decimal-pad"
                    accessibilityLabel={`${m.name}'s part`}
                    style={[type.body, { color: c.text, flex: 1, minWidth: 0, outlineStyle: 'none', padding: 0 } as object]}
                  />
                </View>
              </View>
            );
          const on = people.includes(m.id);
          return (
            <Pressable key={m.id} accessibilityRole="checkbox" aria-checked={on} accessibilityLabel={m.name} onPress={() => setLeft((l) => (on ? [...l, m.id] : l.filter((x) => x !== m.id)))} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.hairline }}>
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
          {!amt
            ? 'Enter the amount to see each share'
            : kind === 'exact'
              ? Math.abs(leftToAssign) < 0.005
                ? `Adds up to ${inr(amt)}`
                : leftToAssign > 0
                  ? `${inr(leftToAssign)} still to give to someone`
                  : `${inr(-leftToAssign)} more than the total. Take some off.`
              : `Rounded to the paisa, adds up to ${inr(amt)}`}
        </T>
      </Col>
    </Screen>
  );
}

const stepStyle = (c: { borderStrong: string }) => ({ width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: c.borderStrong, alignItems: 'center' as const, justifyContent: 'center' as const });
