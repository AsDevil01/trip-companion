// Phone apps: the soft colour field and the floating globe (the 3D island is web-only for now).
import { View } from 'react-native';

import { Aurora } from '@/components/Aurora';
import { Globe } from '@/components/Globe';
import type { WorldProps } from '@/components/World.web';

export function World(p: WorldProps) {
  return (
    <View style={{ height: p.height, width: '100%' }} pointerEvents="box-none">
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} pointerEvents="none">
        <Aurora height={p.height} dark={p.dark} bg={p.bg} />
      </View>
      <View style={{ position: 'absolute', right: -78, top: 34 }}>
        <Globe size={300} dark={p.dark} home={p.home} places={p.places} focus={p.focusAt} />
      </View>
    </View>
  );
}
