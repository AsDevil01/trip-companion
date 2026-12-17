// Small 3D clay icons (Microsoft Fluent Emoji 3D, MIT licence). Each file is 3–8 KB and loads only where it's shown.
// "float" gives a slow bob; the page's CSS turns it off when the phone asks for less motion.
import { Image, type ImageStyle, Platform, type StyleProp } from 'react-native';

import { motionTag } from '@/lib/motion';

export const ICONS = {
  airplane: require('@/../assets/3d/airplane.webp'),
  backpack: require('@/../assets/3d/backpack.webp'),
  beach: require('@/../assets/3d/beach.webp'),
  bus: require('@/../assets/3d/bus.webp'),
  calendar: require('@/../assets/3d/calendar.webp'),
  camera: require('@/../assets/3d/camera.webp'),
  car: require('@/../assets/3d/car.webp'),
  chat: require('@/../assets/3d/chat.webp'),
  compass: require('@/../assets/3d/compass.webp'),
  couple: require('@/../assets/3d/couple.webp'),
  family: require('@/../assets/3d/family.webp'),
  fireworks: require('@/../assets/3d/fireworks.webp'),
  food: require('@/../assets/3d/food.webp'),
  globe: require('@/../assets/3d/globe.webp'),
  hotel: require('@/../assets/3d/hotel.webp'),
  india: require('@/../assets/3d/india.webp'),
  luggage: require('@/../assets/3d/luggage.webp'),
  map: require('@/../assets/3d/map.webp'),
  money: require('@/../assets/3d/money.webp'),
  mountain: require('@/../assets/3d/mountain.webp'),
  palm: require('@/../assets/3d/palm.webp'),
  party: require('@/../assets/3d/party.webp'),
  people: require('@/../assets/3d/people.webp'),
  pin: require('@/../assets/3d/pin.webp'),
  receipt: require('@/../assets/3d/receipt.webp'),
  sparkles: require('@/../assets/3d/sparkles.webp'),
  sun: require('@/../assets/3d/sun.webp'),
  temple: require('@/../assets/3d/temple.webp'),
  ticket: require('@/../assets/3d/ticket.webp'),
  train: require('@/../assets/3d/train.webp'),
  tree: require('@/../assets/3d/tree.webp'),
} as const;

export type Icon3DName = keyof typeof ICONS;

type Props = {
  name: Icon3DName;
  size?: number;
  /** Slow up-and-down bob; pass a delay (seconds) so a row of icons doesn't move in step. */
  float?: boolean | number;
  /** Pop in with a spring when it first appears. */
  pop?: boolean;
  style?: StyleProp<ImageStyle>;
};

export function Icon3D({ name, size = 28, float, pop, style }: Props) {
  const web = Platform.OS === 'web';
  const motion = [float !== undefined && float !== false ? 'float' : null, pop ? 'pop' : null].filter(Boolean).join(' ');
  return (
    <Image
      source={ICONS[name]}
      accessibilityIgnoresInvertColors
      aria-hidden
      // Decorative: screen readers read the label next to it.
      accessible={false}
      style={[{ width: size, height: size }, web && typeof float === 'number' ? ({ animationDelay: `${-float}s` } as object) : null, style]}
      {...(motion ? motionTag({ m3d: motion }) : {})}
    />
  );
}
