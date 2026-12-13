import { useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Avatar, Button, Col, Field, Row, Sheet, T } from '@/components/ui';
import { track } from '@/lib/analytics';
import { firstName, inr } from '@/lib/format';
import type { IconName } from '@/components/icons';
import { whatsappShare } from '@/lib/partners';
import type { Expense } from '@/lib/types';
import { askText, getUpi, payPage, saveUpi, validUpi } from '@/lib/upi';
import { useTheme } from '@/theme';

export const CAT: Record<Expense['category'], { label: string; icon: IconName }> = {
  travel: { label: 'Travel', icon: 'bus' },
  stay: { label: 'Stay', icon: 'bed' },
  food: { label: 'Food', icon: 'kitchen' },
  activity: { label: 'Activities', icon: 'ticket' },
  other: { label: 'Other', icon: 'receipt' },
};
export const CAT_ORDER: Expense['category'][] = ['travel', 'stay', 'food', 'activity', 'other'];

/** One colour per category, from the theme, so the spend bar reads in light and dark. */
export function catColor(c: Record<string, string>, k: Expense['category']) {
  return { travel: c.link, stay: c.sun, food: c.success, activity: c.alert, other: c.neutral }[k];
}

/**
 * Ask the people who owe you, each in their own WhatsApp message with a one-tap UPI pay link.
 * Your UPI ID is kept on this phone only.
 */
export function AskSheet({ visible, onClose, rows, trip, myName }: { visible: boolean; onClose: () => void; rows: { id: string; name: string; amount: number }[]; trip: string; myName: string }) {
  const { c } = useTheme();
  const [vpa, setVpa] = useState('');
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);
  const [sent, setSent] = useState<string[]>([]);
  const [bad, setBad] = useState(false);
  useEffect(() => {
    if (!visible) return;
    getUpi().then((v) => {
      setSent([]);
      setVpa(v);
      setDraft(v);
      setEditing(!v);
    });
  }, [visible]);
  const save = async () => {
    if (!validUpi(draft)) {
      setBad(true);
      return;
    }
    setBad(false);
    await saveUpi(draft);
    setVpa(draft.trim());
    setEditing(false);
  };
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://trip-companion.expo.app';
  const ask = (r: { id: string; name: string; amount: number }) => {
    track('upi_ask_sent', { amount_band: r.amount < 1000 ? '<1k' : r.amount < 5000 ? '1-5k' : '5k+' });
    const page = payPage(origin, vpa, myName, r.amount, trip);
    Linking.openURL(whatsappShare(askText({ to: firstName(r.name), amount: inr(r.amount), trip, vpa, page })));
    setSent((s) => [...s, r.id]);
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Ask for your money">
      {editing ? (
        <Col gap={10}>
          <T v="body">Your UPI ID goes in each message so friends can pay you in one tap.</T>
          <Field label="Your UPI ID" value={draft} onChangeText={(v) => {
              setDraft(v);
              setBad(false);
            }}
            placeholder="name@okaxis"
            autoCapitalize="none"
            autoCorrect={false}
            onSubmitEditing={save}
          />
          {bad ? (
            <T v="caption" c="danger">
              That doesn’t look like a UPI ID. It looks like name@bank, as in your UPI app’s profile.
            </T>
          ) : null}
          <Row gap={8} center={false}>
            <Icon name="lock" size={14} color={c.textSecondary} />
            <T v="caption" c="textSecondary" style={{ flex: 1 }}>
              Saved on this phone only, not on our servers. Only the people you message see it.
            </T>
          </Row>
          <Button label="Save and continue" grow={false} disabled={!draft.trim()} onPress={save} />
        </Col>
      ) : (
        <Col gap={10}>
          <Row between>
            <T v="caption" c="textSecondary" mask>{`Pay to ${vpa}`}</T>
            <Pressable accessibilityRole="button" onPress={() => setEditing(true)}>
              <T v="label" c="link">
                Change
              </T>
            </Pressable>
          </Row>
          {rows.map((r) => (
            <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
              <Avatar name={r.name} />
              <Col gap={0} style={{ flex: 1 }}>
                <T v="bodyStrong">{r.name}</T>
                <T v="caption" c="textSecondary">{`Owes you ${inr(r.amount)}`}</T>
              </Col>
              <Button label={sent.includes(r.id) ? 'Sent' : 'Ask'} icon={sent.includes(r.id) ? 'check' : 'whatsapp'} small kind={sent.includes(r.id) ? 'secondary' : 'primary'} grow={false} onPress={() => ask(r)} />
            </View>
          ))}
          <T v="caption" c="textSecondary">
            Each message opens WhatsApp for you to pick the person and send. When they pay, mark it paid in Settle up.
          </T>
        </Col>
      )}
    </Sheet>
  );
}
