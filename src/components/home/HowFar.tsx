// On Home: how far one day off and a small budget go from your city, with the picture from the leave planner.
import { useMemo } from 'react';
import { View } from 'react-native';

import { type Lamp, NIGHT, ReachDial } from '@/components/ReachDial';
import { Button, T } from '@/components/ui';
import { inr } from '@/lib/format';
import { PLACES, reachAll } from '@/lib/reach';

const BUDGET = 8000;

export function HowFar({ city, from, gutter, wide, onOpen }: { city: string; from: [number, number]; gutter: number; wide: boolean; onOpen: () => void }) {
  const lit = useMemo(() => reachAll({ from, days: 3, month: new Date().getMonth() + 1 }).filter((r) => r.cost <= BUDGET), [from]);
  const names = useMemo(() => [...lit].sort((a, b) => b.season - a.season || b.cost - a.cost).map((r) => r.place.place), [lit]);
  const lamp = useMemo(() => {
    const on = new Set(names);
    return (p: string): Lamp => (on.has(p) ? 'lit' : 'far');
  }, [names]);
  if (!lit.length) return null;
  return (
    <View style={[{ backgroundColor: NIGHT, marginHorizontal: wide ? 0 : -gutter, paddingHorizontal: gutter, paddingTop: 26, paddingBottom: 24, gap: 6 }, wide && { borderRadius: 14 }]}>
      <T v="display" c="#FFFFFF" style={{ fontSize: 40, lineHeight: 38, maxWidth: 300 }}>
        How far can 1 leave take you?
      </T>
      <T c="#D5DEEE" style={{ fontSize: 16, lineHeight: 22, maxWidth: 420 }}>
        {`${lit.length} places from ${city} with a Friday off and ${inr(BUDGET)} each, ${PLACES.length} if you have more of either.`}
      </T>
      <View style={{ marginHorizontal: -10 }}>
        <ReachDial from={from} people={4} height={wide ? 400 : 330} lamp={lamp} first={names} names={9} says={`Places you can reach from ${city} with one leave: ${names.slice(0, 9).join(', ')}.`} />
      </View>
      <Button label="Pick your leaves and budget" kind="amber" grow={false} onPress={onOpen} />
    </View>
  );
}
