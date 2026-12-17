// Plays a destination clip behind a header photo: muted, looping, inline. It fades in only once it's actually
// playing, so slow networks just keep the photo. Skipped with data saver or when less motion is asked for.
import { useState } from 'react';

import { clipFor } from '@/lib/videos';
import { useReduceMotion } from '@/lib/motion';

export function VideoLayer({ place, theme }: { place?: string | null; theme?: string | null }) {
  const clip = clipFor(place, theme);
  const still = useReduceMotion();
  const [on, setOn] = useState(false);
  const saver = typeof navigator !== 'undefined' && !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  if (!clip || still || saver) return null;
  return (
    <video
      src={`/video/${clip.file}`}
      muted
      autoPlay
      loop
      playsInline
      preload="auto"
      aria-hidden
      onPlaying={() => setOn(true)}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: on ? 1 : 0, transition: 'opacity 900ms ease' }}
    />
  );
}
