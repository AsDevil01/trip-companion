import { router } from 'expo-router';
import { transitionPress } from '@/lib/transitions';
import { TabList, TabListProps, TabSlot, Tabs, TabTrigger, TabTriggerSlotProps } from 'expo-router/ui';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Icon, IconName } from '@/components/Icon';
import { T } from '@/components/ui';
import { motionTag } from '@/lib/motion';
import { useKeyboardUp } from '@/lib/window';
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

const BAR = 62;

/** A strip of paper along the bottom, with a bite cut out for the round start button. */
function NavBar({ children, style: _style, ...rest }: TabListProps) {
  const { c, dark } = useTheme();
  const insets = useSafeAreaInsets();
  const h = BAR + insets.bottom;
  const wide = useWindowDimensions().width > 500;
  // No room for it over a keyboard, and nothing you'd tap there half-way through a sentence.
  const typing = useKeyboardUp();
  return (
    <View pointerEvents="box-none" {...motionTag({ nav: '' })} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', display: typing ? 'none' : 'flex' }}>
      <View
        {...rest}
        role="navigation"
        aria-label="Main"
        style={[
          { flexDirection: 'row', alignItems: 'flex-start', width: '100%', maxWidth: 480, height: h, paddingHorizontal: 6 },
          web ? ({ filter: dark ? 'drop-shadow(0 -1px 0 rgba(255,255,255,0.09)) drop-shadow(0 -5px 12px rgba(0,0,0,0.45))' : 'drop-shadow(0 -1px 0 rgba(18,36,74,0.14)) drop-shadow(0 -4px 10px rgba(18,36,74,0.13))' } as object) : null,
        ]}>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
          <View style={{ flex: 1, backgroundColor: c.card, marginRight: -1, borderTopLeftRadius: wide ? 12 : 0 }} />
          <Svg width={96} height={h} viewBox={`0 0 96 ${h}`}>
            <Path d={`M0 0H8C12.5 0 13.9 2.2 14.6 7A34 34 0 0 0 81.4 7C82.1 2.2 83.5 0 88 0H96V${h}H0Z`} fill={c.card} />
          </Svg>
          <View style={{ flex: 1, backgroundColor: c.card, marginLeft: -1, borderTopRightRadius: wide ? 12 : 0 }} />
        </View>
        {children}
      </View>
    </View>
  );
}

function StartButton() {
  const { c } = useTheme();
  return (
    <View style={{ width: 84, alignItems: 'center' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Plan a new trip"
        onPress={() => router.push('/plan')}
        style={({ pressed }) => [
          { width: 56, height: 56, borderRadius: 28, marginTop: -22, backgroundColor: c.action, alignItems: 'center', justifyContent: 'center', transform: [{ translateY: pressed ? 1 : 0 }], boxShadow: pressed ? 'none' : '0 2px 0 rgba(6, 18, 48, 0.6), 0 6px 14px -4px rgba(18, 48, 110, 0.55)' } as ViewStyle,
          web ? ({ cursor: 'pointer' } as object) : null,
        ]}>
        <Icon name="plus" size={26} color="#FFFFFF" strokeWidth={2.4} />
      </Pressable>
    </View>
  );
}

function NavItem({ icon, label, isFocused, ref: _ref, ...props }: TabTriggerSlotProps & { icon: IconName; label: string }) {
  const { c } = useTheme();
  const col = isFocused ? c.navActive : c.navText;
  return (
    <Pressable
      {...props}
      onPress={(e) => transitionPress(e, props.onPress as never, 'fade')}
      role="link"
      {...(web ? ({ 'aria-current': isFocused ? 'page' : undefined } as object) : { 'aria-selected': !!isFocused })}
      accessibilityLabel={label}
      style={[{ flex: 1, height: BAR, alignItems: 'center', justifyContent: 'center', gap: 4 }, web ? ({ cursor: 'pointer' } as object) : null]}>
      <Icon name={icon} size={22} color={col} strokeWidth={isFocused ? 2.2 : 1.8} />
      <View>
        <T v="label" c={col} style={{ fontSize: 12.5, lineHeight: 14, fontFamily: isFocused ? 'Anek_700' : 'Anek_500' }}>
          {label}
        </T>
        {isFocused ? <View style={{ position: 'absolute', left: 0, right: 0, bottom: -4, height: 2, backgroundColor: c.sun }} /> : null}
      </View>
    </Pressable>
  );
}
