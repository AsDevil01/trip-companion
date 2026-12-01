import { Back, Card, Col, Notice, Screen, T } from '@/components/ui';

const POINTS: [string, string][] = [
  ['Plan', 'Type a trip in your own words or pick options. The AI builds the days, stays, travel options and a cost per person.'],
  ['Shape it together', 'Invite friends on WhatsApp. Everyone sees the same plan and chat. Ask Trip AI anything; changes show as before and after, and a planner approves them.'],
  ['Book', 'Each booking opens redBus, IRCTC, Booking.com and others with the search filled in. You pay there. Add a ticket photo and the AI fills in the details.'],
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
      <Notice icon="info">Prices are AI estimates until we connect live partner prices. Check the final price on the partner&apos;s site before you pay.</Notice>
    </Screen>
  );
}
