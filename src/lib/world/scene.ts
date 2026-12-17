// The 3D world on Home. In the middle floats your city's island, shaped like the land around it
// (see homes.ts): sea on the right side for coastal cities, the Ghats behind Mumbai and Pune, a river across
// the plains, lakes and boulders on the Deccan plateau, your city's skyline and a temple in the local style.
// Around it float small islands, one for each kind of trip (snow, hills, beaches, backwaters, desert, temples,
// cities). A little jet flies from your city to whichever kind of trip you type or look at, above a sea of clouds.
// Everything is built in code, with no model files.
import * as THREE from 'three';

import type { TripThemeName } from '@/theme/tokens';

import { type HomeLand, type TempleStyle } from './homes';
import { boulders, cloud, fort, houseboat, jet, palms, pines, roundTrees, shade, skyline, stars, temple, umbrellas } from './kit';
import { makeLand, palette, scatter, WATER } from './land';
import { bump, fbm, hash, ridge, smooth } from './noise';

export type Zone = Exclude<TripThemeName, 'plain'>;
export const ZONES: Zone[] = ['snow', 'hills', 'city', 'heritage', 'backwaters', 'beach', 'desert'];

const R = 7.5; // home island radius

// Where each trip island floats (x = east, y = up, z = toward you) and how big it is.
const ISLES: Record<Zone, { x: number; y: number; z: number; r: number; lift: number }> = {
  snow: { x: -6.0, y: 3.8, z: -10.5, r: 2.6, lift: 3.6 },
  hills: { x: 7.0, y: 2.2, z: -9.0, r: 2.4, lift: 2.2 },
  city: { x: 0.4, y: 5.8, z: -14.0, r: 2.0, lift: 2.6 },
  desert: { x: -10.0, y: 0.2, z: -1.0, r: 2.3, lift: 2.2 },
  heritage: { x: 10.0, y: -0.4, z: 0.6, r: 2.3, lift: 2.8 },
  beach: { x: -5.6, y: -5.0, z: 7.6, r: 2.4, lift: 2.0 },
  backwaters: { x: 5.4, y: -5.8, z: 7.4, r: 2.4, lift: 2.0 },
};

// ---------- your city's island ----------
function homeShape(L: HomeLand) {
  const axis = L.sea === 'west' ? [-1, 0] : L.sea === 'east' ? [1, 0] : L.sea === 'south' ? [0, 1] : null;
  const seaU = (x: number, z: number) => (axis ? x * axis[0] + z * axis[1] : -99);
  const riverD = (x: number, z: number) => (L.river === 'ns' ? x - (0.9 + Math.sin(z * 0.45) * 1.3) : L.river === 'ew' ? z - (1.6 + Math.sin(x * 0.4) * 1.1) : 99);
  const ridgeX = L.sea === 'west' ? 3.0 : L.sea === 'east' ? -3.0 : 2.6;

  const height = (x: number, z: number) => {
    const r = Math.hypot(x, z);
    const edge = Math.max(0, Math.min(1, (R - r) / 1.2));
    let h = L.relief === 'flat' ? 0.72 + 0.1 * fbm(x * 0.4, z * 0.4) : 0.75 + 0.22 * fbm(x * 0.5, z * 0.5);
    if (L.relief === 'ghats') h += ridge(x - ridgeX - Math.sin(z * 0.6) * 0.6, 2.0) * (1.2 + 0.9 * fbm(z * 0.7 + 4, x * 0.3));
    if (L.relief === 'plateau') h += 0.28 * fbm(x * 0.9 + 7, z * 0.9);
    if (L.relief === 'hills') h += bump(x, z, -2.8, -2.4, 4.5) * 1.15 + bump(x, z, 3.0, -3.2, 3.5) * 0.95 + bump(x, z, -3.6, 2.8, 2.6) * 0.75;
    if (L.river) h -= ridge(riverD(x, z), 0.22) * 0.95;
    if (L.lakes) h -= bump(x, z, -2.6, 2.0, 1.4) * 0.9 + bump(x, z, 2.2, 3.0, 0.9) * 0.8 + bump(x, z, -0.6, -3.6, 0.8) * 0.75;
    if (L.canals) h -= ridge(z - 1.0 - Math.sin(x * 0.9) * 0.6, 0.1) * 0.9 + ridge(x + 2.2 - Math.sin(z * 0.8) * 0.5, 0.1) * 0.9;
    // The sea side slopes down through a beach into open water.
    const u = seaU(x, z);
    if (axis) {
      const k = smooth(R * 0.02, R * 0.42, u + (fbm(z * 0.6, x * 0.6) - 0.5) * 1.2);
      h = h * (1 - k) + (WATER - 0.55) * k;
    }
    const rim = 0.5 - (axis ? 0.95 * smooth(-R * 0.1, R * 0.4, u) : 0) - (L.river ? 0.8 * ridge(riverD(x, z), 0.35) : 0);
    return h * edge + (1 - edge) * rim;
  };
  // Where the city sits: on the coast for seaside cities, otherwise near the middle.
  const city = axis ? { x: -axis[0] * 0.9 + axis[1] * 0.6, z: -axis[1] * 0.9 + axis[0] * -0.4 } : { x: 0.7, z: 0.6 };
  return { height, city, axis, seaU, riverD };
}

function homeIsland(L: HomeLand, dark: boolean) {
  const p = palette(dark);
  const shape = homeShape(L);
  const { height, city } = shape;
  const colour = (x: number, z: number, h: number, slope: number) => {
    if (h < WATER + 0.12) return p.sand;
    if (h > 2.4 && slope < 1) return p.rock;
    if (slope > 1.1) return p.rock;
    if (Math.hypot(x - city.x, z - city.z) < 1.7) return p.town;
    if (L.dry) return fbm(x * 1.2, z * 1.2) > 0.55 ? p.dune : p.dry;
    if (L.relief === 'ghats' && h > 1.4) return p.deep;
    return fbm(x * 1.5, z * 1.5) > 0.6 ? p.deep : p.grass;
  };
  const land = makeLand({ radius: R, segments: 96, height, colour, depth: 6.5, water: true, pal: p, seed: 1 });
  const g = land.group;
  const onLand = (x: number, z: number) => height(x, z) > WATER + 0.12;

  const town = skyline(L.skyline, dark, (x, z) => (onLand(x, z) ? height(x, z) : -50), city.x, city.z, [1.0, 1.4, 1.7][L.skyline - 1]);
  // Drop towers that would stand in the water.
  town.children.forEach((m) => {
    if (m.position.y < -20) m.visible = false;
  });
  g.add(town);

  // The local temple, a little way inland from the city.
  let tx = city.x + (shape.axis ? -shape.axis[0] * 2.4 : -2.6);
  let tz = city.z + (shape.axis ? -shape.axis[1] * 2.0 + 1.4 : 1.6);
  for (let i = 0; i < 8 && !onLand(tx, tz); i++) {
    tx *= 0.8;
    tz *= 0.8;
  }
  const t = temple(L.temple, 0.95);
  t.position.set(tx, height(tx, tz) - 0.04, tz);
  t.rotation.y = L.temple === 'dravida' ? 0.3 : -0.2;
  g.add(t);
  if (L.fort) {
    const fx = -2.8;
    const fz = -2.6;
    const f = fort(0.75);
    f.position.set(fx, height(fx, fz) - 0.05, fz);
    f.rotation.y = 0.5;
    g.add(f);
  }

  // Greenery: forests on the Ghats, rain trees on the plains and plateau, palms along the coast.
  const near = (cx: number, cz: number, s: number, n: number, lo: number, hi: number, seed: number) =>
    scatter(height, R, n, cx, cz, s, lo, hi, seed, hash).filter(([x, , z]) => Math.hypot(x - city.x, z - city.z) > 1.8 && Math.hypot(x - tx, z - tz) > 1.1);
  if (L.relief === 'ghats') g.add(pines(near(L.sea === 'east' ? -2.8 : 2.8, 0, 4.5, 60, 1.2, 3.2, 11), dark));
  g.add(roundTrees(near(0, 0, R - 0.6, L.dry ? 14 : 46, WATER + 0.3, 2.0, 23), dark));
  if (L.sea || L.canals) g.add(palms(near(0, 0, R - 0.4, 34, WATER + 0.04, WATER + 0.6, 41), dark));
  if (L.relief === 'plateau') g.add(boulders(near(0, 0, R - 0.8, 18, WATER + 0.3, 2.2, 53)));
  if (L.canals) {
    const b = houseboat();
    b.position.set(-2.2, WATER, 1.0);
    g.add(b);
  }
  return { group: g, shape, height, cityTop: new THREE.Vector3(city.x, height(city.x, city.z) + [1.4, 2.0, 3.0][L.skyline - 1], city.z), city };
}

// ---------- the trip islands ----------
function isle(zone: Zone, dark: boolean, homeTemple: TempleStyle) {
  const p = palette(dark);
  const r = ISLES[zone].r;
  const edge = (x: number, z: number) => Math.max(0, Math.min(1, (r - Math.hypot(x, z)) / 0.6));
  let height = (x: number, z: number) => (0.65 + 0.15 * fbm(x + 3, z)) * edge(x, z) + (1 - edge(x, z)) * 0.45;
  let colour = (_x: number, _z: number, h: number, slope: number): THREE.Color => (h < WATER + 0.1 ? p.sand : slope > 1.1 ? p.rock : p.grass);
  let water = false;
  const extras: THREE.Object3D[] = [];
  const seed = ZONES.indexOf(zone) * 17 + 5;

  if (zone === 'snow') {
    height = (x, z) => (0.6 + bump(x, z, 0, -0.2, 1.6) * 3.0 * (0.8 + 0.5 * fbm(x * 2, z * 2)) + bump(x, z, 1.1, 0.6, 0.6) * 1.2) * edge(x, z) + (1 - edge(x, z)) * 0.5;
    colour = (_x, _z, h, slope) => (h > 1.7 && slope < 1.15 ? p.snow : h > 1.0 || slope > 1.0 ? p.rock : p.grass);
  }
  if (zone === 'hills') {
    height = (x, z) => (0.75 + 0.55 * (Math.sin(x * 1.6) * Math.cos(z * 1.3) + 1) * 0.5 + 0.3 * fbm(x, z)) * edge(x, z) + (1 - edge(x, z)) * 0.5;
    colour = (x, z, _h, slope) => (slope > 1.1 ? p.rock : Math.sin((x + z) * 5) > 0.2 ? p.deep : p.grass); // tea rows
  }
  if (zone === 'desert') {
    height = (x, z) => (0.6 + 0.28 * Math.sin(x * 2.4 + z * 0.9) * (0.6 + fbm(x, z))) * edge(x, z) + (1 - edge(x, z)) * 0.45;
    colour = (x, z) => (fbm(x * 2, z * 2) > 0.5 ? p.dune : p.dry);
  }
  if (zone === 'beach') {
    water = true;
    height = (x, z) => (0.75 - smooth(-0.6, 1.4, z + Math.sin(x * 1.4) * 0.3) * 1.0) * edge(x, z) + (1 - edge(x, z)) * (0.45 - 0.5 * smooth(-0.2, 1.0, z));
    colour = (_x, _z, h) => (h < WATER + 0.25 ? p.sand : p.grass);
  }
  if (zone === 'backwaters') {
    water = true;
    height = (x, z) => (0.7 - ridge(z - Math.sin(x * 1.3) * 0.5, 0.28) * 0.75) * edge(x, z) + (1 - edge(x, z)) * 0.45;
    colour = (_x, _z, h) => (h < WATER + 0.12 ? p.sand : p.grass);
  }
  const land = makeLand({ radius: r, segments: 36, height, colour, depth: r * 1.5, water, pal: p, seed });
  const g = land.group;
  const pick = (n: number, lo: number, hi: number, s: number) => scatter(height, r, n, 0, 0, r - 0.3, lo, hi, seed + s, hash);

  if (zone === 'snow') extras.push(pines(pick(10, 0.5, 1.0, 1), dark, 0.8));
  if (zone === 'hills') extras.push(pines(pick(14, 0.7, 2.0, 1), dark, 0.8));
  if (zone === 'desert') {
    const f = fort(0.62);
    f.position.set(0.1, height(0.1, 0) - 0.05, 0);
    f.rotation.y = 0.4;
    extras.push(f);
  }
  if (zone === 'beach') {
    extras.push(palms(pick(9, WATER + 0.05, 0.9, 1), dark, 0.9));
    extras.push(umbrellas(pick(4, WATER + 0.05, WATER + 0.3, 2)));
  }
  if (zone === 'backwaters') {
    extras.push(palms(pick(14, WATER + 0.05, 0.9, 1), dark, 0.85));
    const b = houseboat();
    b.position.set(0.2, WATER, Math.sin(0.2 * 1.3) * 0.5);
    b.name = 'boat';
    extras.push(b);
  }
  if (zone === 'heritage') {
    // A different temple style from the one at home: mix and match.
    const style: TempleStyle = homeTemple === 'dravida' ? 'nagara' : 'dravida';
    const t = temple(style, 0.8);
    t.position.set(0, height(0, 0) - 0.04, -0.2);
    t.rotation.y = 0.35;
    extras.push(t);
    const small = temple(homeTemple === 'dome' ? 'nagara' : 'dome', 0.38);
    small.position.set(1.2, height(1.2, 1.0) - 0.03, 1.0);
    extras.push(small);
    extras.push(roundTrees(pick(6, 0.5, 1.2, 3), dark, 0.8));
  }
  if (zone === 'city') extras.push(skyline(2, dark, height, 0, 0, 1.3));
  extras.forEach((e) => g.add(e));
  return { group: g, height, top: Math.max(height(0, 0), WATER) };
}

// ---------- the running scene ----------
export type WorldOptions = {
  canvas: HTMLCanvasElement;
  dark: boolean;
  land: HomeLand;
  icons: Partial<Record<Zone, string>>;
  quality: 'high' | 'low';
  still: boolean;
};

export type World = {
  focus(z: Zone | null): void;
  scroll(p: number): void;
  drag(dx: number): void;
  resize(w: number, h: number): void;
  anchors(): Record<Zone | 'home', { x: number; y: number }>;
  heading(): Zone;
  onFrame(fn: () => void): void;
  dispose(): void;
};

export function createWorld(o: WorldOptions): World {
  const renderer = new THREE.WebGLRenderer({ canvas: o.canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(o.quality === 'high' ? Math.min(2, window.devicePixelRatio || 1) : 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = o.dark ? 1.0 : 1.08;
  renderer.shadowMap.enabled = o.quality === 'high';
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const fog = new THREE.Fog(o.dark ? '#0b1220' : '#f3efe6', 60, 120);
  scene.fog = fog;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 300);

  scene.add(new THREE.HemisphereLight(o.dark ? '#8094cc' : '#dceaff', o.dark ? '#2a2018' : '#b49a7a', 1.15));
  const sun = new THREE.DirectionalLight(o.dark ? '#c8d4ff' : '#fff1d6', o.dark ? 1.25 : 2.4);
  sun.position.set(-14, 20, 10);
  sun.castShadow = o.quality === 'high';
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera as THREE.OrthographicCamera;
  sc.left = sc.bottom = -16;
  sc.right = sc.top = 16;
  sc.near = 1;
  sc.far = 80;
  sun.shadow.bias = -0.0008;
  scene.add(sun);
  if (o.dark) scene.add(stars());

  const world = new THREE.Group();
  scene.add(world);
  const home = homeIsland(o.land, o.dark);
  world.add(home.group);
  if (o.dark) {
    const glow = new THREE.PointLight('#ffb35c', 10, 7, 1.4);
    glow.position.set(home.city.x, 2.4, home.city.z);
    world.add(glow);
  }

  // Your city's pin.
  const pinMat = new THREE.MeshStandardMaterial({ color: '#f2a03d', roughness: 0.4, emissive: '#f2a03d', emissiveIntensity: o.dark ? 0.6 : 0.15 });
  const pin = new THREE.Group();
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), pinMat);
  head.position.y = 0.7;
  const stem = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.55, 10), pinMat);
  stem.rotation.x = Math.PI;
  stem.position.y = 0.4;
  pin.add(head, stem);
  pin.position.copy(home.cityTop);
  world.add(shade(pin));

  // The trip islands, each bobbing gently, with its 3D icon floating above.
  const isles: Partial<Record<Zone, { g: THREE.Group; base: number; top: number; sprite?: THREE.Sprite }>> = {};
  const loader = new THREE.TextureLoader();
  for (const z of ZONES) {
    const at = ISLES[z];
    const it = isle(z, o.dark, o.land.temple);
    it.group.position.set(at.x, at.y, at.z);
    it.group.rotation.y = hash(at.x, at.z) * Math.PI * 2;
    world.add(it.group);
    let sprite: THREE.Sprite | undefined;
    const url = o.icons[z];
    if (url) {
      const tex = loader.load(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
      sprite.scale.setScalar(1.5);
      world.add(sprite);
    }
    isles[z] = { g: it.group, base: at.y, top: it.top, sprite };
  }

  // Clouds drifting around, and a sea of clouds below everything.
  const clouds: { g: THREE.Group; a: number; r: number; y: number; v: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const c = cloud(i + 1, o.dark, 0.8 + hash(i, 66) * 0.6);
    const it = { g: c, a: (i / 7) * Math.PI * 2 + 0.4, r: 12 + hash(i, 33) * 6, y: 3 + hash(i, 44) * 5, v: 0.015 + hash(i, 55) * 0.025 };
    scene.add(c);
    clouds.push(it);
  }
  const under = new THREE.Group();
  for (let i = 0; i < 34; i++) {
    const a = hash(i, 101) * Math.PI * 2;
    const rr = Math.sqrt(hash(101, i)) * 22;
    const c = cloud(i + 50, o.dark, 2.2 + hash(i, 7) * 1.6, 0.85);
    c.position.set(Math.cos(a) * rr, -10.5 + hash(i, 9) * 1.6, Math.sin(a) * rr);
    under.add(c);
  }
  scene.add(under);

  // ---- the jet ----
  const plane = jet();
  plane.scale.setScalar(1.15);
  world.add(plane);
  const trailN = 70;
  const trailPos = new Float32Array(trailN * 3);
  const trailCol = new Float32Array(trailN * 4);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 4));
  const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }));
  trail.frustumCulled = false;
  world.add(trail);

  const tourOrder: Zone[] = ['beach', 'snow', 'heritage', 'backwaters', 'desert', 'hills', 'city'];
  let tour = 0;
  let target: Zone | null = null;
  let dest: Zone = 'beach';
  const homeAir = home.cityTop.clone().add(new THREE.Vector3(0, 1.0, 0));
  const isleAir = (z: Zone) => {
    const it = isles[z]!;
    return new THREE.Vector3(it.g.position.x, it.base + it.top + ISLES[z].lift, it.g.position.z);
  };
  let atHome = false;
  let curve = new THREE.QuadraticBezierCurve3(homeAir.clone(), homeAir.clone().lerp(isleAir('beach'), 0.5).add(new THREE.Vector3(0, 3, 0)), isleAir('beach'));
  let legT = 0;
  let legDur = 4;
  let circling = 0;
  const nextLeg = () => {
    const from = curve.getPoint(1);
    // Out to a trip island, back home, out to the next.
    let to: THREE.Vector3;
    if (target) {
      dest = target;
      to = isleAir(target);
      atHome = false;
    } else if (!atHome) {
      to = homeAir.clone();
      atHome = true;
    } else {
      dest = tourOrder[++tour % tourOrder.length];
      to = isleAir(dest);
      atHome = false;
    }
    const mid = from.clone().lerp(to, 0.5);
    mid.y = Math.max(from.y, to.y) + 1.5 + from.distanceTo(to) * 0.18;
    curve = new THREE.QuadraticBezierCurve3(from, mid, to);
    legT = 0;
    legDur = 1.6 + from.distanceTo(to) * 0.22;
    circling = 0;
  };
  const tmp = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const camDir = new THREE.Vector3();
  let trailFill = 0;

  // ---- camera ----
  let az = -0.5;
  let azVel = 0;
  const el = 0.34;
  let scrollP = 0;
  let w = 1;
  let h = 1;
  const camTarget = new THREE.Vector3();
  const placeCamera = () => {
    const aspect = w / h;
    const halfV = THREE.MathUtils.degToRad(camera.fov / 2);
    const halfH = Math.atan(Math.tan(halfV) * aspect);
    const byWidth = 12.6 / Math.tan(halfH);
    const byHeight = 12 / Math.tan(halfV);
    const dist = Math.max(byWidth, byHeight) * (1 - scrollP * 0.28);
    fog.near = dist * 1.0;
    fog.far = dist * 2.2;
    const e = el + scrollP * 0.3;
    camera.position.set(Math.sin(az) * Math.cos(e) * dist, Math.sin(e) * dist, Math.cos(az) * Math.cos(e) * dist);
    camTarget.set(0, -1.2 - scrollP * 3, 0);
    camera.lookAt(camTarget);
    camera.setViewOffset(w, h, 0, -h * 0.08, w, h);
  };

  let last = performance.now();
  let clock = 0;
  const frameFns: (() => void)[] = [];
  let running = true;
  let raf = 0;
  let visible = true;

  const step = (dt: number) => {
    clock += dt;
    az += azVel * dt + (o.still ? 0 : dt * 0.04);
    azVel *= Math.pow(0.04, dt);
    if (legT < 1) {
      legT = Math.min(1, legT + dt / legDur);
      const e = legT < 0.5 ? 2 * legT * legT : 1 - Math.pow(-2 * legT + 2, 2) / 2;
      curve.getPoint(e, tmp);
      curve.getPoint(Math.min(1, e + 0.02), ahead);
      if (e >= 0.98) ahead.copy(tmp).add(curve.getTangent(1));
    } else {
      circling += dt;
      const end = curve.getPoint(1);
      const a = circling * 1.2;
      const rr = atHome ? 0.9 : 1.3;
      tmp.set(end.x + Math.sin(a) * rr, end.y + Math.sin(a * 2) * 0.06, end.z + (Math.cos(a) - 1) * rr);
      ahead.set(end.x + Math.sin(a + 0.1) * rr, tmp.y, end.z + (Math.cos(a + 0.1) - 1) * rr);
      if (circling > (target && !atHome ? 1e9 : atHome ? 1.2 : 2.6)) nextLeg();
    }
    plane.position.copy(tmp);
    plane.lookAt(ahead);
    plane.rotateZ(legT < 1 ? Math.sin(clock * 1.3) * 0.12 : -0.45);
    for (let i = trailN - 1; i > 0; i--) trailPos.copyWithin(i * 3, (i - 1) * 3, i * 3);
    trailPos.set([tmp.x, tmp.y - 0.02, tmp.z], 0);
    trailFill = Math.min(trailN, trailFill + 1);
    for (let i = 0; i < trailN; i++) {
      const f = i < trailFill ? 1 - i / trailN : 0;
      trailCol.set(o.dark ? [0.75, 0.85, 1, f * 0.7] : [1, 1, 1, f * 0.95], i * 4);
    }
    (trailGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (trailGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;

    for (const z of ZONES) {
      const it = isles[z]!;
      const on = target === z;
      it.g.position.y = it.base + Math.sin(clock * 0.6 + it.base) * 0.18;
      if (it.sprite) {
        const want = on ? 2.3 : 1.5;
        it.sprite.scale.setScalar(it.sprite.scale.x + (want - it.sprite.scale.x) * Math.min(1, dt * 6));
        it.sprite.position.set(it.g.position.x, it.g.position.y + it.top + ISLES[z].lift + 1.1 + Math.sin(clock * 1.4 + it.base) * 0.1 + (on ? 0.3 : 0), it.g.position.z);
      }
      const boat = it.g.getObjectByName('boat');
      if (boat) boat.position.y = WATER + Math.sin(clock * 1.6) * 0.03;
    }
    for (const c of clouds) {
      c.a += c.v * dt;
      c.g.position.set(Math.cos(c.a) * c.r, c.y + Math.sin(clock * 0.3 + c.r) * 0.2, Math.sin(c.a) * c.r);
      // Fade out while passing between you and the islands.
      camera.getWorldDirection(camDir);
      const front = -(c.g.position.x * camDir.x + c.g.position.z * camDir.z) / c.r;
      const op = (o.dark ? 0.35 : 0.92) * (1 - smooth(0.1, 0.6, front));
      for (const sp of c.g.children) (sp as THREE.Sprite).material.opacity = op;
    }
    under.rotation.y += dt * 0.01;
    head.position.y = 0.7 + Math.sin(clock * 2.2) * 0.06;
    placeCamera();
  };

  const draw = () => {
    renderer.render(scene, camera);
    for (const f of frameFns) f();
  };
  const loop = (now: number) => {
    raf = 0;
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    step(dt);
    draw();
    if (visible && !o.still) raf = requestAnimationFrame(loop);
  };
  const kick = () => {
    if (!raf && running) {
      last = performance.now();
      raf = requestAnimationFrame(loop);
    }
  };
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting && document.visibilityState === 'visible';
    if (visible) kick();
  });
  io.observe(o.canvas);
  const onVis = () => {
    visible = document.visibilityState === 'visible';
    if (visible) kick();
  };
  document.addEventListener('visibilitychange', onVis);

  legT = 0.45;
  step(0.016);
  draw();
  kick();

  const proj = new THREE.Vector3();
  const tmpA = new THREE.Vector3();
  return {
    focus(z) {
      if (z === target) return;
      target = z;
      if (z) nextLeg();
      if (o.still) {
        legT = 0.999;
        step(0.016);
        draw();
      }
      kick();
    },
    scroll(v) {
      if (o.still) return;
      scrollP = Math.max(0, Math.min(1, v));
    },
    drag(dx) {
      azVel = Math.max(-3, Math.min(3, azVel - dx * 0.012));
      az -= dx * 0.006;
      kick();
      if (o.still) {
        placeCamera();
        draw();
      }
    },
    resize(nw, nh) {
      w = Math.max(1, nw);
      h = Math.max(1, nh);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      placeCamera();
      draw();
    },
    anchors() {
      const out = {} as Record<Zone | 'home', { x: number; y: number }>;
      const put = (k: Zone | 'home', v: THREE.Vector3) => {
        proj.copy(v).project(camera);
        out[k] = { x: ((proj.x + 1) / 2) * w, y: ((1 - proj.y) / 2) * h };
      };
      for (const z of ZONES) {
        const it = isles[z]!;
        put(z, tmpA.set(it.g.position.x, it.g.position.y + it.top + ISLES[z].lift + 0.25, it.g.position.z));
      }
      put('home', tmpA.copy(pin.position).add(new THREE.Vector3(0, 1.05, 0)));
      return out;
    },
    heading() {
      return dest;
    },
    onFrame(fn) {
      frameFns.push(fn);
    },
    dispose() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      scene.traverse((m) => {
        const mesh = m as THREE.Mesh;
        mesh.geometry?.dispose?.();
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose());
      });
      renderer.dispose();
    },
  };
}
