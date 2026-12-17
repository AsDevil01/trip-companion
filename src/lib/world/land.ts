// A floating piece of land: a low-poly top shaped by a height function, a jagged rock underside, and water.
import * as THREE from 'three';

import { fbm } from './noise';

export const WATER = 0.32;

export type Palette = Record<'sand' | 'grass' | 'deep' | 'dry' | 'rock' | 'snow' | 'dune' | 'town' | 'water' | 'sideTop' | 'side', THREE.Color>;
export const palette = (dark: boolean): Palette => ({
  sand: new THREE.Color(dark ? '#b49a6c' : '#ead6a6'),
  grass: new THREE.Color(dark ? '#4d7a46' : '#7fb46a'),
  deep: new THREE.Color(dark ? '#2f5a3a' : '#4f8a4c'),
  dry: new THREE.Color(dark ? '#8f7a4a' : '#c9b073'),
  rock: new THREE.Color(dark ? '#6b6760' : '#8f877b'),
  snow: new THREE.Color('#f5f7fb'),
  dune: new THREE.Color(dark ? '#b8834a' : '#e3b273'),
  town: new THREE.Color(dark ? '#9c9486' : '#d3c9b6'),
  water: new THREE.Color(dark ? '#2b6fa8' : '#3d94c9'),
  sideTop: new THREE.Color(dark ? '#5a4632' : '#8a6a48'),
  side: new THREE.Color(dark ? '#2f2722' : '#5f4a37'),
});

export type LandSpec = {
  radius: number;
  segments: number;
  /** Height of the top at (x, z), in the land's own coordinates. Should fall toward the rim. */
  height: (x: number, z: number) => number;
  colour: (x: number, z: number, h: number, slope: number) => THREE.Color;
  depth: number;
  water: boolean;
  pal: Palette;
  seed: number;
};

export function makeLand(s: LandSpec) {
  const group = new THREE.Group();
  const R = s.radius;

  // Top.
  const geo = new THREE.PlaneGeometry(R * 2, R * 2, s.segments, s.segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > R) {
      x = (x / r) * R;
      z = (z / r) * R;
    }
    pos.setXYZ(i, x, s.height(x, z), z);
  }
  const flat = geo.toNonIndexed();
  const fp = flat.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(fp.count * 3);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  const e = new THREE.Vector3();
  for (let i = 0; i < fp.count; i += 3) {
    a.fromBufferAttribute(fp, i);
    b.fromBufferAttribute(fp, i + 1);
    c.fromBufferAttribute(fp, i + 2);
    n.subVectors(c, b).cross(e.subVectors(a, b)).normalize();
    const cx = (a.x + b.x + c.x) / 3;
    const cz = (a.z + b.z + c.z) / 3;
    const ch = (a.y + b.y + c.y) / 3;
    const k = s.colour(cx, cz, ch, Math.acos(Math.min(1, Math.abs(n.y)))).clone();
    k.offsetHSL(0, 0, (fbm(cx * 3 + s.seed, cz * 3) - 0.5) * 0.06);
    for (let j = 0; j < 3; j++) col.set([k.r, k.g, k.b], (i + j) * 3);
  }
  flat.setAttribute('color', new THREE.BufferAttribute(col, 3));
  flat.computeVertexNormals();
  const top = new THREE.Mesh(flat, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92 }));
  top.receiveShadow = true;
  top.castShadow = true;
  group.add(top);

  // Underside: a cliff band, then jagged rock in darker and lighter layers, tapering to a point.
  const pts: THREE.Vector2[] = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = 0.5 - t * s.depth;
    const w = R * (1 - Math.pow(t, 0.8)) * (0.97 + 0.05 * Math.sin(i * 2.3 + s.seed));
    pts.push(new THREE.Vector2(Math.max(0.04, w), y));
  }
  const lg = new THREE.LatheGeometry(pts, Math.max(18, Math.round(R * 5)));
  const lp = lg.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < lp.count; i++) {
    const x = lp.getX(i);
    const y = lp.getY(i);
    const z = lp.getZ(i);
    if (y < 0.35) {
      const j = fbm(x * 0.7 + s.seed, z * 0.7 + y * 0.5) - 0.5;
      lp.setXYZ(i, x * (1 + j * 0.45), y + j * 0.9, z * (1 + j * 0.45));
    }
  }
  const lf = lg.toNonIndexed();
  const lfp = lf.attributes.position as THREE.BufferAttribute;
  const lc = new Float32Array(lfp.count * 3);
  for (let i = 0; i < lfp.count; i++) {
    const y = lfp.getY(i);
    const band = Math.floor((0.6 - y) / 0.8) % 2;
    const k = s.pal.sideTop.clone().lerp(s.pal.side, Math.min(1, (0.6 - y) / (s.depth * 0.8)));
    k.offsetHSL(0, 0, band ? -0.03 : 0.025);
    if (y > 0.2) k.copy(s.pal.grass).lerp(s.pal.sideTop, 0.4);
    lc.set([k.r, k.g, k.b], i * 3);
  }
  lf.setAttribute('color', new THREE.BufferAttribute(lc, 3));
  lf.computeVertexNormals();
  group.add(new THREE.Mesh(lf, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 })));

  if (s.water) {
    const w = new THREE.Mesh(
      new THREE.CircleGeometry(R - 0.12, Math.max(24, Math.round(R * 8))).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: s.pal.water, transparent: true, opacity: 0.86, roughness: 0.12, metalness: 0.1 }),
    );
    w.position.y = WATER;
    w.receiveShadow = true;
    group.add(w);
  }

  const ground = (x: number, z: number) => Math.max(s.height(x, z), s.water ? WATER : -9);
  return { group, ground, land: s.height };
}

/** Points on land between two heights, scattered around (cx, cz). */
export function scatter(height: (x: number, z: number) => number, R: number, n: number, cx: number, cz: number, spread: number, lo: number, hi: number, seed: number, hashFn: (a: number, b: number) => number) {
  const out: [number, number, number][] = [];
  for (let i = 0; i < n * 10 && out.length < n; i++) {
    const a = hashFn(i + seed, seed) * Math.PI * 2;
    const r = Math.sqrt(hashFn(seed, i + seed * 2)) * spread;
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    if (Math.hypot(x, z) > R - 0.5) continue;
    const h = height(x, z);
    if (h < lo || h > hi) continue;
    out.push([x, h, z]);
  }
  return out;
}
