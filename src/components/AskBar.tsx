// "Ask or change anything…" under every trip tab, so a change never means hunting for the right screen.
// Sending opens the chat with Trip AI and asks straight away; the answer and any change (with Undo) land there.
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { track } from '@/lib/analytics';
import { haptic } from '@/lib/haptics';
import { useDictation } from '@/lib/voice';
import { useTheme } from '@/theme';
import { type } from '@/theme/tokens';

const web = Platform.OS === 'web';

export function AskBar({ tripId, hint }: { tripId: string; hint?: string }) {
  const { c } = useTheme();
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
    <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, backgroundColor: c.page }}>
      <View
        style={[
          { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.glass, borderRadius: 26, paddingLeft: 14, paddingRight: 6, minHeight: 52, borderWidth: focus ? 1.5 : 1, borderColor: focus ? c.accentBorder : c.glassBorder, boxShadow: c.cardShadow } as object,
          web ? ({ backdropFilter: 'blur(18px) saturate(1.4)', WebkitBackdropFilter: 'blur(18px) saturate(1.4)' } as object) : null,
        ]}>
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
          style={[type.body, { flex: 1, color: c.text, paddingVertical: 12 }, web ? ({ outlineStyle: 'none' } as object) : null]}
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
            { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: ready ? c.action : c.sunken, transform: [{ scale: pressed ? 0.94 : 1 }] },
            web ? ({ cursor: 'pointer' } as object) : null,
          ]}>
          <Icon name={ready ? 'send' : 'message'} size={17} color={ready ? c.onAction : c.textSecondary} />
        </Pressable>
      </View>
    </View>
  );
}
