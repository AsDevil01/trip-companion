import { Back, Card, Col, Notice, Screen, T } from '@/components/ui';
import { useHotelsAvailable } from '@/lib/hotels';

const POINTS: [string, string][] = [
  ['Plan', 'Type the trip in your own words: who, where, when, budget, food, how you want to travel. The app fills in everything it understood; you only fix what it got wrong. The AI then builds the days, stays, travel options and a cost per person.'],
  ['Shape it together', 'Invite friends on WhatsApp. Everyone sees the same plan and chat. Ask Trip AI anything; changes show as before and after, and a planner approves them.'],
  ['Buses, trains and flights', 'One tap opens redBus, IRCTC or Google Flights on your route with the trip details copied, so you can book in a minute. Add the ticket after and everyone sees it.'],
  ['Travel and settle', 'On the trip, Today shows what is next and when to leave. Add spends as you go, split equally, by shares or exact amounts, and ask friends to pay with a UPI link.'],
];

const STAYS_LIVE = 'Real hotels with photos, ratings and prices for your dates. You can book right in the app. For now these are test bookings: no room is reserved and no money is taken (use the test card shown at checkout).';
const STAYS_PICKS = 'The AI suggests stays that fit your group and budget. One tap opens Booking.com or Airbnb with your dates and group filled in, to compare live prices and book.';

export default function About() {
  const hotelsOn = useHotelsAvailable();
  const points: [string, string][] = [...POINTS.slice(0, 2), ['Stays', hotelsOn ? STAYS_LIVE : STAYS_PICKS], ...POINTS.slice(2)];
  return (
    <Screen>
      <Back label="You" href="/you" />
      <T v="display">How this test works</T>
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
      <Notice icon="info">{`Prices in the plan are AI estimates; check the price on the partner's site before you pay. Trains marked RailCore show the real timetable from RailCore, an independent service that isn't IRCTC.${hotelsOn ? ' Hotel prices in the app are live.' : ''}`}</Notice>
      <T v="caption" c="textSecondary">
        {`Place photos come from Wikipedia and Wikimedia Commons, under their free licences.${hotelsOn ? ' Hotel photos and prices come from our hotel partner, Nuitée (liteAPI).' : ''}`}
      </T>
      <T v="caption" c="textSecondary">
        The paper pictures are drawn by the app as you watch, in the light and weather of that place at that hour. Weather by Open-Meteo.com (CC BY 4.0). Lettering: Anek by Ek Type, and Noto by Google for the other scripts (SIL Open Font License).
      </T>
    </Screen>
  );
}
