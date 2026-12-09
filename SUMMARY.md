# OMNISCALE — Summary

**What it is:** a cinematic three.js experience with two "ladders":

- **Wing A, the 11 dimensions:** line-world, Flatland, 3D, spacetime, Kaluza–Klein, Calabi–Yau, branching histories, a landscape of universes, phase space, a space of laws and M-theory branes, plus a 4D-rotation viewer.
- **Wing B, Kardashev:** humanity at 0.73, then Types I–VII and the Great Silence.
- **The Observatory (v2):** the real Solar System, with 8 planets, 22 moons, dwarf planets, belts, comets and spacecraft on real orbits, plus the **Future Engine**, a deep-time timeline from 4.6 billion years ago to 10¹¹⁰ years with tagged events and branching futures.

It also has an automatic, looping 4.8-minute Grand Tour with a generative soundtrack. Everything is tagged REAL, MODEL or SPECULATIVE.

## How to run

```bash
cd omniscale
npm install
npm run dev
```

Then open the printed URL (usually http://localhost:5173).

- Production build: `npm run build && npm run preview`.
- Low-quality mode: add `?test=1`, for example http://localhost:5173/?test=1#/hub.
- Tests: `npm test` (about 180 tests). Shader compilation checks need `glslangValidator`.

## What to try first

1. **Press `T`** for the Grand Tour, then click once so the browser allows audio. Click the canvas at any moment to drop into free-explore at that level.
2. **Wing A, level 4 (`#/a/4`):** drag the "Years ↔ light units" slider and watch Earth's helical worldline straighten and the light cones open to 45°.
3. **Wing A, level 6 (`#/a/6`):** the real quintic Calabi–Yau slice. Change *n* and hit "Zoom: Planck scale ↔ Earth".
4. **Wing B, Type II (`#/b/2`):** slide the swarm coverage from 10⁻⁶ to 100% and watch the watts and the K-gauge climb to 2.06.
5. **Wing B, Type III (`#/b/3`):** harvest the galaxy, then toggle **Infrared view** to see the waste heat. Then press `G` for the Great Silence spectrum.
6. **Press `I` anywhere** for "What is actually true?".
7. **The Observatory (`S` from the hub, `#/sol`):** click Saturn, then press `.` a few times and watch its moons run. Press `L` on Earth to stand on the surface.
8. **Future Engine:** press `K` repeatedly to step through events, or set the rate to *log sweep* and press play. Press `U` to choose a future (A–F), the Earth's fate and the cosmic fate.
9. **Graphics:** press `O` for the Graphics report (FPS, draw calls, tier) and `C` to compare Crisp with Cinematic.

## Where things are

- `README.md`: architecture, controls and the full list of approximations.
- `SPEC.md`, `DECISIONS.md`, `PROGRESS.md`: plan, one-line decisions and checklist.
- `DEMO.md`: a 90-second demo script.
