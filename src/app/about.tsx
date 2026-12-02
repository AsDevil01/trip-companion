import { Back, Card, Col, Notice, Screen, T } from '@/components/ui';

const POINTS: [string, string][] = [
  ['Plan', 'Type the trip in your own words: who, where, when, budget, food, how you want to travel. The app fills in everything it understood; you only fix what it got wrong. The AI then builds the days, stays, travel options and a cost per person.'],
  ['Shape it together', 'Invite friends on WhatsApp. Everyone sees the same plan and chat. Ask Trip AI anything; changes show as before and after, and a planner approves them.'],
  ['Stays', 'Real hotels with photos, ratings and prices for your dates. You can book right in the app. For now these are test bookings: no room is reserved and no money is taken (use the test card shown at checkout).'],
  ['Buses, trains and flights', 'One tap opens redBus, IRCTC or Google Flights on your route with the trip details copied, so you can book in a minute. Add the ticket after and everyone sees it.'],
  ['Travel and settle', 'Travel Mode shows what is next. Add expenses as you go; Settle up works out who pays whom with the fewest payments.'],
];

export default function About() {
  return (
    <Screen>
      <Back label="You" href="/you" />
      <T v="display">How this test works</T>
      <Col gap={10}>
        {POINTS.map(([title, body]) => (
          <Card key={title} gap={4}>
            <T v="bodyStrong">{title}</T>
            <T v="caption" c="textSecondary">
              {body}
            </T>
          </Card>
        ))}
      </Col>
      <Notice icon="info">Travel prices in the plan are AI estimates; check the fare on the partner&apos;s site before you pay. Hotel prices are live.</Notice>
      <T v="caption" c="textSecondary">
        Place photos come from Wikipedia and Wikimedia Commons, under their free licences. Hotel photos and prices come from our hotel partner, Nuitée (liteAPI).
      </T>
    </Screen>
  );
}
