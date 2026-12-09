import { describe, it, expect } from 'vitest';
import { landMask, isLand, LAND_W, LAND_H, LAND_FRACTION } from '../src/data/landmask';

describe('Natural Earth land mask', () => {
  it('decodes to a full W×H raster', () => {
    expect(landMask().length).toBe(LAND_W * LAND_H);
  });
  it('about 29% of Earth’s surface is land', () => {
    expect(LAND_FRACTION).toBeGreaterThan(0.27);
    expect(LAND_FRACTION).toBeLessThan(0.31);
  });
  it('known places are land or sea', () => {
    expect(isLand(10, 25)).toBe(true); // Sahara
    expect(isLand(-100, 40)).toBe(true); // Kansas
    expect(isLand(135, -25)).toBe(true); // Australia
    expect(isLand(0, -85)).toBe(true); // Antarctica
    expect(isLand(-150, 0)).toBe(false); // Pacific
    expect(isLand(-30, 30)).toBe(false); // Atlantic
    expect(isLand(80, -20)).toBe(false); // Indian Ocean
  });
});
