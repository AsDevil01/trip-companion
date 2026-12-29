// A small driver for Chrome on an Android phone: real swipes and screenshots through adb, questions to the page
// through the browser's own debugging port.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import WebSocket from 'ws';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', timeout: 90000, maxBuffer: 1 << 28 });
export const sh = (c) => adb('shell', c);
const CHROME = 'com.android.chrome';

export class Phone {
  constructor(out) {
    this.out = out;
    this.seq = 0;
    this.id = 0;
    this.waiting = new Map();
    this.contexts = new Set();
    this.frames = new Map();
    const [w, h] = sh('wm size').match(/(\d+)x(\d+)/g).pop().split('x').map(Number);
    this.w = w;
    this.h = h;
    this.dpi = Number(sh('wm density').match(/\d+/g).pop());
  }

  async open(url) {
    sh(`am force-stop ${CHROME}`);
    // Chrome asks about its own notifications over the first page otherwise.
    sh(`pm grant ${CHROME} android.permission.POST_NOTIFICATIONS || true`);
    sh(`echo "chrome --disable-fre --no-first-run --no-default-browser-check --disable-features=Translate" > /data/local/tmp/chrome-command-line`);
    sh(`am set-debug-app --persistent ${CHROME}`);
    sh(`am start -W -a android.intent.action.VIEW -d '${url}' ${CHROME}`);
    adb('forward', 'tcp:9222', 'localabstract:chrome_devtools_remote');
    const want = new URL(url).host;
    for (let i = 0; i < 90; i++) {
      const list = await fetch('http://127.0.0.1:9222/json').then((r) => r.json()).catch(() => []);
      const page = list.find((t) => t.type === 'page' && t.url.includes(want));
      if (page) {
        await this.attach(page.webSocketDebuggerUrl);
        return;
      }
      await sleep(1000);
    }
    throw new Error('Chrome never opened the page');
  }

  attach(address) {
    return new Promise((done, fail) => {
      this.ws = new WebSocket(address, { perMessageDeflate: false });
      this.ws.on('open', async () => {
        await this.send('Runtime.enable');
        await this.send('Page.enable');
        // Frames from other sites (the card form) run on their own: connect to those too.
        await this.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }).catch(() => {});
        done();
      });
      this.ws.on('error', fail);
      this.ws.on('message', (m) => {
        const d = JSON.parse(m);
        if (d.method === 'Target.attachedToTarget') {
          this.frames.set(d.params.sessionId, d.params.targetInfo.url);
          this.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }, d.params.sessionId).catch(() => {});
        }
        if (d.method === 'Target.detachedFromTarget') this.frames.delete(d.params.sessionId);
        if (!d.sessionId && d.method === 'Runtime.executionContextCreated') this.contexts.add(d.params.context.id);
        if (!d.sessionId && d.method === 'Runtime.executionContextDestroyed') this.contexts.delete(d.params.executionContextId);
        if (!d.sessionId && d.method === 'Runtime.executionContextsCleared') this.contexts.clear();
        if (d.id && this.waiting.has(d.id)) {
          const w = this.waiting.get(d.id);
          this.waiting.delete(d.id);
          if (d.error) w.fail(new Error(d.error.message));
          else w.done(d.result);
        }
      });
    });
  }

  send(method, params = {}, sessionId) {
    const id = ++this.id;
    return new Promise((done, fail) => {
      this.waiting.set(id, { done, fail });
      this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
      setTimeout(() => {
        if (this.waiting.delete(id)) fail(new Error(`${method} took too long`));
      }, 60000);
    });
  }

  async eval(fn, ...args) {
    const expression = typeof fn === 'string' ? fn : `(${fn})(...${JSON.stringify(args)})`;
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  }

  async until(fn, args = [], ms = 60000) {
    const end = Date.now() + ms;
    for (;;) {
      const v = await this.eval(fn, ...args).catch(() => null);
      if (v) return v;
      if (Date.now() > end) throw new Error(`Never happened: ${String(fn).slice(0, 120)}`);
      await sleep(500);
    }
  }

  /** A finger moving from one height on the screen to another (parts of the screen's height). */
  swipe(from, to, ms = 500, x = 0.7) {
    sh(`input swipe ${Math.round(this.w * x)} ${Math.round(this.h * from)} ${Math.round(this.w * x)} ${Math.round(this.h * to)} ${ms}`);
  }

  /** A finger moving sideways across the screen (parts of its width), clear of the edges, where Android would take it for Back. */
  sideways(from, to, ms = 300, y = 0.36) {
    sh(`input swipe ${Math.round(this.w * from)} ${Math.round(this.h * y)} ${Math.round(this.w * to)} ${Math.round(this.h * y)} ${ms}`);
  }

  /** The same, but comes back at once, so the screen can be photographed with the finger still on it. */
  swiping(from, to, ms, x = 0.7) {
    const p = spawn('adb', ['shell', `input swipe ${Math.round(this.w * x)} ${Math.round(this.h * from)} ${Math.round(this.w * x)} ${Math.round(this.h * to)} ${ms}`]);
    return new Promise((r) => p.on('exit', r));
  }

  shot(name) {
    const file = `${String(++this.seq).padStart(2, '0')}-${name}.png`;
    const png = execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 28, timeout: 60000 });
    fs.writeFileSync(path.join(this.out, file), png);
    return file;
  }

  /** A real touch on the glass, at a spot given in the page's own measure. */
  async finger(x, y) {
    const [up, left, dpr, now, tall] = await this.eval(() => {
      const size = (v) => {
        const d = document.createElement('div');
        d.style.cssText = `position:fixed;visibility:hidden;left:0;top:0;width:0;height:${v}`;
        document.body.append(d);
        const h = d.getBoundingClientRect().height;
        d.remove();
        return h;
      };
      return [visualViewport.offsetTop, visualViewport.offsetLeft, devicePixelRatio, size('100dvh'), size('100lvh')];
    });
    // Above the page is the phone's status bar, and the address bar when it's showing. The page reaches down to the
    // glass's edge, which gives the first; how much shorter it is now than at its tallest gives the second.
    if (this.status === undefined || !this.keyboardUp()) this.status = this.h - tall * dpr;
    sh(`input tap ${Math.round((x - left) * dpr)} ${Math.round(this.status + (tall - now) * dpr + (y - up) * dpr)}`);
  }

  /** Asks every frame on the page, also those from other sites (the card form), and gives the first answer. */
  async inFrames(fn, ...args) {
    const expression = `(${fn})(...${JSON.stringify(args)})`;
    for (const contextId of [...this.contexts]) {
      const v = await this.send('Runtime.evaluate', { expression, contextId, returnByValue: true }).then((x) => x.result?.value).catch(() => null);
      if (v) return v;
    }
    for (const session of [...this.frames.keys()]) {
      const v = await this.send('Runtime.evaluate', { expression, returnByValue: true }, session).then((x) => x.result?.value).catch(() => null);
      if (v) return v;
    }
    return null;
  }

  /** Taps something on the page the way a finger does (so the keyboard comes up for a text box). */
  async tap(selector) {
    const at = await this.eval((s) => {
      const e = document.querySelector(s);
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    }, selector);
    if (!at) throw new Error(`Nothing at ${selector}`);
    await this.finger(at[0], at[1]);
  }

  /** Finds something to tap by its role and name, brings it on screen, and taps it with a finger. */
  async press(name, role = 'button', which = 'first') {
    const find = (want, role, which) => {
      const re = want.startsWith('/') ? new RegExp(want.slice(1, -1)) : null;
      const all = [...document.querySelectorAll(role === 'link' ? 'a,[role="link"]' : `[role="${role}"]${role === 'button' ? ',button' : ''}`)].filter((e) => {
        const n = (e.getAttribute('aria-label') || e.innerText || '').trim();
        const r = e.getBoundingClientRect();
        return r.width && r.height && (re ? re.test(n) : n === want);
      });
      const e = which === 'last' ? all.at(-1) : all[0];
      if (!e) return null;
      const seen = () => {
        const r = e.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        const top = document.elementFromPoint(x, y);
        return y > visualViewport.offsetTop && y < visualViewport.offsetTop + visualViewport.height && !!top && (e.contains(top) || top.contains(e)) ? [x, y, 1] : null;
      };
      const at = seen();
      if (at) return at;
      e.scrollIntoView({ block: 'center' });
      const r = e.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2, 0];
    };
    const arg = [name instanceof RegExp ? `/${name.source}/` : name, role, which];
    let at = await this.until(find, arg, 20000);
    if (!at[2]) {
      // It had to be scrolled to: let the page come to rest first, or the touch only stops the scroll.
      await sleep(900);
      at = await this.until(find, arg, 5000);
    }
    await this.finger(at[0], at[1]);
  }

  async type(text) {
    await this.send('Input.insertText', { text });
  }

  /** Taps keys on the phone's own keyboard (Gboard on a 1080 x 2400 screen), so words are put together the way they are for a person. */
  async keys(...names) {
    const at = { h: [0.605, 0.778], i: [0.745, 0.715], o: [0.848, 0.715], k: [0.795, 0.778], space: [0.548, 0.908], send: [0.919, 0.908] };
    for (const n of names) {
      sh(`input tap ${Math.round(this.w * at[n][0])} ${Math.round(this.h * at[n][1])}`);
      await sleep(250);
    }
  }

  /** With the keyboard up: is the box you're typing in on the part of the page you can still see? */
  typing() {
    return this.eval(() => {
      const e = document.activeElement;
      const r = e?.getBoundingClientRect();
      const v = visualViewport;
      const n = (x) => Math.round(x * 10) / 10;
      return { box: e?.getAttribute('aria-label') || e?.getAttribute('placeholder') || e?.tagName, top: n(r.top - v.offsetTop), bottom: n(r.bottom - v.offsetTop), see: n(v.height), window: innerHeight, offset: n(v.offsetTop) };
    });
  }

  keyboardUp() {
    return /mInputShown=true/.test(sh('dumpsys input_method | grep mInputShown || true'));
  }

  /** What the page believes about its own size, and where the menu really is. */
  state() {
    return this.eval(() => {
      const size = (v) => {
        const d = document.createElement('div');
        d.style.cssText = `position:fixed;visibility:hidden;left:0;top:0;width:0;height:${v}`;
        document.body.append(d);
        const h = d.getBoundingClientRect().height;
        d.remove();
        return Math.round(h * 10) / 10;
      };
      const bar = document.querySelector('[role="navigation"][aria-label="Main"]');
      const r = bar?.getBoundingClientRect();
      const s = [...document.querySelectorAll('*')].filter((e) => /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 4 && e.clientHeight > 200 && e.clientWidth)[0];
      const n = (x) => (x === undefined ? x : Math.round(x * 10) / 10);
      return {
        path: location.pathname,
        window: innerHeight,
        visual: n(visualViewport.height),
        app: n(document.getElementById('root').getBoundingClientRect().height),
        menuTop: n(r?.top),
        menuBottom: n(r?.bottom),
        small: size('100svh'),
        dynamic: size('100dvh'),
        large: size('100lvh'),
        insetBottom: size('env(safe-area-inset-bottom, 0px)'),
        insetMax: size('env(safe-area-max-inset-bottom, 0px)'),
        insetTop: size('env(safe-area-inset-top, 0px)'),
        scrolled: n(s?.scrollTop),
        dpr: devicePixelRatio,
      };
    });
  }
}
