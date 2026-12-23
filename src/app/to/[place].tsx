// Invite links look like /to/gokarna.html?j=<token>: a small page (public/to) that gives chat apps a picture of the place
// and goes on to /join/<token>. If the app opens at such an address itself, it does the same.
import { Redirect, useLocalSearchParams } from 'expo-router';

export default function To() {
  const { j } = useLocalSearchParams<{ j?: string }>();
  return <Redirect href={(j ? `/join/${j}` : '/') as never} />;
}
