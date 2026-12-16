import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { AskSheet, CAT, CAT_ORDER, catColor } from '@/components/Money';
import { Button, Card, Chip, Col, Eyebrow, Row, Screen, Sheet, T, useToast } from '@/components/ui';
import { claimTripPerson, deleteExpense } from '@/lib/api';
import { track } from '@/lib/analytics';
import { inr } from '@/lib/format';
import { balances, myTransfers } from '@/lib/settle';
import { useTrip } from '@/lib/trip';
import type { Expense } from '@/lib/types';
import { useTheme } from '@/theme';

export default function Expenses() {
  const { trip, expenses, settlements, me, nameOf, realName, canPost, canEdit, members, refresh, notJoined } = useTrip();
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
    const how = e.split_kind === 'shares' ? `by shares, ${n} people` : e.split_kind === 'exact' ? `exact amounts, ${n} people` : `${n} ways`;
    const who = `Paid by ${e.paid_by === me ? 'you' : nameOf(e.paid_by)}`;
    // One person in the split: nothing to split, so say whose it is instead of "split 1 ways".
    if (n === 1) return e.split[0].user_id === e.paid_by ? `${who} · just ${e.paid_by === me ? 'you' : nameOf(e.paid_by)}` : `${who} · for ${e.split[0].user_id === me ? 'you' : nameOf(e.split[0].user_id)}`;
    return `${who} · split ${how}${left.length && left.length <= 2 ? `, ${left.join(' and ')} skipped` : ''}`;
  };
  // Who owes me, or whom I owe, in one line: "Riya owes you ₹950 · Kabir owes you ₹500".
  const line = (list: { from: string; to: string; amount: number }[], owed: boolean) => {
    const parts = list.slice(0, 2).map((t) => (owed ? `${realName(t.from)} owes you ${inr(t.amount)}` : `You owe ${realName(t.to)} ${inr(t.amount)}`));
    return parts.join(' · ') + (list.length > 2 ? ` · ${list.length - 2} more` : '');
  };
  const byCat = CAT_ORDER.map((k) => ({ k, v: expenses.filter((e) => e.category === k).reduce((s, e) => s + Number(e.amount), 0) })).filter((x) => x.v > 0);
  const scale = Math.max(total, planned);

  return (
    <View style={{ flex: 1 }}>
      <Screen edges={[]}>
        {!expenses.length ? (
          <Card gap={14}>
            <Row gap={12}>
              <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.successSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="wallet" size={21} color={c.success} />
              </View>
              <Col gap={1} style={{ flex: 1 }}>
                <T v="title" style={{ fontSize: 19, lineHeight: 24 }}>
                  No spends yet
                </T>
                <T v="caption" c="textSecondary">
                  Add them as you go and the app keeps everyone square.
                </T>
              </Col>
            </Row>
            <View style={{ height: 1, backgroundColor: c.hairline }} />
            {(
              [
                ['plus', 'Add a spend', 'Food, autos, tickets, in a few taps'],
                ['users', 'Split it your way', 'Equally, by shares or exact amounts'],
                ['check', 'Settle up', 'The fewest payments, by any UPI app'],
              ] as const
            ).map(([icon, title, sub], i) => (
              <Row key={title} gap={12}>
                <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.tag, alignItems: 'center', justifyContent: 'center' }}>
                  <T v="label" c="tagText">
                    {String(i + 1)}
                  </T>
                </View>
                <Col gap={0} style={{ flex: 1 }}>
                  <T v="bodyStrong">{title}</T>
                  <T v="caption" c="textSecondary">
                    {sub}
                  </T>
                </Col>
                <Icon name={icon} size={16} color={c.textSecondary} />
              </Row>
            ))}
          </Card>
        ) : null}
        {expenses.length ? (
        <View style={{ backgroundColor: c.hero, borderRadius: 22, padding: 20, gap: 8, overflow: 'hidden', ...({ boxShadow: c.heroShadow, backgroundImage: 'radial-gradient(120% 90% at 100% 0%, rgba(227, 168, 87, 0.10) 0%, rgba(227, 168, 87, 0) 55%), radial-gradient(90% 80% at 0% 100%, rgba(36, 87, 197, 0.18) 0%, rgba(36, 87, 197, 0) 60%)' } as object) }}>
          <Eyebrow c="sun">{!expenses.length ? 'Money' : mine > 0.004 ? 'You get back' : mine < -0.004 ? 'You owe' : 'All square'}</Eyebrow>
          {expenses.length ? (
            <T v="hero" c="heroText" style={{ fontSize: 44, lineHeight: 50 }}>
              {inr(Math.abs(mine))}
            </T>
          ) : (
            <T v="title" c="heroText">
              Add what you spend as you go
            </T>
          )}
          <T v="caption" c="heroSub">
            {!expenses.length
              ? 'Food, autos, tickets: split each one equally, by shares or by exact amounts. Settle up works out the fewest payments.'
              : mine > 0.004
                ? line(owedToMe, true)
                : mine < -0.004
                  ? line(iOwe, false)
                  : 'Nobody owes you and you owe nobody right now.'}
          </T>
          {expenses.length ? (
            <Row gap={10} style={{ marginTop: 6 }}>
              {mine > 0.004 && owedToMe.length ? (
                <Pressable accessibilityRole="button" onPress={() => { track('upi_ask_opened'); setAsking(true); }} style={({ pressed }) => [heroBtn(c.heroBtn), pressed && { opacity: 0.85 }]}>
                  <Icon name="whatsapp" size={16} color={c.heroBtnText} />
                  <T v="bodyStrong" c="heroBtnText">
                    Ask with UPI
                  </T>
                </Pressable>
              ) : null}
              <Pressable accessibilityRole="button" onPress={() => router.push(`${base}/settle`)} style={({ pressed }) => [mine > 0.004 ? heroGhost : heroBtn(c.heroBtn), pressed && { opacity: 0.85 }]}>
                <T v="bodyStrong" c={mine > 0.004 ? 'heroText' : 'heroBtnText'}>
                  {Math.abs(mine) > 0.004 ? 'Settle up' : 'See payments'}
                </T>
              </Pressable>
            </Row>
          ) : null}
        </View>
        ) : null}
        {total || planned ? (
          <Card gap={8}>
            <Row between>
              <T v="caption" c="textSecondary">
                Spent so far
              </T>
              {planned ? (
                <T v="label" c="mute">
                  {`of about ${inr(planned)} planned`}
                </T>
              ) : null}
            </Row>
            <T v="amount" style={{ fontSize: 32, lineHeight: 38 }}>
              {inr(total)}
            </T>
            {scale ? (
              <View style={{ flexDirection: 'row', gap: 3, height: 8 }}>
                {byCat.map((x) => (
                  <View key={x.k} style={{ width: `${(x.v / scale) * 100}%`, minWidth: 6, borderRadius: 4, backgroundColor: catColor(c, x.k) }} />
                ))}
                <View style={{ flex: 1, borderRadius: 4, backgroundColor: c.segTrack }} />
              </View>
            ) : null}
            {byCat.length ? (
              <Row gap={12} wrap>
                {byCat.map((x) => (
                  <Row key={x.k} gap={5}>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: catColor(c, x.k) }} />
                    <T v="label" c="textSecondary">{`${CAT[x.k].label} ${inr(x.v)}`}</T>
                  </Row>
                ))}
              </Row>
            ) : null}
          </Card>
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
        {expenses.length === 0 ? (
          null
        ) : (
          <Card gap={0} style={{ paddingVertical: 2 }}>
            <View style={{ paddingTop: 14, paddingBottom: 2 }}>
              <Eyebrow>Latest</Eyebrow>
            </View>
            {expenses.map((e, i) => (
              <View key={e.id}>
                <Pressable accessibilityRole="button" onPress={() => show(e)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 }}>
                  <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.tint, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name={CAT[e.category]?.icon ?? 'receipt'} size={19} color={catColor(c, e.category)} />
                  </View>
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
                {i < expenses.length - 1 ? <View style={{ height: 1, backgroundColor: c.hairline, marginLeft: 52 }} /> : null}
              </View>
            ))}
          </Card>
        )}
      </Screen>
      {canPost ? (
        <View style={{ position: 'absolute', right: 20, bottom: 18 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Add a spend" onPress={() => router.push(`${base}/add-expense`)} style={({ pressed }) => [{ height: 54, paddingHorizontal: 22, borderRadius: 27, backgroundColor: c.action, flexDirection: 'row', alignItems: 'center', gap: 8, ...({ boxShadow: '0 6px 18px rgba(36, 87, 197, 0.28)', cursor: 'pointer' } as object) }, pressed && { opacity: 0.85 }]}>
            <Icon name="plus" size={18} color={c.onAction} />
            <T v="bodyStrong" c="onAction">
              Add a spend
            </T>
          </Pressable>
        </View>
      ) : null}

      <AskSheet visible={asking} onClose={() => setAsking(false)} rows={owedToMe.map((t) => ({ id: t.from, name: realName(t.from), amount: t.amount }))} trip={trip.title} myName={realName(me)} />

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

const heroBtn = (bg: string) => ({ flex: 1, height: 46, borderRadius: 14, backgroundColor: bg, flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 6, ...({ cursor: 'pointer' } as object) });
const heroGhost = { flex: 1, height: 46, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)', alignItems: 'center' as const, justifyContent: 'center' as const, ...({ cursor: 'pointer' } as object) };
