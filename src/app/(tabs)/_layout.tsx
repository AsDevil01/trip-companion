import { router } from 'expo-router';
import { transitionPress } from '@/lib/transitions';
import { TabList, TabListProps, TabSlot, Tabs, TabTrigger, TabTriggerSlotProps } from 'expo-router/ui';
import { Platform, Pressable, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, IconName } from '@/components/Icon';
import { T } from '@/components/ui';
import { useTheme } from '@/theme';

const web = Platform.OS === 'web';

export default function TabsLayout() {
  return (
    <Tabs style={{ flex: 1 }}>
      <TabSlot style={{ flex: 1 }} />
      <TabList asChild>
        <NavBar>
          <TabTrigger name="home" href="/" asChild>
            <NavItem icon="home" label="Home" />
          </TabTrigger>
          <TabTrigger name="trips" href="/trips" asChild>
            <NavItem icon="luggage" label="Trips" />
          </TabTrigger>
          <StartButton />
          <TabTrigger name="chats" href="/chats" asChild>
            <NavItem icon="message" label="Chats" />
          </TabTrigger>
          <TabTrigger name="you" href="/you" asChild>
            <NavItem icon="user" label="You" />
          </TabTrigger>
        </NavBar>
      </TabList>
    </Tabs>
  );
}

/** A floating frosted bar over the page, with a round start button in the middle. */
function NavBar({ children, style: _style, ...rest }: TabListProps) {
  const { c, dark } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', paddingHorizontal: 14, paddingBottom: Math.max(insets.bottom, 14) }}>
      <View
        {...rest}
        style={[
          {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
            maxWidth: 452,
            backgroundColor: c.glass,
            borderRadius: 28,
            paddingVertical: 8,
            paddingHorizontal: 8,
            borderWidth: 1,
            borderColor: c.glassBorder,
            boxShadow: dark ? '0 10px 30px rgba(0,0,0,0.4)' : '0 8px 28px rgba(15,27,46,0.10)',
          } as ViewStyle,
          web ? ({ backdropFilter: 'blur(18px) saturate(1.4)', WebkitBackdropFilter: 'blur(18px) saturate(1.4)' } as object) : null,
        ]}>
        {children}
      </View>
    </View>
  );
}

function StartButton() {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Plan a new trip"
      onPress={() => router.push('/plan')}
      style={({ pressed }) => [
        { width: 52, height: 52, borderRadius: 26, backgroundColor: c.action, alignItems: 'center', justifyContent: 'center', marginHorizontal: 4, boxShadow: '0 4px 14px rgba(36, 87, 197, 0.28)' } as ViewStyle,
        web ? ({ cursor: 'pointer' } as object) : null,
        pressed && { transform: [{ scale: 0.95 }] },
      ]}>
      <Icon name="plus" size={24} color="#FFFFFF" strokeWidth={2.4} />
    </Pressable>
  );
}

function NavItem({ icon, label, isFocused, ref: _ref, ...props }: TabTriggerSlotProps & { icon: IconName; label: string }) {
  const { c } = useTheme();
  const col = isFocused ? c.navActive : c.navText;
  return (
    <Pressable
      {...props}
      onPress={(e) => transitionPress(e, props.onPress as never, 'fade')}
      accessibilityRole="tab"
      aria-selected={!!isFocused}
      accessibilityLabel={label}
      style={[{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 6, borderRadius: 18 }, web ? ({ cursor: 'pointer' } as object) : null]}>
      <Icon name={icon} size={21} color={col} strokeWidth={isFocused ? 2.3 : 1.8} />
      <T v="label" c={col} style={{ fontSize: 11, lineHeight: 13, fontFamily: isFocused ? 'Manrope_700Bold' : 'Manrope_500Medium' }}>
        {label}
      </T>
      <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: isFocused ? c.action : 'transparent' }} />
    </Pressable>
  );
}
