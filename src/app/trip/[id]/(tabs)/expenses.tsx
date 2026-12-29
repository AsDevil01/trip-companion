import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { AskSheet, CAT, CAT_ORDER, catColor } from '@/components/Money';
import { Button, Card, Chip, Col, Row, Screen, Sheet, T, useToast } from '@/components/ui';
import { claimTripPerson, deleteExpense } from '@/lib/api';
import { track } from '@/lib/analytics';
import { inr, range } from '@/lib/format';
import { perPerson } from '@/lib/picks';
import { balances, myTransfers } from '@/lib/settle';
import { useTrip } from '@/lib/trip';
import type { Expense } from '@/lib/types';
import { useTheme } from '@/theme';
import { pages } from '@/theme/pages';
import { radius } from '@/theme/tokens';

const web = Platform.OS === 'web';

export default function Expenses() {
  const { trip, bookings, expenses, settlements, me, nameOf, realName, canPost, canEdit, members, refresh, drop, notJoined } = useTrip();
  const { c, dark } = useTheme();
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
  // With one person on the other side, their name says it all.
  const one = mine > 0.004 && owedToMe.length === 1 ? `${realName(owedToMe[0].from)} owes you` : mine < -0.004 && iOwe.length === 1 ? `You owe ${realName(iOwe[0].to)}` : null;
  const on = pages[dark ? 'dark' : 'light'].expenses;
  const paper = dark ? '#1A3B2C' : '#FFFFFF';
  const share = expenses.reduce((s, e) => s + (e.split.find((x) => x.user_id === me)?.share ?? 0), 0);
  const add = <Button label="Add a spend" icon="plus" grow={false} onPress={() => router.push(`${base}/add-expense`)} />;

  return (
    <View style={{ flex: 1 }}>
      <Screen edges={[]} slim bg={on.bg}>
        {expenses.length ? (
          <View style={{ gap: 2, paddingBottom: 4 }}>
            {Math.abs(mine) > 0.004 ? (
              <T v="bodyStrong" c={on.ink} style={{ fontSize: 17 }}>
                {one ?? (mine > 0 ? 'You get back' : 'You owe')}
              </T>
            ) : null}
            <T v="hero" c={on.ink} style={{ fontSize: 62, lineHeight: 62, fontVariant: ['tabular-nums'] }}>
              {Math.abs(mine) > 0.004 ? inr(Math.abs(mine)) : 'All square'}
            </T>
            {one ? null : (
              <T c={on.ink} style={{ fontSize: 15, lineHeight: 21 }}>
                {mine > 0.004 ? line(owedToMe, true) : mine < -0.004 ? line(iOwe, false) : 'Nobody owes you and you owe nobody right now.'}
              </T>
            )}
            <Row gap={10} style={{ marginTop: 14 }}>
              {mine > 0.004 && owedToMe.length ? (
                <Plate
                  label="Ask with UPI"
                  icon="whatsapp"
                  bg={on.ink}
                  ink={on.bg}
                  onPress={() => {
                    track('upi_ask_opened');
                    setAsking(true);
                  }}
                />
              ) : null}
              <Plate label={Math.abs(mine) > 0.004 ? 'Settle up' : 'See payments'} bg={mine < -0.004 ? on.ink : 'transparent'} ink={mine < -0.004 ? on.bg : on.ink} line={on.ink} onPress={() => router.push(`${base}/settle`)} />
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
        <Receipt paper={paper}>
          <View style={{ alignItems: 'center', paddingBottom: 12 }}>
            <T v="display" center lines={2} style={{ fontSize: 23, lineHeight: 26 }}>
              {trip.title}
            </T>
            <T v="caption" c="textSecondary">
              {[range(trip.start_date, trip.end_date), `${trip.travellers} people`].filter(Boolean).join(', ')}
            </T>
          </View>
          <Dashes />
          {expenses.length ? (
            <View style={{ paddingVertical: 6 }}>
              {expenses.map((e) => (
                <Pressable key={e.id} accessibilityRole="button" onPress={() => show(e)} style={({ pressed }) => [{ paddingVertical: 9, ...({ cursor: 'pointer' } as object) }, pressed && { opacity: 0.6 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
                    <View style={{ width: 27, height: 23, justifyContent: 'center' }}>
                      <Icon name={CAT[e.category]?.icon ?? 'receipt'} size={18} color={catColor(c, e.category)} />
                    </View>
                    <T v="bodyStrong" mask lines={2} style={{ flexShrink: 1, fontSize: 17 }}>
                      {e.title.replace(' · ', ': ')}
                    </T>
                    <View style={{ flex: 1, minWidth: 16, height: 0, marginHorizontal: 7, marginBottom: 6, borderBottomWidth: 2, borderStyle: 'dotted', borderColor: c.borderStrong }} />
                    <T v="bodyStrong" style={{ fontSize: 17 }}>
                      {inr(e.amount)}
                    </T>
                  </View>
                  <T v="caption" c="textSecondary" style={{ marginLeft: 27 }}>
                    {splitLabel(e)}
                  </T>
                </Pressable>
              ))}
            </View>
          ) : (
            <Col gap={4} style={{ paddingVertical: 14 }}>
              <T v="title">No spends yet</T>
              <T v="body" c="textSecondary">
                Add food, autos and tickets as you go. The app splits each one the way you say, then works out the fewest payments to make everyone even.
              </T>
            </Col>
          )}
          {canPost ? <View style={{ paddingTop: 4, paddingBottom: 14 }}>{add}</View> : null}
          <Dashes />
          <Row between style={{ alignItems: 'baseline', paddingTop: 12 }}>
            <T v="bodyStrong" style={{ fontSize: 17 }}>
              Spent so far
            </T>
            <T v="amount" style={{ fontSize: 38, lineHeight: 42 }}>
              {inr(total)}
            </T>
          </Row>
          {expenses.length ? (
            <Row between style={{ alignItems: 'baseline' }}>
              <T c="textSecondary">Your share</T>
              <T v="bodyStrong">{inr(Math.round(share))}</T>
            </Row>
          ) : null}
          {scale ? (
            <Col gap={8} style={{ paddingTop: 12 }}>
              <View style={{ flexDirection: 'row', gap: 2, height: 12 }}>
                {byCat.map((x) => (
                  <View key={x.k} style={{ width: `${(x.v / scale) * 100}%`, minWidth: 6, borderRadius: 2, backgroundColor: catColor(c, x.k) }} />
                ))}
                <View style={{ flex: 1, borderRadius: 2, backgroundColor: dark ? '#0F2A1E' : c.segTrack }} />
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
        </Receipt>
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

/** A button on the ledger page. */
function Plate({ label, icon, bg, ink, line, onPress }: { label: string; icon?: IconName; bg: string; ink: string; line?: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [{ flex: 1, height: 48, borderRadius: radius.button, borderWidth: 1.6, borderColor: line ?? bg, backgroundColor: bg, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center', transform: [{ translateY: pressed ? 1 : 0 }], ...({ cursor: 'pointer' } as object) }]}>
      {icon ? <Icon name={icon} size={18} color={ink} /> : null}
      <T v="bodyStrong" c={ink}>
        {label}
      </T>
    </Pressable>
  );
}

/** The group's bill: one long strip of paper off the roll, torn at the top and the foot. */
function Receipt({ children, paper }: { children: ReactNode; paper: string }) {
  const { c } = useTheme();
  const teeth = (d: string) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='13' height='8'><path d='${d}' fill='${paper}'/></svg>`)}") 50% 0 / 13px 8px repeat-x`;
  return (
    <View style={web ? ({ filter: c.billShadow } as object) : null}>
      <View style={[{ height: 8, marginBottom: -0.5 }, web ? ({ background: teeth('M0 8h13V7L6.5 0 0 7z') } as object) : { backgroundColor: paper }]} />
      <View style={{ backgroundColor: paper, paddingHorizontal: 19, paddingTop: 14, paddingBottom: 16 }}>{children}</View>
      <View style={[{ height: 8, marginTop: -0.5 }, web ? ({ background: teeth('M0 0h13v1L6.5 8 0 1z') } as object) : { backgroundColor: paper }]} />
    </View>
  );
}

const Dashes = () => {
  const { c } = useTheme();
  return <View style={{ height: 0, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: c.borderStrong }} />;
};
