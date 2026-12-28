// "Ask or change anything…" under every trip tab, so a change never means hunting for the right screen.
// Sending opens the chat with Trip AI and asks straight away; the answer and any change (with Undo) land there.
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { track } from '@/lib/analytics';
import { haptic } from '@/lib/haptics';
import { useDictation } from '@/lib/voice';
import { useTheme } from '@/theme';
import { radius, type } from '@/theme/tokens';

const web = Platform.OS === 'web';

export function AskBar({ tripId, hint }: { tripId: string; hint?: string }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [focus, setFocus] = useState(false);
  const dictation = useDictation((heard) => setText((t) => (t ? `${t} ${heard}` : heard)));

  const go = () => {
    const q = text.trim();
    haptic.tap();
    track('ask_bar_used', { typed: !!q });
    if (!q) {
      router.push(`/trip/${tripId}/chat?ai=1` as never);
      return;
    }
    setText('');
    router.push(`/trip/${tripId}/chat?ai=1&q=${encodeURIComponent(q)}&go=${Date.now()}` as never);
  };

  const ready = text.trim().length > 0;
  return (
    <View style={[{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: 12 + insets.bottom, backgroundColor: c.card }, web ? ({ boxShadow: '0 -1px 0 rgba(18, 36, 74, 0.12), 0 -5px 12px rgba(18, 36, 74, 0.08)', zIndex: 2 } as object) : null]}>
      <View style={{ width: '100%', maxWidth: 620, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.tint, borderRadius: radius.button, paddingLeft: 13, paddingRight: 4, minHeight: 48, borderWidth: 1.5, borderColor: focus ? c.sun : 'transparent' }}>
        <Icon name="sparkles" size={18} color={c.aiIcon} />
        <TextInput
          value={text}
          onChangeText={setText}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          onSubmitEditing={go}
          returnKeyType="send"
          placeholder={hint ?? 'Ask or change anything…'}
          placeholderTextColor={c.mute}
          accessibilityLabel="Ask Trip AI or change the plan"
          style={[type.body, { flex: 1, minWidth: 0, color: c.text, paddingVertical: 12 }, web ? ({ outlineStyle: 'none' } as object) : null]}
        />
        {dictation.available && !ready ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={dictation.listening ? 'Stop listening' : 'Speak'}
            onPress={dictation.listening ? dictation.stop : dictation.start}
            style={[{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: dictation.listening ? c.ai : 'transparent' }, web ? ({ cursor: 'pointer' } as object) : null]}>
            <Icon name="microphone" size={18} color={dictation.listening ? c.aiIcon : c.textSecondary} />
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={ready ? 'Send to Trip AI' : 'Open chat'}
          onPress={go}
          style={({ pressed }) => [
            { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: ready ? c.action : 'transparent', transform: [{ translateY: pressed ? 1 : 0 }] },
            web ? ({ cursor: 'pointer' } as object) : null,
          ]}>
          <Icon name={ready ? 'arrow-up' : 'message'} size={19} color={ready ? c.onAction : c.textSecondary} />
        </Pressable>
      </View>
    </View>
  );
}
