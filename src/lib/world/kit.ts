// The pieces the 3D world is built from, all made in code: three temple styles that mix and match
// (a south-Indian gopuram, a north-Indian shikhara, a Mughal dome with minarets), a fort, a city skyline
// with lit windows at night, trees, palms, boulders, a houseboat, a little jet, soft clouds and stars.
import * as THREE from 'three';

import type { TempleStyle } from './homes';
import { hash } from './noise';

export const std = (color: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85, ...o });

export function shade<T extends THREE.Object3D>(o: T): T {
  o.traverse((m) => {
    if ((m as THREE.Mesh).isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  return o;
}

export function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y + h / 2, z);
  return m;
}

function lathe(profile: [number, number][], segs: number, mat: THREE.Material, ribs = 0, ribDepth = 0) {
  const geo = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    segs,
  );
  if (ribs) {
    const p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const a = Math.atan2(z, x);
      const k = 1 + ribDepth * Math.cos(a * ribs);
      p.setXYZ(i, x * k, p.getY(i), z * k);
    }
    geo.computeVertexNormals();
  }
  return new THREE.Mesh(geo, mat);
}

const gold = () => new THREE.MeshStandardMaterial({ color: '#e7b542', metalness: 0.7, roughness: 0.3 });

function kalash(y: number, s = 1) {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.SphereGeometry(0.07 * s, 10, 8), gold());
  pot.position.y = y + 0.06 * s;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.035 * s, 0.12 * s, 8), gold());
  tip.position.y = y + 0.17 * s;
  g.add(pot, tip);
  return g;
}

/** A south-Indian gopuram: stepped, painted tiers with little roof shrines, a barrel top with a row of gold pots. */
function gopuram() {
  const g = new THREE.Group();
  const stone = std('#cfc2a8');
  const coats = ['#e2a65a', '#d4704f', '#5f9fb3', '#efdcb6', '#e2a65a', '#c85d4a'].map((c) => std(c, { roughness: 0.7 }));
  g.add(box(1.5, 0.42, 0.95, stone));
  g.add(box(0.34, 0.3, 0.02, std('#3a2a20'), 0, 0.02, 0.48)); // doorway
  let y = 0.42;
  let w = 1.34;
  let d = 0.82;
  for (let i = 0; i < 6; i++) {
    const h = 0.24 - i * 0.012;
    g.add(box(w, h, d, coats[i], 0, y, 0));
    g.add(box(w + 0.07, 0.04, d + 0.07, std('#f3e6c8'), 0, y + h, 0)); // cornice
    const n = Math.max(2, Math.floor(w / 0.2));
    for (let k = 0; k < n; k++) {
      const x = -w / 2 + (w / n) * (k + 0.5);
      for (const zz of [d / 2, -d / 2]) {
        const s = box(0.075, 0.08, 0.075, coats[(i + 1) % 6], x, y + h + 0.04, zz);
        g.add(s);
      }
    }
    y += h + 0.04;
    w -= 0.17;
    d -= 0.085;
  }
  const vault = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, w + 0.12, 12, 1, false, 0, Math.PI), coats[1]);
  vault.rotation.z = Math.PI / 2;
  vault.rotation.y = 0;
  vault.position.y = y;
  g.add(vault);
  for (let k = 0; k < 5; k++) {
    const pot = kalash(y + 0.12, 0.9);
    pot.position.x = -((w + 0.05) / 2) + ((w + 0.05) / 4) * k;
    g.add(pot);
  }
  // Pillared hall in front.
  const hall = new THREE.Group();
  for (const px of [-0.42, 0, 0.42]) for (const pz of [0.62, 0.98]) hall.add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.34, 6), stone).translateX(px).translateY(0.17).translateZ(pz));
  hall.add(box(1.05, 0.06, 0.55, std('#bfb193'), 0, 0.34, 0.8));
  g.add(hall);
  return g;
}

/** A north-Indian shikhara: a ribbed, curving tower with a ribbed stone disc, a gold pot and a saffron flag. */
function shikhara() {
  const g = new THREE.Group();
  const sand = std('#dc9c6b');
  const cream = std('#ecd5b3');
  g.add(box(1.7, 0.16, 1.7, cream));
  g.add(box(1.45, 0.16, 1.45, sand, 0, 0.16));
  g.add(box(0.82, 0.5, 0.82, cream, 0, 0.32, -0.15));
  g.add(box(0.24, 0.3, 0.02, std('#3a2a20'), 0, 0.34, 0.27));
  // Main tower: a beehive curve with eight ribs.
  const tower = lathe(
    [
      [0.46, 0],
      [0.47, 0.25],
      [0.43, 0.55],
      [0.34, 0.9],
      [0.2, 1.18],
      [0.1, 1.3],
      [0.02, 1.32],
    ],
    24,
    sand,
    8,
    0.08,
  );
  tower.position.set(0, 0.82, -0.15);
  g.add(tower);
  // Smaller towers clustered around it.
  for (const [x, z] of [
    [-0.36, 0.12],
    [0.36, 0.12],
  ]) {
    const t = lathe(
      [
        [0.2, 0],
        [0.2, 0.15],
        [0.15, 0.38],
        [0.06, 0.55],
        [0.01, 0.57],
      ],
      16,
      sand,
      6,
      0.08,
    );
    t.position.set(x, 0.82, z - 0.15);
    g.add(t);
  }
  const amalaka = lathe(
    [
      [0.04, 0],
      [0.17, 0.02],
      [0.19, 0.05],
      [0.17, 0.08],
      [0.04, 0.1],
    ],
    20,
    cream,
    16,
    0.12,
  );
  amalaka.position.set(0, 2.12, -0.15);
  g.add(amalaka);
  const pot = kalash(2.22, 1.1);
  pot.position.z = -0.15;
  g.add(pot);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.45, 4), std('#6d4c33'));
  pole.position.set(0.04, 2.55, -0.15);
  const flag = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.24, -0.06, 0), new THREE.Vector3(0, -0.13, 0)]), new THREE.MeshBasicMaterial({ color: '#f08a24', side: THREE.DoubleSide }));
  flag.position.set(0.045, 2.77, -0.15);
  g.add(pole, flag);
  // Hall in front with a stepped pyramid roof.
  g.add(box(0.7, 0.32, 0.55, cream, 0, 0.32, 0.5));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.42, 4), sand);
  roof.rotation.y = Math.PI / 4;
  roof.position.set(0, 0.85, 0.5);
  g.add(roof);
  return g;
}

/** A Mughal tomb: white marble on a red platform, an onion dome on a drum, four minarets and little kiosks. */
function dome() {
  const g = new THREE.Group();
  const marble = std('#f4f0e8', { roughness: 0.5 });
  const red = std('#b9644a');
  g.add(box(2.3, 0.22, 2.3, red));
  g.add(box(1.25, 0.82, 1.25, marble, 0, 0.22));
  for (const [x, z, ry] of [
    [0, 0.626, 0],
    [0, -0.626, 0],
    [0.626, 0, Math.PI / 2],
    [-0.626, 0, Math.PI / 2],
  ]) {
    const arch = box(0.34, 0.5, 0.02, std('#2c3442'), x, 0.3, z);
    arch.rotation.y = ry;
    g.add(arch);
  }
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.24, 20), marble);
  drum.position.y = 1.16;
  g.add(drum);
  const onion = lathe(
    [
      [0.42, 0],
      [0.52, 0.18],
      [0.53, 0.3],
      [0.44, 0.52],
      [0.24, 0.74],
      [0.08, 0.88],
      [0.01, 0.95],
    ],
    24,
    marble,
  );
  onion.position.y = 1.28;
  g.add(onion);
  const tip = kalash(2.2, 1);
  g.add(tip);
  for (const [x, z] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const m = new THREE.Group();
    m.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.5, 10), marble).translateY(0.97));
    for (const by of [0.7, 1.2]) m.add(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 10), marble).translateY(by));
    m.add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), marble).translateY(1.72));
    m.position.set(x * 1.0, 0, z * 1.0);
    g.add(m);
    // Small domed kiosks on the roof corners.
    const k = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), marble);
    k.position.set(x * 0.48, 1.04 + 0.08, z * 0.48);
    g.add(k, box(0.2, 0.08, 0.2, marble, x * 0.48, 1.04, z * 0.48));
  }
  return g;
}

export function temple(style: TempleStyle, scale = 1) {
  const t = style === 'dravida' ? gopuram() : style === 'dome' ? dome() : shikhara();
  t.scale.setScalar(scale);
  return shade(t);
}

export function fort(scale = 1) {
  const g = new THREE.Group();
  const sand = std('#d39a5c');
  const dark = std('#c08550');
  const W = 2.2;
  g.add(box(W, 0.45, 0.18, sand, 0, 0, -W / 2), box(W, 0.45, 0.18, sand, 0, 0, W / 2), box(0.18, 0.45, W, sand, -W / 2, 0, 0), box(0.18, 0.45, W, sand, W / 2, 0, 0));
  for (const [tx, tz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.27, 0.78, 10), dark);
    t.position.set((tx * W) / 2, 0.39, (tz * W) / 2);
    g.add(t);
    // Crenellations.
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      g.add(box(0.07, 0.08, 0.07, dark, (tx * W) / 2 + Math.cos(a) * 0.2, 0.78, (tz * W) / 2 + Math.sin(a) * 0.2));
    }
  }
  g.add(box(0.9, 0.7, 0.8, dark, 0.15, 0, -0.1));
  const d = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), std('#f0e3cc'));
  d.position.set(0.15, 0.7, -0.1);
  g.add(d);
  g.scale.setScalar(scale);
  return shade(g);
}

const windowTex: Partial<Record<'day' | 'night', THREE.CanvasTexture>> = {};
/** Window grids: lit warm windows on black for night glow, pale glass on white walls by day. */
function windows(night: boolean) {
  const k = night ? 'night' : 'day';
  if (windowTex[k]) return windowTex[k]!;
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const x = c.getContext('2d')!;
  x.fillStyle = night ? '#000' : '#ffffff';
  x.fillRect(0, 0, 32, 32);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      x.fillStyle = night ? (hash(i, j) > 0.4 ? '#ffd58a' : '#1d2230') : '#9fb6d6';
      x.fillRect(i * 8 + 2, j * 8 + 2, 4, 5);
    }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  windowTex[k] = t;
  return t;
}

/** A cluster of towers; size 1–3. Windows glow at night. */
export function skyline(size: 1 | 2 | 3, dark: boolean, ground: (x: number, z: number) => number, cx: number, cz: number, spread: number) {
  const g = new THREE.Group();
  const n = [7, 13, 20][size - 1];
  const tall = [1.1, 1.8, 2.8][size - 1];
  const tones = ['#e9ecf2', '#cfd8e6', '#b8c7dc', '#f2ede4', '#d9dfe9'];
  for (let i = 0; i < n; i++) {
    const a = hash(i, 71) * Math.PI * 2;
    const r = Math.sqrt(hash(71, i)) * spread;
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    const h = 0.35 + Math.pow(hash(i, 13), 2) * tall * (1 - (r / spread) * 0.6);
    const w = 0.28 + hash(i, 17) * 0.22;
    const geo = new THREE.BoxGeometry(w, h, w);
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * w * 3, uv.getY(k) * h * 3);
    const mat = new THREE.MeshStandardMaterial({
      color: tones[i % tones.length],
      roughness: 0.6,
      flatShading: true,
      ...(dark ? { emissiveMap: windows(true), emissive: new THREE.Color('#ffffff'), emissiveIntensity: 1.1 } : { map: windows(false) }),
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, ground(x, z) + h / 2 - 0.04, z);
    g.add(m);
    if (h > tall * 0.7) {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.02, 0.35, 4), std('#c9ced8'));
      spire.position.set(x, ground(x, z) + h + 0.15, z);
      g.add(spire);
    }
  }
  return shade(g);
}

export function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, at: [number, number, number][], scale: (i: number) => number, tilt = 0) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, at.length));
  m.count = at.length;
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

export function pines(at: [number, number, number][], dark: boolean, s = 1) {
  const g = new THREE.Group();
  const cone = new THREE.ConeGeometry(0.3, 1.0, 6);
  cone.translate(0, 0.72, 0);
  const trunk = new THREE.CylinderGeometry(0.05, 0.07, 0.3, 5);
  trunk.translate(0, 0.15, 0);
  g.add(instanced(cone, std(dark ? '#2f6a45' : '#3f8a55'), at, (i) => (0.55 + hash(i, 5) * 0.55) * s));
  g.add(instanced(trunk, std('#6d4c33'), at, (i) => (0.55 + hash(i, 5) * 0.55) * s));
  return g;
}

/** Round leafy trees (rain trees, banyans) for the plains and the plateau. */
export function roundTrees(at: [number, number, number][], dark: boolean, s = 1) {
  const g = new THREE.Group();
  const top = new THREE.IcosahedronGeometry(0.34, 0);
  top.scale(1, 0.8, 1);
  top.translate(0, 0.62, 0);
  const trunk = new THREE.CylinderGeometry(0.05, 0.07, 0.42, 5);
  trunk.translate(0, 0.21, 0);
  g.add(instanced(top, std(dark ? '#3d7340' : '#5f9e4c'), at, (i) => (0.6 + hash(i, 4) * 0.6) * s));
  g.add(instanced(trunk, std('#6d4c33'), at, (i) => (0.6 + hash(i, 4) * 0.6) * s));
  return g;
}

export function palms(at: [number, number, number][], dark: boolean, s = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.CylinderGeometry(0.035, 0.06, 1.0, 5);
  trunk.translate(0, 0.5, 0);
  const leaf = new THREE.ConeGeometry(0.46, 0.16, 7, 1, true);
  leaf.translate(0, 1.02, 0);
  g.add(instanced(trunk, std('#7a5a3c'), at, (i) => (0.75 + hash(i, 9) * 0.45) * s, 0.35));
  g.add(instanced(leaf, std(dark ? '#3f7d3c' : '#5aa548', { side: THREE.DoubleSide }), at, (i) => (0.75 + hash(i, 9) * 0.45) * s, 0.35));
  return g;
}

export function boulders(at: [number, number, number][]) {
  const geo = new THREE.DodecahedronGeometry(0.3, 0);
  return instanced(geo, std('#a59c8c', { roughness: 1 }), at, (i) => 0.5 + hash(i, 12) * 1.1, 0.8);
}

export function umbrellas(at: [number, number, number][]) {
  const g = new THREE.Group();
  const cols = ['#e2574c', '#f2b33d', '#3d8fd1', '#ffffff'];
  at.forEach(([x, y, z], i) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 4), std('#ffffff'));
    pole.position.set(x, y + 0.21, z);
    const top = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.1, 8), std(cols[i % cols.length]));
    top.position.set(x, y + 0.44, z);
    g.add(pole, top);
  });
  return shade(g);
}

export function houseboat() {
  const g = new THREE.Group();
  g.add(box(0.9, 0.12, 0.3, std('#5b3a22')));
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.6, 8, 1, false, 0, Math.PI), std('#c9a36a', { side: THREE.DoubleSide }));
  roof.rotation.z = Math.PI / 2;
  roof.position.y = 0.12;
  g.add(roof);
  return shade(g);
}

export function jet() {
  const g = new THREE.Group();
  const white = std('#ffffff', { roughness: 0.35, metalness: 0.1 });
  const blue = std('#2457C5', { roughness: 0.4 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 1.2, 10), white);
  body.rotation.x = Math.PI / 2;
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), white);
  nose.position.z = 0.6;
  nose.scale.z = 1.4;
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.03, 0.3), white);
  wing.position.set(0, -0.03, 0.05);
  const tailW = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.03, 0.18), white);
  tailW.position.set(0, 0.02, -0.52);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.32, 0.22), blue);
  fin.position.set(0, 0.17, -0.52);
  g.add(body, nose, wing, tailW, fin);
  g.traverse((o) => ((o as THREE.Mesh).castShadow = true));
  return g;
}

let puffTex: THREE.CanvasTexture | null = null;
function puff() {
  if (puffTex) return puffTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  for (let i = 0; i < 7; i++) {
    const px = 30 + hash(i, 1) * 68;
    const py = 40 + hash(i, 2) * 48;
    const r = 22 + hash(i, 3) * 26;
    const gr = x.createRadialGradient(px, py, 0, px, py, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.95)');
    gr.addColorStop(0.6, 'rgba(255,255,255,0.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr;
    x.beginPath();
    x.arc(px, py, r, 0, Math.PI * 2);
    x.fill();
  }
  puffTex = new THREE.CanvasTexture(c);
  puffTex.colorSpace = THREE.SRGBColorSpace;
  return puffTex;
}

/** A soft, round cloud made of a few glowing puffs that always face you. */
export function cloud(seed: number, dark: boolean, size = 1, opacity = 1) {
  const g = new THREE.Group();
  const mat = new THREE.SpriteMaterial({ map: puff(), color: dark ? '#8fa2c9' : '#ffffff', transparent: true, opacity: (dark ? 0.35 : 0.92) * opacity, depthWrite: false, fog: true });
  // (one material per cloud, so each can fade on its own)
  const n = 3 + Math.floor(hash(seed, 1) * 3);
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(mat);
    const k = (1.4 + hash(seed, i + 2) * 1.2) * size;
    s.scale.set(k * 1.6, k, 1);
    s.position.set((i - n / 2) * 0.9 * size, hash(seed, i + 9) * 0.3 * size, (hash(seed, i + 5) - 0.5) * 0.8 * size);
    g.add(s);
  }
  return g;
}

export function stars() {
  const n = 600;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = hash(i, 91) * Math.PI * 2;
    const b = hash(91, i) * Math.PI * 0.45;
    const r = 90;
    pos.set([Math.cos(a) * Math.cos(b) * r, Math.sin(b) * r + 5, Math.sin(a) * Math.cos(b) * r], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ color: '#dfe7ff', size: 0.35, sizeAttenuation: true, transparent: true, opacity: 0.85, fog: false }));
}
