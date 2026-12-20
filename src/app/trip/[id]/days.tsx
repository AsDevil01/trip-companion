// The tab is called "Days" on screen, so /trip/…/days works too.
import { Redirect, useLocalSearchParams } from 'expo-router';

export default function Go() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={`/trip/${id}/timeline` as never} />;
}
