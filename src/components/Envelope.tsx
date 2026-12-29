import { Platform, View, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Icon } from '@/components/Icon';
import { motionTag } from '@/lib/motion';

const W = 236;
const H = 150;
const web = Platform.OS === 'web';

/** Your answers, sealed: the slip slides into the envelope, the flap closes, and the seal goes on. */
export function Envelope({ rows = 3 }: { rows?: number }) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Your answers go into an envelope, and it is sealed" style={{ width: W, height: H + 74, alignSelf: 'center', overflow: 'hidden' }}>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: H, borderRadius: 9, backgroundColor: '#B97F1F' }} />
      <View {...motionTag({ post: '' })} style={{ position: 'absolute', left: 17, right: 17, bottom: 12, height: H - 22, borderRadius: 5, backgroundColor: '#FFFFFF', padding: 16, gap: 11 }}>
        {Array.from({ length: rows }).map((_, i) => (
          <View key={i} style={{ height: 8, width: `${[78, 52, 66, 40][i % 4]}%`, borderRadius: 4, backgroundColor: '#C9D3DB' }} />
        ))}
      </View>
      <Svg width={W} height={H} style={{ position: 'absolute', left: 0, bottom: 0 }}>
        <Path d={`M0 8 L${W / 2} ${H * 0.62} L${W} 8 V${H - 9} A9 9 0 0 1 ${W - 9} ${H} H9 A9 9 0 0 1 0 ${H - 9} Z`} fill="#F6BC57" />
        <Path d={`M3 ${H - 4} L${W / 2 - 16} ${H * 0.56} M${W - 3} ${H - 4} L${W / 2 + 16} ${H * 0.56}`} stroke="#0F1B2E" strokeOpacity={0.16} strokeWidth={1.5} />
      </Svg>
      <View {...motionTag({ flap: '' })} style={[{ position: 'absolute', left: 0, bottom: 0, width: W, height: H }, web ? ({ filter: 'drop-shadow(0 2px 2px rgba(60, 35, 0, 0.35))' } as unknown as ViewStyle) : null]}>
        <Svg width={W} height={H}>
          <Path d={`M9 0 H${W - 9} A9 9 0 0 1 ${W} 9 L${W / 2 + 9} ${H * 0.6} Q${W / 2} ${H * 0.66} ${W / 2 - 9} ${H * 0.6} L0 9 A9 9 0 0 1 9 0 Z`} fill="#F9CB78" />
        </Svg>
      </View>
      <View {...motionTag({ seal: '' })} style={{ position: 'absolute', left: W / 2 - 24, bottom: H * 0.4 - 26, width: 48, height: 48, borderRadius: 24, backgroundColor: '#A8391F', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(255, 255, 255, 0.28)' }}>
        <Icon name="lock" size={22} color="#FFFFFF" strokeWidth={2.2} />
      </View>
    </View>
  );
}
