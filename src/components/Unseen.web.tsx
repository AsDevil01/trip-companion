import type { ReactNode } from 'react';

/** Keeps what's inside out of the app's analytics (PostHog leaves this class alone in recordings and in taps). */
export function Unseen({ children }: { children: ReactNode }) {
  return (
    <div className="ph-no-capture" style={{ display: 'contents' }}>
      {children}
    </div>
  );
}
