import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { AskSheet } from '@/components/Money';
import { Avatar, Back, Button, Card, Empty, Row, Screen, T, useToast } from '@/components/ui';
import { markPaid, undoPaid } from '@/lib/api';
import { track } from '@/lib/analytics';
import { inr } from '@/lib/format';
import { whatsappShare } from '@/lib/partners';
import { balances, transfers } from '@/lib/settle';
import { useTrip } from '@/lib/trip';
import { useTheme } from '@/theme';

export default function Settle() {
  const { trip, expenses, settlements, me, nameOf, realName, canPost, refresh, put, drop, isNotJoined } = useTrip();
  const { c } = useTheme();
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  if (!trip) return null;
  const total = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const bal = balances(expenses, settlements);
  const plan = transfers(bal);
  const mine = bal.get(me) ?? 0;
  const people = new Set(expenses.flatMap((e) => [e.paid_by, ...e.split.map((s) => s.user_id)])).size;

  const remindAll = () => {
    // Shared with the group, so real names: "You" would mean whoever reads it.
    const lines = plan.map((t) => `${realName(t.from)} pays ${realName(t.to)}: ${inr(t.amount)}`);
    track('settle_reminder_shared', { payments: plan.length });
    Linking.openURL(whatsappShare(`${trip.title}: settle up\n${lines.join('\n')}\nPay on any UPI app.`));
  };

  return (
    <Screen>
      <Back label="Money" href={`/trip/${trip.id}/expenses`} />
      <T v="display">Settle up</T>
      <T v="caption" c="textSecondary">
        {`${trip.title}, ${inr(total)} spent by ${people} ${people === 1 ? 'person' : 'people'}`}
      </T>
      <Card gap={2}>
        <T v="caption" c="textSecondary">
          {mine > 0.004 ? 'You get back' : mine < -0.004 ? 'You owe' : 'You are settled'}
        </T>
        <T v="amount" c={mine > 0.004 ? 'success' : mine < -0.004 ? 'danger' : 'text'}>
          {inr(Math.abs(mine))}
        </T>
        <T v="caption" c="textSecondary">
          {plan.length ? `Fewest payments: ${plan.length}` : 'Nobody owes anyone right now'}
        </T>
      </Card>

      {plan.length === 0 && settlements.length === 0 ? (
        <Empty icon="wallet" title="All square" sub="Add expenses as you go and this works out who pays whom." />
      ) : (
        <Card gap={0} style={{ paddingVertical: 2 }}>
          {plan.map((t, i) => {
            // Someone who hasn't joined can't mark a payment yet: it waits until they join and say who they are.
            const waiting = isNotJoined(t.from) ? t.from : isNotJoined(t.to) ? t.to : null;
            const canMark = canPost && (t.from === me || t.to === me) && !waiting;
            return (
            <View key={`${t.from}-${t.to}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderBottomWidth: i < plan.length - 1 || settlements.length ? 1 : 0, borderBottomColor: c.hairline }}>
              <Avatar name={realName(t.from)} />
              <View style={{ flex: 1, gap: 2 }}>
                <T v="bodyStrong">{`${nameOf(t.from)} ${t.from === me ? 'pay' : 'pays'} ${t.to === me ? 'you' : nameOf(t.to)}`}</T>
                {waiting ? (
                  <T v="caption" c="textSecondary" style={{ alignSelf: 'flex-start' }}>
                    {`${realName(waiting)} hasn't joined yet. Send them the invite to settle up here.`}
                  </T>
                ) : canMark ? (
                  <T
                    v="caption"
                    c="link"
                    style={{ alignSelf: 'flex-start' }}>
                    {t.to === me ? 'Mark paid once received' : 'Pay on any UPI app, then mark paid'}
                  </T>
                ) : null}
              </View>
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                <T v="bodyStrong">{inr(t.amount)}</T>
                {canMark ? (
                  <Button
                    label="Mark paid"
                    small
                    kind="secondary"
                    grow={false}
                    onPress={async () => {
                      try {
                        put('settlements', await markPaid(trip.id, t.from, t.to, t.amount));
                        toast('Marked as paid');
                        refresh();
                      } catch (e) {
                        toast((e as Error).message);
                      }
                    }}
                  />
                ) : null}
              </View>
            </View>
            );
          })}
          {settlements.map((s, i) => (
            <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: i < settlements.length - 1 ? 1 : 0, borderBottomColor: c.hairline }}>
              <Icon name="check" size={16} color={c.success} />
              <T v="caption" style={{ flex: 1 }}>{`${nameOf(s.from_user)} paid ${nameOf(s.to_user)} ${inr(s.amount)}`}</T>
              {s.marked_by === me ? (
                <Button
                  label="Undo"
                  kind="ghost"
                  small
                  grow={false}
                  onPress={async () => {
                    try {
                      await undoPaid(s.id);
                      drop('settlements', s.id);
                      refresh();
                    } catch (e) {
                      toast((e as Error).message);
                    }
                  }}
                />
              ) : null}
            </View>
          ))}
        </Card>
      )}

      <Row gap={8} center={false}>
        <Icon name="shield" size={16} color={c.textSecondary} />
        <T v="caption" c="textSecondary" style={{ flex: 1 }}>
          Pay each other on any UPI app. We never hold or move money.
        </T>
      </Row>
      {plan.some((t) => t.to === me) ? <Button label="Ask for my money with a UPI link" icon="rupee" grow={false} onPress={() => setAsking(true)} /> : null}
      {plan.length ? <Button label="Remind everyone on WhatsApp" icon="whatsapp" kind={plan.some((t) => t.to === me) ? 'secondary' : 'primary'} grow={false} onPress={remindAll} /> : null}
      <Button label="See trip story" kind="secondary" grow={false} onPress={() => router.push(`/trip/${trip.id}/story`)} />
      <AskSheet visible={asking} onClose={() => setAsking(false)} rows={plan.filter((t) => t.to === me).map((t) => ({ id: t.from, name: realName(t.from), amount: t.amount }))} trip={trip.title} myName={realName(me)} />
    </Screen>
  );
}
