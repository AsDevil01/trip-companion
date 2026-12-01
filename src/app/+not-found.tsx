import { router } from 'expo-router';

import { Button, Empty, Screen } from '@/components/ui';

export default function NotFound() {
  return (
    <Screen>
      <Empty icon="compass" title="This page isn't here" sub="The link may be old or mistyped." action={<Button label="Go home" grow={false} onPress={() => router.replace('/')} />} />
    </Screen>
  );
}
