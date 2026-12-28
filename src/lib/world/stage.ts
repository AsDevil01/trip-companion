// The stage: stands a photo's layers one behind the other, in the light of the moment. WebGL2, no library.
import { css, type Light, lin, mixLight, type RGB } from './light';
import { clamp, ease, mix } from './math';
import { FS_FLAT, FS_LAMP, FS_MIST, FS_PHOTO, FS_SKY, FS_WORDS, VS, VS_FLAT, VS_LAMP } from './glsl';

/** How much more moonlight there is where no lamps are: the land would be too dark to make out otherwise. */
const MOONLIT = 1.3;

/** Left, bottom, right and top, in picture heights: 0 is the foot of the picture, across is measured from the middle. */
export type Box = [number, number, number, number];
export type PhotoLayer = {
  kind: 'photo';
  /** 0 is the sky, 1 is right in front of you. */
  z: number;
  box: Box;
  /** Which of the picture's parts this is. */
  part: number;
  /** Where the part sits in the whole photo: left, bottom, width, height, 0..1, from the bottom left. */
  at: [number, number, number, number];
  /** Added distance haze, whatever the weather. */
  haze?: number;
};
export type WordsLayer = { kind: 'words'; z: number; box: Box; draw: (g: CanvasRenderingContext2D) => void };
export type MistLayer = { kind: 'mist'; z: number; y: number; h: number; amount: number; seed: number };
export type Layer = PhotoLayer | WordsLayer | MistLayer;
/** A window that lights up after dark: which part of the photo it's in, how big (in photo widths), where (0..1 from the bottom left), and its turn to come on. */
export type Lamp = { part: number; size: number; x: number; y: number; order: number };
export type Bits = { parts: TexImageSource[]; map?: TexImageSource; lamps?: Lamp[]; close: () => void };
export type Flock = { n: number; y: number; z: number; size: number; speed: number };
export type Scene = {
  id: string;
  /** Where sky meets land or sea, for this shape of picture. */
  horizon: (half: number) => number;
  layers: (half: number) => Layer[];
  /** Fetches and unpacks the photo. */
  open: () => Promise<Bits>;
  /** The foot of the buildings that are floodlit at night, and how strongly. */
  lights: (half: number) => { foot: number; flood: number };
  water: number;
  birds?: Flock;
  /** The light to change to as this picture comes up. */
  light?: () => Light;
  /** Only a name in its sky, until the photo is here. */
  bare?: boolean;
};

type Item = { l: Layer; box: Box; tex?: WebGLTexture; lamps?: { vao: WebGLVertexArrayObject; buf: WebGLBuffer; n: number }; delay: number; born?: number };
type Prog = { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };
type Set = { scene: Scene; items: Item[]; map?: WebGLTexture; hor: number; lights: { foot: number; flood: number }; born: number; dying: number | null; from?: number; /** The colour its name keeps as it folds away. */ ink?: RGB };
type Kind = 'photo' | 'sky' | 'words' | 'mist' | 'flat' | 'lamp';

const FOCUS = 0.45;

export type StageOptions = {
  canvas: HTMLCanvasElement;
  quality: 'high' | 'low';
  /** Draw one picture and stop, for test machines and for people who ask for less motion. */
  still?: boolean;
  /** Never draw by itself: whoever holds the stage calls draw(). */
  manual?: boolean;
  /** Clouds (r how thick, g how bright; a row per kind of sky) and the moon's face. */
  sky?: () => Promise<{ clouds?: TexImageSource; moon?: TexImageSource }>;
  onReady?: () => void;
  /** The browser took the graphics away (it does this to save memory). */
  onLost?: () => void;
  /** The photo couldn't be fetched. */
  onFail?: (e: unknown) => void;
};

export class Stage {
  private gl: WebGL2RenderingContext;
  private progs: Record<Kind, Prog>;
  private quad: WebGLVertexArrayObject;
  private flatVao: WebGLVertexArrayObject;
  private flatBuf: WebGLBuffer;
  private corners: WebGLBuffer;
  private noise: WebGLTexture;
  private clouds: WebGLTexture;
  private moon: WebGLTexture;
  private hasClouds = false;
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
  /** Counts what has been asked for, so a slow photo never lands on top of a newer one. */
  private asked = 0;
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
  private queue: (() => void)[] = [];
  private readySaid = false;
  /** How long one page turn takes, seconds. */
  private turn = 0.95;
  private rain = 0;
  private snow = false;
  private grey = 0;

  constructor(private o: StageOptions) {
    // A picture that is drawn once has to stay on the canvas; Safari also shows an emptied canvas as black whenever it
    // photographs the page (switching apps, sliding between screens).
    const ua = navigator.userAgent;
    const keep = !!o.still || (/AppleWebKit\//.test(ua) && !/Chrome\/|Chromium\//.test(ua));
    // A moving picture is see-through until it is drawn, so an empty moment shows the page's plain sky and never black.
    const gl = o.canvas.getContext('webgl2', { alpha: !o.still, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: keep });
    if (!gl) throw new Error('no webgl2');
    this.gl = gl;
    this.dpr = o.quality === 'high' ? Math.min(2.4, window.devicePixelRatio || 1) : Math.min(1.35, window.devicePixelRatio || 1);
    this.progs = {
      photo: this.program(VS, FS_PHOTO),
      sky: this.program(VS, FS_SKY),
      words: this.program(VS, FS_WORDS),
      mist: this.program(VS, FS_MIST),
      flat: this.program(VS_FLAT, FS_FLAT),
      lamp: this.program(VS_LAMP, FS_LAMP),
    };
    const q = gl.createBuffer()!;
    this.quad = gl.createVertexArray()!;
    gl.bindVertexArray(this.quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, q);
    // A strip of quads, so folding layers keep their perspective.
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
    this.corners = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.scratch = document.createElement('canvas');
    this.noise = this.makeNoise();
    this.clouds = this.blank();
    this.moon = this.blank();
    void o.sky?.().then((s) => {
      if (!this.alive) return;
      if (s.clouds) {
        this.upload(this.clouds, s.clouds, { mips: true, repeat: true });
        this.hasClouds = true;
      }
      if (s.moon) this.upload(this.moon, s.moon, { mips: true });
      this.draw();
      this.kick();
    });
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
    gl.bindAttribLocation(p, 0, vs === VS ? 'aQ' : 'aP');
    if (vs !== VS) gl.bindAttribLocation(p, 1, 'aC');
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

  private blank() {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([200, 200, 200, 255]));
    return t;
  }

  private upload(t: WebGLTexture, src: TexImageSource, o: { mips?: boolean; repeat?: boolean; one?: boolean } = {}) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    if (o.one) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, src);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (o.mips) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, o.repeat ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  /** Fine speckle in red, soft drifts in green and blue; its edges meet, so it can be laid side by side. */
  private makeNoise() {
    const gl = this.gl;
    const N = 256;
    const px = new Uint8Array(N * N * 4);
    let seed = 9;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const field = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) field[i] = r();
    const soft = (x: number, y: number, k0: number) => {
      let v = 0;
      for (let k = 0; k < 5; k++) {
        const s = 64 >> k;
        const fx = x / s;
        const fy = y / s;
        const ix = Math.floor(fx);
        const iy = Math.floor(fy);
        const u = ease(fx - ix);
        const w = ease(fy - iy);
        const m = N / s;
        const p = (a: number, b: number) => field[(((b % m) * 37 + 11 * k + k0) % N) * N + (((a % m) * 53 + 7 * k + k0) % N)];
        v += (mix(mix(p(ix, iy), p(ix + 1, iy), u), mix(p(ix, iy + 1), p(ix + 1, iy + 1), u), w) * 0.52) / (1 << k);
      }
      return clamp(v);
    };
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const i = y * N + x;
        px[i * 4] = field[i] * 255;
        px[i * 4 + 1] = soft(x, y, 0) * 255;
        px[i * 4 + 2] = soft(x, y, 91) * 255;
        px[i * 4 + 3] = 255;
      }
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    return t;
  }

  private half() {
    return this.w / this.h / 2;
  }

  /** The lettering, as sharp as the screen. */
  private setType(l: WordsLayer, old?: WebGLTexture): WebGLTexture {
    const gl = this.gl;
    const bw = l.box[2] - l.box[0];
    const bh = l.box[3] - l.box[1];
    const ppu = Math.min(this.h * this.dpr, 2048 / bw, 2048 / bh);
    const w = Math.max(8, Math.round(bw * ppu));
    const h = Math.max(8, Math.round(bh * ppu));
    const c = this.scratch;
    c.width = w;
    c.height = h;
    const g = c.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    g.setTransform(w / bw, 0, 0, -h / bh, (-l.box[0] * w) / bw, h + (l.box[1] * h) / bh);
    g.fillStyle = '#fff';
    l.draw(g);
    return this.upload(old ?? gl.createTexture()!, c, { mips: true, one: true });
  }

  /** The windows of one layer, ready to draw. */
  private setLamps(l: PhotoLayer, all: Lamp[]): Item['lamps'] {
    const mine = all.filter((p) => p.part === l.part);
    if (!mine.length) return undefined;
    const gl = this.gl;
    const v = new Float32Array(mine.length * 4);
    mine.forEach((p, i) => v.set([(p.x - l.at[0]) / l.at[2], (p.y - l.at[1]) / l.at[3], p.size, p.order], i * 4));
    const vao = gl.createVertexArray()!;
    const buf = gl.createBuffer()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corners);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.bindVertexArray(null);
    return { vao, buf, n: mine.length };
  }

  private build(scene: Scene): Set {
    const half = this.half();
    const layers = scene.layers(half);
    const items: Item[] = layers.map((l, i) => ({
      l,
      box: l.kind === 'mist' ? [-half - 0.1, l.y - l.h * 1.6, half + 0.1, l.y + l.h * 1.6] : l.box,
      delay: i / Math.max(1, layers.length - 1),
    }));
    return { scene, items, hor: scene.horizon(half), lights: scene.lights(half), born: 0, dying: null };
  }

  private free(set: Set) {
    for (const it of set.items) {
      if (it.tex) this.gl.deleteTexture(it.tex);
      it.tex = undefined;
      if (it.lamps) {
        this.gl.deleteVertexArray(it.lamps.vao);
        this.gl.deleteBuffer(it.lamps.buf);
        it.lamps = undefined;
      }
    }
    if (set.map) this.gl.deleteTexture(set.map);
    set.map = undefined;
  }

  // ---------- what you can do with it ----------
  /** A new size. The layers move to suit it; only the lettering has to be set again. */
  resize(w: number, h: number, again?: () => Scene) {
    if (w < 2 || h < 2) return;
    const was = { half: this.half(), h: this.h };
    const same = this.w === w && this.h === h;
    // Setting a canvas's size wipes it, so leave it alone unless something changed.
    if (same && this.o.canvas.width === Math.round(w * this.dpr)) return;
    this.w = w;
    this.h = h;
    this.sizeCanvas();
    const cur = this.sets[this.sets.length - 1];
    if (!same && cur && (Math.abs(this.half() - was.half) > 0.004 || Math.abs(h - was.h) > 2)) {
      const scene = again?.() ?? cur.scene;
      cur.scene = scene;
      this.refit(cur);
      // Anything still folding away goes at once: it was cut for the old shape.
      this.sets = this.sets.filter((s) => s === cur || (this.free(s), false));
    }
    this.draw();
    this.kick();
  }
  private refit(set: Set) {
    const half = this.half();
    const fresh = this.build(set.scene);
    set.hor = fresh.hor;
    set.lights = fresh.lights;
    set.items.forEach((it, i) => {
      const f = fresh.items[i];
      if (!f || f.l.kind !== it.l.kind) return;
      it.l = f.l;
      it.box = f.box;
      if (f.l.kind === 'words' && it.tex) this.setType(f.l, it.tex);
    });
    void half;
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
  /** Turn to a scene once its photo is here. 'turn' folds the old one down as the new one stands up; 'rise' keeps the name that is standing and puts the rest up in front of it. */
  async show(scene: Scene, how: 'turn' | 'cut' | 'rise' = 'turn'): Promise<void> {
    this.asleep = null;
    const mine = ++this.asked;
    let bits: Bits;
    try {
      bits = await scene.open();
    } catch (e) {
      if (mine === this.asked) this.o.onFail?.(e);
      return;
    }
    if (!this.alive || mine !== this.asked) return bits.close();
    const set = this.build(scene);
    this.queue = [];
    // Drop anything that never got to stand up.
    this.sets = this.sets.filter((s) => {
      if (s.born) return true;
      this.free(s);
      return false;
    });
    this.sets.push(set);
    // One layer per frame, so the page never stutters.
    const map = bits.map;
    if (map) this.queue.push(() => (set.map = this.upload(this.gl.createTexture()!, map, {})));
    for (const it of set.items) {
      const l = it.l;
      if (l.kind === 'words') this.queue.push(() => (it.tex = this.setType(l)));
      if (l.kind === 'photo')
        this.queue.push(() => {
          it.tex = this.upload(this.gl.createTexture()!, bits.parts[l.part], { mips: true });
          if (bits.lamps) it.lamps = this.setLamps(l, bits.lamps);
        });
    }
    this.queue.push(() => {
      bits.close();
      const now = this.time();
      const calm = how === 'cut' || !!this.o.still;
      const first = this.sets.length === 1;
      const named = how === 'rise' ? this.sets.find((s) => s !== set && s.scene.bare && s.born && s.dying === null) : undefined;
      const rise = how === 'rise' && (first || !!named);
      this.hot(2400);
      this.put.clear();
      for (const s of this.sets)
        if (s !== set && s.dying === null) {
          s.ink = this.inkOf(s);
          s.dying = calm || s === named ? now - 9 : now;
        }
      set.born = calm ? now - 9 : now + (first || rise ? 0 : this.turn * 0.34);
      if (rise) {
        // The name goes on standing up from where it had got to.
        for (const it of set.items) if (it.l.kind === 'words') it.born = named ? named.born : now - 9;
        set.from = named?.hor;
      }
      if (scene.light) this.setLight(scene.light(), !first && !calm);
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
  /** Where you're looking from, -1..1 each way. */
  look(x: number, y: number) {
    this.aim = { x: clamp(x, -1.2, 1.2), y: clamp(y, -1.2, 1.2) };
    if (Math.abs(this.aim.x - this.cam.x) + Math.abs(this.aim.y - this.cam.y) > 0.05) this.hot(500);
    this.kick();
  }
  /** 0 is outside the picture; 1 has walked in past the front layers. */
  setWalk(v: number) {
    this.walk = clamp(v, 0, 1.4);
    this.hot(300);
    this.kick();
  }
  /** Share of the lights that are on, 0..1. */
  setLit(v: number, now = false) {
    this.litAim = clamp(v);
    if (now || this.o.still) this.litNow = this.litAim;
    else this.hot(1500);
    this.kick();
  }
  /** The weather: cloud cover, and what's falling. */
  setWeather(grey: number, rain: number, snow = false) {
    if (this.grey === grey && this.rain === rain && this.snow === snow) return;
    this.grey = grey;
    this.rain = rain;
    this.snow = snow;
    this.kick();
  }
  setVisible(v: boolean) {
    this.visible = v;
    if (v) this.kick();
  }
  get busy() {
    return this.queue.length > 0;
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

  /** Let go of the picture's memory while nobody can see it, and get it again when they can. */
  sleep() {
    const cur = this.sets[this.sets.length - 1];
    if (!cur || this.asleep) return;
    this.asked++;
    this.asleep = cur.scene;
    this.queue = [];
    this.sets.forEach((x) => this.free(x));
    this.sets = [];
  }
  wake() {
    const s = this.asleep;
    if (s) void this.show(s, 'cut');
  }

  /** Where a layer sits this frame. */
  private place(z: number) {
    const near = z * z;
    return {
      scale: 1 + this.walk * near * 1.15,
      x: -this.cam.x * (z - FOCUS) * 0.1,
      y: this.cam.y * (z - FOCUS) * 0.045 - this.walk * z * 0.14,
    };
  }

  /** One still picture, whatever the time. */
  draw(at?: number) {
    const gl = this.gl;
    if (!this.alive || !this.light || !this.sets.length) return;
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
    if (top.scene.birds && top.born && !this.rain) this.drawBirds(top.scene.birds, t);
    for (const s of live) this.drawSet(s, t);
    if (this.rain) this.drawWeather(t, false);
    else if (this.snow) this.drawWeather(t, true);
    // Clear away sets that have finished folding down.
    const now = this.time();
    this.sets = this.sets.filter((s) => {
      if (s.dying === null || now - s.dying < this.turn * 1.5 || s === cur) return true;
      this.free(s);
      return false;
    });
  }

  private common(pr: Prog, t: number) {
    const gl = this.gl;
    gl.uniform2f(pr.u.uView, this.half(), 1);
    gl.uniform1f(pr.u.uT, t);
    this.tex(1, this.noise, pr.u.uNoise);
  }
  private stay(u: Prog['u'], box: Box, p = { x: 0, y: 0, scale: 1 }, fold = 0, skirt = 0) {
    const gl = this.gl;
    gl.uniform4f(u.uBox, box[0], box[1], box[2], box[3]);
    gl.uniform2f(u.uOff, p.x, p.y);
    gl.uniform1f(u.uScale, p.scale);
    gl.uniform1f(u.uFold, fold);
    gl.uniform1f(u.uHinge, -0.02);
    gl.uniform1f(u.uFoldN, clamp(Math.abs(fold)) * 0.8);
    gl.uniform1f(u.uSkirt, skirt);
  }

  /** Something is standing up or folding down. */
  private get turning() {
    const now = this.time();
    return this.build_ !== null || this.sets.length > 1 || this.sets.some((s) => now - s.born < this.turn * 1.6);
  }
  /** How far a layer has stood up: up 0..1, and the fold angle. */
  private stand(set: Set, it: Item) {
    const now = this.time();
    if (set.dying !== null) {
      const v = clamp((now - set.dying - (1 - it.delay) * this.turn * 0.3) / (this.turn * 0.5));
      const e = v * v;
      return { up: 1 - clamp(e * 1.4), fold: e * 1.5, a: v >= 1 ? 0 : 1 };
    }
    let v = (now - (it.born ?? set.born) - it.delay * this.turn * 0.55) / (this.turn * 0.95);
    if (this.build_ !== null) {
      // It goes up from the back to the front.
      if (it.delay > this.build_ + 0.001) return { up: 0, fold: 1.55, a: 0 };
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
    this.stay(u, [-H, 0, H, 1.02]);
    const hor = set.from === undefined ? set.hor : mix(set.from, set.hor, ease(clamp((this.time() - set.born) / 0.7)));
    this.set3(u.uTop, L.top);
    this.set3(u.uMidC, L.mid);
    this.set3(u.uHor, L.hor);
    this.set3(u.uNear, L.near);
    this.set3(u.uDisc, lin(L.disc));
    gl.uniform4f(u.uSun, L.sun.x + this.cam.x * 0.012, L.sun.y, L.sun.r, L.moon ? 1 : 0);
    gl.uniform4f(u.uSky, L.glow, clamp((14 - L.alt) / 10), L.stars, hor);
    gl.uniform1f(u.uPhase, L.phase);
    gl.uniform2f(u.uCam, this.cam.x, this.cam.y);
    this.tex(2, this.clouds, u.uCloud);
    this.tex(3, this.moon, u.uMoon);
    // Three real skies, one above the other in one picture: a few wisps, fair-weather heaps, a grey lid.
    const g = this.grey;
    const row = g > 0.55 ? 2 : g > 0.12 ? 1 : 0;
    gl.uniform4f(u.uClouds, this.hasClouds ? [0.78 - 0.3 * L.night, 0.95, 1][row] : 0, [0.05, 0.3 - 0.9 * clamp(g - 0.12, 0, 0.3), 0][row], g, this.o.still ? 0 : 0.0011);
    this.set3(u.uCloudLit, L.cloud);
    this.set3(u.uCloudLow, L.cloudLow);
    gl.uniform4f(u.uCloudAt, 0.4, 0.55, 0.325 / Math.max(0.2, 1 - hor), (2 - row) / 3 + 0.004);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 26);
  }

  /** The colour of a scene's name. It folds away in the colour it had, and stands up in the one it will have, never a blend. */
  private inkOf(s: Set): RGB {
    return s.ink ?? (this.lightTo && s.born >= this.lightAt0 ? this.lightTo.text : this.light.text);
  }

  private drawSet(set: Set, t: number) {
    const gl = this.gl;
    const live = this.turning;
    const L = this.light;
    for (const it of set.items) {
      const st = this.stand(set, it);
      if (!st.a) continue;
      const l = it.l;
      const p = this.place(l.z);
      if (l.kind === 'mist') {
        const pr = this.progs.mist;
        gl.useProgram(pr.p);
        this.common(pr, t);
        this.stay(pr.u, it.box, { x: p.x * 0.5, y: p.y, scale: 1 });
        this.set3(pr.u.uAir, L.air);
        gl.uniform4f(pr.u.uMistAt, l.y + p.y, l.h, clamp(l.amount * L.mist) * st.up, 0);
        gl.uniform1f(pr.u.uSeed, l.seed);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 26);
        continue;
      }
      if (!it.tex) continue;
      if (l.kind === 'words') {
        const pr = this.progs.words;
        gl.useProgram(pr.p);
        this.common(pr, t);
        this.stay(pr.u, it.box, p, st.fold);
        this.set3(pr.u.uInk, this.inkOf(set));
        this.set3(pr.u.uAir, L.mid);
        gl.uniform3f(pr.u.uFade, 0.16, it.box[1], it.box[3]);
        gl.uniform1f(pr.u.uA, 1);
        this.tex(0, it.tex, pr.u.uPic);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 26);
        continue;
      }
      const pr = this.progs.photo;
      const u = pr.u;
      gl.useProgram(pr.p);
      this.common(pr, t);
      // Only while pages turn is there anything to see below a layer's own strip.
      const lift = it.box[1] + 0.05;
      this.stay(u, it.box, p, st.fold, live && lift > 0 && l.at[1] > 0.004 ? lift / (it.box[3] - it.box[1]) : 0);
      gl.uniform4f(u.uAt, l.at[0], l.at[1], l.at[2], l.at[3]);
      // Where no lamps light the place up, moonlight has to do all the work.
      const moonlit = 1 + MOONLIT * clamp((L.night - 0.8) / 0.2) * clamp(1 - set.lights.flood);
      this.set3(u.uGain, [L.gain[0] * moonlit, L.gain[1] * moonlit, L.gain[2] * moonlit]);
      this.set3(u.uFill, L.fill);
      this.set3(u.uAir, L.air);
      this.set3(u.uLamp, L.lamp);
      this.set3(u.uSkyLow, lin(L.hor));
      this.set3(u.uSkyHigh, lin(L.mid));
      this.set3(u.uShine, lin(L.disc));
      gl.uniform4f(u.uSun, L.sun.x, L.sun.y, L.sun.r, L.shine);
      gl.uniform4f(u.uTone, L.sat, L.con, 0, L.wet);
      gl.uniform4f(u.uHaze, (l.haze ?? 0) * L.mist * 0.6, L.haze, 0, 0);
      gl.uniform4f(u.uLights, L.night * this.litNow, set.lights.flood, set.lights.foot, set.scene.water);
      gl.uniform3f(u.uMist, 0, 0, -1);
      this.tex(0, it.tex, u.uPic);
      this.tex(4, set.map ?? null, u.uMap);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 26);
      if (it.lamps && L.night > 0.12 && this.litNow > 0.01) {
        const lp = this.progs.lamp;
        gl.useProgram(lp.p);
        gl.uniform2f(lp.u.uView, this.half(), 1);
        gl.uniform1f(lp.u.uT, t);
        this.stay(lp.u, it.box, p, st.fold);
        // The glow is a few times as wide as the window, and never too small to see.
        gl.uniform2f(lp.u.uSize, ((it.box[2] - it.box[0]) / l.at[2]) * 5, 3.6 / this.h);
        this.set3(lp.u.uLamp, L.lamp);
        gl.uniform2f(lp.u.uOn, clamp((L.night - 0.12) / 0.6), this.litNow);
        gl.bindVertexArray(it.lamps.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, it.lamps.n);
        gl.bindVertexArray(this.quad);
      }
    }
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

  /** A few birds a long way off. */
  private drawBirds(b: Flock, t: number) {
    const L = this.light;
    const H = this.half();
    const v: number[] = [];
    const c = [mix(0.06, L.hor[0], 0.28), mix(0.07, L.hor[1], 0.28), mix(0.09, L.hor[2], 0.28), 0.85 * (1 - 0.6 * L.night)];
    const span = H * 2 + 0.7;
    const lead = ((t * b.speed) % span) - H - 0.35;
    for (let i = 0; i < b.n; i++) {
      const row = Math.ceil(i / 2) * (i % 2 ? 1 : -1);
      const x = lead - Math.abs(row) * b.size * 2.1 + Math.sin(i * 7.1) * b.size * 1.2 - this.cam.x * (b.z - FOCUS) * 0.1;
      const y = b.y + row * b.size * 0.9 + Math.sin(t * 0.7 + i) * 0.004 + 0.02 * Math.sin((lead / H) * 1.4);
      const s = b.size * (0.8 + 0.25 * Math.sin(i * 3.7) ** 2);
      // They glide more than they flap.
      const f = Math.sin(t * (5 + (i % 3)) + i * 1.9) * (0.5 + 0.5 * Math.sin(t * 0.6 + i)) * 0.34 + 0.1;
      const P = (dx: number, dy: number) => v.push(x + dx * s, y + dy * s, ...c);
      P(0.05, 0.05); P(0.05, -0.04); P(0.28, f * 0.8 + 0.03);
      P(0.28, f * 0.8 + 0.03); P(0.24, f * 0.8 - 0.03); P(0.6, f * 0.62);
      P(-0.05, 0.05); P(-0.05, -0.04); P(-0.28, f * 0.8 + 0.03);
      P(-0.28, f * 0.8 + 0.03); P(-0.24, f * 0.8 - 0.03); P(-0.6, f * 0.62);
      P(-0.05, 0.05); P(0.05, 0.05); P(0, -0.07);
    }
    this.flat(v);
  }

  private drawWeather(t: number, snow: boolean) {
    const H = this.half();
    const v: number[] = [];
    const L = this.light;
    const n = snow ? 110 : Math.round(90 + 260 * this.rain);
    const pale = 0.5 + 0.5 * (1 - L.night);
    for (let i = 0; i < n; i++) {
      const a = Math.abs(Math.sin(i * 91.7) * 43758.5) % 1;
      const b = Math.abs(Math.sin(i * 47.3) * 24634.6) % 1;
      const d = 0.35 + 0.65 * (Math.abs(Math.sin(i * 12.9) * 9176.3) % 1) ** 1.6;
      if (snow) {
        const y = 1.05 - ((t * 0.05 * d + a) % 1.1);
        const x = (b * 2 - 1) * (H + 0.1) + Math.sin(t * 0.6 * d + i) * 0.02;
        const s = 0.0014 + 0.0034 * d * d;
        const c = [1, 1, 1, 0.8 * d * pale];
        for (let k = 0; k < 6; k++) {
          const p = (k / 6) * 6.2832;
          const q = ((k + 1) / 6) * 6.2832;
          v.push(x, y, ...c, x + Math.cos(p) * s, y + Math.sin(p) * s, ...c, x + Math.cos(q) * s, y + Math.sin(q) * s, ...c);
        }
      } else {
        // Fine streaks, the near ones longer and quicker, fading in and out along their length.
        const y = 1.14 - ((t * (1.1 + 0.9 * this.rain) * d + a) % 1.28);
        const x = (b * 2 - 1) * (H + 0.2) - (1.1 - y) * 0.1;
        const len = (0.035 + 0.07 * this.rain) * d;
        const k = (0.1 + 0.26 * d * d) * pale;
        const c = [0.86, 0.91, 0.97];
        const w = 0.0007 + 0.0009 * d * d;
        const mx = x - len * 0.045;
        const my = y - len * 0.5;
        const ex = x - len * 0.09;
        const ey = y - len;
        v.push(x, y, ...c, 0, mx - w, my, ...c, k, mx + w, my, ...c, k, mx - w, my, ...c, k, mx + w, my, ...c, k, ex, ey, ...c, 0);
      }
    }
    this.flat(v);
  }

  /** The page colour that belongs to the front of this picture, for the screen around it. */
  frontColour() {
    return css(this.light.ground);
  }

  dispose() {
    this.o.canvas.removeEventListener('webglcontextlost', this.lost);
    if (!this.alive) return;
    this.alive = false;
    this.asked++;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.sets.forEach((s) => this.free(s));
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
