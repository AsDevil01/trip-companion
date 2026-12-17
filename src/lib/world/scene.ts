// The 3D travel island on Home: a made-up low-poly world (not a map), with one corner for each kind of trip —
// snow peaks, coffee hills, backwaters, beach, desert fort, temple town and city — a plane that flies
// from your city to whichever kind of trip you're looking at, drifting clouds, and the 3D icons floating above.
// Everything is built in code (no model files), so the whole scene is one ~170 KB zipped library plus this file.
import * as THREE from 'three';

import type { TripThemeName } from '@/theme/tokens';

export type Zone = Exclude<TripThemeName, 'plain'>;
export const ZONES: Zone[] = ['snow', 'hills', 'city', 'heritage', 'backwaters', 'beach', 'desert'];

// Where each kind of trip sits on the island (x = east, z = south), and the icon that floats over it.
export const ZONE_AT: Record<Zone, { x: number; z: number; icon: string; label: string }> = {
  snow: { x: -0.5, z: -6.2, icon: 'mountain', label: 'Snow peaks' },
  hills: { x: 3.6, z: 2.6, icon: 'tree', label: 'Hills and coffee' },
  city: { x: 5.2, z: -2.4, icon: 'hotel', label: 'City breaks' },
  heritage: { x: -0.6, z: 0.2, icon: 'temple', label: 'Temples and ruins' },
  backwaters: { x: -0.2, z: 5.6, icon: 'palm', label: 'Backwaters' },
  beach: { x: -5.4, z: 4.2, icon: 'beach', label: 'Beaches' },
  desert: { x: -5.6, z: -2.2, icon: 'sun', label: 'Desert and forts' },
};
const HOME = { x: 2.2, z: -0.4 };

const R = 10; // island radius
const WATER = 0.32;

// ---- small deterministic noise, so the island looks the same for everyone ----
function hash(x: number, z: number) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise(x: number, z: number) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x: number, z: number) => noise(x, z) * 0.55 + noise(x * 2.1, z * 2.1) * 0.3 + noise(x * 4.3, z * 4.3) * 0.15;
const g = (x: number, z: number, cx: number, cz: number, s: number) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / s);

/** Height of the island's top at (x, z). */
export function heightAt(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const edge = Math.max(0, Math.min(1, (R - r) / 1.4)); // 0 at the rim, 1 inside
  let h = 0.7 + 0.25 * fbm(x * 0.5, z * 0.5);
  // Snow range across the north.
  const peaks = g(x, z, -2.2, -6.3, 3.2) * 3.2 + g(x, z, 0.8, -6.9, 2.4) * 3.8 + g(x, z, 3.2, -5.8, 2.6) * 2.5 + g(x, z, -4.6, -5.0, 2.4) * 2.0;
  h += peaks * (0.75 + 0.5 * fbm(x * 1.3, z * 1.3));
  // Rolling coffee hills in the south-east.
  h += g(x, z, 3.6, 2.8, 9) * (0.9 + 0.8 * Math.sin(x * 1.7) * Math.cos(z * 1.4));
  // Dunes in the west.
  h += g(x, z, -5.6, -2.2, 8) * 0.28 * Math.sin(x * 2.4 + z * 1.1);
  // Backwater channels and the beach bay sit below the water line.
  const lagoon = g(x, z, -0.4, 5.6, 2.2) * 0.9 + g(x, z, 1.4, 5.0, 1.2) * 0.6 + g(x, z, -1.9, 6.2, 1.0) * 0.6 + g(x, z, 0.1, 7.3, 0.9) * 0.8 + g(x, z, 0.3, 8.6, 0.8) * 0.9;
  const bay = g(x, z, -6.4, 5.4, 5.5) * 1.25;
  h -= lagoon + bay;
  // The rim lifts a little (the island's lip) except where the bay opens.
  h = h * edge + (1 - edge) * (0.55 - 0.3 * g(x, z, -6.6, 6.2, 6) - 0.45 * g(x, z, 0.3, 9.8, 1.4));
  return h;
}

function zoneOf(x: number, z: number): Zone | null {
  let best: Zone | null = null, bd = 9;
  for (const k of ZONES) {
    const d = Math.hypot(x - ZONE_AT[k].x, z - ZONE_AT[k].z);
    if (d < bd) {
      bd = d;
      best = k;
    }
  }
  return best;
}

type Palette = { sand: THREE.Color; grass: THREE.Color; deep: THREE.Color; rock: THREE.Color; snow: THREE.Color; dune: THREE.Color; town: THREE.Color; water: THREE.Color; sideTop: THREE.Color; side: THREE.Color };
const pal = (dark: boolean): Palette => ({
  sand: new THREE.Color(dark ? '#b49a6c' : '#ead6a6'),
  grass: new THREE.Color(dark ? '#4d7a46' : '#7fb46a'),
  deep: new THREE.Color(dark ? '#2f5a3a' : '#4f8a4c'),
  rock: new THREE.Color(dark ? '#6b6760' : '#8f877b'),
  snow: new THREE.Color('#f5f7fb'),
  dune: new THREE.Color(dark ? '#b8834a' : '#e3b273'),
  town: new THREE.Color(dark ? '#9c9486' : '#d3c9b6'),
  water: new THREE.Color(dark ? '#2b6fa8' : '#3d94c9'),
  sideTop: new THREE.Color(dark ? '#5a4632' : '#8a6a48'),
  side: new THREE.Color(dark ? '#3a3028' : '#5f4a37'),
});

function colourAt(x: number, z: number, h: number, p: Palette, slope: number): THREE.Color {
  if (h < WATER + 0.12) return p.sand;
  const zone = zoneOf(x, z);
  if (h > 2.3 && slope < 1.0) return p.snow;
  if (h > 1.75 || slope > 1.1) return p.rock;
  if (zone === 'desert') return p.dune;
  if (zone === 'beach' && h < 1.0) return p.sand;
  if (zone === 'city' || zone === 'heritage') return h > 1.1 ? p.grass : p.town;
  if (zone === 'hills') return fbm(x * 2, z * 2) > 0.5 ? p.deep : p.grass;
  return fbm(x * 1.5, z * 1.5) > 0.62 ? p.deep : p.grass;
}

// ---- builders ----
function terrain(p: Palette) {
  const N = 110;
  const geo = new THREE.PlaneGeometry(R * 2, R * 2, N, N);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > R) {
      x = (x / r) * R;
      z = (z / r) * R;
    }
    pos.setXYZ(i, x, heightAt(x, z), z);
  }
  const flat = geo.toNonIndexed();
  const fp = flat.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(fp.count * 3);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < fp.count; i += 3) {
    a.fromBufferAttribute(fp, i); b.fromBufferAttribute(fp, i + 1); c.fromBufferAttribute(fp, i + 2);
    n.subVectors(c, b).cross(new THREE.Vector3().subVectors(a, b)).normalize();
    const cx = (a.x + b.x + c.x) / 3, cz = (a.z + b.z + c.z) / 3, ch = (a.y + b.y + c.y) / 3;
    const k = colourAt(cx, cz, ch, p, Math.acos(Math.min(1, Math.abs(n.y)))).clone();
    k.offsetHSL(0, 0, (hash(cx * 3, cz * 3) - 0.5) * 0.05);
    for (let j = 0; j < 3; j++) col.set([k.r, k.g, k.b], (i + j) * 3);
  }
  flat.setAttribute('color', new THREE.BufferAttribute(col, 3));
  flat.computeVertexNormals();
  const mesh = new THREE.Mesh(flat, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92 }));
  mesh.receiveShadow = true;
  return mesh;
}

function underside(p: Palette) {
  // A cliff band, then a jagged cone of rock hanging below: the "floating island" look.
  const pts: THREE.Vector2[] = [];
  const steps = 18;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = 0.55 - t * 9.5;
    const w = R * (1 - Math.pow(t, 0.75)) * (0.97 + 0.04 * Math.sin(i * 2.3));
    pts.push(new THREE.Vector2(Math.max(0.05, w), y));
  }
  const geo = new THREE.LatheGeometry(pts, 56);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (y < 0.4) {
      const j = fbm(x * 0.7 + 3, z * 0.7 + y * 0.5) - 0.5;
      pos.setXYZ(i, x * (1 + j * 0.45), y + j * 1.1, z * (1 + j * 0.45));
    }
  }
  const flat = geo.toNonIndexed();
  const fp = flat.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(fp.count * 3);
  for (let i = 0; i < fp.count; i++) {
    const y = fp.getY(i);
    // Rock in bands: lighter and darker strata, getting darker toward the tip.
    const band = Math.floor((0.6 - y) / 0.9) % 2;
    const k = p.sideTop.clone().lerp(p.side, Math.min(1, (0.6 - y) / 7));
    k.offsetHSL(0, 0, band ? -0.035 : 0.025);
    if (y > 0.15) k.copy(p.grass).lerp(p.sideTop, 0.35);
    col.set([k.r, k.g, k.b], i * 3);
  }
  flat.setAttribute('color', new THREE.BufferAttribute(col, 3));
  flat.computeVertexNormals();
  return new THREE.Mesh(flat, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
}

function water(p: Palette) {
  const geo = new THREE.CircleGeometry(R - 0.35, 64, 0, Math.PI * 2);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color: p.water, transparent: true, opacity: 0.86, roughness: 0.15, metalness: 0.1 }),
  );
  m.position.y = WATER;
  m.receiveShadow = true;
  return m;
}

/** Scatter n points in a zone, on land between two heights. */
function scatter(n: number, cx: number, cz: number, spread: number, lo: number, hi: number, seed: number) {
  const out: [number, number, number][] = [];
  for (let i = 0; i < n * 8 && out.length < n; i++) {
    const a = hash(i + seed, seed) * Math.PI * 2, r = Math.sqrt(hash(seed, i + seed * 2)) * spread;
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    if (Math.hypot(x, z) > R - 0.9) continue;
    const h = heightAt(x, z);
    if (h < lo || h > hi) continue;
    out.push([x, h, z]);
  }
  return out;
}

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, at: [number, number, number][], scale: (i: number) => number, tilt = 0) {
  const m = new THREE.InstancedMesh(geo, mat, at.length);
  const o = new THREE.Object3D();
  at.forEach(([x, y, z], i) => {
    o.position.set(x, y, z);
    o.rotation.set((hash(i, 2) - 0.5) * tilt, hash(i, 7) * Math.PI * 2, (hash(i, 3) - 0.5) * tilt);
    o.scale.setScalar(scale(i));
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
  });
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function trees(dark: boolean) {
  const group = new THREE.Group();
  // Pines on the hills and the snow foothills.
  const pine = new THREE.ConeGeometry(0.32, 1.1, 6);
  pine.translate(0, 0.75, 0);
  const trunk = new THREE.CylinderGeometry(0.06, 0.08, 0.3, 5);
  trunk.translate(0, 0.15, 0);
  const green = new THREE.MeshStandardMaterial({ color: dark ? '#2f6a45' : '#3f8a55', flatShading: true, roughness: 0.9 });
  const wood = new THREE.MeshStandardMaterial({ color: '#6d4c33', flatShading: true });
  const pines = [...scatter(46, 3.6, 2.6, 3.4, 0.6, 2.2, 11), ...scatter(30, -0.5, -4.0, 4.5, 0.7, 2.0, 23), ...scatter(10, 6.5, 0.6, 1.8, 0.6, 1.6, 31)];
  group.add(instanced(pine, green, pines, (i) => 0.6 + hash(i, 5) * 0.6));
  group.add(instanced(trunk, wood, pines, (i) => 0.6 + hash(i, 5) * 0.6));
  // Palms on the beach and along the backwaters.
  const palmTrunk = new THREE.CylinderGeometry(0.04, 0.07, 1.1, 5);
  palmTrunk.translate(0, 0.55, 0);
  const leaf = new THREE.ConeGeometry(0.5, 0.18, 7, 1, true);
  leaf.translate(0, 1.12, 0);
  const palmLeaf = new THREE.MeshStandardMaterial({ color: dark ? '#3f7d3c' : '#5aa548', flatShading: true, side: THREE.DoubleSide });
  const palms = [...scatter(16, -5.4, 4.2, 2.6, WATER + 0.08, 1.2, 41), ...scatter(22, -0.2, 5.6, 2.8, WATER + 0.12, 1.3, 53)];
  group.add(instanced(palmTrunk, wood, palms, (i) => 0.8 + hash(i, 9) * 0.5, 0.35));
  group.add(instanced(leaf, palmLeaf, palms, (i) => 0.8 + hash(i, 9) * 0.5, 0.35));
  return group;
}

function box(w: number, h: number, d: number, color: string, x: number, y: number, z: number, emissive?: string) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.8, emissive: emissive ?? '#000000', emissiveIntensity: emissive ? 0.9 : 0 }),
  );
  m.position.set(x, y + h / 2, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function temple(x: number, z: number, s: number) {
  // A south-Indian style tower: stepped base, tapering four-sided spire, a gold top.
  const g = new THREE.Group();
  const stone = '#c98a5b';
  g.add(box(1.6, 0.3, 1.6, '#b9875c', 0, 0, 0));
  g.add(box(1.1, 0.5, 1.1, stone, 0, 0.3, 0));
  for (let i = 0; i < 4; i++) {
    const w = 0.9 - i * 0.18;
    g.add(box(w, 0.28, w, i % 2 ? '#d99a68' : stone, 0, 0.8 + i * 0.28, 0));
  }
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshStandardMaterial({ color: '#e7b542', metalness: 0.6, roughness: 0.3 }));
  top.position.set(0, 1.98, 0);
  g.add(top);
  g.position.set(x, heightAt(x, z) - 0.05, z);
  g.scale.setScalar(s);
  return g;
}

function fort(cx: number, cz: number) {
  // Sandstone walls with round towers, on the dunes.
  const g = new THREE.Group();
  const sand = '#d39a5c';
  const y = heightAt(cx, cz);
  const W = 2.2;
  g.add(box(W, 0.45, 0.18, sand, 0, 0, -W / 2));
  g.add(box(W, 0.45, 0.18, sand, 0, 0, W / 2));
  g.add(box(0.18, 0.45, W, sand, -W / 2, 0, 0));
  g.add(box(0.18, 0.45, W, sand, W / 2, 0, 0));
  for (const [tx, tz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.75, 8), new THREE.MeshStandardMaterial({ color: '#c88b4f', flatShading: true }));
    t.position.set((tx * W) / 2, 0.37, (tz * W) / 2);
    t.castShadow = true;
    g.add(t);
  }
  g.add(box(0.8, 0.7, 0.8, '#c88b4f', 0, 0, 0));
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#f0e3cc', flatShading: true }));
  dome.position.set(0, 0.7, 0);
  g.add(dome);
  g.position.set(cx, y - 0.05, cz);
  g.rotation.y = 0.4;
  return g;
}

function city(cx: number, cz: number, dark: boolean) {
  const g = new THREE.Group();
  const tones = ['#e9ecf2', '#cfd8e6', '#b8c7dc', '#f2ede4'];
  for (let i = 0; i < 18; i++) {
    const a = hash(i, 71) * Math.PI * 2, r = Math.sqrt(hash(71, i)) * 1.9;
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    const h = 0.4 + Math.pow(hash(i, 13), 2) * 2.2 * (1 - r / 2.6);
    const w = 0.32 + hash(i, 17) * 0.25;
    g.add(box(w, h, w, tones[i % tones.length], x, heightAt(x, z) - 0.05, z, dark && hash(i, 4) > 0.3 ? '#ffd27a' : undefined));
  }
  return g;
}

function houseboat(x: number, z: number) {
  const g = new THREE.Group();
  g.add(box(0.9, 0.12, 0.3, '#5b3a22', 0, 0, 0));
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.6, 8, 1, false, 0, Math.PI), new THREE.MeshStandardMaterial({ color: '#c9a36a', flatShading: true, side: THREE.DoubleSide }));
  roof.rotation.z = Math.PI / 2;
  roof.position.y = 0.12;
  g.add(roof);
  g.position.set(x, WATER, z);
  return g;
}

function waterfall(dark: boolean) {
  // Where the backwaters spill off the island's edge: a falling sheet of water with a soft mist below.
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const x = c.getContext('2d')!;
  const grad = x.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = 'rgba(255,255,255,0.35)';
  x.fillRect(8, 0, 48, 256);
  for (let i = 0; i < 40; i++) {
    x.fillStyle = `rgba(255,255,255,${0.35 + hash(i, 8) * 0.65})`;
    x.fillRect(hash(i, 1) * 64, hash(i, 2) * 256, 1 + hash(i, 3) * 3, 20 + hash(i, 4) * 70);
  }
  x.globalCompositeOperation = 'destination-in';
  x.fillStyle = grad;
  x.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1.5);
  const g = new THREE.Group();
  const sheet = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 7.5),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, color: dark ? '#9fc2ff' : '#5fb3e6', toneMapped: false }),
  );
  sheet.position.set(0, -3.4, 0);
  g.add(sheet);
  const mistMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: dark ? 0.12 : 0.35, depthWrite: false });
  const mist: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35 + hash(i, 6) * 0.3, 1), mistMat);
    m.position.set((hash(i, 7) - 0.5) * 1.2, -7.2 + hash(i, 9) * 0.6, (hash(i, 5) - 0.5) * 0.6);
    g.add(m);
    mist.push(m);
  }
  const at = new THREE.Vector3(0.3, WATER + 0.02, R - 0.15);
  g.position.copy(at);
  g.lookAt(at.x * 2, at.y, at.z * 2);
  return { g, tick: (t: number) => {
    tex.offset.y = -t * 0.9;
    mist.forEach((m, i) => m.scale.setScalar(1 + Math.sin(t * 2 + i) * 0.15));
  } };
}

function plane() {
  // A small white jet with a blue stripe, pointing along +z.
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, metalness: 0.1, flatShading: true });
  const blue = new THREE.MeshStandardMaterial({ color: '#2457C5', roughness: 0.4, flatShading: true });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 1.2, 10), white);
  body.rotation.x = Math.PI / 2;
  g.add(body);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), white);
  nose.position.z = 0.6;
  nose.scale.z = 1.4;
  g.add(nose);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.03, 0.3), white);
  wing.position.set(0, -0.03, 0.05);
  g.add(wing);
  const tailW = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.03, 0.18), white);
  tailW.position.set(0, 0.02, -0.52);
  g.add(tailW);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.32, 0.22), blue);
  fin.position.set(0, 0.17, -0.52);
  g.add(fin);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.12, 0.7, 10, 1, true), blue);
  stripe.rotation.x = Math.PI / 2;
  stripe.scale.set(1, 1, 0.12);
  stripe.position.y = -0.005;
  g.add(stripe);
  g.traverse((o) => ((o as THREE.Mesh).castShadow = true));
  g.scale.setScalar(1.7);
  return g;
}

function cloud(seed: number, dark: boolean) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: dark ? '#9aa7c2' : '#ffffff', emissive: dark ? '#1b2440' : '#e9eef7', emissiveIntensity: dark ? 0.4 : 0.55, flatShading: true, roughness: 1, transparent: true, opacity: dark ? 0.32 : 0.95 });
  const n = 4 + Math.floor(hash(seed, 1) * 3);
  for (let i = 0; i < n; i++) {
    const s = 0.3 + hash(seed, i + 2) * 0.35;
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), mat);
    m.position.set((i - n / 2) * 0.38, hash(seed, i + 9) * 0.2, (hash(seed, i + 5) - 0.5) * 0.4);
    m.castShadow = true;
    g.add(m);
  }
  return g;
}

function stars() {
  const n = 500;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = hash(i, 91) * Math.PI * 2, b = hash(91, i) * Math.PI * 0.45;
    const r = 80;
    pos.set([Math.cos(a) * Math.cos(b) * r, Math.sin(b) * r + 5, Math.sin(a) * Math.cos(b) * r], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ color: '#dfe7ff', size: 0.35, sizeAttenuation: true, transparent: true, opacity: 0.85 }));
}

// ---- the running scene ----
export type WorldOptions = {
  canvas: HTMLCanvasElement;
  dark: boolean;
  icons: Partial<Record<Zone, string>>; // icon image URLs per zone
  quality: 'high' | 'low';
  still: boolean; // less motion: draw one calm frame
};

export type World = {
  /** Fly the plane to this kind of trip (or wander when null). */
  focus(z: Zone | null): void;
  /** 0 at the top of the page, 1 once the hero has scrolled away. */
  scroll(p: number): void;
  /** Horizontal drag, in pixels since the last call. */
  drag(dx: number): void;
  resize(w: number, h: number): void;
  /** Screen positions (px) of each zone and home, for the labels drawn over the canvas. */
  anchors(): Record<Zone | 'home', { x: number; y: number; behind: boolean }>;
  /** The kind of trip the plane is flying to now. */
  heading(): Zone;
  /** Called after each drawn frame. */
  onFrame(fn: () => void): void;
  dispose(): void;
};

export function createWorld(o: WorldOptions): World {
  const renderer = new THREE.WebGLRenderer({ canvas: o.canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(o.quality === 'high' ? Math.min(2, window.devicePixelRatio || 1) : 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = o.dark ? 0.95 : 1.08;
  renderer.shadowMap.enabled = o.quality === 'high';
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const fog = new THREE.Fog(o.dark ? '#0b1220' : '#f3efe6', 60, 120);
  scene.fog = fog;
  const p = pal(o.dark);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);

  // Light: warm low sun and a cool sky, or moonlight and city glow at night.
  scene.add(new THREE.HemisphereLight(o.dark ? '#7d8fc8' : '#dceaff', o.dark ? '#2a2018' : '#b49a7a', o.dark ? 1.05 : 1.15));
  const sun = new THREE.DirectionalLight(o.dark ? '#c8d4ff' : '#fff1d6', o.dark ? 1.1 : 2.4);
  sun.position.set(-14, 18, 10);
  sun.castShadow = o.quality === 'high';
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera as THREE.OrthographicCamera;
  sc.left = sc.bottom = -13;
  sc.right = sc.top = 13;
  sc.near = 1;
  sc.far = 60;
  sun.shadow.bias = -0.0008;
  scene.add(sun);
  if (o.dark) {
    const glow = new THREE.PointLight('#ffb35c', 14, 10, 1.4);
    glow.position.set(ZONE_AT.city.x, 2.5, ZONE_AT.city.z);
    scene.add(glow);
    scene.add(stars());
  }

  const island = new THREE.Group();
  scene.add(island);
  const top = terrain(p);
  island.add(top, underside(p), water(p), trees(o.dark));
  island.add(temple(ZONE_AT.heritage.x, ZONE_AT.heritage.z, 1), temple(ZONE_AT.heritage.x + 1.5, ZONE_AT.heritage.z + 1.0, 0.55), temple(ZONE_AT.heritage.x - 1.3, ZONE_AT.heritage.z + 1.1, 0.45));
  island.add(fort(ZONE_AT.desert.x + 0.4, ZONE_AT.desert.z), city(ZONE_AT.city.x, ZONE_AT.city.z, o.dark));
  const boat = houseboat(-0.4, 5.7);
  island.add(boat);
  const fall = waterfall(o.dark);
  island.add(fall.g);

  // Home: a little pin where your trips start.
  const pin = new THREE.Group();
  const pinMat = new THREE.MeshStandardMaterial({ color: '#f2a03d', roughness: 0.4, emissive: '#f2a03d', emissiveIntensity: o.dark ? 0.6 : 0.15 });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), pinMat);
  head.position.y = 0.75;
  const stem = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.6, 10), pinMat);
  stem.rotation.x = Math.PI;
  stem.position.y = 0.42;
  pin.add(head, stem);
  pin.position.set(HOME.x, heightAt(HOME.x, HOME.z), HOME.z);
  pin.traverse((m) => ((m as THREE.Mesh).castShadow = true));
  island.add(pin);

  // Floating 3D icons over each kind of trip.
  const sprites: Partial<Record<Zone, THREE.Sprite>> = {};
  const loader = new THREE.TextureLoader();
  for (const z of ZONES) {
    const url = o.icons[z];
    if (!url) continue;
    const tex = loader.load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
    const at = ZONE_AT[z];
    s.position.set(at.x, Math.max(heightAt(at.x, at.z), WATER) + (z === 'snow' ? 1.2 : 2.1), at.z);
    s.scale.setScalar(1.6);
    s.renderOrder = 2;
    island.add(s);
    sprites[z] = s;
  }

  const jet = plane();
  island.add(jet);
  const trailN = 70;
  const trailPos = new Float32Array(trailN * 3);
  const trailCol = new Float32Array(trailN * 4);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 4));
  const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }));
  trail.frustumCulled = false;
  island.add(trail);

  const clouds: { g: THREE.Group; a: number; r: number; y: number; v: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const c = cloud(i + 1, o.dark);
    const it = { g: c, a: (i / 7) * Math.PI * 2, r: 6 + hash(i, 33) * 6, y: 4.5 + hash(i, 44) * 2.5, v: 0.02 + hash(i, 55) * 0.03 };
    c.scale.setScalar(0.8 + hash(i, 66) * 0.6);
    scene.add(c);
    clouds.push(it);
  }

  // ---- the plane's flight ----
  let target: Zone | null = null;
  let tour = 0;
  const tourOrder: Zone[] = ['beach', 'snow', 'heritage', 'backwaters', 'desert', 'hills', 'city'];
  const v = (x: number, z: number, lift: number) => new THREE.Vector3(x, Math.max(heightAt(x, z), WATER) + lift, z);
  let curve = new THREE.QuadraticBezierCurve3(v(HOME.x, HOME.z, 1.2), v(0, 0, 5), v(ZONE_AT.beach.x, ZONE_AT.beach.z, 2.8));
  let legT = 0;
  let legDur = 4.2;
  let circling = 0; // seconds spent circling the destination
  let dest: Zone = 'beach';
  const nextLeg = () => {
    const from = curve.getPoint(1);
    dest = target ?? tourOrder[++tour % tourOrder.length];
    const at = ZONE_AT[dest];
    const to = v(at.x, at.z, dest === 'snow' ? 3.6 : 3.2);
    const mid = from.clone().lerp(to, 0.5);
    mid.y = Math.max(from.y, to.y) + 2.2 + from.distanceTo(to) * 0.15;
    curve = new THREE.QuadraticBezierCurve3(from, mid, to);
    legT = 0;
    legDur = 2.2 + from.distanceTo(to) * 0.28;
    circling = 0;
  };
  const tmp = new THREE.Vector3(), ahead = new THREE.Vector3();
  let trailFill = 0;

  // ---- camera ----
  let az = -0.55, azVel = 0, el = 0.36, dist = 34, scrollP = 0;
  let w = 1, h = 1;
  const camTarget = new THREE.Vector3(0, 0.5, 0);
  const placeCamera = () => {
    const aspect = w / h;
    // Fit the whole island across the width (phones) or height (wide screens), with a little room.
    const half = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * aspect);
    const byWidth = (R * 1.12) / Math.tan(half);
    const byHeight = 9 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    dist = Math.max(byWidth, byHeight) * (1 - scrollP * 0.3);
    fog.near = dist * 1.05;
    fog.far = dist * 2.1;
    const e = el + scrollP * 0.3;
    camera.position.set(Math.sin(az) * Math.cos(e) * dist, Math.sin(e) * dist, Math.cos(az) * Math.cos(e) * dist);
    camTarget.set(0, -1.6 - scrollP * 2.5, 0);
    camera.lookAt(camTarget);
    // Keep the island in the lower part of the frame, under the title.
    camera.setViewOffset(w, h, 0, -h * 0.12, w, h);
  };

  let last = performance.now();
  let clock = 0;
  const frameFns: (() => void)[] = [];
  let running = true;
  let raf = 0;
  let visible = true;

  const step = (dt: number) => {
    clock += dt;
    az += azVel * dt + (o.still ? 0 : dt * 0.045);
    azVel *= Math.pow(0.04, dt);
    // Plane along its leg, then a slow circle over the destination before the next leg.
    if (legT < 1) {
      legT = Math.min(1, legT + dt / legDur);
      const e = legT < 0.5 ? 2 * legT * legT : 1 - Math.pow(-2 * legT + 2, 2) / 2;
      curve.getPoint(e, tmp);
      curve.getPoint(Math.min(1, e + 0.02), ahead);
      if (e >= 0.98) ahead.copy(tmp).add(curve.getTangent(1));
    } else {
      circling += dt;
      const end = curve.getPoint(1);
      const a = circling * 1.1;
      tmp.set(end.x + Math.sin(a) * 1.1 - 0, end.y + Math.sin(a * 2) * 0.08, end.z + (Math.cos(a) - 1) * 1.1);
      ahead.set(end.x + Math.sin(a + 0.1) * 1.1, tmp.y, end.z + (Math.cos(a + 0.1) - 1) * 1.1);
      if (circling > (target ? 1e9 : 3.2)) nextLeg();
    }
    jet.position.copy(tmp);
    jet.lookAt(ahead);
    jet.rotateZ(legT < 1 ? Math.sin(clock * 1.3) * 0.12 : -0.45);
    // Trail: shift and write the newest point, fading toward the tail.
    for (let i = trailN - 1; i > 0; i--) trailPos.copyWithin(i * 3, (i - 1) * 3, i * 3);
    trailPos.set([tmp.x, tmp.y - 0.02, tmp.z], 0);
    trailFill = Math.min(trailN, trailFill + 1);
    for (let i = 0; i < trailN; i++) {
      const f = i < trailFill ? 1 - i / trailN : 0;
      trailCol.set(o.dark ? [0.75, 0.85, 1, f * 0.7] : [1, 1, 1, f * 0.95], i * 4);
    }
    (trailGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (trailGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;

    fall.tick(clock);
    boat.position.y = WATER + Math.sin(clock * 1.6) * 0.03;
    boat.rotation.y = Math.sin(clock * 0.2) * 0.4;
    for (const c of clouds) {
      c.a += c.v * dt;
      c.g.position.set(Math.cos(c.a) * c.r, c.y + Math.sin(clock * 0.3 + c.r) * 0.2, Math.sin(c.a) * c.r);
    }
    for (const z of ZONES) {
      const s = sprites[z];
      if (!s) continue;
      const on = target === z;
      const want = on ? 2.4 : 1.6;
      const k = s.scale.x + (want - s.scale.x) * Math.min(1, dt * 6);
      s.scale.setScalar(k);
      const at = ZONE_AT[z];
      s.position.y = Math.max(heightAt(at.x, at.z), WATER) + (z === 'snow' ? 1.2 : 2.1) + Math.sin(clock * 1.4 + at.x) * 0.12 + (on ? 0.35 : 0);
    }
    head.position.y = 0.75 + Math.sin(clock * 2.2) * 0.06;
    island.rotation.y = 0;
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

  // First frame: put the plane somewhere nice even when still.
  legT = 0.55;
  step(0.016);
  draw();
  kick();

  const proj = new THREE.Vector3();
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
      // When still (less motion, or WebGL drawn without a graphics chip) the camera doesn't follow the scroll:
      // redrawing on every scroll step would make scrolling stutter there.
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
      const out = {} as Record<Zone | 'home', { x: number; y: number; behind: boolean }>;
      const put = (k: Zone | 'home', x: number, y: number, z: number) => {
        proj.set(x, y, z).project(camera);
        out[k] = { x: ((proj.x + 1) / 2) * w, y: ((1 - proj.y) / 2) * h, behind: proj.z > 1 };
      };
      for (const z of ZONES) {
        const at = ZONE_AT[z];
        put(z, at.x, Math.max(heightAt(at.x, at.z), WATER) + 0.2, at.z);
      }
      put('home', HOME.x, heightAt(HOME.x, HOME.z) + 1.25, HOME.z);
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
        (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => {
          (x as THREE.MeshStandardMaterial).map?.dispose();
          x.dispose();
        });
      });
      renderer.dispose();
    },
  };
}
