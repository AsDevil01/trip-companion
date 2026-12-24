// The stage: puts a scene's sheets one behind the other and lights them. WebGL2, no library.
import { css, type Light, lit, mixLight, type Ramp, type RGB } from './light';
import { clamp, ease, mix, Sheet } from './sheet';
import { FS_BLUR, FS_FLAT, FS_PAPER, FS_SEA, FS_SKY, VS, VS_BLUR, VS_FLAT } from './shaders';

export type SheetLayer = {
  kind: 'sheet';
  /** 0 is the sky, 1 is right in front of you. */
  z: number;
  y0?: number;
  /** Top of its art, with a little room to spare. */
  y1: number;
  x0?: number;
  x1?: number;
  /** Its paper: dark, own and light shade. 'text' takes the light's colour for words. */
  ramp: Ramp | 'text';
  draw: (s: Sheet) => void;
  /** Mist pooling at its foot: amount, where it starts, where it is full. */
  mist?: [number, number, number];
  sway?: number;
  /** Out of focus, for things right in front of the lens. */
  soft?: number;
  /** Moves by itself. Returns an offset in units, and a turn in radians. */
  move?: (t: number, half: number) => { x: number; y: number; turn?: number };
  /** Small moving things cast a simple shadow instead of the full one. */
  prop?: boolean;
  air?: number;
  deep?: number;
  /** Which people-or-words layer this is, so it can be redrawn on its own. */
  tag?: 'words' | 'people';
  seed?: number;
};
export type SeaLayer = {
  kind: 'sea';
  z: [number, number];
  /** Bottom and horizon. */
  y: [number, number];
  strips: number;
  /** Draw strips from..to, so boats can sit between two sea layers. */
  part: [number, number];
  ramp: Ramp;
  wave?: number;
  glint?: number;
};
export type Layer = SheetLayer | SeaLayer;
export type Flock = { n: number; y: number; z: number; size: number; speed: number };
export type Scene = {
  id: string;
  seed: number;
  /** Where sky meets land or sea. */
  horizon: number;
  /** The direction it looks, degrees from north, so the sun sets in the right place. */
  faces?: number;
  /** Where the moon hangs: across (-1..1) and up. */
  moon?: [number, number];
  layers: (W: number) => Layer[];
  birds?: Flock;
  snow?: boolean;
};

type Tex = { mask: WebGLTexture; blur: WebGLTexture; w: number; h: number };
type Item = { l: Layer; box: [number, number, number, number]; tex?: Tex; delay: number };
type Prog = { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };
type Set = { scene: Scene; items: Item[]; W: number; born: number; dying: number | null; ready: number };

const FOCUS = 0.45;
const MARGIN = 0.2;

export type StageOptions = {
  canvas: HTMLCanvasElement;
  quality: 'high' | 'low';
  /** Draw one picture and stop, for test machines and for people who ask for less motion. */
  still?: boolean;
  /** Never draw by itself: whoever holds the stage calls draw(). */
  manual?: boolean;
  onReady?: () => void;
  /** The browser took the graphics away (it does this to save memory). */
  onLost?: () => void;
};

export class Stage {
  private gl: WebGL2RenderingContext;
  private progs: Record<'paper' | 'sky' | 'sea' | 'blur' | 'flat', Prog>;
  private quad: WebGLVertexArrayObject;
  private flatVao: WebGLVertexArrayObject;
  private flatBuf: WebGLBuffer;
  private grain: WebGLTexture;
  private fbo: WebGLFramebuffer;
  private scratch: HTMLCanvasElement;
  private sets: Set[] = [];
  private light!: Light;
  private lightFrom: Light | null = null;
  private lightTo: Light | null = null;
  private lightAt0 = 0;
  /** How much of the picture has been put up, 0..1, while a trip is being planned; null when it's all there. */
  private build_: number | null = null;
  private put = new Map<Item, number>();
  /** Frame timing, to ease off on phones that can't keep up. */
  private slow = 0;
  private counted = 0;
  private rafAt = 0;
  /** Until when to draw every frame; after that, every other one is plenty. */
  private hotTill = 0;
  private asleep: Scene | null = null;
  private w = 1;
  private h = 1;
  private dpr = 1;
  private cam = { x: 0, y: 0 };
  private aim = { x: 0, y: 0 };
  private walk = 0;
  private litNow = 1;
  private litAim = 1;
  private t0 = performance.now();
  private last = 0;
  private raf = 0;
  private alive = true;
  private visible = true;
  private frames: ((t: number) => void)[] = [];
  private queue: (() => void)[] = [];
  private readySaid = false;
  /** How long one page turn takes, seconds. */
  private turn = 0.95;
  private rain = 0;
  private snow = false;

  constructor(private o: StageOptions) {
    // A picture that is drawn once has to stay on the canvas; Safari also shows an emptied canvas as black whenever it
    // photographs the page (switching apps, sliding between screens).
    const ua = navigator.userAgent;
    const keep = !!o.still || (/AppleWebKit\//.test(ua) && !/Chrome\/|Chromium\//.test(ua));
    // A moving picture is see-through until it is drawn, so an empty moment shows the page's plain sky and never black.
    const gl = o.canvas.getContext('webgl2', { alpha: !o.still, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: keep });
    if (!gl) throw new Error('no webgl2');
    this.gl = gl;
    this.dpr = o.quality === 'high' ? Math.min(2, window.devicePixelRatio || 1) : Math.min(1.25, window.devicePixelRatio || 1);
    this.progs = {
      paper: this.program(VS, FS_PAPER),
      sky: this.program(VS, FS_SKY),
      sea: this.program(VS, FS_SEA),
      blur: this.program(VS_BLUR, FS_BLUR),
      flat: this.program(VS_FLAT, FS_FLAT),
    };
    const q = gl.createBuffer()!;
    this.quad = gl.createVertexArray()!;
    gl.bindVertexArray(this.quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, q);
    // A strip of quads, so folding sheets keep their perspective.
    const strip: number[] = [];
    for (let i = 0; i <= 12; i++) strip.push(0, i / 12, 1, i / 12);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(strip), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.flatVao = gl.createVertexArray()!;
    this.flatBuf = gl.createBuffer()!;
    gl.bindVertexArray(this.flatVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.flatBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 8);
    gl.bindVertexArray(null);
    this.fbo = gl.createFramebuffer()!;
    this.scratch = document.createElement('canvas');
    this.grain = this.makeGrain();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    o.canvas.addEventListener('webglcontextlost', this.lost);
  }
  private lost = (e: Event) => {
    e.preventDefault();
    if (!this.alive) return;
    this.alive = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.o.onLost?.();
  };

  // ---------- set-up ----------
  private program(vs: string, fs: string): Prog {
    const gl = this.gl;
    const mk = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, mk(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, vs === VS_FLAT ? 'aP' : 'aQ');
    if (vs === VS_FLAT) gl.bindAttribLocation(p, 1, 'aC');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
    const u: Prog['u'] = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < n; i++) {
      const a = gl.getActiveUniform(p, i)!;
      u[a.name] = gl.getUniformLocation(p, a.name);
    }
    return { p, u };
  }

  /** Paper fibres: fine speckle in red, soft blotches in green. */
  private makeGrain() {
    const gl = this.gl;
    const N = 256;
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const g = c.getContext('2d')!;
    const im = g.createImageData(N, N);
    let seed = 9;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const field = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) field[i] = r();
    const at = (x: number, y: number) => field[((y + N) % N) * N + ((x + N) % N)];
    // Short fibres in every direction, wrapped at the edges.
    const fib = new Float32Array(N * N);
    for (let k = 0; k < 2600; k++) {
      let x = r() * N;
      let y = r() * N;
      let a = r() * 6.28;
      const v = r() - 0.5;
      const len = 6 + r() * 20;
      for (let i = 0; i < len; i++) {
        fib[(((y | 0) + N) % N) * N + (((x | 0) + N) % N)] += v;
        a += (r() - 0.5) * 0.35;
        x += Math.cos(a);
        y += Math.sin(a);
      }
    }
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const i = y * N + x;
        const fine = (at(x, y) + at(x + 1, y) + at(x, y + 1) + at(x - 1, y)) / 4;
        let soft = 0;
        for (let k = 0; k < 4; k++) {
          const s = 64 >> k;
          const fx = x / s;
          const fy = y / s;
          const ix = Math.floor(fx);
          const iy = Math.floor(fy);
          const u = ease(fx - ix);
          const v = ease(fy - iy);
          const m = N / s;
          const p = (a: number, b: number) => field[(((b % m) * 37 + 11 * k) % N) * N + (((a % m) * 53 + 7 * k) % N)];
          soft += (mix(mix(p(ix, iy), p(ix + 1, iy), u), mix(p(ix, iy + 1), p(ix + 1, iy + 1), u), v) * 0.5) / (1 << k);
        }
        im.data[i * 4] = clamp(0.5 + (fine - 0.5) * 0.7 + fib[i] * 0.5) * 255;
        im.data[i * 4 + 1] = clamp(soft * 1.06) * 255;
        im.data[i * 4 + 2] = 0;
        im.data[i * 4 + 3] = 255;
      }
    g.putImageData(im, 0, 0);
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    return t;
  }

  private half() {
    return this.w / this.h / 2;
  }

  /** Draw one sheet's shapes and keep them on the graphics chip, with its soft shadow copy. */
  private cutSheet(l: SheetLayer, box: Item['box'], W: number, seed: number, old?: Tex): Tex {
    const gl = this.gl;
    const need = this.h * this.dpr * (this.o.quality === 'high' ? 1.06 : 0.95);
    const cap = this.o.quality === 'high' ? 2048 : 1024;
    const bw = box[2] - box[0];
    const bh = box[3] - box[1];
    const ppu = Math.min(need, cap / bw, cap / bh);
    const w = Math.max(8, Math.round(bw * ppu));
    const h = Math.max(8, Math.round(bh * ppu));
    const c = this.scratch;
    c.width = w;
    c.height = h;
    const g = c.getContext('2d', { willReadFrequently: false })!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    g.setTransform(w / bw, 0, 0, -h / bh, (-box[0] * w) / bw, h + (box[1] * h) / bh);
    l.draw(new Sheet(g, l.prop ? bw : W, seed));
    const mask = old?.mask ?? gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, mask);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    // 16 bits a pixel is plenty for three flat facts, and halves the memory.
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB565, gl.RGB, gl.UNSIGNED_SHORT_5_6_5, c);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    // Soft copies, a fifth of the size.
    const k = 5;
    const sw = Math.max(4, Math.round(w / k));
    const sh = Math.max(4, Math.round(h / k));
    const mk = (t?: WebGLTexture) => {
      const x = t ?? gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, x);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, sw, sh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return x;
    };
    const tmp = mk();
    const blur = mk(old?.blur);
    const { p, u } = this.progs.blur;
    gl.useProgram(p);
    gl.bindVertexArray(this.quad);
    gl.disable(gl.BLEND);
    gl.viewport(0, 0, sw, sh);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(u.uSrc, 0);
    // Shadow sizes in units of the scene, so they look the same on every screen.
    const unit = ppu / k;
    gl.uniform2f(u.uSig, Math.max(0.6, unit * 0.0062), Math.max(1.2, unit * 0.021));
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tmp, 0);
    gl.bindTexture(gl.TEXTURE_2D, mask);
    gl.uniform1f(u.uFirst, 1);
    gl.uniform2f(u.uDir, 1 / sw, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 26);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, blur, 0);
    gl.bindTexture(gl.TEXTURE_2D, tmp);
    gl.uniform1f(u.uFirst, 0);
    gl.uniform2f(u.uDir, 0, 1 / sh);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 26);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.enable(gl.BLEND);
    gl.deleteTexture(tmp);
    return { mask, blur, w, h };
  }

  private build(scene: Scene): Set {
    const W = this.half() * 2 + MARGIN * 2;
    const layers = scene.layers(W);
    const sheets = layers.length;
    const items: Item[] = layers.map((l, i) => ({
      l,
      box: l.kind === 'sea' ? [-W / 2, -0.15, W / 2, l.y[1] + 0.03] : [l.x0 ?? -W / 2, l.y0 ?? -0.12, l.x1 ?? W / 2, l.y1],
      delay: i / Math.max(1, sheets - 1),
    }));
    return { scene, items, W, born: 0, dying: null, ready: 0 };
  }

  private free(set: Set) {
    for (const it of set.items) {
      if (!it.tex) continue;
      this.gl.deleteTexture(it.tex.mask);
      this.gl.deleteTexture(it.tex.blur);
      it.tex = undefined;
    }
  }

  // ---------- what you can do with it ----------
  /** A new size. `again` makes the scene for it, where something in it (the lettering) depends on the height. */
  resize(w: number, h: number, again?: () => Scene) {
    if (w < 2 || h < 2) return;
    const was = this.half();
    const same = this.w === w && this.h === h;
    // Setting a canvas's size wipes it, so leave it alone unless something changed.
    if (same && this.o.canvas.width === Math.round(w * this.dpr)) return;
    this.w = w;
    this.h = h;
    this.sizeCanvas();
    if (!same && this.sets.length && Math.abs(this.half() - was) > 0.004) {
      // A new shape of window: cut the sheets again to fit.
      const cur = this.sets[this.sets.length - 1];
      this.sets.forEach((s) => this.free(s));
      this.queue = [];
      this.sets = [];
      this.show(again?.() ?? cur.scene, 'cut');
    } else {
      this.draw();
      this.kick();
    }
  }
  /** Draw at a set sharpness whatever the screen, for pictures that will be saved. */
  setSharp(dpr: number) {
    this.dpr = dpr;
  }
  /** Change the light, over a moment if asked. */
  setLight(l: Light, smooth = false) {
    if (smooth && this.light && !this.o.still) {
      this.lightFrom = this.light;
      this.lightTo = l;
      this.lightAt0 = this.time();
      this.hot(1200);
    } else {
      this.light = l;
      this.lightTo = null;
    }
    this.kick();
  }
  /** Draw every frame for the next while. */
  private hot(ms: number) {
    this.hotTill = Math.max(this.hotTill, performance.now() + ms);
  }
  /** Put the picture up piece by piece: 0 is bare sky, 1 is everything. null shows it all at once. */
  setBuild(v: number | null) {
    this.build_ = v === null ? null : clamp(v);
    this.hot(1600);
    this.kick();
  }
  /** Turn to a scene. 'turn' folds the old one down as the new one stands up. */
  show(scene: Scene, how: 'turn' | 'cut' | 'swap' = 'turn') {
    this.asleep = null;
    const cur = this.sets[this.sets.length - 1];
    if (cur && cur.scene === scene && cur.dying === null) return;
    const set = this.build(scene);
    this.queue = [];
    // Drop anything that never got to stand up.
    this.sets = this.sets.filter((s) => {
      if (s.born) return true;
      this.free(s);
      return false;
    });
    this.sets.push(set);
    // Cut one sheet per frame so the page never stutters.
    for (const it of set.items) {
      if (it.l.kind !== 'sheet') continue;
      const l = it.l;
      this.queue.push(() => {
        it.tex = this.cutSheet(l, it.box, set.W, l.seed ?? scene.seed + Math.round(l.z * 100));
      });
    }
    this.queue.push(() => {
      const now = this.time();
      const calm = how !== 'turn' || this.o.still;
      this.hot(2400);
      this.put.clear();
      for (const s of this.sets) if (s !== set && s.dying === null) s.dying = calm ? now - 9 : now;
      set.born = calm ? now - 9 : now + (this.sets.length > 1 ? this.turn * 0.34 : 0);
      if (!this.readySaid) {
        this.readySaid = true;
        this.o.onReady?.();
      }
    });
    if (this.o.still || how === 'cut') {
      while (this.queue.length) this.queue.shift()!();
      this.draw();
    }
    this.kick();
  }
  /** Redraw one tagged layer, for example when the number of people changes. */
  redraw(tag: SheetLayer['tag'], scene: Scene) {
    const set = this.sets[this.sets.length - 1];
    if (!set) return;
    const fresh = scene.layers(set.W);
    set.items.forEach((it, i) => {
      const l = fresh[i];
      if (it.l.kind === 'sheet' && l?.kind === 'sheet' && l.tag === tag) {
        it.l = l;
        it.tex = this.cutSheet(l, it.box, set.W, l.seed ?? scene.seed + Math.round(l.z * 100), it.tex);
      }
    });
    set.scene = scene;
    this.kick();
  }
  /** Where you're looking from, -1..1 each way. */
  look(x: number, y: number) {
    this.aim = { x: clamp(x, -1.2, 1.2), y: clamp(y, -1.2, 1.2) };
    if (Math.abs(this.aim.x - this.cam.x) + Math.abs(this.aim.y - this.cam.y) > 0.05) this.hot(500);
    this.kick();
  }
  /** 0 is outside the picture; 1 has walked in past the front sheets. */
  setWalk(v: number) {
    this.walk = clamp(v, 0, 1.4);
    this.hot(300);
    this.kick();
  }
  /** Share of lamps that are on, 0..1. */
  setLit(v: number, now = false) {
    this.litAim = clamp(v);
    if (now || this.o.still) this.litNow = this.litAim;
    else this.hot(1500);
    this.kick();
  }
  /** What's falling, over whatever the scene has of its own. */
  setRain(v: number, snow = false) {
    if (this.rain === v && this.snow === snow) return;
    this.rain = v;
    this.snow = snow;
    this.kick();
  }
  setVisible(v: boolean) {
    this.visible = v;
    if (v) this.kick();
  }
  onFrame(fn: (t: number) => void) {
    this.frames.push(fn);
  }
  get busy() {
    return this.queue.length > 0;
  }
  get lightNow() {
    return this.light;
  }

  // ---------- drawing ----------
  private time() {
    return (performance.now() - this.t0) / 1000;
  }
  private kick() {
    if (!this.raf && this.alive && !this.o.manual) this.raf = requestAnimationFrame(this.loop);
  }
  private loop = () => {
    this.raf = 0;
    if (!this.alive) return;
    const now = performance.now();
    if (this.queue.length) {
      const until = now + 7;
      do this.queue.shift()!();
      while (this.queue.length && performance.now() < until);
      this.counted = 0;
    }
    const hot = now < this.hotTill;
    // Left alone for a while it moves at half speed of drawing, to spare the battery.
    const gap = !hot && now - this.hotTill > 40_000 ? 62 : this.o.quality === 'low' ? 30 : hot ? 0 : 30;
    if (this.o.still || now - this.last >= gap) {
      this.draw();
      this.last = now;
    }
    // Frames arriving late, over and over, mean this phone is struggling: draw fewer pixels.
    const wait = now - this.rafAt;
    this.rafAt = now;
    if (!this.queue.length && wait < 200) {
      this.slow = this.slow * 0.93 + wait * 0.07;
      if (++this.counted > 50 && this.slow > 27 && this.dpr > 0.9) {
        this.dpr = Math.max(0.9, this.dpr * 0.76);
        this.sizeCanvas();
        // A new size wipes the canvas: draw again before anyone can see it empty.
        this.draw();
        this.counted = 0;
        this.slow = 16;
      }
    }
    if (this.queue.length || (this.visible && !this.o.still)) this.kick();
  };
  private sizeCanvas() {
    this.o.canvas.width = Math.round(this.w * this.dpr);
    this.o.canvas.height = Math.round(this.h * this.dpr);
  }

  private set3(u: WebGLUniformLocation | null, c: RGB | number[]) {
    this.gl.uniform3f(u, c[0], c[1], c[2]);
  }
  private tex(unit: number, t: WebGLTexture | null, u: WebGLUniformLocation | null) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.uniform1i(u, unit);
  }

  /** Let go of the pictures' memory while nobody can see them, and draw them again when they can. */
  sleep() {
    const cur = this.sets[this.sets.length - 1];
    if (!cur || this.asleep) return;
    this.asleep = cur.scene;
    this.queue = [];
    this.sets.forEach((x) => this.free(x));
    this.sets = [];
  }
  wake() {
    const s = this.asleep;
    if (s) this.show(s, 'cut');
  }

  /** Where a sheet sits this frame. */
  private place(it: Item, t: number) {
    const l = it.l;
    const z = l.kind === 'sea' ? (l.z[0] + l.z[1]) / 2 : l.z;
    const m = l.kind === 'sheet' && l.move && !this.o.still ? l.move(t, this.half()) : l.kind === 'sheet' && l.move ? l.move(3.2, this.half()) : { x: 0, y: 0, turn: 0 };
    const near = z * z;
    return {
      z,
      scale: 1 + this.walk * near * 1.15,
      x: -this.cam.x * (z - FOCUS) * 0.1 + m.x,
      y: this.cam.y * (z - FOCUS) * 0.045 + m.y - this.walk * z * 0.14,
      turn: m.turn ?? 0,
    };
  }

  /** One still picture, whatever the time. */
  draw(at?: number) {
    const gl = this.gl;
    if (!this.light || !this.sets.length) return;
    const t = at ?? (this.o.still ? 3.2 : this.time());
    // The camera eases after your hand, and never sits quite still.
    const idle = this.o.still ? 0 : 1;
    const k = 0.09;
    this.cam.x += (this.aim.x + idle * Math.sin(t * 0.32) * 0.26 - this.cam.x) * k;
    this.cam.y += (this.aim.y + idle * Math.sin(t * 0.23 + 1) * 0.2 - this.cam.y) * k;
    this.litNow += (this.litAim - this.litNow) * 0.05;
    if (this.lightTo && this.lightFrom) {
      const v = clamp((this.time() - this.lightAt0) / 0.9);
      this.light = v >= 1 ? this.lightTo : mixLight(this.lightFrom, this.lightTo, ease(v));
      if (v >= 1) this.lightTo = null;
    }

    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    const L = this.light;
    gl.clearColor(L.hor[0], L.hor[1], L.hor[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindVertexArray(this.quad);

    const cur = this.sets[this.sets.length - 1];
    const live = this.sets.filter((s) => s.born);
    const top = live[live.length - 1] ?? cur;
    this.drawSky(top, t);
    for (const s of live) this.drawSet(s, t);
    if (top.scene.birds && top.born) this.drawBirds(top.scene.birds, t);
    if (this.rain) this.drawWeather(t, false);
    else if (top.scene.snow || this.snow) this.drawWeather(t, true);
    // Clear away sets that have finished folding down.
    const now = this.time();
    this.sets = this.sets.filter((s) => {
      if (s.dying === null || now - s.dying < this.turn * 1.5 || s === cur) return true;
      this.free(s);
      return false;
    });
    this.frames.forEach((f) => f(t));
  }

  private common(pr: Prog, t: number) {
    const gl = this.gl;
    const L = this.light;
    const u = pr.u;
    gl.uniform2f(u.uView, this.half(), 1);
    gl.uniform1f(u.uT, t);
    gl.uniform1f(u.uNight, L.night);
    this.set3(u.uLamp, L.lamp);
    this.set3(u.uTint, L.shade);
    // Shadows fall away from the light, and a little upwards so they show above each edge.
    gl.uniform2f(u.uSh, clamp(-L.sun.x * 0.05, -0.014, 0.014), 0.0085);
    this.tex(1, this.grain, u.uGrain);
  }

  /** Hand a sheet the soft copies of the sheets right in front of it. */
  private fronts(pr: Prog, set: Set, from: number, t: number, strength: number) {
    const gl = this.gl;
    const u = pr.u;
    const has = [0, 0, 0];
    let n = 0;
    for (let j = from + 1; j < set.items.length && n < 3; j++) {
      const it = set.items[j];
      if (it.l.kind !== 'sheet' || it.l.prop || !it.tex) continue;
      const p = this.place(it, t);
      const b = it.box;
      const sx = 1 / (p.scale * (b[2] - b[0]));
      const sy = 1 / (p.scale * (b[3] - b[1]));
      const ox = (0 - p.x) / p.scale - b[0];
      const oy = 0.42 - (0.42 + p.y) / p.scale - b[1];
      gl.uniform4f(u[`uM${n + 1}`], sx, sy, ox / (b[2] - b[0]), oy / (b[3] - b[1]));
      this.tex(2 + n, it.tex.blur, u[`uF${n + 1}`]);
      has[n] = strength * this.stand(set, it).up;
      n++;
    }
    for (; n < 3; n++) this.tex(2 + n, this.grain, u[`uF${n + 1}`]);
    gl.uniform3f(u.uHas, has[0], has[1], has[2]);
  }

  /** How far a sheet has stood up: up 0..1, and the fold angle. */
  private stand(set: Set, it: Item) {
    const now = this.time();
    if (set.dying !== null) {
      const v = clamp((now - set.dying - (1 - it.delay) * this.turn * 0.3) / (this.turn * 0.5));
      const e = v * v;
      return { up: 1 - clamp(e * 1.4), fold: e * 1.5, a: v >= 1 ? 0 : 1 };
    }
    let v = (now - set.born - it.delay * this.turn * 0.55) / (this.turn * 0.95);
    if (this.build_ !== null) {
      // The ground people stand on is there from the start; the rest goes up from the back to the front.
      const turn = it.l.kind === 'sheet' && it.l.tag === 'people' ? 0 : it.delay;
      if (turn > this.build_ + 0.001) return { up: 0, fold: 1.55, a: 0 };
      let at = this.put.get(it);
      if (at === undefined) {
        at = this.o.still ? now - 9 : now;
        this.put.set(it, at);
      }
      v = (now - at) / (this.turn * 1.15);
    }
    if (v <= 0) return { up: 0, fold: 1.55, a: 0 };
    if (v >= 1) return { up: 1, fold: 0, a: 1 };
    // Springs past upright, then settles.
    const s = 1 - Math.exp(-5.2 * v) * Math.cos(v * 8.4);
    return { up: clamp(s), fold: (1 - s) * 1.5, a: 1 };
  }

  private drawSky(set: Set, t: number) {
    const gl = this.gl;
    const L = this.light;
    const pr = this.progs.sky;
    const u = pr.u;
    gl.useProgram(pr.p);
    this.common(pr, t);
    const H = this.half() + 0.05;
    gl.uniform4f(u.uBox, -H, 0, H, 1.02);
    gl.uniform2f(u.uOff, 0, 0);
    gl.uniform1f(u.uScale, 1);
    gl.uniform1f(u.uFold, 0);
    gl.uniform1f(u.uHinge, 0);
    gl.uniform3f(u.uTurn, 0, 0, 0);
    gl.uniform1f(u.uA, 1);
    this.set3(u.uTop, L.top);
    this.set3(u.uMidC, L.mid);
    this.set3(u.uHor, L.hor);
    this.set3(u.uNear, L.near);
    this.set3(u.uDisc, L.disc);
    gl.uniform4f(u.uSun, L.sun.x - this.cam.x * -0.012, L.sun.y, L.sun.r, L.moon ? 1 : 0);
    gl.uniform4f(u.uSky, L.glow, L.ring, L.stars, set.scene.horizon);
    gl.uniform1f(u.uPhase, L.phase);
    gl.uniform2f(u.uCam, this.cam.x, this.cam.y);
    this.fronts(pr, set, -1, t, 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 26);
  }

  private drawSet(set: Set, t: number) {
    const gl = this.gl;
    const L = this.light;
    set.items.forEach((it, i) => {
      const st = this.stand(set, it);
      if (!st.a) return;
      const p = this.place(it, t);
      const l = it.l;
      if (l.kind === 'sea') {
        const pr = this.progs.sea;
        const u = pr.u;
        gl.useProgram(pr.p);
        this.common(pr, t);
        gl.uniform4f(u.uBox, it.box[0], it.box[1], it.box[2], it.box[3]);
        gl.uniform2f(u.uOff, 0, 0);
        gl.uniform1f(u.uScale, 1);
        gl.uniform1f(u.uFold, 0);
        gl.uniform1f(u.uHinge, 0);
        gl.uniform3f(u.uTurn, 0, 0, 0);
        gl.uniform1f(u.uA, 1);
        const [a, b, c] = [lit(l.ramp, l.z[0], L)[2], lit(l.ramp, (l.z[0] + l.z[1]) / 2, L, { deep: 0.7 })[1], lit(l.ramp, l.z[1], L, { deep: 0.8 })[0]];
        this.set3(u.uFar, a);
        this.set3(u.uMidS, b);
        this.set3(u.uNearS, c);
        this.set3(u.uFoam, [mix(a[0], 1, 0.55) * (0.45 + 0.55 * L.tint[0]), mix(a[1], 1, 0.55) * (0.45 + 0.55 * L.tint[1]), mix(a[2], 1, 0.55) * (0.5 + 0.5 * L.tint[2])]);
        this.set3(u.uGl, L.disc);
        gl.uniform4f(u.uSea, l.y[0], l.y[1], l.strips, l.wave ?? 1);
        gl.uniform4f(u.uStrip, l.part[0], l.part[1], 0, 0);
        gl.uniform4f(u.uGlint, L.sun.x, 0, 1, (l.glint ?? 1) * (L.alt > 30 ? 0.55 : 1));
        gl.uniform2f(u.uCam, this.cam.x, this.cam.y);
        gl.uniform2f(u.uZ, l.z[0], l.z[1]);
        gl.uniform1f(u.uWalk, this.walk);
        gl.uniform1f(u.uDrop, (1 - st.up) * 0.5);
        this.fronts(pr, set, i, t, 1);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 26);
        return;
      }
      if (!it.tex) return;
      if (l.prop && p.x > this.half() + 0.4) return;
      const pr = this.progs.paper;
      const u = pr.u;
      gl.useProgram(pr.p);
      this.common(pr, t);
      gl.uniform4f(u.uBox, it.box[0], it.box[1], it.box[2], it.box[3]);
      gl.uniform2f(u.uOff, p.x, p.y);
      gl.uniform1f(u.uScale, p.scale);
      gl.uniform1f(u.uFold, st.fold);
      gl.uniform1f(u.uFoldN, clamp(Math.abs(st.fold)) * 0.8);
      gl.uniform1f(u.uHinge, l.prop ? it.box[1] + p.y : Math.max(-0.02, (l.y0 ?? 0) - 0.02));
      gl.uniform3f(u.uTurn, p.turn, (it.box[0] + it.box[2]) / 2, it.box[1] + (it.box[3] - it.box[1]) * 0.25);
      gl.uniform1f(u.uA, 1);
      const ramp: Ramp = l.ramp === 'text' ? [L.text, L.text, L.text] : lit(l.ramp, l.z, L, { air: l.air, deep: l.deep });
      this.set3(u.uLow, ramp[0]);
      this.set3(u.uMid, ramp[1]);
      this.set3(u.uHigh, ramp[2]);
      this.set3(u.uRim, [L.rim[0] * 0.7, L.rim[1] * 0.7, L.rim[2] * 0.7]);
      this.set3(u.uMistC, L.night > 0.8 ? [mix(L.air[0], L.hor[0], 0.4), mix(L.air[1], L.hor[1], 0.4), mix(L.air[2], L.hor[2], 0.4)] : [mix(L.air[0], L.hor[0], 0.6), mix(L.air[1], L.hor[1], 0.6), mix(L.air[2], L.hor[2], 0.6)]);
      const m = l.mist ?? [0, 0, -1];
      gl.uniform3f(u.uMist, m[0], m[1], m[2]);
      gl.uniform2f(u.uTx, clamp(L.sun.x * 2, -0.7, 0.7) * (1.5 / it.tex.w), 1.6 / it.tex.h);
      gl.uniform1f(u.uLit, this.litNow);
      gl.uniform1f(u.uSway, this.o.still ? 0 : (l.sway ?? 0));
      gl.uniform1f(u.uSeed, (l.z * 13.7) % 5);
      gl.uniform1f(u.uSoft, l.soft ?? 0);
      gl.uniform1f(u.uGlowUp, 1);
      this.tex(0, it.tex.mask, u.uMask);
      this.tex(5, it.tex.blur, u.uBlur);
      this.fronts(pr, set, i, t, 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 26);
    });
  }

  private flat(verts: number[]) {
    if (!verts.length) return;
    const gl = this.gl;
    const { p, u } = this.progs.flat;
    gl.useProgram(p);
    gl.uniform2f(u.uView, this.half(), 1);
    gl.bindVertexArray(this.flatVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.flatBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, verts.length / 6);
    gl.bindVertexArray(this.quad);
  }

  private drawBirds(b: Flock, t: number) {
    const L = this.light;
    const H = this.half();
    const v: number[] = [];
    const c: RGB = [mix(L.deep[0], L.air[0], 0.35), mix(L.deep[1], L.air[1], 0.35), mix(L.deep[2], L.air[2], 0.35)];
    const span = H * 2 + 0.7;
    const lead = ((t * b.speed) % span) - H - 0.35;
    for (let i = 0; i < b.n; i++) {
      const row = Math.ceil(i / 2) * (i % 2 ? 1 : -1);
      const x = lead - Math.abs(row) * b.size * 1.5 + Math.sin(i * 7.1) * b.size * 0.5;
      const y = b.y + row * b.size * 0.72 + Math.sin(t * 0.7 + i) * 0.006 + 0.03 * Math.sin((lead / H) * 1.4);
      const s = b.size * (0.8 + 0.25 * Math.sin(i * 3.7) ** 2);
      const f = Math.sin(t * (6 + (i % 3)) + i * 1.9) * 0.5 + 0.12;
      const dark: number[] = [...c, 0.92];
      const lite: number[] = [mix(c[0], 1, 0.22), mix(c[1], 1, 0.22), mix(c[2], 1, 0.22), 0.92];
      const px = -this.cam.x * (b.z - FOCUS) * 0.1;
      const P = (dx: number, dy: number, k: number[]) => v.push(x + px + dx * s, y + dy * s, ...k);
      P(0.16, 0.02, dark); P(-0.13, 0.0, dark); P(-0.08, f, dark);
      P(-0.13, 0, dark); P(-0.08, f, dark); P(-0.42, f * 0.72 + 0.03, dark);
      P(0.16, 0.02, lite); P(-0.13, 0, lite); P(0.05, f * 0.82, lite);
      P(0.16, 0.02, lite); P(0.05, f * 0.82, lite); P(0.36, f * 0.62 + 0.03, lite);
      P(0.16, 0.02, dark); P(-0.13, 0, dark); P(-0.34, -0.05, dark);
    }
    this.flat(v);
  }

  private drawWeather(t: number, snow: boolean) {
    const H = this.half();
    const v: number[] = [];
    const L = this.light;
    const n = snow ? 70 : Math.round(60 + 190 * this.rain);
    for (let i = 0; i < n; i++) {
      const a = Math.abs(Math.sin(i * 91.7) * 43758.5) % 1;
      const b = Math.abs(Math.sin(i * 47.3) * 24634.6) % 1;
      const d = 0.4 + 0.6 * (Math.abs(Math.sin(i * 12.9) * 9176.3) % 1);
      if (snow) {
        const y = 1.05 - ((t * 0.045 * d + a) % 1.1);
        const x = (b * 2 - 1) * (H + 0.1) + Math.sin(t * 0.6 * d + i) * 0.02;
        const s = 0.0028 + 0.0036 * d;
        const c = [1, 1, 1, 0.75 * d];
        for (const [p, q, r] of [[[0, 1], [0.87, -0.5], [-0.87, -0.5]], [[0, -1], [0.87, 0.5], [-0.87, 0.5]]]) for (const k of [p, q, r]) v.push(x + k[0] * s, y + k[1] * s, ...c);
      } else {
        // Slivers of pale paper, the near ones longer and quicker.
        const y = 1.12 - ((t * (0.75 + 0.75 * this.rain) * d * d + a) % 1.24);
        const x = (b * 2 - 1) * (H + 0.2) - (1.1 - y) * 0.12;
        const len = (0.022 + 0.034 * this.rain) * d;
        const c = [mix(L.air[0], 1, 0.62), mix(L.air[1], 1, 0.66), mix(L.air[2], 1, 0.72), 0.2 + 0.5 * d * d];
        const w = 0.0016 + 0.0016 * d * d;
        v.push(x, y, ...c, x + w, y - len * 0.75, ...c, x - len * 0.12, y - len, ...c);
      }
    }
    this.flat(v);
  }

  /** The page colour that belongs to the front of this picture, for the screen around it. */
  frontColour() {
    return css(this.light.deep);
  }

  dispose() {
    this.o.canvas.removeEventListener('webglcontextlost', this.lost);
    if (!this.alive) return;
    this.alive = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.sets.forEach((s) => this.free(s));
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
