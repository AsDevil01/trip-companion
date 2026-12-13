import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Button, Card, Col, Eyebrow, Row, Screen, T, useToast } from '@/components/ui';
import { pauseRecording, track } from '@/lib/analytics';
import { inr } from '@/lib/format';
import { upiLink, validUpi } from '@/lib/upi';
import { useTheme } from '@/theme';

// The page a friend opens from a "pay me" message. Everything on it comes from the link itself: nothing is
// looked up or stored, and the app never touches the money. The UPI app shows the real account name before paying.
export default function Pay() {
  const params = useLocalSearchParams<{ pa?: string; pn?: string; am?: string; tn?: string }>();
  // Links put the details after the # so they stay out of server logs; older ones used ?.
  const [hash] = useState(() => (typeof window !== 'undefined' ? new URLSearchParams(window.location.hash.replace(/^#/, '')) : null));
  const q = { pa: hash?.get('pa') ?? params.pa, pn: hash?.get('pn') ?? params.pn, am: hash?.get('am') ?? params.am, tn: hash?.get('tn') ?? params.tn };
  useEffect(() => {
    pauseRecording();
  }, []);
  const { c } = useTheme();
  const toast = useToast();
  const vpa = String(q.pa ?? '').trim();
  const name = String(q.pn ?? '').trim().slice(0, 40) || 'your friend';
  const amount = Number(q.am);
  const note = String(q.tn ?? '').trim().slice(0, 50);
  const ok = validUpi(vpa) && amount > 0 && amount < 10_000_000;

  if (!ok)
    return (
      <Screen>
        <Col gap={10} style={{ paddingTop: 40 }}>
          <T v="display">This payment link isn’t complete</T>
          <T v="body" c="textSecondary">
            Ask your friend to send it again from Trip Companion, or pay them on any UPI app.
          </T>
          <Button label="Open Trip Companion" kind="secondary" grow={false} onPress={() => router.replace('/')} />
        </Col>
      </Screen>
    );

  return (
    <Screen>
      <Col gap={14} style={{ paddingTop: 24 }}>
        <View style={{ backgroundColor: c.hero, borderRadius: 24, padding: 20, gap: 10 }}>
          <Eyebrow c="sun">{note ? `UPI payment · ${note}` : 'UPI payment'}</Eyebrow>
          <T v="caption" c="heroSub">{`Pay ${name}`}</T>
          <T v="hero" c="heroText" style={{ fontSize: 44, lineHeight: 50 }}>
            {inr(amount)}
          </T>
          <T v="caption" c="heroSub" selectable>
            {`To ${vpa}`}
          </T>
          <Row gap={10} style={{ marginTop: 6 }}>
            <View style={{ flex: 1 }}>
              <Button
                label="Pay on a UPI app"
                onPress={() => {
                  track('upi_pay_opened');
                  Linking.openURL(upiLink(vpa, name, amount, note || 'Trip')).catch(() => toast('No UPI app here. Copy the UPI ID and pay on your phone.'));
                }}
              />
            </View>
          </Row>
          <Button
            label="Copy UPI ID"
            kind="ghost"
            icon="copy"
            grow={false}
            onPress={async () => {
              await Clipboard.setStringAsync(vpa);
              toast('UPI ID copied');
            }}
          />
        </View>
        <Card gap={6}>
          <Row gap={8} center={false}>
            <Icon name="shield" size={16} color={c.textSecondary} />
            <T v="caption" c="textSecondary" style={{ flex: 1 }}>
              {`Your UPI app shows the account holder’s real name before you pay. Only pay if it’s ${name} and you expected this. Trip Companion never holds or moves money.`}
            </T>
          </Row>
        </Card>
        <T v="caption" c="textSecondary" center>
          On a computer? Open this link on your phone, or copy the UPI ID.
        </T>
      </Col>
    </Screen>
  );
}
