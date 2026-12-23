import { router, usePathname } from 'expo-router';
import { useEffect } from 'react';

import { EmptyWorld } from '@/components/TabPage';
import { Screen } from '@/components/ui';
import { track } from '@/lib/analytics';

export default function NotFound() {
  const path = usePathname();
  useEffect(() => {
    track('page_not_found', { path: path.slice(0, 80) });
  }, [path]);
  return (
    <Screen>
      <EmptyWorld city="Leh" words="Wrong turn" line="There’s no page at this address. The link may be old, or a letter is missing." action="Go home" onAction={() => router.replace('/')} />
    </Screen>
  );
}
