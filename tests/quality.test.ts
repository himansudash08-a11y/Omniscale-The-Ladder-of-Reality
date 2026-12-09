import { describe, it, expect } from 'vitest';
import { pickTier, pixelRatioFor, TIER_SETTINGS, TIERS } from '../src/core/quality';

describe('quality tiers', () => {
  it('software renderers get Low', () => {
    expect(pickTier({ dpr: 1, cores: 16, mobile: false, gpu: 'Google SwiftShader' })).toBe('low');
    expect(pickTier({ dpr: 1, cores: 8, mobile: false, gpu: 'llvmpipe (LLVM 15.0.7, 256 bits)' })).toBe('low');
  });
  it('discrete GPUs with many cores get Ultra', () => {
    expect(pickTier({ dpr: 2, cores: 12, mobile: false, gpu: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)' })).toBe('ultra');
  });
  it('typical laptops get High, phones Medium/Low', () => {
    expect(pickTier({ dpr: 2, cores: 8, mobile: false, gpu: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics)' })).toBe('high');
    expect(pickTier({ dpr: 3, cores: 8, mobile: true, gpu: 'Apple GPU' })).toBe('medium');
    expect(pickTier({ dpr: 2, cores: 4, mobile: true, gpu: 'Adreno (TM) 506' })).toBe('low');
  });
  it('pixel ratio is min(devicePixelRatio, tier cap) and never above 2', () => {
    expect(pixelRatioFor('ultra', 3)).toBe(2);
    expect(pixelRatioFor('high', 1.25)).toBe(1.25);
    expect(pixelRatioFor('low', 2)).toBe(1);
    for (const t of TIERS) expect(TIER_SETTINGS[t].maxPR).toBeLessThanOrEqual(2);
  });
  it('tiers are monotone in cost', () => {
    for (let i = 1; i < TIERS.length; i++) {
      const a = TIER_SETTINGS[TIERS[i - 1]], b = TIER_SETTINGS[TIERS[i]];
      expect(b.tex).toBeGreaterThanOrEqual(a.tex);
      expect(b.seg).toBeGreaterThanOrEqual(a.seg);
      expect(b.stars).toBeGreaterThanOrEqual(a.stars);
    }
  });
});
