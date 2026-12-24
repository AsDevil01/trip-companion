import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Platform, Pressable, View, type ViewStyle } from 'react-native';

import { Icon } from '@/components/Icon';
import { AskSheet, CAT, CAT_ORDER, catColor } from '@/components/Money';
import { Button, Card, Chip, Col, Row, Screen, Sheet, T, useToast } from '@/components/ui';
import { claimTripPerson, deleteExpense } from '@/lib/api';
import { track } from '@/lib/analytics';
import { inr } from '@/lib/format';
import { perPerson } from '@/lib/picks';
import { balances, myTransfers } from '@/lib/settle';
import { useTrip } from '@/lib/trip';
import type { Expense } from '@/lib/types';
import { useTheme } from '@/theme';
import { radius } from '@/theme/tokens';

const web = Platform.OS === 'web';

export default function Expenses() {
  const { trip, bookings, expenses, settlements, me, nameOf, realName, canPost, canEdit, members, refresh, drop, notJoined } = useTrip();
  const { c } = useTheme();
  const toast = useToast();
  const [open, setOpen] = useState<Expense | null>(null);
  const [sure, setSure] = useState(false);
  // "Were you added before you joined?": names someone else added, for a member to take over.
  const [claim, setClaim] = useState<string | null>(null);
  const [notMe, setNotMe] = useState(false);
  const [asking, setAsking] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const show = (e: Expense | null) => {
    setSure(false);
    setOpen(e);
  };
  if (!trip) return null;
  const total = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const bal = balances(expenses, settlements);
  const mine = bal.get(me) ?? 0;
  const { owedToMe, iOwe } = myTransfers(bal, me);
  const base = `/trip/${trip.id}`;
  const planned = (perPerson(trip, bookings)?.total ?? 0) * (trip.travellers ?? 0);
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
    const how = e.split_kind === 'shares' ? `by shares, ${n} people` : e.split_kind === 'exact' ? `exact amounts, ${n} people` : `${n} ways`;
    const who = `Paid by ${e.paid_by === me ? 'you' : nameOf(e.paid_by)}`;
    // One person in the split: nothing to split, so say whose it is instead of "split 1 ways".
    if (n === 1) return e.split[0].user_id === e.paid_by ? `${who}, just ${e.paid_by === me ? 'you' : nameOf(e.paid_by)}` : `${who}, for ${e.split[0].user_id === me ? 'you' : nameOf(e.split[0].user_id)}`;
    return `${who}, split ${how}${left.length && left.length <= 2 ? `, ${left.join(' and ')} skipped` : ''}`;
  };
  // Who owes me, or whom I owe, in one line: "Riya owes you ₹950, Kabir owes you ₹500".
  const line = (list: { from: string; to: string; amount: number }[], owed: boolean) => {
    const parts = list.slice(0, 2).map((t) => (owed ? `${realName(t.from)} owes you ${inr(t.amount)}` : `You owe ${realName(t.to)} ${inr(t.amount)}`));
    return parts.join(', ') + (list.length > 2 ? `, ${list.length - 2} more` : '');
  };
  const byCat = CAT_ORDER.map((k) => ({ k, v: expenses.filter((e) => e.category === k).reduce((s, e) => s + Number(e.amount), 0) })).filter((x) => x.v > 0);
  const scale = Math.max(total, planned);
  const add = <Button label="Add a spend" icon="plus" grow={false} onPress={() => router.push(`${base}/add-expense`)} />;

  return (
    <View style={{ flex: 1 }}>
      <Screen edges={[]}>
        {expenses.length ? (
          <View style={{ backgroundColor: c.hero, borderRadius: 10, padding: 18, gap: 4, ...({ boxShadow: c.heroShadow } as ViewStyle) }}>
            {Math.abs(mine) > 0.004 ? (
              <T v="bodyStrong" c="heroSub">
                {mine > 0 ? 'You get back' : 'You owe'}
              </T>
            ) : null}
            <T v="hero" c="heroText" style={{ fontSize: 52, lineHeight: 54, fontVariant: ['tabular-nums'] }}>
              {Math.abs(mine) > 0.004 ? inr(Math.abs(mine)) : 'All square'}
            </T>
            <T v="caption" c="heroSub">
              {mine > 0.004 ? line(owedToMe, true) : mine < -0.004 ? line(iOwe, false) : 'Nobody owes you and you owe nobody right now.'}
            </T>
            <Row gap={10} style={{ marginTop: 10 }}>
              {mine > 0.004 && owedToMe.length ? (
                <Button
                  label="Ask with UPI"
                  icon="whatsapp"
                  kind="amber"
                  onPress={() => {
                    track('upi_ask_opened');
                    setAsking(true);
                  }}
                />
              ) : null}
              <Pressable accessibilityRole="button" onPress={() => router.push(`${base}/settle`)} style={({ pressed }) => [heroGhost, pressed && { opacity: 0.8 }]}>
                <T v="bodyStrong" c="heroText">
                  {Math.abs(mine) > 0.004 ? 'Settle up' : 'See payments'}
                </T>
              </Pressable>
            </Row>
          </View>
        ) : null}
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
        <Bill>
          {expenses.length && canPost ? <View style={{ paddingTop: 6, paddingBottom: 8 }}>{add}</View> : null}
          {expenses.length ? (
            expenses.map((e) => (
              <Pressable key={e.id} accessibilityRole="button" onPress={() => show(e)} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, ...({ cursor: 'pointer' } as object) }, pressed && { opacity: 0.7 }]}>
                <Icon name={CAT[e.category]?.icon ?? 'receipt'} size={20} color={catColor(c, e.category)} />
                <Col gap={1} style={{ flex: 1 }}>
                  <T v="bodyStrong" mask>
                    {e.title.replace(' · ', ': ')}
                  </T>
                  <T v="caption" c="textSecondary">
                    {splitLabel(e)}
                  </T>
                </Col>
                <T v="bodyStrong">{inr(e.amount)}</T>
              </Pressable>
            ))
          ) : (
            <Col gap={4} style={{ paddingTop: 6, paddingBottom: 12 }}>
              <T v="title">No spends yet</T>
              <T v="body" c="textSecondary">
                Add food, autos and tickets as you go. The app splits each one the way you say, then works out the fewest payments to make everyone even.
              </T>
              {canPost ? <View style={{ marginTop: 10 }}>{add}</View> : null}
            </Col>
          )}
          <Tear />
          <Row between style={{ alignItems: 'baseline', paddingTop: 8 }}>
            <T v="bodyStrong">Spent so far</T>
            <T v="amount" style={{ fontSize: 32, lineHeight: 38 }}>
              {inr(total)}
            </T>
          </Row>
          {scale ? (
            <Col gap={8} style={{ paddingTop: 4 }}>
              <View style={{ flexDirection: 'row', gap: 2, height: 10 }}>
                {byCat.map((x) => (
                  <View key={x.k} style={{ width: `${(x.v / scale) * 100}%`, minWidth: 6, borderRadius: 2, backgroundColor: catColor(c, x.k) }} />
                ))}
                <View style={{ flex: 1, borderRadius: 2, backgroundColor: c.segTrack }} />
              </View>
              {byCat.length ? (
                <Row gap={12} wrap>
                  {byCat.map((x) => (
                    <Row key={x.k} gap={5}>
                      <View style={{ width: 9, height: 9, borderRadius: 2, backgroundColor: catColor(c, x.k) }} />
                      <T v="label" c="textSecondary">{`${CAT[x.k].label} ${inr(x.v)}`}</T>
                    </Row>
                  ))}
                </Row>
              ) : null}
              {planned ? (
                <T v="caption" c="textSecondary">
                  {`The plan expects about ${inr(planned)} for the whole group.`}
                </T>
              ) : null}
            </Col>
          ) : null}
        </Bill>
      </Screen>

      <AskSheet visible={asking} onClose={() => setAsking(false)} rows={owedToMe.map((t) => ({ id: t.from, name: realName(t.from), amount: t.amount }))} trip={trip.title} myName={realName(me)} />

      <Sheet visible={!!open} onClose={() => show(null)} title={open?.title.replace(' · ', ': ')}>
        {open ? (
          <Col gap={10}>
            <T v="body">{`${inr(open.amount)}, ${splitLabel(open)}`}</T>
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
                      drop('expenses', open.id);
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

const heroGhost = { flex: 1, height: 48, borderRadius: radius.button, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.35)', alignItems: 'center' as const, justifyContent: 'center' as const, ...({ cursor: 'pointer' } as object) };

/** The group's bill: one strip of paper, torn off at the foot. */
function Bill({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  const teeth = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='13' height='8'><path d='M0 0h13v1L6.5 8 0 1z' fill='${c.card}'/></svg>`)}") 50% 0 / 13px 8px repeat-x`;
  return (
    <View style={web ? ({ filter: c.billShadow } as object) : null}>
      <View style={{ backgroundColor: c.card, borderTopLeftRadius: 6, borderTopRightRadius: 6, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 14 }}>{children}</View>
      <View style={[{ height: 8, marginTop: -0.5 }, web ? ({ background: teeth } as object) : { backgroundColor: c.card }]} />
    </View>
  );
}

/** The dashed line above a total. */
function Tear() {
  const { c } = useTheme();
  return <View style={{ height: 0, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: c.borderStrong, marginTop: 6 }} />;
}
