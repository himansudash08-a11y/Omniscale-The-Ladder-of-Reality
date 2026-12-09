import { describe, it, expect } from 'vitest';
import { parseHash, toHash, routeKey, keyToRoute, type Route } from '../src/core/route';
import { installDom } from './harness';
installDom();

describe('URL-hash state', () => {
  const cases: Route[] = [
    { view: 'hub', id: null, params: {} },
    { view: 'a', id: '6', params: {} },
    { view: 'a', id: '4d', params: { xw: '0.45', shape: 'sphere' } },
    { view: 'b', id: '2', params: { cov: '0.0500', lift: '0' } },
    { view: 'b', id: 'silence', params: { f: '0.50', r: '1.0', ir: '1' } },
    { view: 'a', id: '8', params: { G: '1.20', alpha: '0.80', note: 'a b&c=d/é' } },
    { view: 'tour', id: null, params: {} },
    { view: 'sol', id: null, params: { t: '5.40000e+9', focus: 'comet:halley', branch: 'C', scale: 'true' } },
  ];
  for (const r of cases) {
    it(`round-trips ${toHash(r)}`, () => {
      expect(parseHash(toHash(r))).toEqual(r);
      expect(toHash(parseHash(toHash(r)))).toBe(toHash(r));
    });
  }
  it('serialises params in sorted order (stable URLs)', () => {
    expect(toHash({ view: 'b', id: '3', params: { ir: '1', f: '0.2' } })).toBe('#/b/3?f=0.2&ir=1');
  });
  it('defaults to the hub for empty or bare hashes', () => {
    expect(parseHash('')).toEqual({ view: 'hub', id: null, params: {} });
    expect(parseHash('#')).toEqual({ view: 'hub', id: null, params: {} });
    expect(parseHash('#/')).toEqual({ view: 'hub', id: null, params: {} });
  });
  it('accepts hashes without a leading slash and flag params', () => {
    expect(parseHash('#a/5?n=2&zoom')).toEqual({ view: 'a', id: '5', params: { n: '2', zoom: '' } });
  });
  it('level keys map to routes and back for every registered level', async () => {
    const { ALL } = await import('../src/levels/registry');
    for (const l of ALL) {
      const r = keyToRoute(l.key, { x: '1' });
      expect(routeKey(parseHash(toHash(r)))).toBe(l.key);
    }
  });
});
