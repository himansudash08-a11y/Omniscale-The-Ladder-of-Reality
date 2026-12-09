# Decisions (one line each)

- 2026-12-09: Working dir /home/user was not a git repo; created /home/user/omniscale as a standalone git repo.
- Stack: Vite 5 + TypeScript 5 + three 0.170 (+ vitest). No other runtime deps; post-processing from three/examples (ships with three).
- Single canvas + single EffectComposer; each level is a module exposing build()/update()/dispose() so the engine stays reusable.
- Routing via location.hash (`#/hub`, `#/a/<1-11>`, `#/a/4d`, `#/b/<1-7>`, `#/b/silence`, `#/tour`) with optional query params; pure functions for testability.
- Planet positions: circular, coplanar-ish orbits with real sidereal periods and real inclination; distances/sizes compressed (log-ish) for visibility. Logged in README.
- No Playwright/headless verification per instructions; verification = vitest + `npm run build`.
- No browser allowed for verification, so tests/levels.test.ts instantiates every level in Node with DOM stubs, runs update frames, and compiles every ShaderMaterial through glslangValidator (installed via apt; tests skip compile if absent) using three.js-equivalent GLSL ES 3.00 prefixes.
- Camera: three's OrbitControls (mouse + touch) plus custom WASD/QE fly that moves camera and target together; speed scales with distance.
- Earth surface is procedural noise (no texture assets, fully offline); continents are not real geography and this is stated in the tag note.
- Earth spin uses the GMST formula 280.46° + 360.9856474°·d; axial tilt is fixed in the inertial frame so seasons are emergent and correct. Other planets' pole directions are simplified to the same tilt axis.
- Transition = single full-screen shader pass (swirl + radial zoom blur + chromatic split + streaks) that also does the vignette/grain grade, so the always-on cost is one pass. Disabled in ?test=1 (instant cuts).
- Unbuilt levels use a placeholder so every commit is runnable.
