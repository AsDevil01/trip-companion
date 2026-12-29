// One way to travel as a ticket on the rack: what runs, when and how long on the left, what it costs on the stub.
import { Platform, Pressable, View, ViewStyle } from 'react-native';

import { Icon } from '@/components/Icon';
import { Row, T } from '@/components/ui';
import { kindIcon } from '@/lib/bookingMeta';
import { duration, inr } from '@/lib/format';
import { priceText, type Way } from '@/lib/ways';
import { useTheme } from '@/theme';

const pointer: ViewStyle = Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : {};

/** Where a real train's times and fare come from. */
function fromTimetable(w: Way): string {
  const r = w.real!.rail!;
  const when = new Date(r.checked_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  if (r.ahead) return `Real train, from the timetable on ${when}. Check again when bookings open.`;
  return r.fare_real ? `Real times and fare, checked ${when}` : `Real times, checked ${when}. The fare is a guess.`;
}

export function WayTicket({ w, selected, people, onPress }: { w: Way; selected: boolean; people: number; onPress?: () => void }) {
  const { c } = useTheme();
  const bite: ViewStyle = { position: 'absolute', left: -9, width: 18, height: 18, borderRadius: 9, backgroundColor: c.page, ...(selected ? { borderWidth: 1.5, borderColor: c.accentBorder } : {}) };
  const line = [w.leaves, w.lasts].filter(Boolean).join(', ');
  // "Wodeyar Express (12614) + 3h cab to Madikeri": the train's name, then how it goes on.
  const [title, ...then] = w.real ? w.title.split(' + ') : [w.title];
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${w.title}, ${priceText(w)} each${line ? `, ${line}` : w.real ? `, ${w.real.depart} to ${w.real.arrive}` : ''}`}
      aria-pressed={onPress ? selected : undefined}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        { flexDirection: 'row', backgroundColor: c.card, borderRadius: 8, overflow: 'hidden', borderWidth: 1.5, borderColor: selected ? c.accentBorder : 'transparent', transform: [{ translateY: pressed ? 1 : 0 }] },
        { boxShadow: c.cardShadow } as ViewStyle,
        onPress ? pointer : null,
      ]}>
      <View style={{ flex: 1, paddingVertical: 14, paddingLeft: 14, paddingRight: 12, gap: 6 }}>
        <Row gap={10}>
          <Icon name={kindIcon[w.mode] ?? 'route'} size={22} color={c.link} strokeWidth={1.8} />
          <T v="bodyStrong" lines={2} style={{ flex: 1, fontSize: 17, lineHeight: 21 }}>
            {title}
          </T>
        </Row>
        {w.real ? (
          <>
            <Row gap={8}>
              <T v="bodyStrong">{w.real.depart}</T>
              <View style={{ flex: 1, height: 0, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: c.borderStrong }} />
              <T v="caption" c="textSecondary">
                {duration(w.real.duration)}
              </T>
              <View style={{ flex: 1, height: 0, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: c.borderStrong }} />
              <T v="bodyStrong">{w.real.arrive}</T>
            </Row>
            {then.length ? (
              <T v="caption" c="textSecondary">
                {`Then ${then.join(', ')}`}
              </T>
            ) : null}
            <T v="caption" c="success">
              {fromTimetable(w)}
            </T>
          </>
        ) : line ? (
          <T v="caption" c="textSecondary">
            {line}
          </T>
        ) : null}
        {selected || w.best ? (
          <Row gap={5}>
            <Icon name={selected ? 'check' : 'star'} size={14} color={selected ? c.link : c.sunText} />
            <T v="label" c={selected ? 'link' : 'sunText'}>
              {selected ? 'Your pick' : 'Fits the plan best'}
            </T>
          </Row>
        ) : null}
      </View>
      <View style={{ width: 122, borderLeftWidth: 1.5, borderStyle: 'dashed', borderColor: c.borderStrong, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, paddingVertical: 12 }}>
        <View style={[bite, { top: -11 }]} />
        <View style={[bite, { bottom: -11 }]} />
        <T v="display" center style={{ fontSize: w.low === w.high ? 25 : 21, lineHeight: 28 }}>
          {priceText(w)}
        </T>
        <T v="caption" c="textSecondary" center>
          each
        </T>
        {people > 1 && w.low === w.high ? (
          <T v="label" c="mute" center>
            {`${inr(w.low * people)} for ${people}`}
          </T>
        ) : null}
      </View>
    </Pressable>
  );
}
