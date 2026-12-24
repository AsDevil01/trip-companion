import { useEffect, useState } from 'react';
import { Image, Linking, Platform, View } from 'react-native';

import { Back, Button, Card, Col, Empty, Row, Screen, Skeleton, T, Toggle, useToast } from '@/components/ui';
import { track } from '@/lib/analytics';
import { inviteLink } from '@/lib/invite';
import { whatsappShare } from '@/lib/partners';
import { perPerson } from '@/lib/picks';
import { canDrawCard, drawPlanCard, planText, sharePicture } from '@/lib/planCard';
import { useTrip } from '@/lib/trip';
import { useTheme } from '@/theme';

// Share the plan with the group as a picture (and the link to join).
export default function PlanCard() {
  const { trip, bookings, members } = useTrip();
  const { c } = useTheme();
  const toast = useToast();
  const [cost, setCost] = useState(true);
  const [pic, setPic] = useState<{ blob: Blob; url: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const people = Math.max(trip?.travellers ?? 0, members.length);
  const each = cost && trip ? (perPerson(trip, bookings)?.total ?? 0) : 0;
  const key = trip ? `${trip.id}|${trip.updated_at}|${each}|${people}` : '';

  useEffect(() => {
    if (!trip || !canDrawCard()) return;
    let live = true;
    let made: string | null = null;
    drawPlanCard(trip, { each, people })
      .then((blob) => {
        if (!live) return;
        if (!blob) return setFailed(true);
        made = URL.createObjectURL(blob);
        setPic({ blob, url: made });
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
    // The picture changes only when the plan, the cost choice or the head count does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!trip) return null;
  const link = inviteLink(trip);
  const text = planText(trip, { each, link });
  const slug = trip.title.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'trip';

  const share = async () => {
    if (!pic) return;
    setBusy(true);
    try {
      const how = await sharePicture(pic.blob, `${slug}-plan.png`, `${trip.title}. See the plan and join: ${link}`);
      track('plan_card_shared', { how, cost });
      if (how === 'saved') toast('Picture saved. Attach it in WhatsApp, or send the plan as text below.');
    } finally {
      setBusy(false);
    }
  };

  if (Platform.OS !== 'web' || !canDrawCard())
    return (
      <Screen>
        <Back label={trip.title} href={`/trip/${trip.id}`} />
        <Empty icon="share" title="Share the plan as text" sub="The plan picture works in the web app for now." action={<Button label="Send on WhatsApp" icon="whatsapp" grow={false} onPress={() => Linking.openURL(whatsappShare(text))} />} />
      </Screen>
    );

  return (
    <Screen>
      <Back label={trip.title} href={`/trip/${trip.id}`} />
      <Col gap={4}>
        <T v="display">Share the plan</T>
        <T v="caption" c="textSecondary">
          A picture of the plan for your group chat. The message with it has the link to join.
        </T>
      </Col>
      <View style={{ width: '100%', aspectRatio: 1080 / 1350, borderRadius: 10, overflow: 'hidden', backgroundColor: c.sunken, borderWidth: 0.5, borderColor: c.hairline }}>
        {pic ? (
          <Image source={{ uri: pic.url }} accessibilityLabel={`Plan picture for ${trip.title}`} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
        ) : failed ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
            <T v="body" c="textSecondary" center>
              The picture couldn’t be made on this browser. You can still send the plan as text.
            </T>
          </View>
        ) : (
          <View style={{ flex: 1, padding: 24, gap: 12, justifyContent: 'flex-end' }}>
            <Skeleton w="70%" h={22} />
            <Skeleton w="50%" h={14} />
          </View>
        )}
      </View>
      <Card>
        <Row between>
          <Col gap={1} style={{ flex: 1 }}>
            <T v="bodyStrong">Show the cost</T>
            <T v="caption" c="textSecondary">
              The estimate for each person
            </T>
          </Col>
          <Toggle
            on={cost}
            onChange={(v) => {
              setPic(null);
              setCost(v);
            }}
            label="Show the cost"
          />
        </Row>
      </Card>
      <Button label="Share picture" icon="share" loading={busy} disabled={!pic} grow={false} onPress={share} />
      <Button
        label="Send the plan as text"
        icon="whatsapp"
        kind="secondary"
        grow={false}
        onPress={() => {
          track('plan_text_shared', { cost });
          Linking.openURL(whatsappShare(text));
        }}
      />
    </Screen>
  );
}
