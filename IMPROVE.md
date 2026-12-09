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
