import { useEffect, useRef, useState } from 'react';
import { Image, Linking, Platform, View } from 'react-native';

import { Back, Button, Card, Col, Empty, Row, Screen, Skeleton, T, Toggle, useToast } from '@/components/ui';
import { track } from '@/lib/analytics';
import { whatsappShare } from '@/lib/partners';
import { canDrawCard, sharePicture } from '@/lib/planCard';
import { drawRecap, pickPhotos, recapFacts, recapText } from '@/lib/recapCard';
import { useTrip } from '@/lib/trip';
import { useTheme } from '@/theme';

// A picture of the finished trip for the group chat. Photos you add stay on this phone.
export default function Recap() {
  const { trip, members, expenses } = useTrip();
  const { c } = useTheme();
  const toast = useToast();
  const [money, setMoney] = useState(false);
  const [mine, setMine] = useState<string[]>([]);
  const [pic, setPic] = useState<{ blob: Blob; url: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const mineRef = useRef<string[]>([]);
  useEffect(() => {
    mineRef.current = mine;
  }, [mine]);
  const people = Math.max(trip?.travellers ?? 0, members.length);
  const spentKey = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const key = trip ? `${trip.id}|${trip.updated_at}|${money}|${people}|${mine.join(',')}|${expenses.length}|${spentKey}` : '';

  useEffect(() => {
    if (!trip || !canDrawCard()) return;
    let live = true;
    let made: string | null = null;
    drawRecap(trip, recapFacts(trip, expenses, people), { money, mine })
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
    // Redraw only when what goes on the picture changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Let go of the picked photos when leaving the page.
  useEffect(() => () => mineRef.current.forEach((u) => URL.revokeObjectURL(u)), []);

  if (!trip) return null;
  const facts = recapFacts(trip, expenses, people);
  const text = recapText(trip, facts, money);
  const slug = trip.title.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'trip';

  const addPhotos = async () => {
    const urls = await pickPhotos(3);
    if (!urls.length) return;
    mine.forEach((u) => URL.revokeObjectURL(u));
    setPic(null);
    setMine(urls);
    track('recap_photos_added', { n: urls.length });
  };
  const clearPhotos = () => {
    mine.forEach((u) => URL.revokeObjectURL(u));
    setPic(null);
    setMine([]);
  };

  const share = async () => {
    if (!pic) return;
    setBusy(true);
    try {
      const how = await sharePicture(pic.blob, `${slug}-recap.png`, `${trip.title}, that's a wrap!`);
      track('recap_shared', { how, money, photos: mine.length });
      if (how === 'saved') toast('Picture saved. Attach it in your group chat.');
    } finally {
      setBusy(false);
    }
  };

  if (Platform.OS !== 'web' || !canDrawCard())
    return (
      <Screen>
        <Back label={trip.title} href={`/trip/${trip.id}/story`} />
        <Empty icon="share" title="Send the recap as text" sub="The recap picture works in the web app for now." action={<Button label="Send on WhatsApp" icon="whatsapp" grow={false} onPress={() => Linking.openURL(whatsappShare(text))} />} />
      </Screen>
    );

  return (
    <Screen>
      <Back label="Trip story" href={`/trip/${trip.id}/story`} />
      <Col gap={4}>
        <T v="display">Trip recap</T>
        <T v="caption" c="textSecondary">
          One picture of the whole trip for your group chat.
        </T>
      </Col>
      <View style={{ width: '100%', aspectRatio: 1080 / 1350, borderRadius: 10, overflow: 'hidden', backgroundColor: c.sunken, borderWidth: 0.5, borderColor: c.hairline }}>
        {pic ? (
          <Image source={{ uri: pic.url }} accessibilityLabel={`Recap picture for ${trip.title}`} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
        ) : failed ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
            <T v="body" c="textSecondary" center>
              The picture couldn’t be made on this browser. You can still send the recap as text.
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
            <T v="bodyStrong">{mine.length === 1 ? 'Your photo on top' : mine.length ? `Your ${mine.length} photos on top` : 'Your own photos'}</T>
            <T v="caption" c="textSecondary">
              {mine.length ? 'They stay on this phone and aren’t uploaded.' : 'Pick up to 3. They stay on this phone.'}
            </T>
          </Col>
          {mine.length ? (
            <Button label="Remove" kind="secondary" grow={false} onPress={clearPhotos} />
          ) : (
            <Button label="Add photos" icon="photo" kind="secondary" grow={false} onPress={addPhotos} />
          )}
        </Row>
      </Card>
      {facts.total ? (
        <Card>
          <Row between>
            <Col gap={1} style={{ flex: 1 }}>
              <T v="bodyStrong">Show what we spent</T>
              <T v="caption" c="textSecondary">
                The group total and about how much each
              </T>
            </Col>
            <Toggle
              on={money}
              onChange={(v) => {
                setPic(null);
                setMoney(v);
              }}
              label="Show what we spent"
            />
          </Row>
        </Card>
      ) : null}
      <Button label="Share picture" icon="share" loading={busy} disabled={!pic} grow={false} onPress={share} />
      <Button
        label="Send as text"
        icon="whatsapp"
        kind="secondary"
        grow={false}
        onPress={() => {
          track('recap_text_shared', { money });
          Linking.openURL(whatsappShare(text));
        }}
      />
    </Screen>
  );
}
