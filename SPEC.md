# OMNISCALE — "The Ladder of Reality" — Specification

A browser-based cinematic 3D experience (Vite + TypeScript + Three.js / WebGL2, offline, no backend)
that shows Earth and the Solar System two ways:

* **Wing A — The Dimensional Ladder**: 11 levels inspired by the dimensions of M-theory, plus a real 4D-rotation viewer.
* **Wing B — The Kardashev Ladder**: Types I–VII using Sagan's interpolation `K = (log10 P[W] − 6)/10`, extended to IV–VII (speculative), with a live gauge for humanity (~0.73), power-budget calculator and a "Great Silence" waste-heat overlay.

## Honesty rule
Every scene carries a visible tag: **REAL** (established physics), **MODEL** (simplified/toy model of real theory), **SPECULATIVE** (popular-science/hypothetical). Each wing has a "What is actually true?" panel.

## Shared engine
* Hub with two doors (Wing A, Wing B), plus Grand Tour.
* Reusable Sun–Earth–Moon–planets scene: real sidereal orbital periods, axial tilt, day/night terminator shader, fly camera, time scrubber.
* Powers-of-Ten ruler on the HUD (Planck length 1.6e-35 m → observable universe 8.8e26 m), Earth marked.
* Level transitions with an animated shader warp; state in URL hash (`#/a/6`, `#/b/2?cov=0.3`); keyboard navigation.
* Post: UnrealBloom + ACES filmic tone mapping. One palette per wing (A: cyan/violet, B: amber/gold).
* `?test=1` → low quality (no bloom, pixel ratio 1, reduced instance counts).

## Grand Tour
Automatic 4–5 min loop through both wings with narration captions and a generative WebAudio soundtrack. Free-explore mode with keyboard help (`?` key).

## Quality
vitest tests: Sagan K formula, 4D rotation matrices, orbital periods, URL-hash round-trip. README lists every approximation. SUMMARY.md, 90-second demo script.

## Stretch (only after all above)
(a) Dyson-swarm builder time-lapse, (b) compare-two-universes split view in A8, (c) touch controls.
