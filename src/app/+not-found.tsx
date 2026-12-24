import { router, usePathname } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PaperWorld } from '@/components/PaperWorld';
import { Seam, useSky } from '@/components/TripHead';
import { Button, T } from '@/components/ui';
import { track } from '@/lib/analytics';
import { useChrome } from '@/lib/chrome';
import { whereIs } from '@/lib/paper/where';

/** Lost: one traveller in the mountains, filling the screen, and the way home. */
export default function NotFound() {
  const path = usePathname();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const w = useMemo(() => whereIs('Leh'), []);
  const { ground, top } = useSky(w.at);
  useChrome(top);
  useEffect(() => {
    track('page_not_found', { path: path.slice(0, 80) });
  }, [path]);
  const picture = Math.max(320, height - 168 - insets.bottom);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: ground }} contentContainerStyle={{ flexGrow: 1 }}>
      <PaperWorld id={w.id} place={w.name} name="Wrong turn" at={w.at} people={1} height={picture} roof={1 - (insets.top + 24) / picture} label="Wrong turn: one traveller in the mountains, cut from paper" />
      <Seam colour={ground} />
      <View style={{ width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 22 + insets.bottom, gap: 16 }}>
        <T c="#D5DEEE" style={{ fontSize: 16, lineHeight: 23 }}>
          There’s no page at this address. The link may be old, or a letter is missing.
        </T>
        <Button label="Go home" kind="amber" grow={false} onPress={() => router.replace('/')} />
      </View>
    </ScrollView>
  );
}
