import { router } from 'expo-router';
import { Linking, View } from 'react-native';

import { HeaderArt } from '@/components/HeaderArt';
import { Icon } from '@/components/Icon';
import { Back, Button, Card, Col, Row, Screen, T } from '@/components/ui';
import { track } from '@/lib/analytics';
import { inr, range } from '@/lib/format';
import { whatsappShare } from '@/lib/partners';
import { myShare } from '@/lib/settle';
import { useTrip } from '@/lib/trip';
import { useTheme } from '@/theme';

export default function Story() {
  const { trip, expenses, members, me } = useTrip();
  const { c, trip: themeOf } = useTheme();
  if (!trip) return null;
  const plan = trip.plan;
  const places = new Set((plan?.days ?? []).flatMap((d) => d.items.filter((i) => i.kind === 'sight' || i.kind === 'activity').map((i) => i.title))).size;
  const spent = myShare(expenses, me);
  const planned = plan?.per_person.total ?? 0;
  const diff = planned - spent;
  const highlights = (plan?.days ?? []).flatMap((d) => d.items.filter((i) => i.kind === 'sight' || i.kind === 'activity')).slice(0, 3);
  const t = themeOf(trip.theme);

  const share = () => {
    track('story_shared');
    const lines = [
      `${trip.title} · ${range(trip.start_date, trip.end_date)}`,
      `${members.length} of us · ${places} places`,
      highlights.length ? `Best bits: ${highlights.map((h) => h.title).join(', ')}` : '',
      spent ? `I spent ${inr(spent)}${planned ? ` (planned ${inr(planned)})` : ''}` : '',
    ].filter(Boolean);
    Linking.openURL(whatsappShare(lines.join('\n')));
  };

  return (
    <Screen padded={false} contentStyle={{ paddingBottom: 28 }}>
      <HeaderArt theme={trip.theme} height={120} />
      <View style={{ paddingHorizontal: 20, gap: 12 }}>
        <Back label={trip.title} href={`/trip/${trip.id}`} />
        <Col gap={2}>
          <T v="caption" c="textSecondary">
            Trip story
          </T>
          <T v="display">{trip.title}</T>
          <T v="caption" c="textSecondary">
            {`${range(trip.start_date, trip.end_date)} · ${members.length} ${members.length === 1 ? 'person' : 'friends'}`}
          </T>
        </Col>
        <Row gap={8} center={false}>
          {(
            [
              [String(places), 'places'],
              [String((plan?.days ?? []).length), 'days'],
              [spent ? inr(Math.round(spent)) : '–', 'you spent'],
            ] as const
          ).map(([v, l]) => (
            <Card key={l} style={{ flex: 1, paddingHorizontal: 12 }} gap={0}>
              <T v="title">{v}</T>
              <T v="caption" c="textSecondary">
                {l}
              </T>
            </Card>
          ))}
        </Row>
        {planned && spent ? (
          <Card gap={6}>
            <Row between>
              <T v="caption" c="textSecondary">
                Your spend vs plan
              </T>
              <T v="label" c={diff >= 0 ? 'success' : 'danger'}>
                {diff >= 0 ? `${inr(Math.round(diff))} under` : `${inr(Math.round(-diff))} over`}
              </T>
            </Row>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: c.sunken, overflow: 'hidden' }}>
              <View style={{ width: `${Math.min(100, Math.round((spent / planned) * 100))}%`, height: 6, backgroundColor: diff >= 0 ? c.booked : c.alert }} />
            </View>
            <T v="caption" c="textSecondary">{`${inr(Math.round(spent))} of ${inr(Math.round(planned))} planned`}</T>
          </Card>
        ) : null}
        {highlights.length ? (
          <>
            <T v="caption" c="textSecondary">
              Highlights
            </T>
            <Row gap={8}>
              {highlights.map((h, i) => (
                <View key={i} style={{ flex: 1, height: 96, borderRadius: 12, backgroundColor: [t.far, t.sky, t.wall][i % 3], alignItems: 'center', justifyContent: 'center', padding: 8, gap: 4 }}>
                  <Icon name="map-pin" size={16} color={c.text} />
                  <T v="label" center lines={2}>
                    {h.title}
                  </T>
                </View>
              ))}
            </Row>
          </>
        ) : null}
        <Button label="Share trip story" icon="share" grow={false} onPress={share} />
        <Button label="Plan the next trip" kind="secondary" grow={false} onPress={() => router.push('/plan')} />
      </View>
    </Screen>
  );
}
