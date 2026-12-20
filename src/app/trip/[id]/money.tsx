// The tab is called "Money" on screen, so /trip/…/money works too.
import { Redirect, useLocalSearchParams } from 'expo-router';

export default function Go() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={`/trip/${id}/expenses` as never} />;
}
