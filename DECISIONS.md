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
- A4 worldlines are tube meshes whose geometry is computed in the vertex shader from (phase, ω, k), so the time-axis slider (years ↔ light units) costs no CPU rebuild; light-cone slope uses the real c for the chosen axis scale (nearly flat on a 1-year scale, which is the honest picture).
- A6 Calabi–Yau: precompute complex (z1, z2) per vertex as attributes; the vertex shader does the C² phase rotation + projection angle α, normals from screen-space derivatives.
- A8 uses explicit toy scalings L ∝ G⁴α⁻², T ∝ L^¼, lifetime ∝ 1/L, structure ∝ 1/(1+(Λ/300)²); labelled MODEL in-panel and in README.
- A9 phase space = real effective Kepler Hamiltonian H(r,p)=p²/2+L²/2r²−1/r with leapfrog (symplectic) flow; framed as a 2D slice of 6N-D phase space.
- A10 uses the Bronstein/Okun c–G–ħ cube as a real backbone; the "space of all laws", landscape and swampland around it are tagged SPECULATIVE.
- 4D viewer is an extra pill "4D" in Wing A nav (key V), tagged REAL with a note that it's exact maths, not a claim about physical space.
