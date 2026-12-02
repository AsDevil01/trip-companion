import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button, Card, Col, Empty, Row, Screen, Sheet, T, useToast } from '@/components/ui';
import { deleteExpense } from '@/lib/api';
import { track } from '@/lib/analytics';
import { inr } from '@/lib/format';
import { balances } from '@/lib/settle';
import { useTrip } from '@/lib/trip';
import type { Expense } from '@/lib/types';
import { useTheme } from '@/theme';

export default function Expenses() {
  const { trip, expenses, settlements, me, nameOf, canPost, canEdit, members, refresh } = useTrip();
  const { c } = useTheme();
  const toast = useToast();
  const [open, setOpen] = useState<Expense | null>(null);
  const [sure, setSure] = useState(false);
  const show = (e: Expense | null) => {
    setSure(false);
    setOpen(e);
  };
  if (!trip) return null;
  const total = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const mine = balances(expenses, settlements).get(me) ?? 0;
  const base = `/trip/${trip.id}`;
  const splitLabel = (e: Expense) => {
    const n = e.split.length;
    const left = members.filter((m) => !e.split.some((s) => s.user_id === m.user_id) && (!m.joined_at || m.joined_at <= e.created_at)).map((m) => nameOf(m.user_id));
    return `${nameOf(e.paid_by)} paid · split ${n}${left.length && left.length <= 2 ? `, ${left.join(' and ')} skipped` : ''}`;
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen edges={[]}>
        <Row gap={8} center={false}>
          <Card style={{ flex: 1 }} gap={2}>
            <T v="caption" c="textSecondary">
              Trip spend
            </T>
            <T v="title">{inr(total)}</T>
          </Card>
          <Card style={{ flex: 1 }} gap={2}>
            <T v="caption" c="textSecondary">
              {mine >= 0 ? 'You get back' : 'You owe'}
            </T>
            <T v="title" c={mine > 0.004 ? 'success' : mine < -0.004 ? 'danger' : 'text'}>
              {inr(Math.abs(mine))}
            </T>
          </Card>
        </Row>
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
