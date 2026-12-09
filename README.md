# OMNISCALE — The Ladder of Reality

A cinematic, offline, browser-based 3D experience that shows Earth and the Solar System two ways:

- **Wing A, the Dimensional Ladder:** 11 levels themed on the "11 dimensions" of M-theory, plus a real 4D-rotation viewer.
- **Wing B, the Kardashev Ladder:** humanity at K ≈ 0.73, then Types I–VII, plus a "Great Silence" waste-heat overlay.

Every scene carries a visible **REAL / MODEL / SPECULATIVE** tag, and each wing has a "What is actually true?" panel (key `I`).

Built with **Vite + TypeScript + three.js (WebGL2)**. The only runtime dependency is `three`. It has no backend, makes no network requests and loads no asset files: every texture, mesh and sound is generated procedurally.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production bundle in dist/
npm run preview    # serve dist/
npm test           # vitest
```

- Append `?test=1` to the URL (before the `#`) for low-quality mode: no bloom, no warp pass, pixel ratio 1, about 1/5 of the instance counts, and fewer noise octaves and raymarch steps.
- Example states: `#/a/6?n=5`, `#/a/4?c=1&block=1`, `#/b/2?cov=0.3`, `#/b/3?f=0.4&ir=1`, `#/b/silence?f=0.9&r=1`, `#/tour`.

## Controls

| Key | Action |
|---|---|
| `H` | Hub |
| `A` / `B` | Enter Wing A / B (from the hub) |
| `←` `→` | Previous / next level (skip during the tour) |
| `1`–`9`, `0`, `-` | Jump to levels 1–11 |
| `V` | 4D rotation viewer |
| `G` | Great Silence overlay |
| `T` | Grand Tour (automatic, loops) |
| `Esc` | Exit tour / close overlays |
| Drag / right-drag / wheel | Orbit / pan / zoom (touch: one finger / two fingers / pinch) |
| `W` `A` `S` `D`, `Q` `E`, `Shift` | Fly, down/up, faster |
| `Space`, `[` `]` | Play/pause time (or the tour), slower/faster |
| `I`, `P`, `M`, `?` | Truth panel, collapse panel, mute music, help |

## Architecture

```
src/
  main.ts            routing, keyboard, tour and music wiring
  core/engine.ts     renderer, EffectComposer (Render → UnrealBloom → Warp/grade → Output with ACES), fly camera, level lifecycle
  core/hud.ts        dark-glass DOM HUD: tags, physics panel, level controls, Powers-of-Ten ruler, time bar, overlays
  core/route.ts      pure URL-hash parse/serialise
  core/tour.ts       Grand Tour script and player
  core/audio.ts      generative WebAudio soundtrack
  physics/           orbits.ts, rot4d.ts, kardashev.ts (pure, unit-tested)
  scenes/            reusable Earth / Sun / planets / starfield / SolarSystem
  levels/a/*.ts      Wing A levels (a1…a11, a4d)
  levels/b/*.ts      Wing B levels (b1…b7, silence) + gauge / power calculator
tests/               vitest suites + a headless harness
```

Each level is a module `{ create(ctx) → { scene, update, dispose, scaleExp, tourCamera } }`, and the engine switches between levels with a shader warp.

## Verification

- `tests/kardashev.test.ts`: Sagan's K formula, humanity ≈ 0.73, extended types, Dyson shell temperature, Wien peaks, growth and expansion times.
- `tests/rot4d.test.ts`: all six plane rotations are orthogonal with det +1, angles add, 2π gives the identity, isometry, (non-)commutation, tesseract topology, Hopf points on S³.
- `tests/orbits.test.ts`: periods agree with Kepler III (GM☉) to within 0.5%, longitude periodicity, inclined circle radius, J2000 dates.
- `tests/route.test.ts`: hash round-trips, including encoded characters, and every level key maps to a route and back.
- `tests/levels.test.ts`: every level is instantiated in Node with DOM stubs and runs several update and tour-camera frames, and **every ShaderMaterial is compiled with `glslangValidator`** using three.js-equivalent GLSL ES 3.00 prefixes. The shader step is skipped if glslang is not installed (`apt install glslang-tools`). A negative test proves the compiler check really rejects broken GLSL.
- `tests/tour.test.ts`: the tour lasts 4–5 minutes, visits every level and points only at real levels.

No browser or screenshot automation was used (it was not available in the build environment). Visual tuning was therefore done by reasoning, not by looking at frames.

## Every approximation

### Shared engine
- **Orbits** are circular and use J2000 mean longitudes and real sidereal periods (Standish mean elements). There is no eccentricity, no precession and no perturbations. Ascending nodes are all placed at longitude 0, so only the inclination magnitude is real.
- **Distances and sizes are compressed** so everything fits on screen. Orbit radius = 12 + 18·√a scene units, planet radius = (R/R⊕)^0.45, Sun radius = 4 units, Moon distance = 3.2 Earth radii (real: 60).
- **Axial tilts are real magnitudes**, but every pole is tilted about the same axis. Earth's tilt direction gives correct seasons; other planets' pole directions are simplified. Venus and Uranus spin retrograde because of their negative rotation periods.
- **Earth's surface, clouds and city lights are procedural noise** and do not depict real geography. Earth's spin follows GMST (280.46° + 360.9856474°·d) but is not aligned to real longitudes. The Moon uses its mean longitude only.
- **The Powers-of-Ten ruler** is exact in spirit, not in metres. In solar scenes the scale is a log-compressed mapping of camera distance. In abstract levels it is conceptual: A5 magnification, A6/A11 near the Planck scale, and B5–B7 clamped at the observable universe.
- **Background starfields are random.** Bloom, vignette, grain and the warp transition are artistic.

### Wing A
- **A1:** the "shadow" mode uses the x-coordinate of the compressed orbits. "True 1D" gravity is a toy model: constant force, arbitrary G, elastic collisions with 2% loss.
- **A2:** the interior boundaries are PREM radii: inner core 1221 km, outer core 3480 km, 670 km discontinuity, crust about 35 km (true to scale, so very thin). The flatlander's view width uses a simplified angular size.
- **A4:** 1 AU = 6 units. The Moon's orbit is exaggerated about 50×. Light-cone slopes are exact for the chosen time scale, but cones are drawn only to a finite radius. The helices are circular.
- **A5:** the extra-dimension circles are magnified by up to about 10³⁵, and bead charges are random. The "KK mass" readout is order-of-magnitude: |n| × about 1.2 × 10¹⁹ GeV for R = ℓ_P. The sheet's curvature is schematic.
- **A6:** this is a 2D real slice of the quintic Calabi–Yau, projected from 4D with angle α (Hanson 1994). The animation rotates the C² phases, and the projection, not the manifold, changes. Real Calabi–Yau threefolds have 6 real dimensions.
- **A7:** a binary branching tree with up to 8 levels. Real decoherence branching is continuous and vastly more prolific.
- **A8:** the constants change the scene through toy scalings: L ∝ G⁴α⁻², T⊕ = 288 K·L^¼, lifetime = 10 Gyr/L, star T = 5772 K·L^¼ (fixed radius), and galaxy formation ∝ 1/(1+(Λ/300)²). Chemistry is judged OK when α is within ±25%. These are cartoons, not predictions.
- **A9:** effective radial Kepler Hamiltonian in units GM = 1 with r_⊕ = 1. Flow uses a leapfrog integrator, particles respawn at the edges and the height of the surface is clamped.
- **A10:** the c–G–ħ cube is a real teaching device. The "landscape" points and the "swampland" haze are decorative.
- **A11:** 2D sheets stand in for 3-branes, and the bulk direction is drawn vertically. The cycle timing and the collision visuals are artistic.
- **4D viewer:** perspective projection from 4D with the eye on +w at distance d (default 3). The 3-sphere is a finite sample of Hopf fibres. The rotation matrices are exact.

### Wing B
- Sagan's formula is exact. Humanity's power is taken as 1.9 × 10¹³ W (about 600 EJ/yr primary energy), which gives K = 0.728.
- Types I–III use Sagan's round numbers (10¹⁶, 10²⁶, 10³⁶ W). Types IV–VII continue the formula, adding 10 orders of magnitude per type. This is not a standard definition, and it is labelled SPECULATIVE on screen.
- **B1:** the megastructures are not to scale. The ring is at 1.55 R⊕ and the tethers end at 2.15 R⊕, whereas real space elevators reach geostationary orbit at 6.6 R⊕. The weather-controlled hurricane, the grid and the cities are stylised. The power calculator adds population × per-capita power to a fraction × 1.74 × 10¹⁷ W.
- **B2:** coverage f maps to a visible collector count (up to 9,000 panels representing ~10¹⁷ km²). The collectors' orbital speeds follow Kepler's r^-1.5 law in display units. Mass assumes 1 kg/m² at 1 AU. The Shkadov estimate assumes half the light is reflected (F = 0.5·L/c).
- **B3:** the galaxy is procedural (two-armed log spiral, pitch 13°, 1 unit = 1,000 ly). About 140,000 sample stars stand in for about 2 × 10¹¹. Luminosity is taken as 2.5 × 10¹⁰ L☉. Harvesting spreads by distance from the Sun. Expansion time = D/v + (D/10 ly)·pause, which ignores galactic rotation and stellar motion.
- **B4–B7** are illustrative. B5's limit uses about 1.5 × 10⁵³ kg of ordinary matter × c² ÷ 13.8 Gyr. B7 is a symbolic fractal.
- **Great Silence:** the shell radiates the full stellar luminosity as a single blackbody, T = (L/4πR²σ)^¼. Spectra are normalised so that equal luminosity gives an equal λF_λ peak height. WISE band centres are 3.4, 4.6, 12 and 22 µm.

### Tour and audio
- Narration is on-screen text only. The music is generated live, and browsers start audio only after the first click or key press; the tour itself needs no input.
