// Should the page keep its moving 3D effects still? True on budget phones, data saver, slow networks,
// and browsers drawing WebGL without a graphics chip. Then the globe and colour field draw once and stay put.
let cached: boolean | null = null;

export function lowPower(): boolean {
  if (cached !== null) return cached;
  cached = false;
  if (typeof navigator === 'undefined' || typeof document === 'undefined') return cached;
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean; effectiveType?: string } };
  if (nav.connection?.saveData) return (cached = true);
  if (nav.connection?.effectiveType && /(^|-)2g|3g/.test(nav.connection.effectiveType)) return (cached = true);
  if (nav.deviceMemory !== undefined && nav.deviceMemory <= 3) return (cached = true);
  if (nav.hardwareConcurrency !== undefined && nav.hardwareConcurrency <= 4) return (cached = true);
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    if (!gl) return (cached = true);
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const who = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/swiftshader|llvmpipe|software|basic render/i.test(who)) return (cached = true);
  } catch {
    return (cached = true);
  }
  return cached;
}

/** Runs `fn` once the page has finished its first work, so effects never slow the first view. */
export function whenIdle(fn: () => void, wait = 900): () => void {
  if (typeof window === 'undefined') return () => {};
  let idle = 0;
  const t = setTimeout(() => {
    const w = window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (n: number) => void };
    if (w.requestIdleCallback) idle = w.requestIdleCallback(fn, { timeout: 2000 });
    else fn();
  }, wait);
  return () => {
    clearTimeout(t);
    const w = window as Window & { cancelIdleCallback?: (n: number) => void };
    if (idle && w.cancelIdleCallback) w.cancelIdleCallback(idle);
  };
}

/**
 * How much 3D this browser should draw: 'high' (full detail, shadows, sharp), 'low' (budget phones: no shadows,
 * fewer pixels, still moving), 'still' (software-drawn WebGL, e.g. test machines: one frame, moves only when touched),
 * or 'none' (no WebGL at all). Add ?fx=full to the address to force full detail.
 */
export type Tier = 'high' | 'low' | 'still' | 'none';
let tier: Tier | null = null;
export const gpuTier = (): Tier => (tier ??= readTier());

function readTier(): Tier {
  if (typeof document === 'undefined') return 'none';
  try {
    if (typeof location !== 'undefined' && /[?&]fx=full\b/.test(location.search)) return 'high';
  } catch {}
  let who = '';
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    if (!gl) return 'none';
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    who = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    return 'none';
  }
  if (/swiftshader|llvmpipe|software|basic render/i.test(who)) return 'still';
  return lowPower() ? 'low' : 'high';
}
