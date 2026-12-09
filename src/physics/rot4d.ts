/** Real 4D rotations. Matrices are 4×4, row-major, acting on column vectors [x, y, z, w]. */
export type Vec4 = [number, number, number, number];
export type Mat4 = number[]; // length 16
export type Plane = 'xy' | 'xz' | 'xw' | 'yz' | 'yw' | 'zw';
export const PLANES: Plane[] = ['xy', 'xz', 'xw', 'yz', 'yw', 'zw'];
const AX: Record<string, number> = { x: 0, y: 1, z: 2, w: 3 };

export function identity4(): Mat4 {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

/** Simple rotation by angle θ in the given coordinate plane (Givens rotation). */
export function rot4(plane: Plane, theta: number): Mat4 {
  const m = identity4();
  const i = AX[plane[0]];
  const j = AX[plane[1]];
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  m[i * 4 + i] = c;
  m[i * 4 + j] = -s;
  m[j * 4 + i] = s;
  m[j * 4 + j] = c;
  return m;
}

export function mul4(a: Mat4, b: Mat4): Mat4 {
  const r = new Array(16).fill(0);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[i * 4 + k] * b[k * 4 + j];
    r[i * 4 + j] = s;
  }
  return r;
}

export function transpose4(a: Mat4): Mat4 {
  const r = new Array(16);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) r[j * 4 + i] = a[i * 4 + j];
  return r;
}

export function det4(m: Mat4): number {
  const a = (r: number, c: number) => m[r * 4 + c];
  let det = 0;
  for (let c = 0; c < 4; c++) {
    const sub: number[] = [];
    for (let r = 1; r < 4; r++) for (let k = 0; k < 4; k++) if (k !== c) sub.push(a(r, k));
    const d3 = sub[0] * (sub[4] * sub[8] - sub[5] * sub[7]) - sub[1] * (sub[3] * sub[8] - sub[5] * sub[6]) + sub[2] * (sub[3] * sub[7] - sub[4] * sub[6]);
    det += (c % 2 ? -1 : 1) * a(0, c) * d3;
  }
  return det;
}

export function apply4(m: Mat4, v: Vec4): Vec4 {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2] + m[3] * v[3],
    m[4] * v[0] + m[5] * v[1] + m[6] * v[2] + m[7] * v[3],
    m[8] * v[0] + m[9] * v[1] + m[10] * v[2] + m[11] * v[3],
    m[12] * v[0] + m[13] * v[1] + m[14] * v[2] + m[15] * v[3],
  ];
}

/** Compose rotations in all six planes (applied xy first … zw last). */
export function rotation6(angles: Partial<Record<Plane, number>>): Mat4 {
  let m = identity4();
  for (const p of PLANES) if (angles[p]) m = mul4(rot4(p, angles[p]!), m);
  return m;
}

/** Perspective projection from 4D to 3D with the 4D eye on the +w axis at distance d. */
export function project4to3(v: Vec4, d = 3): [number, number, number] {
  const k = d / (d - v[3]);
  return [v[0] * k, v[1] * k, v[2] * k];
}

export function tesseractVertices(): Vec4[] {
  const out: Vec4[] = [];
  for (let i = 0; i < 16; i++) out.push([i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1, i & 8 ? 1 : -1]);
  return out;
}

/** Edges join vertices that differ in exactly one coordinate: 32 edges. */
export function tesseractEdges(): [number, number][] {
  const e: [number, number][] = [];
  for (let i = 0; i < 16; i++) for (let b = 0; b < 4; b++) {
    const j = i ^ (1 << b);
    if (j > i) e.push([i, j]);
  }
  return e;
}

/** Point on the unit 3-sphere from Hopf coordinates (η, ξ1, ξ2). */
export function hopf(eta: number, x1: number, x2: number): Vec4 {
  return [Math.cos(x1) * Math.sin(eta), Math.sin(x1) * Math.sin(eta), Math.cos(x2) * Math.cos(eta), Math.sin(x2) * Math.cos(eta)];
}
