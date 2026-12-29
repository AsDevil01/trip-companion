import { useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Back, Card, Col, Notice, Screen, T } from '@/components/ui';
import { useHotelsAvailable } from '@/lib/hotels';
import { SITE } from '@/lib/invite';
import { useTheme } from '@/theme';

const POINTS: [string, string][] = [
  ['Plan', 'Type the trip in your own words: who, where, when, budget, food, how you want to travel. The app fills in everything it understood; you only fix what it got wrong. The AI then builds the days, stays, travel options and a cost per person.'],
  ['Shape it together', 'Invite friends on WhatsApp. Everyone sees the same plan and chat. Ask Trip AI anything; changes show as before and after, and a planner approves them.'],
  ['Buses, trains and flights', 'You see what usually runs on the route, when, and what it costs; trains come from the real timetable. One tap opens redBus, IRCTC or Google Flights on your route for the exact ones. Add the ticket after and everyone sees it.'],
  ['Travel and settle', 'On the trip, Today shows what is next and when to leave. Add spends as you go, split equally, by shares or exact amounts, and ask friends to pay with a UPI link.'],
];

const STAYS_LIVE = 'Real hotels with photos, ratings and guide prices for your dates. Put a few aside, let the group vote, then book on Booking.com with your dates and group filled in.';
const STAYS_PICKS = 'The plan says what kind of stay fits your group and budget. One tap opens Booking.com or Airbnb with your dates and group filled in, to compare prices and book.';

export default function About() {
  const hotelsOn = useHotelsAvailable();
  const points: [string, string][] = [...POINTS.slice(0, 2), ['Stays', hotelsOn ? STAYS_LIVE : STAYS_PICKS], ...POINTS.slice(2)];
  return (
    <Screen>
      <Back label="You" href="/you" />
      <T v="display">How it works</T>
      <Col gap={10}>
        {points.map(([title, body]) => (
          <Card key={title} gap={4}>
            <T v="bodyStrong">{title}</T>
            <T v="caption" c="textSecondary">
              {body}
            </T>
          </Card>
        ))}
      </Col>
      <Notice icon="info">{`The cost of a trip is worked out from what things usually cost, and gets exact as you book. Train times come from RailCore, an independent service that isn't IRCTC.${hotelsOn ? ' Hotel prices are a guide; the booking site has the final one.' : ''}`}</Notice>
      <PhotoCredits />
      <T v="caption" c="textSecondary">
        {`Photos inside a plan come from Wikipedia and Wikimedia Commons, under their free licences.${hotelsOn ? ' Hotel photos and prices come from our hotel partner, Nuitée (liteAPI).' : ''} Weather by Open-Meteo.com (CC BY 4.0). Lettering: Anek by Ek Type, and Noto by Google for the other scripts (SIL Open Font License).`}
      </T>
    </Screen>
  );
}

type Credit = { what: string; by: string; lic: string; page: string };

/** Who took the photos the pictures of places are made from. The list is long, so it is fetched when someone opens it. */
function PhotoCredits() {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<Credit[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = () => {
    setFailed(false);
    fetch(`${Platform.OS === 'web' ? '' : SITE}/places/credits.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(setList)
      .catch(() => setFailed(true));
  };
  const toggle = () => {
    setOpen((v) => !v);
    if (!list) load();
  };
  return (
    <Card gap={6}>
      <T v="bodyStrong">The pictures of places</T>
      <T v="caption" c="textSecondary">
        Each one is a real photo, shared on Wikimedia Commons by the person who took it. The app cuts it into layers and sets it in the light and the weather of that place at that hour. The edited pictures are shared under the same licences.
      </T>
      <Pressable accessibilityRole="button" aria-expanded={open} onPress={toggle} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}>
        <T v="bodyStrong" c="link">
          {open ? 'Hide the photographers' : 'See the photographers'}
        </T>
        <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
          <Icon name="arrow-down" size={18} color={c.link} />
        </View>
      </Pressable>
      {open && failed ? (
        <Pressable accessibilityRole="button" onPress={load} style={{ minHeight: 44, justifyContent: 'center' }}>
          <T v="caption" c="textSecondary">
            The list did not load. Check your connection and tap to try again.
          </T>
        </Pressable>
      ) : null}
      {open && !failed && !list ? <ActivityIndicator color={c.link} style={{ alignSelf: 'flex-start', marginVertical: 8 }} /> : null}
      {open && list ? (
        <Col gap={0}>
          {list.map((p) => (
            <Pressable key={p.page + p.what} accessibilityRole="link" onPress={() => Linking.openURL(p.page)} style={{ minHeight: 44, justifyContent: 'center', paddingVertical: 6, borderTopWidth: 1, borderTopColor: c.border }}>
              <T v="caption">{p.what}</T>
              <T v="caption" c="textSecondary">
                {`${p.by}, ${p.lic}`}
              </T>
            </Pressable>
          ))}
        </Col>
      ) : null}
    </Card>
  );
}
