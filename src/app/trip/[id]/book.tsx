// The tab is called "Book" on screen, so /trip/…/book works too.
import { Redirect, useLocalSearchParams } from 'expo-router';

export default function Go() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={`/trip/${id}/bookings` as never} />;
}
