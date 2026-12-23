// Screen-to-screen transitions on the web, using the browser's View Transitions:
// going deeper slides the new screen in with a slight 3D turn, going back reverses it, tabs cross-fade,
// and a photo you tap (an idea or a trip card) grows into the photo at the top of the next screen.
// Browsers without View Transitions, and people who ask for less motion, just change screens.
import { router } from 'expo-router';

export type TransitionKind = 'forward' | 'back' | 'fade';

type VT = { finished: Promise<void>; ready?: Promise<void> };
type Doc = Document & { startViewTransition?: (cb: () => Promise<void>) => VT };

let busy = false;
let pending: string | null = null;
let named: HTMLElement[] = [];
const NAME = 'hero-shot';

const calm = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const norm = (k: string) => k.trim().toLowerCase();

function clearShared() {
  named.forEach((e) => (e.style.viewTransitionName = ''));
  named = [];
  pending = null;
}

/** Run a navigation inside a view transition. */
export function transition(update: () => void, kind: TransitionKind = 'fade'): void {
  const d = document as Doc;
  if (!d.startViewTransition || busy || calm()) {
    clearShared();
    update();
    return;
  }
  busy = true;
  const html = document.documentElement;
  html.dataset.vt = kind;
  const before = location.href;
  let vt: VT;
  try {
    vt = d.startViewTransition(
      () =>
        new Promise<void>((resolve) => {
          update();
          // Rendering is paused until this resolves, so poll with timers: wait for the address to change,
          // then a moment for the new screen to draw. Never longer than half a second.
          const t0 = Date.now();
          let changedAt = 0;
          const check = () => {
            const now = Date.now();
            if (!changedAt && location.href !== before) changedAt = now;
            if ((changedAt && now - changedAt > 70) || now - t0 > 500) resolve();
            else setTimeout(check, 16);
          };
          setTimeout(check, 16);
        }),
    );
  } catch {
    busy = false;
    delete html.dataset.vt;
    clearShared();
    update();
    return;
  }
  // Turning the phone or opening the keyboard mid-way cancels the movement; the screen still changes.
  vt.ready?.catch(() => {});
  vt.finished
    .catch(() => {})
    .finally(() => {
      busy = false;
      delete html.dataset.vt;
      clearShared();
    });
}

/** Mark the photo that was tapped, so it can grow into the next screen's photo of the same place. */
export function shareFrom(el: unknown, key: string | null | undefined): void {
  if (!key || !(el instanceof HTMLElement) || !(document as Doc).startViewTransition) return;
  clearShared();
  el.style.viewTransitionName = NAME;
  named.push(el);
  pending = norm(key);
}

/** The next screen's top photo: takes the shared name if it shows the same place that was tapped. */
export function shareTo(el: unknown, key: string | null | undefined): void {
  if (!pending || !key || !(el instanceof HTMLElement) || norm(key) !== pending) return;
  el.style.viewTransitionName = NAME;
  named.push(el);
  pending = null;
}

let installed = false;
/** Wraps the app's navigation calls so every screen change gets a transition. */
export function installTransitions(): void {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  const r = router as unknown as Record<string, unknown>;
  const kinds: [string, TransitionKind][] = [
    ['push', 'forward'],
    ['navigate', 'forward'],
    ['back', 'back'],
    ['dismiss', 'back'],
    ['dismissTo', 'back'],
    ['replace', 'fade'],
  ];
  for (const [m, kind] of kinds) {
    // Expo Router fills in these methods after the first render (and may again), so keep whatever it sets
    // and always hand back a wrapped version.
    let inner = r[m];
    const wrapped = (...args: unknown[]) =>
      transition(() => (typeof inner === 'function' ? (inner as (...a: unknown[]) => void).apply(router, args) : undefined), kind);
    try {
      Object.defineProperty(r, m, {
        configurable: true,
        enumerable: true,
        get: () => wrapped,
        set: (v) => {
          inner = v;
        },
      });
    } catch {}
  }
}

/**
 * For tab buttons (which are links on the web): stops the browser from following the link right away,
 * then runs the tab switch inside a transition with a copy of the press details.
 */
export function transitionPress(e: unknown, handler: ((e: never) => void) | undefined, kind: TransitionKind = 'fade'): void {
  if (!handler) return;
  const ev = e as Record<string, unknown> & { preventDefault?: () => void };
  if (!(document as Doc).startViewTransition || busy || calm() || !ev) return handler(e as never);
  const copy = {
    currentTarget: ev.currentTarget,
    target: ev.target,
    nativeEvent: ev.nativeEvent,
    button: typeof ev.button === 'number' ? ev.button : 0,
    metaKey: !!ev.metaKey,
    altKey: !!ev.altKey,
    ctrlKey: !!ev.ctrlKey,
    shiftKey: !!ev.shiftKey,
    defaultPrevented: false,
    isDefaultPrevented: () => false,
    isPropagationStopped: () => false,
    preventDefault: () => {},
    stopPropagation: () => {},
    persist: () => {},
  };
  // Modified clicks (open in a new tab) keep their normal behaviour.
  if (copy.metaKey || copy.ctrlKey || copy.shiftKey || copy.altKey || copy.button !== 0) return handler(e as never);
  ev.preventDefault?.();
  transition(() => handler(copy as never), kind);
}
