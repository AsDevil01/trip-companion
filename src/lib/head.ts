// The trip screens share one header that shrinks as you scroll. Each screen leaves this much room for it at the top.
import { createContext, useContext } from 'react';

export type HeadRoom = {
  /** Empty space at the top of a scrolling screen, for the header that lies over it. */
  room: number;
  /** The same, for a screen where the header is always small (the chat). */
  tight: number;
  /** How wide the content may get. */
  max?: number;
};
export const HeadRoomContext = createContext<HeadRoom>({ room: 0, tight: 0 });
export const useHeadRoom = () => useContext(HeadRoomContext);
