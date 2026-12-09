/**
 * Quality ladder (Low / Medium / High / Ultra) with auto-detection, plus the look
 * (Crisp / Cinematic) and post-effect toggles. Persisted in localStorage; `?q=`
 * and `?test=1` override for the session.
 */
export type Tier = 'low' | 'medium' | 'high' | 'ultra';
export type Look = 'crisp' | 'cinematic';
export const TIERS: Tier[] = ['low', 'medium', 'high', 'ultra'];

export interface TierSettings {
  /** Upper bound on device pixel ratio. */
  maxPR: number;
  /** MSAA samples for the HDR render target. */
  msaa: number;
  /** Procedural texture bake size (equirect width). */
  tex: number;
  /** Sphere segments for hero bodies. */
  seg: number;
  /** Anisotropic filtering. */
  aniso: number;
  /** Catalogue stars drawn. */
  stars: number;
  /** Instance count multiplier. */
  inst: number;
  /** fBm octaves in procedural shaders. */
  octaves: number;
}

export const TIER_SETTINGS: Record<Tier, TierSettings> = {
  low: { maxPR: 1, msaa: 0, tex: 1024, seg: 64, aniso: 1, stars: 3000, inst: 0.35, octaves: 3 },
  medium: { maxPR: 1.5, msaa: 4, tex: 2048, seg: 128, aniso: 4, stars: 6000, inst: 0.6, octaves: 4 },
  high: { maxPR: 2, msaa: 4, tex: 2048, seg: 192, aniso: 8, stars: 9000, inst: 1, octaves: 5 },
  ultra: { maxPR: 2, msaa: 8, tex: 4096, seg: 256, aniso: 16, stars: 14000, inst: 1.6, octaves: 6 },
};

export interface DeviceInfo {
  dpr: number;
  cores: number;
  mobile: boolean;
  gpu: string;
  memGB?: number;
}

/** Pure tier heuristic (unit-tested). */
export function pickTier(d: DeviceInfo): Tier {
  const g = d.gpu.toLowerCase();
  const weak = /swiftshader|llvmpipe|software|mali-[gt][0-9]{2}\b|adreno \(tm\) [3-5]|powervr|intel\(r\) (hd|uhd) graphics [0-9]{3}\b/.test(g);
  const strong = /rtx|radeon rx|geforce gtx 1[0-9]{3}|apple m[1-9] (pro|max|ultra)|apple m[2-9]|rx [5-9][0-9]{3}|arc a/.test(g);
  if (weak) return 'low';
  if (d.mobile) return d.cores >= 8 && !weak ? 'medium' : 'low';
  if (strong && d.cores >= 8) return 'ultra';
  if (d.cores >= 4) return 'high';
  return 'medium';
}

export function pixelRatioFor(tier: Tier, dpr: number): number {
  return Math.max(0.75, Math.min(dpr || 1, TIER_SETTINGS[tier].maxPR));
}

const hasWindow = typeof location !== 'undefined';
const search = hasWindow ? new URLSearchParams(location.search) : new URLSearchParams();
const test = search.get('test') === '1';
const mobile = typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
const store: { getItem(k: string): string | null; setItem(k: string, v: string): void } =
  typeof localStorage !== 'undefined' ? localStorage : { getItem: () => null, setItem: () => {} };

function detectGpu(): string {
  if (typeof document === 'undefined') return '';
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext?.('webgl2') as WebGL2RenderingContext | null;
    if (!gl) return 'software';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const s = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return s;
  } catch {
    return '';
  }
}

const dpr = typeof devicePixelRatio !== 'undefined' ? devicePixelRatio : 1;
const stored = store.getItem('omni.tier') as Tier | 'auto' | null;
const urlTier = search.get('q') as Tier | null;
const gpu = test ? '' : detectGpu();
const autoTier: Tier = test ? 'low' : pickTier({ dpr, cores: (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4, mobile, gpu });
const tier: Tier = test ? 'low' : urlTier && TIERS.includes(urlTier) ? urlTier : stored && stored !== 'auto' && TIERS.includes(stored) ? stored : autoTier;
const S = TIER_SETTINGS[tier];
const look: Look = (search.get('look') as Look) || ((store.getItem('omni.look') as Look) ?? 'crisp');
const flag = (k: string, def: boolean) => {
  const u = search.get(k);
  if (u != null) return u === '1';
  const v = store.getItem('omni.' + k);
  return v == null ? def : v === '1';
};

export const Q = {
  test,
  /** Legacy flag used by v1 scenes: true on the Low tier. */
  low: test || tier === 'low',
  tier,
  autoTier,
  tierIsAuto: !urlTier && (!stored || stored === 'auto'),
  gpu,
  settings: S,
  pixelRatio: test ? 1 : pixelRatioFor(tier, dpr),
  msaa: test ? 0 : S.msaa,
  bloom: !test,
  octaves: test ? 3 : S.octaves,
  stars: test ? 1500 : S.stars,
  look: (look === 'cinematic' ? 'cinematic' : 'crisp') as Look,
  /** Reversed-Z depth (needs EXT_clip_control; three falls back silently). */
  reverseZ: !test && flag('rz', true),
  agx: flag('agx', false),
  vignette: flag('vig', false),
  grain: flag('grain', false),
  chroma: flag('chroma', false),
  /** Scale an instance count for the current quality. */
  n(count: number): number {
    return test ? Math.max(1, Math.floor(count / 5)) : Math.max(1, Math.floor(count * (tier === 'ultra' ? 1 : S.inst)));
  },
  seg(segments: number): number {
    return test ? Math.max(8, Math.floor(segments / 2)) : tier === 'low' ? Math.max(12, Math.floor(segments * 0.75)) : tier === 'medium' ? segments : Math.floor(segments * 1.5);
  },
  get crisp(): boolean {
    return this.look === 'crisp';
  },
};
export type Quality = typeof Q;

/** Persist a setting and reload so every buffer/texture is rebuilt cleanly. */
export function saveSetting(key: 'tier' | 'look' | 'rz' | 'agx' | 'vig' | 'grain' | 'chroma', value: string, reload = true): void {
  store.setItem('omni.' + key, value);
  if (reload && typeof location !== 'undefined') location.reload();
}
