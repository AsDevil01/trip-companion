// When you last looked at a trip's chat, so the Chat button can show how many new messages are waiting.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

const KEY = 'tc.chatSeen.';

export function useChatSeen(tripId?: string) {
  const [seen, setSeen] = useState<string | null>(null);
  useEffect(() => {
    if (!tripId) return;
    let live = true;
    AsyncStorage.getItem(KEY + tripId)
      .then((v) => live && setSeen(v ?? ''))
      .catch(() => live && setSeen(''));
    return () => {
      live = false;
    };
  }, [tripId]);
  const mark = useCallback(
    (at: string) => {
      if (!tripId || !at) return;
      setSeen((old) => (old && old >= at ? old : at));
      AsyncStorage.setItem(KEY + tripId, at).catch(() => {});
    },
    [tripId],
  );
  return { seen, mark };
}
