import { TabList, TabListProps, TabSlot, Tabs, TabTrigger, TabTriggerSlotProps } from 'expo-router/ui';
import { Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, IconName } from '@/components/Icon';
import { T } from '@/components/ui';
import { useTheme } from '@/theme';

export default function TabsLayout() {
  return (
    <Tabs style={{ flex: 1 }}>
      <TabSlot style={{ flex: 1 }} />
      <TabList asChild>
        <NavBar>
          <TabTrigger name="discover" href="/" asChild>
            <NavItem icon="compass" label="Discover" />
          </TabTrigger>
          <TabTrigger name="trips" href="/trips" asChild>
            <NavItem icon="luggage" label="My trips" />
          </TabTrigger>
          <TabTrigger name="you" href="/you" asChild>
            <NavItem icon="user" label="You" />
          </TabTrigger>
        </NavBar>
      </TabList>
    </Tabs>
  );
}

function NavBar({ children, style, ...rest }: TabListProps) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View {...rest} style={{ backgroundColor: c.page, alignItems: 'center', paddingTop: 6, paddingBottom: Math.max(insets.bottom, 12) }}>
      <View style={{ flexDirection: 'row', gap: 6, backgroundColor: c.nav, borderRadius: 999, padding: 5 }}>{children}</View>
    </View>
  );
}

function NavItem({ icon, label, isFocused, ref: _ref, ...props }: TabTriggerSlotProps & { icon: IconName; label: string }) {
  const { c, dark } = useTheme();
  const col = isFocused ? c.navActive : c.navText;
  return (
    <Pressable
      {...props}
      accessibilityRole="tab"
      accessibilityState={{ selected: !!isFocused }}
      accessibilityLabel={label}
      style={[
        { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 9, paddingHorizontal: 15, borderRadius: 999 },
        isFocused && { backgroundColor: dark ? 'rgba(238,241,246,0.12)' : 'rgba(255,255,255,0.14)' },
        Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
      ]}>
      <Icon name={icon} size={17} color={col} />
      <T v="label" c={col}>
        {label}
      </T>
    </Pressable>
  );
}
