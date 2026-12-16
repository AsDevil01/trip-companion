// A slow, soft colour field behind the Home header, like the moving gradients on Stripe's site, but tiny:
// one hand-written WebGL shader (no library), drawn at a quarter of the screen's pixels and 20 frames a second,
// only while visible. Without WebGL, or with less motion asked for, it is a still CSS gradient.
import { useEffect, useRef } from 'react';
import { View } from 'react-native';

import { lowPower, whenIdle } from '@/lib/gpu';
import { useReduceMotion } from '@/lib/motion';

const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FRAG = `precision mediump float;
uniform vec2 r;uniform float t;uniform vec3 c1;uniform vec3 c2;uniform vec3 c3;uniform vec3 bg;
float blob(vec2 uv,vec2 at,float s){return exp(-dot(uv-at,uv-at)/s);}
void main(){
  vec2 uv=gl_FragCoord.xy/r; uv.x*=r.x/r.y;
  float a=r.x/r.y;
  vec2 p1=vec2(a*(0.85+0.12*sin(t*0.21)),0.85+0.10*cos(t*0.17));
  vec2 p2=vec2(a*(0.15+0.10*cos(t*0.19)),0.95+0.08*sin(t*0.23));
  vec2 p3=vec2(a*(0.55+0.20*sin(t*0.13+1.3)),0.55+0.12*cos(t*0.11));
  vec3 col=bg;
  col=mix(col,c1,blob(uv,p1,0.18)*0.75);
  col=mix(col,c2,blob(uv,p2,0.14)*0.6);
  col=mix(col,c3,blob(uv,p3,0.22)*0.35);
  float fade=smoothstep(0.0,0.55,uv.y);
  gl_FragColor=vec4(mix(bg,col,fade),1.);
}`;

const hex = (h: string): [number, number, number] => {
  const n = parseInt(h.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

export function Aurora({ height, dark, bg }: { height: number; dark: boolean; bg: string }) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const still = useReduceMotion();
  const colours = dark ? ['#2c4f9e', '#7a5a2a', '#1f6f78'] : ['#bcd0ff', '#ffd8a8', '#c8ecea'];

  useEffect(() => {
    const el = canvas.current;
    // Budget phones and data saver keep the still CSS gradient underneath.
    if (!el || lowPower()) return;
    let cleanup = () => {};
    const stopIdle = whenIdle(() => {
      cleanup = paint(el);
    }, 1200);
    return () => {
      stopIdle();
      cleanup();
    };

    function paint(el: HTMLCanvasElement): () => void {
    const gl = el.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!gl) return () => {};
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return () => {};
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(prog, n);
    const [c1, c2, c3] = colours.map(hex);
    gl.uniform3fv(u('c1'), c1);
    gl.uniform3fv(u('c2'), c2);
    gl.uniform3fv(u('c3'), c3);
    gl.uniform3fv(u('bg'), hex(bg));
    const uT = u('t');
    const uR = u('r');

    // A quarter of the pixels: the picture is all soft edges, so nobody can tell.
    const fit = () => {
      const w = Math.max(1, Math.round(el.clientWidth / 2));
      const h = Math.max(1, Math.round(el.clientHeight / 2));
      el.width = w;
      el.height = h;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(uR, w, h);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);

    let raf = 0;
    let last = 0;
    let visible = true;
    const t0 = performance.now() - 20_000 * Math.random();
    const draw = (now: number) => {
      gl.uniform1f(uT, (now - t0) / 1000);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    const loop = (now: number) => {
      if (now - last > 50) {
        last = now;
        draw(now);
      }
      if (visible && !document.hidden) raf = requestAnimationFrame(loop);
    };
    draw(performance.now());
    el.style.opacity = '1';
    const run = () => {
      cancelAnimationFrame(raf);
      if (!still && visible && !document.hidden) raf = requestAnimationFrame(loop);
    };
    const io = new IntersectionObserver(([e]) => {
      visible = !!e?.isIntersecting;
      run();
    });
    io.observe(el);
    document.addEventListener('visibilitychange', run);
    run();
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener('visibilitychange', run);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
    }
    // colours follow `dark`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dark, bg, still]);

  const [a, b] = colours;
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height,
        ...({ backgroundImage: `radial-gradient(70% 60% at 90% 10%, ${a}99 0%, transparent 70%), radial-gradient(60% 50% at 5% 0%, ${b}88 0%, transparent 70%)` } as object),
      }}>
      <canvas
        ref={canvas}
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          opacity: 0,
          transition: 'opacity 1s ease',
          maskImage: 'linear-gradient(to bottom, #000 55%, transparent)',
          WebkitMaskImage: 'linear-gradient(to bottom, #000 55%, transparent)',
        }}
      />
    </View>
  );
}
