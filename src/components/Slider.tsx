import { Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';

export type SliderProps = { /** Which step it stands on; null before the first touch. */ value: number | null; steps: number; onChange: (i: number) => void; label: string; /** What the step means, for screen readers. */ text: string };

/** On the phone app: a bar with a button at each end. The web has a real slider (Slider.web.tsx). */
export function Slider({ value, steps, onChange, label, text }: SliderProps) {
  const at = value ?? Math.floor(steps / 2);
  const step = (icon: 'minus' | 'plus', to: number) => (
    <Pressable accessibilityRole="button" accessibilityLabel={icon === 'minus' ? 'Less' : 'More'} onPress={() => onChange(Math.min(steps - 1, Math.max(0, to)))} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: '#F6BC57', alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={20} color="#0F1B2E" />
    </Pressable>
  );
  return (
    <View accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text }} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      {step('minus', at - 1)}
      <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: 'rgba(255, 255, 255, 0.24)' }}>
        <View style={{ width: `${(at / Math.max(1, steps - 1)) * 100}%`, height: 8, borderRadius: 4, backgroundColor: value == null ? 'transparent' : '#F6BC57' }} />
      </View>
      {step('plus', at + 1)}
    </View>
  );
}
