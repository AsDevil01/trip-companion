import { Stack, useLocalSearchParams } from 'expo-router';

import { TripProvider } from '@/lib/trip';
import { useTheme } from '@/theme';

export default function TripLayout() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  return (
    <TripProvider id={String(id)}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.page }, animation: 'slide_from_right' }} />
    </TripProvider>
  );
}
