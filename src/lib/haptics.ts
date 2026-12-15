// One small set of taps the whole app uses, so the phone feels the same everywhere:
// tick when you pick something, a firmer tap when Trip AI changes the plan,
// a success buzz when a plan is ready, a warning when a booked thing is affected.
import * as Haptics from 'expo-haptics';

const safe = (p: Promise<unknown>) => p.catch(() => {});

export const haptic = {
  select: () => safe(Haptics.selectionAsync()),
  tap: () => safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  applied: () => safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  success: () => safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warning: () => safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
};
