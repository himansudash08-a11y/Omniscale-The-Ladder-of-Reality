import { describe, it, expect } from 'vitest';
import { rot4, mul4, transpose4, det4, apply4, identity4, PLANES, rotation6, tesseractVertices, tesseractEdges, project4to3, hopf, type Mat4 } from '../src/physics/rot4d';

const close = (a: Mat4, b: Mat4, eps = 1e-9) => a.every((v, i) => Math.abs(v - b[i]) < eps);

describe('4D rotation matrices', () => {
  for (const p of PLANES) {
    it(`${p} rotation is orthogonal with det +1`, () => {
      const m = rot4(p, 0.73);
      expect(close(mul4(m, transpose4(m)), identity4())).toBe(true);
      expect(det4(m)).toBeCloseTo(1, 12);
    });
    it(`${p} rotation by 2π is the identity and angles add`, () => {
      expect(close(rot4(p, Math.PI * 2), identity4())).toBe(true);
      expect(close(mul4(rot4(p, 0.4), rot4(p, 0.5)), rot4(p, 0.9))).toBe(true);
    });
  }
  it('xw rotation leaves y and z fixed and mixes x with w', () => {
    const v = apply4(rot4('xw', Math.PI / 2), [1, 2, 3, 0]);
    expect(v[0]).toBeCloseTo(0);
    expect(v[1]).toBeCloseTo(2);
    expect(v[2]).toBeCloseTo(3);
    expect(v[3]).toBeCloseTo(1);
  });
  it('composite 6-plane rotation preserves length (isometry) and is special orthogonal', () => {
    const m = rotation6({ xy: 0.3, xz: -1.1, xw: 2.2, yz: 0.7, yw: -0.4, zw: 1.9 });
    const v: [number, number, number, number] = [0.3, -1.2, 2.5, 0.8];
    const r = apply4(m, v);
    expect(Math.hypot(...r)).toBeCloseTo(Math.hypot(...v), 12);
    expect(det4(m)).toBeCloseTo(1, 10);
  });
  it('double rotation: xy and zw commute (disjoint planes)', () => {
    expect(close(mul4(rot4('xy', 0.6), rot4('zw', 1.3)), mul4(rot4('zw', 1.3), rot4('xy', 0.6)))).toBe(true);
  });
  it('xy and xw do not commute', () => {
    expect(close(mul4(rot4('xy', 0.6), rot4('xw', 1.3)), mul4(rot4('xw', 1.3), rot4('xy', 0.6)))).toBe(false);
  });
  it('tesseract has 16 vertices and 32 unit-step edges of length 2', () => {
    const v = tesseractVertices();
    const e = tesseractEdges();
    expect(v.length).toBe(16);
    expect(e.length).toBe(32);
    for (const [a, b] of e) expect(Math.hypot(...v[a].map((x, i) => x - v[b][i]))).toBeCloseTo(2);
  });
  it('perspective projection: w=0 is unchanged, nearer w is magnified', () => {
    expect(project4to3([1, 1, 1, 0], 3)).toEqual([1, 1, 1]);
    expect(project4to3([1, 0, 0, 1], 3)[0]).toBeCloseTo(1.5);
  });
  it('Hopf coordinates land on the unit 3-sphere', () => {
    for (let i = 0; i < 20; i++) expect(Math.hypot(...hopf(i * 0.3, i * 0.7, i * 1.1))).toBeCloseTo(1, 12);
  });
});
