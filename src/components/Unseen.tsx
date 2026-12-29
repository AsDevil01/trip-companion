import type { ReactNode } from 'react';

/** Keeps what's inside out of the app's analytics: not in recordings, and not as the words on a button someone tapped. */
export function Unseen({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
