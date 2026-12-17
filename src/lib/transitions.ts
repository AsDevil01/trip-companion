// Screen-to-screen transitions are a web feature (View Transitions). The phone apps use their native navigation animations.
export type TransitionKind = 'forward' | 'back' | 'fade';
export function installTransitions(): void {}
export function transition(update: () => void, _kind: TransitionKind = 'fade'): void {
  update();
}
export function shareFrom(_el: unknown, _key: string | null | undefined): void {}
export function shareTo(_el: unknown, _key: string | null | undefined): void {}
export function transitionPress(e: unknown, handler: ((e: never) => void) | undefined, _kind: TransitionKind = 'fade'): void {
  handler?.(e as never);
}
