# Decisions (one line each)

- 2026-12-09: Working dir /home/user was not a git repo; created /home/user/omniscale as a standalone git repo.
- Stack: Vite 5 + TypeScript 5 + three 0.170 (+ vitest). No other runtime deps; post-processing from three/examples (ships with three).
- Single canvas + single EffectComposer; each level is a module exposing build()/update()/dispose() so the engine stays reusable.
- Routing via location.hash (`#/hub`, `#/a/<1-11>`, `#/a/4d`, `#/b/<1-7>`, `#/b/silence`, `#/tour`) with optional query params; pure functions for testability.
- Planet positions: circular, coplanar-ish orbits with real sidereal periods and real inclination; distances/sizes compressed (log-ish) for visibility. Logged in README.
- No Playwright/headless verification per instructions; verification = vitest + `npm run build`.
