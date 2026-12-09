# OMNISCALE v2 — Improvement log

## Baseline (branch `omniscale-v2`, from `main` @ daac958)
- `npm install`: OK
- `npm run build`: OK — JS 722.26 kB (200.5 kB gzip), CSS 11.33 kB, built in 1.2 s
- `npm test`: 6 files, 76/76 tests pass (2.8 s)

## Why v1 looks fuzzy (audit, before fixing)
1. **Pixel ratio capped at 1.5** (1.25 on mobile), and adaptive resolution can drop it to 0.6× — on a 2× display the image is upscaled.
2. **Post chain has no MSAA**: the EffectComposer render targets have `samples = 0`, so the canvas `antialias: true` flag is ignored — every edge is aliased then smeared by bloom.
3. **Bloom is too strong and too low-threshold** (strength ~0.9–1.2, threshold 0.4–0.75, radius 0.6): mid-tone surfaces glow, halos everywhere. Bloom targets are also sized without the pixel ratio.
4. **Warp/grade pass always on**: a 10-tap radial blur with chromatic offset `0.004` is applied even when no warp is running, plus vignette and film grain on every frame.
5. **Stars are soft additive point sprites** with gaussian falloff and twinkle → blurry blobs.
6. **Huge radial-gradient glow sprites** (sun glow 60–260 units) wash out the scene.
7. **Text labels drawn on 64 px canvases** and scaled up as sprites.
8. **Stacked additive transparent shells** (atmosphere, halos) over-brighten edges.
9. **1 px GL lines** for orbits — aliased and shimmering.
10. **Low-segment spheres** (24–64 segments) show faceted silhouettes.
11. **Depth precision**: near 0.01 / far 20000 → z-fighting on coplanar shells and rings.
12. **Canvas textures without mipmaps/anisotropy** shimmer at grazing angles.

## Fixes (see sections below as they land)

| # | Cause | Fix (v2) |
|---|---|---|
| 1 | Pixel ratio capped at 1.5, adaptive drop to 0.6× | Quality tiers (Low/Medium/High/Ultra, auto-detected from GPU string, cores, memory and screen) with pixel ratio `min(devicePixelRatio, 2)` on High/Ultra; adaptive floor raised to max(0.75, 0.6·PR). `src/core/quality.ts` |
| 2 | No MSAA in the post chain | Composer uses a HalfFloat render target with `samples` = 4 (Medium/High) or 8 (Ultra); canvas antialias off (it did nothing). |
| 3 | Bloom too strong / low threshold | Crisp look (default) clamps bloom to strength ≤ 0.4, radius ≤ 0.35, threshold ≥ 0.95 in HDR, so only the Sun and true highlights glow. Bloom sized with the pixel ratio. |
| 4 | Warp/grade pass always on | The pass is disabled unless a warp is running or a Cinematic effect is on; vignette, grain and chromatic aberration are OFF by default and toggled individually in the Graphics panel (`O`). |
| 5 | Soft star sprites | `src/render/stars.ts`: 66 real bright stars + a magnitude-distributed catalogue (N(<m) ∝ 10^0.45m), colour from B−V via Ballesteros' temperature formula, drawn as hard-edged discs 0.7–4.6 px with analytic coverage AA, plus a Milky Way band in true galactic coordinates. |
| 6 | Huge glow sprites | Glow sprites are smaller and tighter in Crisp; the Observatory's Sun is a real limb-darkened, granulated sphere with a thin corona instead. |
| 7 | 64 px text sprites | Text sprites render at 2–3× with a stroke instead of a blur shadow; Observatory labels are crisp HTML. |
| 8 | Stacked additive shells | Observatory atmospheres are a single raymarched Rayleigh + Mie shell with premultiplied alpha (no additive stacking). |
| 9 | 1 px aliased lines | MSAA now applies to lines; orbit lines fade with distance. |
| 10 | Low-segment spheres | Tier segment counts up to 192 (High) / 256 (Ultra) for Observatory bodies, with normal maps baked on the GPU at 1–4k. |
| 11 | Depth precision | Reversed-Z depth (`reverseDepthBuffer`, float depth texture) when `EXT_clip_control` exists; the Observatory also uses a floating origin and near/far planes that follow the nearest surface. |
| 12 | No mipmaps / anisotropy | Baked textures are mipmapped render targets with anisotropic filtering (up to 16× on Ultra). |

A **Graphics panel** (`O`, or ⚙ Graphics) reports FPS, frame time, resolution, pixel ratio, draw calls, triangles, MSAA samples, depth mode, tier, look and GPU, and lets you change all of the above. `C` toggles Crisp ↔ Cinematic.
