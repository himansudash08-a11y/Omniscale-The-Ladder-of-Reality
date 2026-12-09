import { LAND_RLE, LAND_W, LAND_H } from './landmask.gen';

export { LAND_W, LAND_H, LAND_FRACTION } from './landmask.gen';

function b64bytes(s: string): Uint8Array {
  if (typeof atob === 'function') {
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  // Node (tests)
  return new Uint8Array((globalThis as any).Buffer.from(s, 'base64'));
}

let cache: Uint8Array<ArrayBuffer> | null = null;

/** Decode the Natural Earth land mask: W×H bytes, 255 = land, row 0 = 90°N, column 0 = 180°W. */
export function landMask(): Uint8Array<ArrayBuffer> {
  if (cache) return cache;
  const bytes = b64bytes(LAND_RLE);
  const out = new Uint8Array(LAND_W * LAND_H);
  let p = 0;
  let i = 0;
  for (let y = 0; y < LAND_H; y++) {
    let x = 0;
    let land = false;
    while (x < LAND_W) {
      let n = 0;
      let shift = 0;
      let b: number;
      do {
        b = bytes[p++];
        n |= (b & 0x7f) << shift;
        shift += 7;
      } while (b & 0x80);
      if (land) out.fill(255, i + x, i + x + n);
      x += n;
      land = !land;
    }
    i += LAND_W;
  }
  cache = out;
  return out;
}

/** Is (lon, lat) in degrees land? */
export function isLand(lon: number, lat: number): boolean {
  const m = landMask();
  const x = Math.min(LAND_W - 1, Math.max(0, Math.floor(((lon + 180) / 360) * LAND_W)));
  const y = Math.min(LAND_H - 1, Math.max(0, Math.floor(((90 - lat) / 180) * LAND_H)));
  return m[y * LAND_W + x] > 127;
}
