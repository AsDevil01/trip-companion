import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button, Card, Chip, Col, Empty, Eyebrow, Row, Screen, Sheet, T, useToast } from '@/components/ui';
import { claimTripPerson, deleteExpense } from '@/lib/api';
import { track } from '@/lib/analytics';
import { inr } from '@/lib/format';
import { balances } from '@/lib/settle';
import { useTrip } from '@/lib/trip';
import type { Expense } from '@/lib/types';
import { useTheme } from '@/theme';

export default function Expenses() {
  const { trip, expenses, settlements, me, nameOf, canPost, canEdit, members, refresh, notJoined } = useTrip();
  const { c } = useTheme();
  const toast = useToast();
  const [open, setOpen] = useState<Expense | null>(null);
  const [sure, setSure] = useState(false);
  // "Were you added before you joined?": names someone else added, for a member to take over.
  const [claim, setClaim] = useState<string | null>(null);
  const [notMe, setNotMe] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const show = (e: Expense | null) => {
    setSure(false);
    setOpen(e);
  };
  if (!trip) return null;
  const total = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const mine = balances(expenses, settlements).get(me) ?? 0;
  const base = `/trip/${trip.id}`;
  const planned = (trip.plan?.per_person?.total ?? 0) * (trip.travellers ?? 0);
  const mineToClaim = notJoined.filter((p) => p.created_by !== me);
  const claimed = mineToClaim.find((p) => p.id === claim);
  const doClaim = async () => {
    if (!claimed) return;
    setClaiming(true);
    try {
      await claimTripPerson(claimed.id);
      toast(`${claimed.name}'s costs are now yours`);
      setClaim(null);
      await refresh();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setClaiming(false);
    }
  };
  const splitLabel = (e: Expense) => {
    const n = e.split.length;
    const left = members.filter((m) => !e.split.some((s) => s.user_id === m.user_id) && (!m.joined_at || m.joined_at <= e.created_at)).map((m) => nameOf(m.user_id));
    return `${nameOf(e.paid_by)} paid · split ${n}${left.length && left.length <= 2 ? `, ${left.join(' and ')} skipped` : ''}`;
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen edges={[]}>
        <Row gap={10} center={false} style={{ alignItems: 'stretch' }}>
          <Card style={{ flex: 1 }} gap={2}>
            <Eyebrow>Trip spend</Eyebrow>
            <T v="amount" style={{ fontSize: 28, lineHeight: 34 }}>
              {inr(total)}
            </T>
            {planned ? (
              <T v="label" c="textSecondary">
                {`of about ${inr(planned)} planned`}
              </T>
            ) : null}
          </Card>
          <Card style={{ flex: 1 }} gap={2}>
            <Eyebrow>{mine >= 0 ? 'You get back' : 'You owe'}</Eyebrow>
            <T v="amount" style={{ fontSize: 28, lineHeight: 34 }} c={mine > 0.004 ? 'success' : mine < -0.004 ? 'danger' : 'text'}>
              {inr(Math.abs(mine))}
            </T>
          </Card>
        </Row>
        {canPost && mineToClaim.length && !notMe ? (
          <Card gap={8}>
            <T v="bodyStrong">Were you added before you joined?</T>
            <T v="caption" c="textSecondary">
              Pick your name and the costs split with it become yours.
            </T>
            <Row gap={6} wrap>
              {mineToClaim.map((p) => (
                <Chip key={p.id} label={p.name} selected={claim === p.id} onPress={() => setClaim(claim === p.id ? null : p.id)} />
              ))}
              <Chip label="None of these" onPress={() => setNotMe(true)} />
            </Row>
            {claimed ? <Button label={`Yes, I'm ${claimed.name}`} small grow={false} loading={claiming} onPress={doClaim} /> : null}
          </Card>
        ) : null}
        {expenses.length ? <Button label="Settle up" grow={false} onPress={() => router.push(`${base}/settle`)} /> : null}

        {expenses.length === 0 ? (
          <Empty icon="wallet" title="No expenses yet" sub="Add what you spend as you go. Settle up works out who pays whom." />
        ) : (
          <Card gap={0} style={{ paddingVertical: 2 }}>
            {expenses.map((e, i) => (
              <View key={e.id}>
                <Pressable accessibilityRole="button" onPress={() => show(e)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11 }}>
                  <Col gap={1} style={{ flex: 1 }}>
                    <T v="bodyStrong" mask>
                      {e.title}
                    </T>
                    <T v="caption" c="textSecondary">
                      {splitLabel(e)}
                    </T>
                  </Col>
                  <T v="bodyStrong">{inr(e.amount)}</T>
                </Pressable>
                {i < expenses.length - 1 ? <View style={{ height: 1, backgroundColor: c.border }} /> : null}
              </View>
            ))}
          </Card>
        )}
      </Screen>
      {canPost ? (
        <View style={{ position: 'absolute', right: 20, bottom: 18 }}>
          <Button label="Add expense" icon="plus" small grow={false} onPress={() => router.push(`${base}/add-expense`)} />
        </View>
      ) : null}

      <Sheet visible={!!open} onClose={() => show(null)} title={open?.title}>
        {open ? (
          <Col gap={10}>
            <T v="body">{`${inr(open.amount)} · ${splitLabel(open)}`}</T>
            {open.split.map((s) => (
              <Row key={s.user_id} between>
                <T v="caption">{nameOf(s.user_id)}</T>
                <T v="caption">{inr(s.share)}</T>
              </Row>
            ))}
            {(open.created_by === me || canEdit) && !sure ? <Button label="Delete expense" kind="danger" grow={false} onPress={() => setSure(true)} /> : null}
            {(open.created_by === me || canEdit) && sure ? (
              <Col gap={8}>
                <T v="body">Delete it for everyone? Everyone’s balance changes.</T>
                <Button
                  label="Yes, delete it"
                  kind="danger"
                  grow={false}
                  onPress={async () => {
                    try {
                      await deleteExpense(open.id);
                      track('expense_deleted');
                      show(null);
                      refresh();
                    } catch (err) {
                      toast((err as Error).message);
                    }
                  }}
                />
                <Button label="Keep it" kind="secondary" grow={false} onPress={() => setSure(false)} />
              </Col>
            ) : null}
          </Col>
        ) : null}
      </Sheet>
    </View>
  );
}
