// The light for the paper world: small WebGL2 programs, no 3D library.

// One quad per sheet of paper. A sheet can slide (parallax), grow (walking in) and fold back on its hinge (pop-up).
export const VS = `#version 300 es
in vec2 aQ;
uniform vec4 uBox;
uniform vec2 uView;
uniform vec2 uOff;
uniform float uScale;
uniform float uFold;
uniform float uHinge;
uniform vec3 uTurn;
out vec2 vUv;
out vec2 vP;
out vec2 vL;
void main(){
  vUv = aQ;
  vec2 p = mix(uBox.xy, uBox.zw, aQ);
  vL = p;
  if (uTurn.x != 0.) {
    float c = cos(uTurn.x), s = sin(uTurn.x);
    p -= uTurn.yz;
    p = vec2(c*p.x - s*p.y, s*p.x + c*p.y) + uTurn.yz;
  }
  p = (p - vec2(0., .42)) * uScale + vec2(0., .42) + uOff;
  vP = p;
  float h = p.y - uHinge;
  float w = 1. + .7 * max(h, -.06) * sin(uFold);
  float y = uHinge + h * cos(uFold);
  vec2 n = vec2(p.x / uView.x, y * 2. - 1.);
  float vy = .1;
  gl_Position = vec4(n.x, (n.y - vy) + vy * w, 0., w);
}`;

const COMMON = `
uniform sampler2D uGrain;
uniform sampler2D uF1;
uniform sampler2D uF2;
uniform sampler2D uF3;
uniform vec4 uM1;
uniform vec4 uM2;
uniform vec4 uM3;
uniform vec3 uHas;
uniform vec2 uSh;
uniform vec3 uTint;
uniform vec3 uLamp;
uniform float uNight;
uniform float uT;
uniform float uA;
float grain(vec2 p, float s){
  return texture(uGrain, p * 2.1 + s).r * .62 + texture(uGrain, p * .53 + s * 1.7).g * .38 - .5;
}
// How much the sheets in front shade this point, and how much lamplight they throw on it.
vec2 fall(vec2 p){
  float s = 0., l = 0.;
  if (uHas.x > 0.) {
    vec4 near = texture(uF1, clamp((p - uSh * .45) * uM1.xy + uM1.zw, 0., 1.));
    vec4 wide = texture(uF1, clamp((p - uSh) * uM1.xy + uM1.zw, 0., 1.));
    s = max(near.r * .52, wide.g * .72) * uHas.x;
    l += wide.a;
  }
  if (uHas.y > 0.) {
    vec4 b = texture(uF2, clamp((p - uSh * 1.7) * uM2.xy + uM2.zw, 0., 1.));
    s = 1. - (1. - s) * (1. - b.g * .4 * uHas.y);
    l += b.a * .5;
  }
  if (uHas.z > 0.) {
    vec4 b = texture(uF3, clamp((p - uSh * 2.4) * uM3.xy + uM3.zw, 0., 1.));
    s = 1. - (1. - s) * (1. - b.g * .22 * uHas.z);
  }
  return vec2(s, l);
}
`;

export const FS_PAPER = `#version 300 es
precision highp float;
in vec2 vUv;
in vec2 vP;
in vec2 vL;
out vec4 o;
uniform sampler2D uMask;
uniform sampler2D uBlur;
uniform vec3 uLow;
uniform vec3 uMid;
uniform vec3 uHigh;
uniform vec3 uRim;
uniform vec3 uMistC;
uniform vec3 uMist;
uniform vec2 uTx;
uniform float uLit;
uniform float uSway;
uniform float uFoldN;
uniform float uSeed;
uniform float uSoft;
uniform float uGlowUp;
${COMMON}
void main(){
  vec2 uv = vUv;
  if (uSway > 0.) {
    float k = uv.y * uv.y;
    uv.x += (sin(uT * 1.15 + vL.x * 5. + uSeed) + .35 * sin(uT * 2.6 + vL.y * 9. + uSeed)) * uSway * k;
  }
  vec4 m = uSoft > 0. ? textureLod(uMask, uv, uSoft) : texture(uMask, uv);
  float w = uSoft > 0. ? .42 : clamp(fwidth(m.r) * .72, .05, .5);
  float cov = smoothstep(.5 - w, .5 + w, m.r);
  if (cov < .004) discard;
  float r = max(m.r, .02);
  float tone = clamp(m.g / r, 0., 1.);
  float key = clamp(m.b / r, 0., 1.);
  vec3 c = tone < .5 ? mix(uLow, uMid, tone * 2.) : mix(uMid, uHigh, tone * 2. - 1.);
  c = mix(c, uMistC, uMist.x * smoothstep(uMist.y, uMist.z, vP.y));
  c *= 1. + grain(vP, uSeed) * .2;
  // The cut edge catches light on top and shades underneath: that is what gives the paper its thickness.
  float up = texture(uMask, uv + uTx).r;
  float dn = texture(uMask, uv - uTx).r;
  float flat_ = uSoft > 0. ? 0. : 1.;
  c += uRim * clamp(m.r - up, 0., 1.) * .5 * flat_;
  c *= 1. - clamp(m.r - dn, 0., 1.) * .28 * flat_;
  vec2 sh = fall(vP);
  c *= mix(vec3(1.), uTint, clamp(sh.x, 0., 1.));
  // Lamps.
  float on = smoothstep(1. - uLit - .03, 1. - uLit + .03, key) * step(.07, key) * uNight;
  float fl = .94 + .06 * sin(uT * 2.3 + key * 71.);
  vec4 b = texture(uBlur, uv);
  c += uLamp * (b.b * .34 + b.a * .5) * uNight * uLit * uGlowUp;
  c += uLamp * sh.y * .2 * uNight;
  c = mix(c, uLamp * 1.12 * fl + .06, on);
  c *= 1. - .5 * uFoldN;
  o = vec4(c, 1.) * cov * uA;
}`;

// The sky: sheets with rounded holes around the sun or moon, one behind the other, with stars pricked through.
export const FS_SKY = `#version 300 es
precision highp float;
in vec2 vUv;
in vec2 vP;
in vec2 vL;
out vec4 o;
uniform vec3 uTop;
uniform vec3 uMidC;
uniform vec3 uHor;
uniform vec3 uNear;
uniform vec3 uDisc;
uniform vec4 uSun;
uniform vec4 uSky;
uniform float uPhase;
uniform vec2 uCam;
${COMMON}
float hash(vec2 p){ p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
void main(){
  vec2 p = vP;
  float y = clamp((p.y - uSky.w) / (1. - uSky.w), 0., 1.);
  vec3 base = y < .5 ? mix(uHor, uMidC, smoothstep(0., 1., y * 2.)) : mix(uMidC, uTop, smoothstep(0., 1., y * 2. - 1.));
  vec2 q = p - uSun.xy;
  float ang = atan(q.y, q.x);
  float d0 = length(q);
  vec3 c = base;
  // Outer sheets lie in front of inner ones, so each hole's rim shades the sheet behind it.
  float shade = 0.;
  float edgeL = 0.;
  float px = fwidth(d0);
  float idx = 0.;
  for (int i = 0; i < 5; i++) {
    float k = float(i);
    // Each ring is cut as a row of petals; there are more of them the further out it is.
    float n = 14. + k * 5.;
    float wob = (pow(abs(cos((ang + uT * .004 * (mod(k, 2.) * 2. - 1.)) * n * .5)), .55) - .5) * (.011 + .007 * k);
    vec2 par = uCam * (.004 + .005 * k);
    float d = length(q + par);
    float R = uSun.z * 1.62 + .092 * k + .034 * k * k + wob;
    float in_ = 1. - smoothstep(-px, px, d - R);
    idx += 1. - in_;
    shade = max(shade, in_ * exp(-(R - d) / (.018 + .008 * k)) * .55);
    edgeL += exp(-abs(d - R - px) / (px * 1.1)) * step(0., d - R) * .5;
  }
  float f = idx / 5.;
  // Warm by the sun, then the horizon's colour, then open sky: never straight from yellow to blue, which turns green.
  vec3 halo = mix(uHor, base, .3);
  c = f < .3 ? mix(uNear, halo, f / .3) : mix(halo, base, smoothstep(.2, .78, f));
  c += (1. - f) * uNear * uSky.x * .1;
  c *= mix(vec3(1.), uTint, shade * uSky.y);
  c += edgeL * .045 * uSky.y;
  // Stars, pricked through.
  if (uSky.z > 0.) {
    vec2 g = p * 15. + 7.;
    vec2 id = floor(g);
    float h = hash(id);
    if (h > .6 && p.y > uSky.w + .1) {
      vec2 at = vec2(hash(id + 3.1), hash(id + 8.7)) * .7 + .15;
      vec2 z = abs(fract(g) - at);
      float sz = mix(.03, .085, hash(id + 1.7));
      float big = step(.93, h);
      float star = big > .5 ? 1. - smoothstep(0., .012, z.x * z.y * 14. + (z.x + z.y) * .2 - sz * .34) : 1. - smoothstep(sz * .55, sz, length(z));
      float tw = .72 + .28 * sin(uT * (1. + h * 2.) + h * 40.);
      c = mix(c, vec3(1., .96, .86), star * tw * uSky.z * smoothstep(uSky.w + .1, uSky.w + .32, p.y));
    }
  }
  c *= 1. + grain(p, 3.7) * .17;
  vec2 sh = fall(p);
  c *= mix(vec3(1.), uTint, clamp(sh.x, 0., 1.) * .92);
  // The disc itself.
  float disc = 1. - smoothstep(-px, px, d0 - uSun.z);
  if (uSun.w > .5) {
    vec2 u = q / uSun.z;
    float lim = sqrt(max(0., 1. - u.y * u.y));
    float ph = uPhase * 2.;
    float term = lim * cos(uPhase * 6.28318);
    float lit = ph < 1. ? smoothstep(-.05, .05, u.x - term) : smoothstep(-.05, .05, -term - u.x);
    float cr = smoothstep(.2, .17, length(u - vec2(.25, .3))) * .5 + smoothstep(.13, .1, length(u - vec2(-.3, -.15))) * .5 + smoothstep(.16, .13, length(u - vec2(.12, -.42))) * .4;
    vec3 mc = mix(uMidC * 1.25 + .04, uDisc * (1. - cr * .1), lit);
    c = mix(c, mc, disc);
    c += uDisc * exp(-max(d0 - uSun.z, 0.) * 13.) * .2 * uSky.x * (1. - disc);
  } else {
    c = mix(c, uDisc, disc);
    c += uDisc * exp(-max(d0 - uSun.z, 0.) * 10.) * .32 * uSky.x * (1. - disc);
  }
  c += uLamp * sh.y * .16 * uNight;
  o = vec4(c, 1.) * uA;
}`;

// Water: strips of paper with cut wave crests that slide past each other.
export const FS_SEA = `#version 300 es
precision highp float;
in vec2 vUv;
in vec2 vP;
in vec2 vL;
out vec4 o;
uniform vec3 uFar;
uniform vec3 uMidS;
uniform vec3 uNearS;
uniform vec3 uFoam;
uniform vec3 uGl;
uniform vec4 uSea;
uniform vec4 uStrip;
uniform vec4 uGlint;
uniform vec2 uCam;
uniform vec2 uZ;
uniform float uWalk;
uniform float uDrop;
${COMMON}
float hash1(float n){ return fract(sin(n * 91.345) * 47453.5453); }
float edgeAt(float k, float x, out float f){
  f = k / max(1., uSea.z - 1.);
  float z = mix(uZ.x, uZ.y, f);
  float y = mix(uSea.y, uSea.x, pow(f, 1.32));
  float amp = mix(.0016, .0135, f) * uSea.w;
  float fr = mix(58., 15., pow(f, .7));
  float sl = sin(uT * (.42 + .1 * hash1(k)) + k * 1.9) * mix(.006, .03, f);
  float xx = (x - uCam.x * (z - .45) * -.1) / (1. + uWalk * (z * z * 1.15)) + sl;
  float a = xx * fr + k * 2.4;
  float c = 1. - abs(sin(a * .5));
  float c2 = 1. - abs(sin(a * .5 + .9 + .4 * sin(k)));
  float w = c * c * .75 + c2 * .35;
  return (y - .42) * (1. + uWalk * z * z * 1.15) + .42 + amp * (w - .35) - uWalk * z * .14 + amp * .35 * sin(uT * .8 + k * 1.3) - uDrop * (.25 + f * .5);
}
void main(){
  vec2 p = vP;
  vec3 c = vec3(0.);
  float a = 0.;
  float px = fwidth(p.y) * 1.1;
  for (float k = uStrip.x; k < uStrip.y; k += 1.) {
    float f, f2;
    float e = edgeAt(k, p.x, f);
    float d = e - p.y;
    float cov = smoothstep(-px, px, d);
    if (cov <= 0.) continue;
    vec3 s = f < .5 ? mix(uFar, uMidS, f * 2.) : mix(uMidS, uNearS, f * 2. - 1.);
    s *= 1. + (hash1(k + 4.) - .5) * .1;
    float foam = mix(.0011, .0042, f);
    s = mix(s, uFoam, (1. - smoothstep(foam * .5, foam, d)) * mix(.5, .85, f));
    s += uFoam * exp(-d / (foam * 5.)) * .07;
    // Light on the water under the sun or moon.
    float cw = mix(.02, .085, f);
    float gx = (p.x - uGlint.x);
    float id = floor(p.x / cw + k * .37);
    float hx = hash1(id * 7.7 + k * 13.1);
    float cx = (id - k * .37 + .5 + (hx - .5) * .4) * cw;
    float reach = mix(.05, .2, f) * uGlint.z;
    float on = smoothstep(.35, .75, hx + .35 * sin(uT * (1. + hx) + hx * 30.)) * exp(-pow((cx - uGlint.x) / reach, 2.));
    float gy = mix(.0045, .02, f) + foam * 1.6;
    float len = cw * (.2 + .2 * hx);
    float g = 1. - smoothstep(.7, 1., length(vec2((p.x - cx) / len, (d - gy) / mix(.0011, .0034, f))));
    s = mix(s, uGl, g * on * uGlint.w);
    s += uGl * exp(-pow(gx / (reach * 1.6), 2.)) * .1 * uGlint.w;
    // The next strip's shadow.
    if (k + 1. < uSea.z) {
      float e2 = edgeAt(k + 1., p.x + uSh.x * .7, f2);
      float sd = max(0., p.y - e2 - uSh.y * .12);
      s *= mix(vec3(1.), uTint, exp(-sd / mix(.006, .017, f)) * .62);
    }
    c = mix(c, s, cov);
    a = max(a, cov);
  }
  if (a < .004) discard;
  c *= 1. + grain(p, 9.1) * .15;
  vec2 sh = fall(p);
  c *= mix(vec3(1.), uTint, clamp(sh.x, 0., 1.));
  c += uLamp * sh.y * .3 * uNight;
  o = vec4(c, 1.) * a * uA;
}`;

// Soft copies of a sheet, made once: r and g are its shadow (tight and wide), b and a its lamplight.
export const VS_BLUR = `#version 300 es
in vec2 aQ;
out vec2 vUv;
void main(){ vUv = aQ; gl_Position = vec4(aQ * 2. - 1., 0., 1.); }`;
export const FS_BLUR = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uSrc;
uniform vec2 uDir;
uniform float uFirst;
uniform vec2 uSig;
vec4 get(vec2 uv){
  if (uFirst > .5) { vec4 m = textureLod(uSrc, uv, 2.4); return vec4(m.r, m.r, m.b, m.b); }
  return texture(uSrc, uv);
}
void main(){
  vec4 a = vec4(0.);
  vec2 w = vec2(0.);
  for (int i = -10; i <= 10; i++) {
    float x = float(i);
    float g1 = exp(-x * x / (2. * uSig.x * uSig.x));
    vec4 s1 = get(vUv + uDir * x);
    a.r += s1.r * g1;
    a.b += s1.b * g1;
    w.x += g1;
    float x2 = x * 2.1;
    float g2 = exp(-x2 * x2 / (2. * uSig.y * uSig.y));
    vec4 s2 = get(vUv + uDir * x2);
    a.g += s2.g * g2;
    a.a += s2.a * g2;
    w.y += g2;
  }
  o = vec4(a.r / w.x, a.g / w.y, a.b / w.x, a.a / w.y);
}`;

// Plain coloured triangles: birds, rain, snow, the paper plane.
export const VS_FLAT = `#version 300 es
in vec2 aP;
in vec4 aC;
uniform vec2 uView;
out vec4 vC;
void main(){ vC = aC; gl_Position = vec4(aP.x / uView.x, aP.y * 2. - 1., 0., 1.); }`;
export const FS_FLAT = `#version 300 es
precision mediump float;
in vec4 vC;
out vec4 o;
void main(){ o = vec4(vC.rgb * vC.a, vC.a); }`;
