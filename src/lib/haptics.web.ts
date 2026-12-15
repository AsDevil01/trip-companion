// On the web only Android Chrome can buzz (navigator.vibrate); iPhones ignore it.
// Kept very short so it feels like a tick, not a phone call.
function buzz(pattern: number | number[]) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
  } catch {
    // some browsers throw before the first tap on the page
  }
}

export const haptic = {
  select: () => buzz(6),
  tap: () => buzz(8),
  applied: () => buzz(14),
  success: () => buzz([10, 60, 14]),
  warning: () => buzz([24, 50, 24]),
};
