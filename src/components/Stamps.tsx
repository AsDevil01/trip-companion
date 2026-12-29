// Passport stamps for the places you've planned: inked once the trip is over, a pencilled outline until then.
import { Platform, View } from 'react-native';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';

import { T } from '@/components/ui';
import { parseDay } from '@/lib/format';
import type { Mode } from '@/lib/mode';
import { useTheme } from '@/theme';

export type Stamp = { place: string; date: string | null; over: boolean; mode?: Mode | null };

const INK = { light: ['#1F5CC2', '#B8392B', '#1B7550', '#6B4796'], dark: ['#8FB4F5', '#F0907F', '#7FCBA6', '#BBA2E0'] };
const M = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const W = 108;

const when = (s: string | null) => {
  const d = parseDay(s);
  return d ? `${String(d.getDate()).padStart(2, '0')} ${M[d.getMonth()]} ${d.getFullYear()}` : 'DATE OPEN';
};

/** A long name keeps the whole words that fit: "KATHMANDU AND POKHARA" is stamped "KATHMANDU". */
function short(name: string) {
  let out = name.trim();
  while (out.length > 17 && out.includes(' ')) out = out.slice(0, out.lastIndexOf(' ')).replace(/[\s,&]+(AND|OF|THE)?$/, '');
  return out.length > 20 ? `${out.slice(0, 19)}.` : out;
}

/** One stamp. The shape and tilt come from its place in the row, so each looks pressed by a different officer. */
function One({ s, i, ink }: { s: Stamp; i: number; ink: string }) {
  const name = short(s.place.toUpperCase());
  const kind = i % 4;
  // As large as the shape has room for. The letters are about half as wide as they are tall.
  const size = Math.min(22, (kind === 1 ? 66 : 84) / (0.47 * name.length));
  const dash = s.over ? undefined : '3.5 3';
  const line = { stroke: ink, fill: 'none' as const, strokeWidth: 2, strokeDasharray: dash };
  const thin = { ...line, strokeWidth: 1 };
  const face = 'AnekTight_800';
  return (
    <View accessible role="img" accessibilityLabel={`${s.place}, ${s.over ? 'been' : 'planned'}`} style={{ width: W, height: 82, marginLeft: i % 3 ? -4 : -2, marginTop: i > 2 ? -6 : 0, transform: [{ rotate: `${[-7, 5, -3, 8, -5, 4][i % 6]}deg` }], opacity: s.over ? 0.92 : 0.6, ...(Platform.OS === 'web' ? ({ mixBlendMode: 'var(--stamp, normal)' } as object) : null) }}>
      <Svg width={W} height={82} viewBox="0 0 116 88">
        <G>
          {kind === 0 ? (
            <>
              <Rect x={4} y={14} width={108} height={60} rx={7} {...line} />
              <Rect x={8} y={18} width={100} height={52} rx={4} {...thin} />
            </>
          ) : kind === 1 ? (
            <>
              <Circle cx={58} cy={44} r={41} {...line} />
              <Circle cx={58} cy={44} r={36.5} {...thin} />
            </>
          ) : kind === 2 ? (
            <>
              <Path d="M22 8h72l18 36-18 36H22L4 44z" {...line} strokeLinejoin="round" />
              <Path d="M25 13h66l15.5 31L91 75H25L9.5 44z" {...thin} strokeLinejoin="round" />
            </>
          ) : (
            <Path d="M10 30C10 14 32 10 58 10s48 4 48 20v28c0 16-22 20-48 20S10 74 10 58z" {...line} />
          )}
          <SvgText x={58} y={33} textAnchor="middle" fontFamily="Anek_700" fontSize={8.5} fill={ink}>
            {s.over ? 'ARRIVED' : 'PLANNED'}
          </SvgText>
          <SvgText x={58} y={51} textAnchor="middle" fontFamily={face} fontSize={size} fill={ink}>
            {name}
          </SvgText>
          <SvgText x={58} y={64} textAnchor="middle" fontFamily="Anek_700" fontSize={9.5} fill={ink}>
            {when(s.date)}
          </SvgText>
        </G>
      </Svg>
    </View>
  );
}

/** `list` is null until the trips are here: nothing is said about them before that. */
export function Stamps({ list }: { list: Stamp[] | null }) {
  const { dark } = useTheme();
  const inks = INK[dark ? 'dark' : 'light'];
  if (!list) return <View style={{ height: 46 }} />;
  if (!list.length)
    return (
      <T v="caption" c="textSecondary" style={{ paddingVertical: 14 }}>
        Your first trip leaves the first stamp here.
      </T>
    );
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {list.slice(0, 9).map((s, i) => (
        <One key={s.place + i} s={s} i={i} ink={inks[(i * 3 + s.place.length) % inks.length]} />
      ))}
    </View>
  );
}
