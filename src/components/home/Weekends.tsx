// Long weekends as leaves off a wall calendar: the holiday in red, the days you'd take off, the weekend.
import { Platform, Pressable, ScrollView, View, ViewStyle } from 'react-native';

import { T } from '@/components/ui';
import { parseDay, range } from '@/lib/format';
import { type Break, breakDays, breakName } from '@/lib/leaves';
import { useTheme } from '@/theme';
import { radius } from '@/theme/tokens';

const D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pointer: ViewStyle = Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : {};

export function Weekends({ list, onPick, gutter }: { list: Break[]; onPick: (w: Break) => void; gutter: number }) {
  const { c } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -gutter, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: gutter, paddingVertical: 6, gap: 12 }}>
      {list.map((w) => {
        const days = breakDays(w);
        const off = w.leaves;
        const note = off ? `${days.length} days if you take ${off} off` : `${days.length} days, no leave needed`;
        const first = parseDay(days.find((d) => d.kind === 'holiday')?.date ?? w.start)!;
        const name = breakName(w);
        return (
          <Pressable
            key={w.start}
            accessibilityRole="button"
            accessibilityLabel={`${name}, ${range(w.start, w.end)}, ${note}`}
            onPress={() => onPick(w)}
            style={({ pressed }) => [{ backgroundColor: c.card, borderRadius: radius.tile, overflow: 'hidden', transform: [{ translateY: pressed ? 1 : 0 }], ...({ boxShadow: c.cardShadow } as ViewStyle) }, pointer]}>
            {/* The torn-off edge, with its two pin holes. */}
            <View style={{ height: 14, backgroundColor: '#D9553F', flexDirection: 'row', justifyContent: 'center', gap: 44, alignItems: 'center' }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.page }} />
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.page }} />
            </View>
            <View style={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12, gap: 8 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
                <T v="bodyStrong" style={{ fontFamily: 'Anek_700', fontSize: 17, lineHeight: 21 }}>
                  {name}
                </T>
                <T v="label" c="mute">
                  {M[first.getMonth()]}
                </T>
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {days.map((d) => {
                  const day = parseDay(d.date)!;
                  const red = d.kind === 'holiday';
                  return (
                    <View key={d.date} style={{ alignItems: 'center', gap: 3 }}>
                      <T v="label" c={red ? 'danger' : 'mute'} style={{ fontSize: 12, lineHeight: 15 }}>
                        {D[day.getDay()]}
                      </T>
                      <View
                        style={[
                          { width: 38, height: 38, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
                          red ? { backgroundColor: '#C9432E' } : d.kind === 'weekend' ? { backgroundColor: c.sunken } : { borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.borderStrong },
                        ]}>
                        <T c={red ? '#FFFFFF' : d.kind === 'weekend' ? 'text' : 'textSecondary'} style={{ fontFamily: 'AnekTight_800', fontSize: 21, lineHeight: 24 }}>
                          {String(day.getDate())}
                        </T>
                      </View>
                    </View>
                  );
                })}
              </View>
              <T v="caption" c="textSecondary">
                {note}
              </T>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
