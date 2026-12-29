// The trip screens share one header that shrinks as you scroll. Each screen leaves this much room for it at the top.
import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext } from 'react';

/** The colour of the page a tab opens on, and of the words on it. */
export type Page = { bg: string; ink: string };
export type HeadRoom = {
  /** Empty space at the top of a scrolling screen, for the header that lies over it. */
  room: number;
  /** The same, for a screen where the header is always small (the chat). */
  tight: number;
  /** How wide the content may get. */
  max?: number;
  /** For a tab whose page changes colour: tells the header which colour it opens on now. */
  setPage?: (page: Page) => void;
};
export const HeadRoomContext = createContext<HeadRoom>({ room: 0, tight: 0 });
export const useHeadRoom = () => useContext(HeadRoomContext);

/** The tab on top of this page takes its colour. */
export function usePage(bg: string, ink: string) {
  const { setPage } = useHeadRoom();
  useFocusEffect(useCallback(() => setPage?.({ bg, ink }), [setPage, bg, ink]));
}
