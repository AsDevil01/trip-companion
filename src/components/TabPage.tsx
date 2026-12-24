// The frame of the main tabs (Trips, Chats, You): a big plain title on the page, and an empty state that is a place to go.
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, Pressable, RefreshControl, ScrollView, View, ViewStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { PaperWorld } from '@/components/PaperWorld';
import { Button, MAX_W, T } from '@/components/ui';
import { whereIs } from '@/lib/paper/where';
import { useTheme } from '@/theme';

import { useGround } from './TripHead';

const web = Platform.OS === 'web';

export function TabPage({ title, right, refreshing, onRefresh, max = MAX_W, children }: { title: string; right?: ReactNode; max?: number; refreshing?: boolean; onRefresh?: () => void; children: ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.page }}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 22, paddingBottom: 104 + insets.bottom, gap: 16, width: '100%', maxWidth: max, alignSelf: 'center' }}
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <T v="hero" style={{ fontSize: 46, lineHeight: 46 }}>
            {title}
          </T>
          {right}
        </View>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Words with a line under the one that's open. */
export function WordTabs<V extends string>({ items, value, onChange }: { items: { value: V; label: string }[]; value: V; onChange: (v: V) => void }) {
  const { c } = useTheme();
  return (
    <View role="tablist" style={{ flexDirection: 'row', gap: 20 }}>
      {items.map((it) => {
        const on = it.value === value;
        return (
          <Pressable key={it.value} accessibilityRole="tab" aria-selected={on} accessibilityLabel={it.label} onPress={() => onChange(it.value)} hitSlop={8} style={[{ paddingVertical: 6 }, web ? ({ cursor: 'pointer' } as ViewStyle) : null]}>
            <T c={on ? 'text' : 'textSecondary'} style={{ fontFamily: on ? 'Anek_700' : 'Anek_500', fontSize: 17, lineHeight: 22 }}>
              {it.label}
            </T>
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: 1, height: 2.5, backgroundColor: on ? c.sun : 'transparent' }} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** Nothing here yet: your city at this hour, with you waiting to go. */
export function EmptyWorld({ city, words, line, action = 'Plan a trip', onAction }: { city: string; words: string; line: string; action?: string; onAction?: () => void }) {
  const w = whereIs(city, 'city');
  const ground = useGround(w.at);
  const { c } = useTheme();
  return (
    <View style={{ borderRadius: 10, overflow: 'hidden', backgroundColor: ground, ...({ boxShadow: c.heroShadow } as ViewStyle) }}>
      <PaperWorld id={w.id} place={city} name={words} at={w.at} people={1} height={336} />
      <View style={{ paddingHorizontal: 18, paddingBottom: 18, paddingTop: 4, gap: 14, marginTop: -1, backgroundColor: ground }}>
        <T c="#E6ECF7" style={{ fontSize: 15, lineHeight: 20 }}>
          {line}
        </T>
        <Button label={action} kind="amber" grow={false} onPress={onAction ?? (() => router.push('/plan'))} />
      </View>
    </View>
  );
}
