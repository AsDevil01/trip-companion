// The light for the pictures of places: small WebGL2 programs, no 3D library.
// Colours are worked out in (roughly) linear light, squared going in and square-rooted coming out.

// One quad per layer. A layer can slide (parallax), grow (walking in) and fold back on its hinge (pages turning).
export const VS = `#version 300 es
in vec2 aQ;
uniform vec4 uBox;
uniform vec2 uView;
uniform vec2 uOff;
uniform float uScale;
uniform float uFold;
uniform float uHinge;
uniform float uSkirt;
out vec2 vUv;
out vec2 vP;
out vec2 vL;
void main(){
  // A layer is a strip of the photo; its last row goes on down to the ground, for while the pages turn.
  vUv = vec2(aQ.x, aQ.y * (1. + uSkirt) - uSkirt);
  vec2 p = mix(uBox.xy, uBox.zw, vUv);
  vL = p;
  p = (p - vec2(0., .42)) * uScale + vec2(0., .42) + uOff;
  vP = p;
  float h = p.y - uHinge;
  float w = 1. + .7 * max(h, -.06) * sin(uFold);
  float y = uHinge + h * cos(uFold);
  vec2 n = vec2(p.x / uView.x, y * 2. - 1.);
  float vy = .1;
  gl_Position = vec4(n.x, (n.y - vy) + vy * w, 0., w);
}`;

const NOISE = `
uniform sampler2D uNoise;
uniform float uT;
// Film grain, and enough of it to keep the evening sky from showing steps.
float grain(){ return texture(uNoise, gl_FragCoord.xy / 256. + fract(floor(uT * 12.) * vec2(.37, .71))).r - .5; }
`;

// A layer of the photo, lit for the moment.
export const FS_PHOTO = `#version 300 es
precision highp float;
in vec2 vUv;
in vec2 vP;
in vec2 vL;
out vec4 o;
uniform sampler2D uPic;
uniform sampler2D uMap;
uniform vec4 uAt;
uniform vec3 uGain;
uniform vec3 uFill;
uniform vec3 uAir;
uniform vec3 uLamp;
uniform vec3 uSkyLow;
uniform vec3 uSkyHigh;
uniform vec3 uShine;
uniform vec4 uSun;
uniform vec4 uTone;
uniform vec4 uHaze;
uniform vec4 uLights;
uniform vec3 uMist;
uniform float uFoldN;
uniform vec2 uCam;
uniform float uDepthK;
${NOISE}
void main(){
  // Where this is in the whole photo: how near, whether it is a building, whether it is water.
  vec2 m = uAt.xy + max(vUv, vec2(0.)) * uAt.zw;
  vec3 k = texture(uMap, vec2(m.x, 1. - m.y)).rgb;
  vec2 uv = vUv;
  float wet = k.b * uLights.w;
  if (wet > .01) {
    // Water never lies quite still.
    float deep = 1. - smoothstep(0., .36, vP.y);
    vec2 r = texture(uNoise, vec2(vP.x * .55 + uT * .006, vP.y * (3.6 - 1.6 * deep) - uT * .011)).gb + texture(uNoise, vec2(vP.x * .9 - uT * .008, vP.y * (6. - 2. * deep) + uT * .009)).gb - 1.;
    uv += r * vec2(.006, .0035) * (.25 + deep) * wet / max(vec2(.2), uAt.zw);
  }
  vec4 t = texture(uPic, vec2(uv.x, 1. - uv.y));
  if (t.a < .06) discard;
  vec3 c = t.rgb / t.a;
  c *= c;
  float y = dot(c, vec3(.3, .59, .11));
  c = mix(vec3(y), c, uTone.x);
  // More or less contrast, held at a middle grey.
  c = .18 * pow(max(c, 0.) / .18, vec3(uTone.y));
  vec3 own = c;
  c = c * uGain + uFill * y;
  if (wet > .01) {
    // Water shows the sky it lies under, broken up by its own ripples.
    float up = clamp((.42 - vP.y) * 2.2, 0., 1.);
    vec3 sky = mix(uSkyLow, uSkyHigh, up * .8);
    float rip = clamp(y * 3.2, .25, 1.5);
    c = mix(c, sky * rip, wet * uTone.w);
    float dx = (vP.x - uSun.x) / (.05 + .34 * up);
    float sp = texture(uNoise, vec2(vP.x * 2.3 + uT * .02, vP.y * 11. - uT * .05)).r * .6 + texture(uNoise, vec2(vP.x * 4.1 - uT * .03, vP.y * 19. + uT * .04)).r * .4;
    c += uShine * exp(-dx * dx) * smoothstep(.56, .74, sp) * wet * uSun.w;
  }
  // Air between you and it.
  float far = 1. - k.r;
  float hz = clamp(uHaze.x + uHaze.y * far * far, 0., .96);
  c = mix(c, uAir, hz);
  c = mix(c, uAir, uMist.x * smoothstep(uMist.y, uMist.z, vP.y));
  // After dark, buildings are lit from the ground up.
  float on = uLights.x * k.g;
  if (on > .003) {
    float rise = exp(-max(vL.y - uLights.z, 0.) * 3.4);
    float pool = .75 + .5 * texture(uNoise, vec2(vL.x * 1.3, .2)).g;
    vec3 stone = mix(vec3(dot(own, vec3(.3, .59, .11))), own, .66);
    c += stone * uLamp * on * uLights.y * (.22 + 1.5 * rise * pool);
    // Where the lamps are too much for pale stone, red would clip first and the others catch up: yellow, and green where it fades into the ground. It stays warm.
    vec3 held = min(c, vec3(1.1));
    held.g = min(held.g, held.r * .87);
    held.b = min(held.b, held.g * .84);
    c = mix(c, held, smoothstep(.7, 1.1, max(c.r, c.g)) * smoothstep(0., .15, on));
  }
  // A shoulder for the brightest parts, as on film.
  c = c * (1. + c * .06) / (1. + c * .16);
  c *= 1. - .5 * uFoldN;
  c = sqrt(max(c, 0.)) + grain() * .016;
  // Cutting a photo out leaves a breath of its old sky round the outlines. That goes; anything more solid stays as it is.
  o = vec4(c, 1.) * t.a * smoothstep(.06, .26, t.a);
}`;

// The sky over the place: its colour for the hour, real clouds, sun or moon, stars.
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
uniform sampler2D uCloud;
uniform sampler2D uMoon;
uniform vec4 uClouds;
uniform vec3 uCloudLit;
uniform vec3 uCloudLow;
uniform vec4 uCloudAt;
${NOISE}
float hash(vec2 p){ p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
void main(){
  vec2 p = vP;
  float y = clamp((p.y - uSky.w) / (1. - uSky.w), 0., 1.);
  // Pale low down, then quickly the colour of the open sky.
  float u = 1. - exp(-y * 3.4);
  vec3 c = u < .62 ? mix(uHor, uMidC, smoothstep(0., 1., u / .62)) : mix(uMidC, uTop, smoothstep(0., 1., (u - .62) / .36));
  c *= c;
  vec2 q = p - uSun.xy;
  float d = length(q);
  vec3 near = uNear * uNear;
  float day = 1. - step(.5, uSun.w);
  float halo = (exp(-d * 3.6) * .42 + exp(-d * 11.) * .5) * day;
  // Light spreads along the horizon more than upwards, and stays there a while after the sun has gone.
  vec2 low = vec2((p.x - uSun.x * day) * .55, max(p.y - uSky.w, 0.) * 2.6);
  halo += exp(-length(low) * 3.) * mix(.5, .3, day) * (1. - smoothstep(0., .5, (uSun.y - uSky.w) * day));
  c = mix(c, near, clamp(halo * uSky.x, 0., .92));
  if (uSky.z > 0.) {
    vec2 g = p * 26. + 7.;
    vec2 id = floor(g);
    float h = hash(id);
    vec2 at = vec2(hash(id + 3.1), hash(id + 8.7)) * .8 + .1;
    float mag = pow(hash(id + 1.7), 5.);
    float s = length(fract(g) - at);
    float star = exp(-s * s * mix(900., 260., mag)) * mix(.16, 1., mag) * step(.42, h);
    float tw = .8 + .2 * sin(uT * (1. + h * 2.) + h * 40.);
    c += mix(vec3(.72, .82, 1.), vec3(1., .9, .76), hash(id + 5.5)) * star * tw * uSky.z * smoothstep(uSky.w + .08, uSky.w + .4, p.y);
  }
  // Clouds, from photographs: how thick, and how bright.
  float veil = 0.;
  if (uClouds.x > .002) {
    vec2 cu = vec2((p.x + uCam.x * .006) * uCloudAt.x + uCloudAt.y + uT * uClouds.w, (p.y - uSky.w) * uCloudAt.z + uCloudAt.w);
    float above = p.y - uSky.w;
    if (above > 0.) {
      vec3 k = texture(uCloud, vec2(cu.x, 1. - min(cu.y, uCloudAt.w + .325))).rgb;
      float a = smoothstep(uClouds.y, 1., k.r) * uClouds.x * smoothstep(0., .1, above);
      vec3 lit = mix(uCloudLow, uCloudLit, k.g);
      lit = mix(lit, near * 1.15, clamp(halo * uSky.x * .8, 0., .8) * (1. - uClouds.z));
      veil = clamp(a, 0., 1.);
      c = mix(c, lit, veil);
    }
  }
  // Sun or moon, dimmed by the cloud in front of it.
  float r = uSun.z, thin = (1. - veil * .72) * (1. - smoothstep(.2, .5, uClouds.z));
  if (uSun.w > .5) {
    vec2 m = q / r;
    float in_ = 1. - smoothstep(1. - fwidth(d) / r * 1.4, 1., length(m));
    if (in_ > 0.) {
      float lim = sqrt(max(0., 1. - m.y * m.y));
      float ph = uPhase * 2.;
      float term = lim * cos(uPhase * 6.28318);
      float lit = ph < 1. ? smoothstep(-.16, .16, m.x - term) : smoothstep(-.16, .16, -term - m.x);
      float face = texture(uMoon, vec2(m.x, -m.y) * .5 + .5).r;
      c = mix(c, uDisc * (.18 + .92 * face * face) * (.04 + .96 * lit) + c * .5 * (1. - lit), in_ * thin);
    }
    float e = max(d - r, 0.);
    c += vec3(.30, .42, .66) * (exp(-e * 30.) * .5 + exp(-e * 8.) * .13) * (.3 + .7 * (1. - abs(uPhase * 2. - 1.))) * (1. - in_) * min(1., thin * 1.3);
  } else {
    // Low down you can look at it; high up it is only a blaze.
    float disc = 1. - smoothstep(r * mix(.35, .86, uSky.y), r * mix(1.5, 1.1, uSky.y), d);
    c += uDisc * disc * 1.5 * thin;
    c += uDisc * (exp(-d / (r * 1.5)) * .85 + exp(-d / (r * 5.)) * .3 + exp(-d / (r * 15.)) * .1) * uSky.x * (.35 + .65 * thin);
  }
  c = sqrt(max(c, 0.)) + grain() * .018;
  o = vec4(c, 1.);
}`;

// Windows with a light on: little glows that belong to a layer and move and fold with it.
export const VS_LAMP = `#version 300 es
in vec2 aP;
in vec4 aC;
uniform vec4 uBox;
uniform vec2 uView;
uniform vec2 uOff;
uniform float uScale;
uniform float uFold;
uniform float uHinge;
uniform vec2 uSize;
out vec2 vS;
out float vOrder;
void main(){
  vS = aP;
  vOrder = aC.w;
  vec2 p = mix(uBox.xy, uBox.zw, aC.xy) + aP * max(aC.z * uSize.x, uSize.y);
  p = (p - vec2(0., .42)) * uScale + vec2(0., .42) + uOff;
  float h = p.y - uHinge;
  float w = 1. + .7 * max(h, -.06) * sin(uFold);
  float y = uHinge + h * cos(uFold);
  float vy = .1;
  gl_Position = vec4(p.x / uView.x, (y * 2. - 1. - vy) + vy * w, 0., w);
}`;
export const FS_LAMP = `#version 300 es
precision mediump float;
in vec2 vS;
in float vOrder;
uniform vec3 uLamp;
uniform vec2 uOn;
uniform float uT;
out vec4 o;
void main(){
  float d = length(vS);
  // They come on one after another.
  float on = uOn.x * smoothstep(vOrder, vOrder + .05, uOn.y * 1.05);
  if (d > 1. || on < .01) discard;
  float seed = fract(vOrder * 57.31);
  // A bright pane, and its warmth on the air around it.
  float white = step(.86, seed);
  vec3 c = mix(vec3(1., .85, .58), vec3(.96, .98, 1.), white) * exp(-d * d * 30.) * 1.25;
  c += mix(uLamp * vec3(.6, .56, .5), vec3(.5, .55, .62), white) * exp(-d * 3.8) * .62 * (1. - smoothstep(.55, 1., d));
  // Added to what is there, not laid over it.
  o = vec4(c * on * (.4 + .6 * fract(seed * 7.7)) * (.95 + .05 * sin(uT * 1.6 + seed * 40.)), 0.);
}`;

// Lettering: clean, and a touch softer at the foot, where the haze is.
export const FS_WORDS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec2 vP;
in vec2 vL;
out vec4 o;
uniform sampler2D uPic;
uniform vec3 uInk;
uniform vec3 uAir;
uniform vec3 uFade;
uniform float uFoldN;
uniform float uA;
void main(){
  float a = texture(uPic, vec2(vUv.x, 1. - vUv.y)).r * uA;
  if (a < .004) discard;
  vec3 c = mix(uInk, uAir, uFade.x * (1. - smoothstep(uFade.y, uFade.z, vP.y)));
  c *= 1. - .35 * uFoldN;
  o = vec4(c, 1.) * a;
}`;

// Mist lying in a valley, or rolling through.
export const FS_MIST = `#version 300 es
precision highp float;
in vec2 vUv;
in vec2 vP;
in vec2 vL;
out vec4 o;
uniform vec3 uAir;
uniform vec4 uMistAt;
uniform float uSeed;
${NOISE}
void main(){
  float y = (vP.y - uMistAt.x) / uMistAt.y;
  float body = exp(-y * y * 2.2);
  vec2 q = vec2(vP.x * .34, vP.y * .9);
  float n = texture(uNoise, q + vec2(uT * .0042 + uSeed, uSeed * .7)).g * .62 + texture(uNoise, q * 2.3 + vec2(-uT * .0061, uSeed)).g * .38;
  float a = body * smoothstep(.34, .72, n) * uMistAt.z;
  if (a < .003) discard;
  o = vec4(sqrt(uAir), 1.) * clamp(a, 0., .95);
}`;

// Plain coloured shapes: birds far off, rain, snow.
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
