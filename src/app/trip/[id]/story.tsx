import { router } from 'expo-router';
import { Linking, View } from 'react-native';

import { GlassIcon, Hero, PlaceCard } from '@/components/photo';
import { Button, Card, Row, Screen, T } from '@/components/ui';
import { track } from '@/lib/analytics';
import { inr, range } from '@/lib/format';
import { whatsappShare } from '@/lib/partners';
import { myShare } from '@/lib/settle';
import { useTrip } from '@/lib/trip';
import { sightPlace } from '@/lib/photos';
import { useTheme } from '@/theme';

export default function Story() {
  const { trip, expenses, members, me } = useTrip();
  const { c } = useTheme();
  if (!trip) return null;
  const plan = trip.plan;
  const places = new Set((plan?.days ?? []).flatMap((d) => d.items.filter((i) => i.kind === 'sight' || i.kind === 'activity').map((i) => i.title))).size;
  const spent = myShare(expenses, me);
  const planned = plan?.per_person.total ?? 0;
  const diff = planned - spent;
  const highlights = (plan?.days ?? []).flatMap((d) => d.items.filter((i) => i.kind === 'sight' || i.kind === 'activity')).slice(0, 3);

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
    <Screen>
      <Hero
        place={trip.destination ?? trip.title}
        theme={trip.theme}
        height={300}
        top={<GlassIcon icon="arrow-left" label={`Back to ${trip.title}`} onPress={() => (router.canGoBack() ? router.back() : router.replace(`/trip/${trip.id}`))} />}>
        <T v="label" c="rgba(255,255,255,0.88)">
          Trip story
        </T>
        <T v="display" c="#FFFFFF" style={{ fontSize: 30, lineHeight: 36 }} lines={2}>
          {trip.title}
        </T>
        <T v="caption" c="rgba(255,255,255,0.9)">
          {`${range(trip.start_date, trip.end_date)} · ${members.length === 1 ? 'Just you' : `${members.length} of you`}`}
        </T>
      </Hero>
      <View style={{ gap: 12 }}>
        <Row gap={8} center={false}>
          {(
            [
              [String(places), 'places'],
              [String((plan?.days ?? []).length), 'days'],
              [spent ? inr(Math.round(spent)) : '–', 'you spent'],
            ] as const
          ).map(([v, l]) => (
            // The money tile gets more room so "₹12,345" stays on one line on a small phone.
            <Card key={l} style={{ flex: l === 'you spent' ? 1.7 : 1, paddingHorizontal: 12 }} gap={0}>
              <T v={v.length > 8 ? 'bodyStrong' : 'title'} lines={1}>
                {v}
              </T>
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
            <Row gap={8} center={false}>
              {highlights.map((h, i) => (
                <View key={i} style={{ flex: 1 }}>
                  <PlaceCard place={sightPlace(h)} near={trip.destination} theme={trip.theme} title={h.title} width="100%" height={132} small />
                </View>
              ))}
            </Row>
          </>
        ) : null}
        <Button label="Make a recap picture" icon="photo" grow={false} onPress={() => router.push(`/trip/${trip.id}/recap`)} />
        <Button label="Send the story as text" icon="whatsapp" kind="secondary" grow={false} onPress={share} />
        <Button label="Plan the next trip" kind="secondary" grow={false} onPress={() => router.push('/plan')} />
      </View>
    </Screen>
  );
}
