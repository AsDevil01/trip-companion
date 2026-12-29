import { View } from 'react-native';

import { MARIGOLD, Rings, type Slip, SlipButton, SlipCard } from '@/components/Go';
import { Icon, type IconName } from '@/components/Icon';
import { Col, Row, T } from '@/components/ui';
import { deadlines, dayName, timeName } from '@/lib/go';

const SLIP: Slip = { bg: MARIGOLD, ink: '#0F1B2E', sub: '#3A3524', soft: 'rgba(15, 27, 46, 0.09)' };
const PRIVATE: [IconName, string][] = [
  ['calendar', 'The weekends they can make'],
  ['wallet', 'The most they can spend'],
  ['x', 'Anything they won’t do'],
];

/** What this app is for: a slip with your own yes on it, waiting for the others. */
export function Together({ name, onAsk, wide }: { name: string; onAsk: () => void; wide: boolean }) {
  const by = deadlines(null)[1].at;
  return (
    <View style={{ gap: 14 }}>
      <T v="display" style={{ fontSize: 40, lineHeight: 38, maxWidth: 340 }}>
        The group trip that actually happens
      </T>
      <View style={wide ? { maxWidth: 520 } : undefined}>
        <SlipCard
          slip={SLIP}
          top={
            <>
              <Row between center={false} gap={10} wrap>
                <T v="display" c={SLIP.ink} style={{ fontSize: 25, lineHeight: 28 }}>
                  It’s on when 4 say yes
                </T>
                <T c={SLIP.sub} style={{ fontSize: 15, lineHeight: 28 }}>
                  {`by ${dayName(by)}, ${timeName(by)}`}
                </T>
              </Row>
              <Rings names={[name || 'You']} need={4} slip={SLIP} />
            </>
          }
          bottom={
            <>
              <T c={SLIP.ink} style={{ fontSize: 16, lineHeight: 22 }}>
                Send one link on WhatsApp. Friends say yes, then tell Trip AI in private:
              </T>
              <Col gap={7}>
                {PRIVATE.map(([icon, words]) => (
                  <Row key={words} gap={10}>
                    <Icon name={icon} size={18} color={SLIP.ink} strokeWidth={2.1} />
                    <T v="bodyStrong" c={SLIP.ink} style={{ fontSize: 16, lineHeight: 21 }}>
                      {words}
                    </T>
                  </Row>
                ))}
              </Col>
              <T c={SLIP.ink} style={{ fontSize: 16, lineHeight: 22 }}>
                It finds trips that fit all of you, and never shows whose budget was lowest.
              </T>
              <SlipButton label="Ask your friends" icon="whatsapp" slip={SLIP} onPress={onAsk} />
            </>
          }
        />
      </View>
    </View>
  );
}
