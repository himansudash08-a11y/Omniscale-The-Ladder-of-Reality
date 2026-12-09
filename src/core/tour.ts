import type { LevelDef } from './types';
import type { Engine } from './engine';
import type { Hud } from './hud';

export interface Seg { key: string; dur: number; lines: string[] }

/** The Grand Tour script: ~4.8 minutes, both wings, then loops. */
export const TOUR: Seg[] = [
  { key: 'hub', dur: 12, lines: ['OMNISCALE — the ladder of reality.', 'Two ways to climb: through dimensions, and through power. Every scene is tagged REAL, MODEL or SPECULATIVE.'] },
  { key: 'a1', dur: 12, lines: ['In one dimension, Earth is a point on a line.', 'Nothing can pass anything else. Nothing can orbit. Your whole view is two neighbours.'] },
  { key: 'a2', dur: 12, lines: ['In Flatland, a passing Earth is a circle that grows, then shrinks.', 'Its cross-section reveals the real layers: crust, mantle, liquid outer core, solid inner core.'] },
  { key: 'a3', dur: 12, lines: ['Three dimensions: our world, running on real orbital clocks.', 'Gravity spreads over spheres, falls as 1/r², and allows stable orbits.'] },
  { key: 'a4', dur: 20, lines: ['Add time, and Earth becomes a helix around the Sun’s worldline.', 'On a scale of years, light cones are nearly flat: light crosses the Solar System in hours.', 'In light units, Earth’s worldline is almost vertical. It moves at 0.0001 c.'] },
  { key: 'a5', dur: 16, lines: ['Kaluza and Klein: a fifth dimension curled into a tiny circle at every point.', 'Momentum around the circle would look like electric charge. Real theory, never detected.'] },
  { key: 'a6', dur: 18, lines: ['String theory hides six more dimensions in a Calabi–Yau space.', 'This is a real 2D slice of the quintic, z₁⁵ + z₂⁵ = 1, turning in four dimensions.'] },
  { key: 'a7', dur: 11, lines: ['Popular accounts call branching histories a “7th dimension”.', 'Many-Worlds is a real interpretation — but this framing is speculation.'] },
  { key: 'a8', dur: 13, lines: ['A landscape of universes: change the constants and Earth changes with them.', 'Stronger gravity, a brighter Sun, boiling oceans — toy scalings, not predictions.'] },
  { key: 'a9', dur: 10, lines: ['Phase space: every possible starting state of a planet.', 'Closed loops are orbits. Open curves escape. Earth rides a tiny loop near the bottom.'] },
  { key: 'a10', dur: 11, lines: ['The cube of theories: relativity, gravity, quantum.', 'Five corners confirmed. The last — quantum gravity — is still unknown.'] },
  { key: 'a11', dur: 20, lines: ['M-theory: eleven dimensions, and branes floating in a bulk.', 'In one speculative idea, the Big Bang was two branes colliding.', 'Everything we know would be stuck to our brane. Only gravity escapes.'] },
  { key: 'a4d', dur: 8, lines: ['A real 4D rotation, projected into 3D: a tesseract turning inside out.'] },
  { key: 'sol', dur: 20, lines: ['Back to the real Solar System: every planet on its true orbit, today.', 'Now run the clock forward. The Sun brightens about 1% every 100 million years.', 'In ~5 billion years it swells into a red giant, then shrinks to a white dwarf. Earth’s fate at that moment is still uncertain.'] },
  { key: 'b1', dur: 18, lines: ['Now climb by power. Humanity uses 1.9×10¹³ watts: Kardashev 0.73.', 'Type I commands a planet: 10¹⁶ W — orbital rings, fusion grids, ocean cities.'] },
  { key: 'b2', dur: 20, lines: ['Type II harvests a star: a Dyson swarm of countless collectors.', 'The whole Sun: 3.8×10²⁶ watts. Star-lifting. A mirror that turns the Sun into a rocket.'] },
  { key: 'b3', dur: 20, lines: ['Type III englobes a galaxy, star by star, at a tenth of light speed.', 'In infrared, harvested stars would glow with waste heat. Crossing the galaxy: about a million years.'] },
  { key: 'bsilence', dur: 11, lines: ['So where is everybody? Waste heat cannot be hidden.', 'Surveys of 100,000 galaxies found no Type III civilisation. The Great Silence.'] },
  { key: 'b4', dur: 9, lines: ['Beyond Type III, the scale is invented. Type IV: superclusters. Speculative.'] },
  { key: 'b5', dur: 9, lines: ['Type V would need more power than the entire observable universe can supply.'] },
  { key: 'b6', dur: 8, lines: ['Type VI: other universes — if they exist at all.'] },
  { key: 'b7', dur: 9, lines: ['Type VII: the numbers keep going. Physics doesn’t.', 'Some rungs are real. Some are models. Some are dreams. Know which is which.'] },
];

export function tourDuration(): number {
  return TOUR.reduce((s, x) => s + x.dur, 0);
}

export class TourPlayer {
  active = false;
  paused = false;
  i = 0;
  t = 0;
  constructor(private engine: Engine, private hud: Hud, private find: (k: string) => LevelDef | undefined) {}

  start(): void {
    if (this.active) return;
    this.active = true;
    this.paused = false;
    this.engine.touring = this.engine.ctx.touring = true;
    this.hud.setTouring(true);
    this.i = 0;
    this.go();
  }

  stop(): void {
    if (!this.active) return;
    this.active = false;
    this.engine.touring = this.engine.ctx.touring = false;
    this.engine.controls.enabled = true;
    this.engine.time.speed = 1;
    this.hud.setTouring(false);
    this.hud.setCaption('');
    this.hud.setTourProgress(-1);
    if (this.engine.current?.inst.usesTime) this.hud.showTime(true);
  }

  skip(d: number): void {
    this.i = (this.i + d + TOUR.length) % TOUR.length;
    this.go();
  }

  private go(): void {
    this.t = 0;
    const seg = TOUR[this.i];
    const def = this.find(seg.key);
    if (def) this.engine.go(def, {});
    this.engine.time.playing = true;
    this.engine.time.speed = seg.key === 'a3' || seg.key === 'a4' ? 30 : 1;
  }

  frame(dt: number): void {
    if (!this.active) return;
    const seg = TOUR[this.i];
    const cur = this.engine.current;
    this.engine.controls.enabled = false;
    this.engine.controls.autoRotate = false;
    if (!cur || cur.def.key !== seg.key) return; // waiting for the warp
    if (!this.paused) this.t += dt;
    const p = Math.min(1, this.t / seg.dur);
    if (cur.inst.tourCamera) cur.inst.tourCamera(p);
    const li = Math.min(seg.lines.length - 1, Math.floor(p * seg.lines.length));
    const wing = cur.def.wing === 'a' ? 'Wing A' : cur.def.wing === 'b' ? 'Wing B' : 'OMNISCALE';
    const fade = p * seg.dur > seg.dur - 0.7 ? '' : `<small>${wing} · ${cur.def.title} · ${cur.def.tags.join(' / ')}</small>${seg.lines[li]}`;
    this.hud.setCaption(fade);
    const total = tourDuration();
    const before = TOUR.slice(0, this.i).reduce((s, x) => s + x.dur, 0);
    this.hud.setTourProgress((before + this.t) / total);
    if (this.t >= seg.dur) {
      this.i = (this.i + 1) % TOUR.length; // loops forever
      this.go();
    }
  }
}
