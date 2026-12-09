/**
 * Deep-time models for the Future Engine. Every function here is a simplified model
 * of published work, chosen to give the right order of magnitude and shape, not
 * precise predictions. Time `t` is in years from the present (negative = past).
 *
 * Sources (shapes and anchor values):
 * - Solar evolution: Sackmann, Boothroyd & Kraemer 1993; Schröder & Smith 2008 (RGB tip
 *   at 12.17 Gyr, 2,730 L☉, 256 R☉, 0.668 M☉); Gough 1981 faint-young-Sun formula.
 * - White-dwarf cooling: Mestel-type power law (crystallisation and phase separation ignored).
 * - Lunar recession: LLR 3.83 cm/yr today; tidal torque ∝ a⁻⁶ ⇒ ȧ ∝ a⁻⁵·⁵ (future);
 *   past anchors from tidal rhythmites/cyclostratigraphy (Williams 2000; Meyers & Malinverno 2018;
 *   Lantink et al. 2022) because today's tides are anomalously strong.
 * - Day length: Earth–Moon angular-momentum conservation (solar tides neglected).
 * - Habitable zone: Kopparapu et al. 2013 style effective-flux limits (runaway 1.06, max greenhouse 0.36).
 * - Gliese 710: Gaia DR3-era solutions (closest ~10,500–13,000 AU at ~1.29 Myr, 14 km/s).
 * - Andromeda: van der Marel et al. 2012/2019; Sawala et al. 2025 (~50% merger chance in 10 Gyr).
 * - Far future: Adams & Laughlin 1997 eras.
 */
import type { Tag } from '../core/types';

export const SUN_AGE_NOW_GYR = 4.57;
export const AU_PER_YR_PER_KMS = 0.2109; // 1 km/s ≈ 0.2109 AU/yr

// ---------------- the Sun ----------------
export type SunPhase = 'young' | 'main' | 'subgiant' | 'rgb' | 'hb' | 'agb' | 'pn' | 'wd' | 'bd';

/** Evolution track anchors: [age Gyr, L (L☉), R (R☉), M (M☉)] */
const TRACK: [number, number, number, number][] = [
  [0.0, 0.7, 0.89, 1.0],
  [1.0, 0.75, 0.9, 1.0],
  [2.0, 0.81, 0.93, 1.0],
  [3.0, 0.87, 0.95, 1.0],
  [4.57, 1.0, 1.0, 1.0],
  [5.57, 1.1, 1.04, 1.0],
  [6.57, 1.21, 1.08, 1.0],
  [7.57, 1.35, 1.13, 1.0],
  [8.57, 1.53, 1.22, 1.0],
  [9.57, 1.76, 1.33, 1.0],
  [10.9, 2.21, 1.58, 0.999],
  [11.6, 2.7, 2.3, 0.995],
  [11.9, 15, 6, 0.99],
  [12.05, 80, 22, 0.96],
  [12.12, 400, 70, 0.9],
  [12.155, 1300, 160, 0.75],
  [12.167, 2730, 256, 0.668], // RGB tip, helium flash
  [12.172, 50, 11, 0.668],
  [12.27, 41, 9.5, 0.665], // horizontal branch (core He burning)
  [12.33, 300, 60, 0.64],
  [12.355, 3000, 150, 0.6],
  [12.362, 5200, 180, 0.56], // AGB thermal pulses, superwind
  [12.3625, 3000, 0.08, 0.545], // post-AGB: envelope ejected → planetary nebula
  [12.363, 1000, 0.02, 0.544],
];
export const RGB_TIP_GYR = 12.167;
export const PN_START_GYR = 12.3625;
export const WD_START_GYR = 12.365;
export const WD_RADIUS = 0.0126; // R☉ (~8,800 km)
export const WD_MASS = 0.544;

function lerp(a: number, b: number, f: number) {
  return a + (b - a) * f;
}

export interface SunState {
  ageGyr: number;
  L: number;
  R: number;
  M: number;
  T: number;
  phase: SunPhase;
}

/** Effective temperature from L and R (Stefan–Boltzmann, solar units). */
export function teff(L: number, R: number): number {
  return 5772 * Math.pow(L / (R * R), 0.25);
}

/** White-dwarf luminosity after `tc` Gyr of cooling (Mestel-like). */
export function wdLuminosity(tcGyr: number): number {
  return 1e-3 * Math.pow(Math.max(tcGyr, 1e-4), -1.25);
}

export function sunState(ageGyr: number): SunState {
  let L: number, R: number, M: number, phase: SunPhase;
  if (ageGyr >= WD_START_GYR) {
    const tc = ageGyr - WD_START_GYR;
    L = Math.min(1000, wdLuminosity(tc));
    R = WD_RADIUS;
    M = WD_MASS;
    phase = teff(L, R) < 200 ? 'bd' : 'wd';
  } else if (ageGyr <= 0) {
    [, L, R, M] = TRACK[0];
    phase = 'young';
  } else {
    let i = 0;
    while (i < TRACK.length - 2 && TRACK[i + 1][0] < ageGyr) i++;
    const a = TRACK[i], b = TRACK[i + 1];
    const f = Math.max(0, Math.min(1, (ageGyr - a[0]) / (b[0] - a[0])));
    L = Math.exp(lerp(Math.log(a[1]), Math.log(b[1]), f));
    R = Math.exp(lerp(Math.log(a[2]), Math.log(b[2]), f));
    M = lerp(a[3], b[3], f);
    phase =
      ageGyr < 0.05 ? 'young' : ageGyr < 10.9 ? 'main' : ageGyr < 11.6 ? 'subgiant' : ageGyr <= RGB_TIP_GYR ? 'rgb' : ageGyr < 12.3 ? 'hb' : ageGyr < PN_START_GYR ? 'agb' : 'pn';
  }
  return { ageGyr, L, R, M, T: teff(L, R), phase };
}

/** Gough (1981): L(t)/L☉ = 1 / (1 + 0.4 (1 − t/t☉)) — valid on the main sequence. */
export function goughLuminosity(ageGyr: number): number {
  return 1 / (1 + 0.4 * (1 - ageGyr / SUN_AGE_NOW_GYR));
}

export function sunAt(tYears: number): SunState {
  return sunState(SUN_AGE_NOW_GYR + tYears / 1e9);
}

/** Planet orbits widen adiabatically as the Sun loses mass: a ∝ M₀/M. */
export function orbitExpansion(tYears: number): number {
  return 1 / sunAt(tYears).M;
}

/** Insolation relative to Earth today (S☉). */
export function insolation(aAU: number, L: number): number {
  return L / (aAU * aAU);
}

export function habitableZone(L: number): [number, number] {
  return [Math.sqrt(L / 1.06), Math.sqrt(L / 0.36)];
}

/** Sun radius in AU for engulfment checks. */
export function sunRadiusAU(R: number): number {
  return (R * 695700) / 149597870.7;
}

// ---------------- the Moon and the day ----------------
export const MOON_A0 = 384400; // km
export const MOON_RATE0 = 3.83e-5; // km/yr (3.83 cm/yr, lunar laser ranging)

/** Past anchors: [years from now, km] */
const MOON_PAST: [number, number][] = [
  [-4.51e9, 25000], // just after the giant impact, a few Earth radii
  [-4.45e9, 140000],
  [-4.0e9, 240000],
  [-3.2e9, 290000],
  [-2.46e9, 321800], // Lantink et al. 2022 (Joffre banded iron formation)
  [-1.4e9, 341000], // Meyers & Malinverno 2018
  [-0.62e9, 371000], // Williams 2000 (Elatina rhythmites)
  [0, MOON_A0],
];

export function moonDistance(tYears: number): number {
  if (tYears >= 0) {
    // ȧ = ȧ₀ (a₀/a)^5.5 ⇒ a^6.5 = a₀^6.5 + 6.5 a₀^5.5 ȧ₀ t
    return MOON_A0 * Math.pow(1 + (6.5 * MOON_RATE0 * tYears) / MOON_A0, 1 / 6.5);
  }
  if (tYears <= MOON_PAST[0][0]) return MOON_PAST[0][1];
  let i = 0;
  while (MOON_PAST[i + 1][0] < tYears) i++;
  const a = MOON_PAST[i], b = MOON_PAST[i + 1];
  return lerp(a[1], b[1], (tYears - a[0]) / (b[0] - a[0]));
}

const G_SI = 6.6743e-11;
const M_E = 5.97217e24, M_M = 7.342e22, I_E = 8.034e37; // kg, kg, kg m²
const OMEGA_NOW = (2 * Math.PI) / 86164.1; // sidereal

function lunarL(aKm: number) {
  return M_M * Math.sqrt(G_SI * (M_E + M_M) * aKm * 1000);
}
const L_TOT = I_E * OMEGA_NOW + lunarL(MOON_A0);

/** Length of day (solar, hours) from angular-momentum conservation with the Moon's distance. */
export function dayLengthHours(tYears: number): number {
  const w = (L_TOT - lunarL(moonDistance(tYears))) / I_E;
  const sidereal = (2 * Math.PI) / w / 3600;
  return sidereal / (1 - sidereal / (365.25 * 24)); // sidereal → solar
}

// ---------------- the stellar flyby ----------------
export const GLIESE710 = { tMin: 1.29e6, dMinAU: 10700, vKms: 14.0, absMag: 8.3 };

export function gliese710DistanceAU(tYears: number): number {
  const g = GLIESE710;
  return Math.hypot(g.dMinAU, g.vKms * AU_PER_YR_PER_KMS * (tYears - g.tMin));
}

export function gliese710Magnitude(tYears: number): number {
  const pc = gliese710DistanceAU(tYears) / 206264.8;
  return GLIESE710.absMag + 5 * Math.log10(pc / 10);
}

// ---------------- Andromeda ----------------
/** Centre-to-centre separation (kpc) in the probable-merger scenario (stylised). */
export function andromedaKpc(tYears: number): number {
  const g = tYears / 1e9;
  if (g <= 0) return 765;
  if (g < 4.5) return Math.max(25, 765 * (1 - Math.pow(g / 4.5, 1.7)));
  if (g < 6) return 25 + 120 * Math.sin(((g - 4.5) / 1.5) * Math.PI); // first passage and turnaround
  return Math.max(0, 25 * (1 - (g - 6) / 2));
}
export const ANDROMEDA_MERGER_PROBABILITY = 0.5;

// ---------------- Earth's surface state ----------------
export type Branch = 'none' | 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export type Fate = 'heat' | 'rip' | 'crunch';
export type EarthFate = 'engulfed' | 'survives';

export interface EarthState {
  molten: number; // magma ocean
  ocean: number; // 0 dry … 1 today
  ice: number; // 0 none … 1 snowball
  desert: number; // land browning
  life: number; // land vegetation
  lights: number; // city lights
  haze: number; // Archean orange methane haze
  supercontinent: number; // 0 today’s map … 1 stylised supercontinent
  scorched: number; // post-red-giant cinder
  present: boolean; // false once engulfed
  aAU: number; // orbital distance
  S: number; // insolation
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** Quaternary glacial cycles: ~100 kyr sawtooth, last maximum 21 kyr ago. */
export function glacialIce(tYears: number): number {
  if (tYears < -2.6e6 || tYears > 5e4) return 0;
  const ph = (((tYears + 21000) / 100000) % 1 + 1) % 1; // 0 at a glacial maximum
  const saw = ph < 0.1 ? 1 - ph / 0.1 : (ph - 0.1) / 0.9; // fast deglaciation, slow build-up
  return 0.12 + 0.28 * saw * (tYears > -1e6 ? 1 : 0.6);
}

export function earthState(tYears: number, branch: Branch, fate: EarthFate): EarthState {
  const sun = sunAt(tYears);
  const expand = 1 / sun.M;
  let aAU = 1.0 * expand;
  if (branch === 'D' && tYears > 1e5) {
    // engineered migration keeps insolation ≈ 1 until the red-giant branch overwhelms it (capped at 5 AU)
    aAU = Math.min(5, Math.max(aAU, Math.sqrt(sun.L)));
  }
  const S = insolation(aAU, sun.L);
  const engulfed = fate === 'engulfed' && branch !== 'D' && sun.ageGyr > RGB_TIP_GYR - 0.002;
  const g = tYears / 1e9;
  const st: EarthState = { molten: 0, ocean: 1, ice: 0, desert: 0, life: 0, lights: 0, haze: 0, supercontinent: 0, scorched: 0, present: !engulfed, aAU, S };
  if (g < 0) {
    st.molten = 1 - smooth(-4.5, -4.4, g);
    st.ocean = smooth(-4.45, -4.3, g);
    st.haze = smooth(-4.0, -3.5, g) * (1 - smooth(-2.5, -2.3, g));
    // snowball episodes (Huronian, Sturtian–Marinoan)
    st.ice = Math.max(smooth(-2.31, -2.29, g) * (1 - smooth(-2.27, -2.25, g)), smooth(-0.72, -0.71, g) * (1 - smooth(-0.64, -0.635, g)), glacialIce(tYears));
    st.life = smooth(-0.47, -0.4, g) * 0.9 + smooth(-0.13, -0.1, g) * 0.1;
    st.supercontinent = smooth(-0.34, -0.3, g) * (1 - smooth(-0.2, -0.15, g));
    st.desert = st.supercontinent * 0.6;
    st.lights = tYears > -150 ? smooth(-150, 0, tYears) : 0;
    return st;
  }
  // future
  st.ice = glacialIce(tYears);
  st.life = 1 - smooth(0.5, 1.0, g * (branch === 'D' ? 0.1 : 1));
  st.supercontinent = smooth(0.15, 0.25, g);
  const dry = branch === 'D' ? smooth(12.0 - SUN_AGE_NOW_GYR, RGB_TIP_GYR - SUN_AGE_NOW_GYR, g) : smooth(1.0, 2.2, g);
  st.ocean = 1 - dry;
  st.desert = Math.max(1 - st.life, dry);
  st.scorched = smooth(1.15, 1.6, Math.log10(Math.max(S, 1))) * (sun.phase === 'wd' || sun.phase === 'bd' ? 1 : 0) + smooth(30, 300, S);
  st.molten = smooth(150, 800, S);
  st.lights = civLights(tYears, branch);
  return st;
}

/** City-light level for each speculative future. */
export function civLights(tYears: number, branch: Branch): number {
  if (tYears < 0) return 0;
  switch (branch) {
    case 'none':
    case 'A':
      return 1 - smooth(1e4, 1e6, tYears) * (branch === 'A' ? 1 : 0);
    case 'B':
      return 1 - smooth(0.9e9, 1.2e9, tYears);
    case 'C':
    case 'E':
      return 1 - smooth(2e9, 3e9, tYears);
    case 'D':
      return 1 - smooth(7.3e9, 7.55e9, tYears);
    case 'F':
      return 1 - smooth(100, 400, tYears);
  }
}

/** Dyson-swarm coverage of the Sun for branches C and E. */
export function swarmCoverage(tYears: number, branch: Branch): number {
  if (branch !== 'C' && branch !== 'E') return 0;
  return 0.9 * smooth(1e3, 1e5, tYears) * (1 - smooth(7.5e9, 7.59e9, tYears));
}

// ---------------- the far future ----------------
/** Relative brightness of the starry sky (galaxy) over cosmic time. */
export function skyBrightness(tYears: number, fate: Fate): number {
  if (tYears < 1e10) return 1;
  if (fate === 'rip' && tYears > 2.2e10) return 0;
  const lg = Math.log10(tYears);
  // stars burn out between 1e12 and 1e14 years (red dwarfs last longest)
  return Math.max(0, 1 - smooth(11, 14, lg));
}

// ---------------- the timeline ----------------
export const T_PAST = -4.6e9;
export const T_END = 1e110;
/** u ∈ [0,1] layout: [0,0.4] log past, [0.4,0.42] linear ±1 yr, [0.42,0.86] log 1…1e14 yr, [0.86,1] log 1e14…1e110 yr. */
export function timeToU(t: number): number {
  if (t <= -1) return 0.4 * (1 - Math.log10(Math.min(-t, -T_PAST)) / Math.log10(-T_PAST));
  if (t < 1) return 0.4 + 0.02 * ((t + 1) / 2);
  const lg = Math.log10(Math.min(t, T_END));
  if (lg <= 14) return 0.42 + 0.44 * (lg / 14);
  return 0.86 + 0.14 * ((lg - 14) / 96);
}

export function uToTime(u: number): number {
  u = Math.max(0, Math.min(1, u));
  if (u <= 0.4) return -Math.pow(10, (1 - u / 0.4) * Math.log10(-T_PAST));
  if (u < 0.42) return ((u - 0.4) / 0.02) * 2 - 1;
  if (u <= 0.86) return Math.pow(10, ((u - 0.42) / 0.44) * 14);
  return Math.pow(10, 14 + ((u - 0.86) / 0.14) * 96);
}

export function formatYears(t: number): string {
  const a = Math.abs(t);
  const sign = t < 0 ? '−' : '+';
  if (a < 1) return 'now';
  const f = (v: number, u: string) => `${sign}${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)} ${u}`;
  if (a < 1e3) return f(a, 'yr');
  if (a < 1e6) return f(a / 1e3, 'thousand yr');
  if (a < 1e9) return f(a / 1e6, 'million yr');
  if (a < 1e12) return f(a / 1e9, 'billion yr');
  if (a < 1e15) return f(a / 1e12, 'trillion yr');
  return `${sign}10^${Math.log10(a).toFixed(0)} yr`;
}

// ---------------- events ----------------
export interface DeepEvent {
  id: string;
  t: number; // years from now (representative)
  range: string;
  title: string;
  tag: Tag;
  uncertainty: string;
  text: string;
  focus?: string; // body to fly to
  branch?: Branch[]; // only for these futures
  fate?: Fate[];
}

export const ERAS: { from: number; to: number; name: string; color: string }[] = [
  { from: -4.6e9, to: -4.0e9, name: 'Hadean', color: '#ff6a3d' },
  { from: -4.0e9, to: -2.5e9, name: 'Archean', color: '#d9893b' },
  { from: -2.5e9, to: -5.39e8, name: 'Proterozoic', color: '#b7a14a' },
  { from: -5.39e8, to: -1, name: 'Phanerozoic', color: '#5fbf6a' },
  { from: 1, to: 7.6e9, name: 'Brightening Sun', color: '#ffd27a' },
  { from: 7.6e9, to: 7.8e9, name: 'Giant', color: '#ff5a3a' },
  { from: 7.8e9, to: 1e14, name: 'Stelliferous (dying)', color: '#9aa8ff' },
  { from: 1e14, to: 1e40, name: 'Degenerate', color: '#7a6cff' },
  { from: 1e40, to: 1e100, name: 'Black hole', color: '#5a4a8a' },
  { from: 1e100, to: 1e110, name: 'Dark', color: '#2a2a40' },
];

export const EVENTS: DeepEvent[] = [
  // ---- past ----
  { id: 'formation', t: -4.567e9, range: '4.567 billion years ago (±1 Myr from meteorite dating)', title: 'The Solar System forms', tag: 'REAL', focus: 'sun', uncertainty: 'Calcium–aluminium-rich inclusions in meteorites date the first solids precisely.', text: 'A collapsing cloud of gas and dust forms the Sun and a disk from which the planets grow over tens of millions of years.' },
  { id: 'theia', t: -4.51e9, range: '~4.5 billion years ago (4.4–4.53)', title: 'Moon-forming impact', tag: 'MODEL', focus: 'earth', uncertainty: 'The giant-impact hypothesis is the leading model; the impactor ("Theia"), angle and timing are debated.', text: 'A Mars-sized body strikes the proto-Earth. Debris forms the Moon just a few Earth radii away; Earth’s day is ~5 hours and its surface a magma ocean.' },
  { id: 'molten', t: -4.48e9, range: '~4.5 billion years ago', title: 'Magma-ocean Earth', tag: 'MODEL', focus: 'earth', uncertainty: 'How long the magma ocean lasted (1–100 Myr) is uncertain.', text: 'Earth glows with molten rock under a thick steam atmosphere before cooling and forming a crust.' },
  { id: 'oceans', t: -4.4e9, range: '~4.4 billion years ago', title: 'First oceans', tag: 'MODEL', focus: 'earth', uncertainty: 'Inferred from oxygen isotopes in 4.4-billion-year-old Jack Hills zircons; extent unknown.', text: 'Water condenses into oceans. Continents are small; the planet is mostly a water world.' },
  { id: 'lhb', t: -3.9e9, range: '~4.1–3.8 billion years ago', title: 'Late Heavy Bombardment', tag: 'MODEL', focus: 'moon', uncertainty: 'Whether it was a spike or the tail of a declining flux is actively debated.', text: 'Lunar samples suggest a surge of impacts that formed many of the Moon’s great basins, possibly as giant-planet orbits shifted.' },
  { id: 'archean', t: -3.2e9, range: '4.0–2.5 billion years ago', title: 'Archean world: orange skies?', tag: 'MODEL', focus: 'earth', uncertainty: 'An organic haze from methane is plausible in some intervals, not certain.', text: 'No free oxygen; microbial mats; the young Sun is ~25% dimmer, yet oceans stay liquid (the faint-young-Sun paradox).' },
  { id: 'goe', t: -2.4e9, range: '~2.4–2.1 billion years ago', title: 'Great Oxidation Event', tag: 'REAL', focus: 'earth', uncertainty: 'Timing well dated; causes debated.', text: 'Cyanobacteria’s oxygen accumulates in the air, rusting the oceans and probably triggering a global glaciation.' },
  { id: 'snowball', t: -6.9e8, range: '~720–635 million years ago', title: 'Snowball Earth', tag: 'MODEL', focus: 'earth', uncertainty: 'Glacial deposits near the equator are real; whether oceans froze completely ("hard" vs "slushball") is debated.', text: 'Ice sheets reach the tropics, possibly freezing the whole surface for millions of years.' },
  { id: 'cambrian', t: -5.39e8, range: '539 million years ago', title: 'The Cambrian world', tag: 'REAL', focus: 'earth', uncertainty: 'Well dated by fossils and radiometric ages.', text: 'Animal life diversifies rapidly in the seas. Land is still bare rock — plants colonise it ~470 million years ago.' },
  { id: 'pangaea', t: -2.5e8, range: '~335–175 million years ago', title: 'Pangaea', tag: 'REAL', focus: 'earth', uncertainty: 'The supercontinent is real; this map is stylised, not a paleogeographic reconstruction.', text: 'All continents joined into one. Dinosaurs appear ~230 million years ago.' },
  { id: 'dinosaurs', t: -6.6e7, range: '66 million years ago', title: 'End of the dinosaurs', tag: 'REAL', focus: 'earth', uncertainty: 'Chicxulub impact firmly dated; Deccan volcanism’s role debated.', text: 'A 10 km asteroid strikes Yucatán; non-avian dinosaurs and ~75% of species vanish.' },
  { id: 'iceages', t: -2.1e4, range: '2.6 million years ago – now (last maximum 21,000 years ago)', title: 'The ice ages', tag: 'REAL', focus: 'earth', uncertainty: 'Driven by Milankovitch orbital cycles amplified by CO₂ feedbacks.', text: 'Ice sheets advance and retreat on ~100,000-year cycles. At the last maximum, ice covered Canada and northern Europe.' },
  // ---- near future ----
  { id: 'now', t: 0, range: 'today', title: 'The present', tag: 'REAL', focus: 'earth', uncertainty: '—', text: 'One planetary civilisation, using ~19 terawatts. Everything to the right of this point is projection or speculation.' },
  { id: 'moonrecede', t: 1e6, range: 'ongoing: 3.8 cm per year', title: 'The Moon drifts away', tag: 'REAL', focus: 'moon', uncertainty: 'Today’s rate is measured to millimetres by laser ranging; the long-term rate depends on ocean-basin shapes.', text: 'Tides transfer Earth’s spin to the Moon’s orbit. Each century the day lengthens by ~2 ms and the Moon recedes ~3.8 m.' },
  { id: 'gliese', t: 1.29e6, range: '~1.29 million years (closest 0.05–0.06 pc)', title: 'Gliese 710 passes by', tag: 'REAL', focus: 'sun', uncertainty: 'Gaia measurements: closest approach ~10,500–13,000 AU, inside the Oort cloud. Comet showers possible over the following few million years.', text: 'A red dwarf at half the Sun’s mass passes through the Oort cloud, shining at about magnitude −3, brighter than any star in today’s sky.' },
  { id: 'phobos', t: 4e7, range: '~30–50 million years', title: 'Phobos breaks up', tag: 'MODEL', focus: 'mars', uncertainty: 'Phobos will cross Mars’s Roche limit; whether it forms a ring or mostly hits Mars depends on its strength.', text: 'Tides tear Phobos apart into a ring around Mars that may last millions of years before raining down.' },
  { id: 'saturnrings', t: 3e8, range: 'hundreds of millions of years (100 Myr – >1 Gyr)', title: 'Saturn’s rings fade', tag: 'MODEL', focus: 'saturn', uncertainty: 'Ring age and loss rate are both disputed; some studies argue the rings are old and long-lived.', text: '"Ring rain" of ice into Saturn and micrometeoroid darkening may thin the rings within a few hundred million years.' },
  { id: 'supercontinent', t: 2.5e8, range: '~200–300 million years', title: 'A new supercontinent', tag: 'MODEL', focus: 'earth', uncertainty: 'Competing models (Pangaea Proxima, Novopangaea, Amasia, Aurica); this map is stylised.', text: 'Continents reassemble. One study finds a hot supercontinent could be largely uninhabitable for mammals.' },
  // ---- the brightening Sun ----
  { id: 'brightening', t: 5e8, range: '~1% per 100 million years', title: 'The Sun brightens', tag: 'REAL', focus: 'sun', uncertainty: 'Stellar-evolution physics is well tested; exact rate ±20%.', text: 'Helium accumulates in the core, which contracts and heats; luminosity climbs ~1% every 100 million years.' },
  { id: 'complexlife', t: 8e8, range: '~0.6–1 billion years (wide uncertainty)', title: 'End of complex life', tag: 'MODEL', focus: 'earth', uncertainty: 'Depends on CO₂ draw-down, cloud feedbacks and biology; estimates span 0.5–1.5 billion years.', text: 'Faster weathering pulls CO₂ from the air until most plants cannot photosynthesise; land animals follow.' },
  { id: 'moist', t: 1.2e9, range: '~1–1.5 billion years', title: 'Moist greenhouse', tag: 'MODEL', focus: 'earth', uncertainty: 'Climate models disagree by hundreds of millions of years.', text: 'Water vapour reaches the stratosphere where sunlight splits it; hydrogen escapes to space and the oceans begin to drain away.' },
  { id: 'desert', t: 2.5e9, range: '~1.5–3 billion years', title: 'Desert world', tag: 'MODEL', focus: 'earth', uncertainty: 'Timing of total ocean loss and any runaway greenhouse is uncertain.', text: 'The oceans are gone. Microbial life may hang on underground until ~2.8 billion years.' },
  { id: 'andromeda', t: 4.5e9, range: '~4–10 billion years, if at all', title: 'Milky Way meets Andromeda', tag: 'MODEL', focus: 'sun', uncertainty: 'Recent analyses (2025) give only ~50% odds of a merger within 10 billion years; the Large Magellanic Cloud and M33 matter.', text: 'In the probable scenario the galaxies collide and merge into an elliptical "Milkomeda". Stars almost never hit each other; the Solar System survives.' },
  { id: 'redgiant', t: 7.4e9, range: '~7–7.6 billion years', title: 'The Sun becomes a red giant', tag: 'MODEL', focus: 'sun', uncertainty: 'Tip radius ~170–260 R☉ depending on mass-loss models.', text: 'The core runs out of hydrogen. The Sun swells to ~250 times its size and ~2,700 times its brightness; Mercury and Venus are engulfed.' },
  { id: 'earthfate', t: 7.59e9, range: '~7.6 billion years', title: 'Earth: engulfed or spared?', tag: 'MODEL', focus: 'earth', uncertainty: 'Mass loss widens Earth’s orbit, but tidal drag pulls it in. Schröder & Smith (2008) find Earth engulfed; other models let it survive scorched. Toggle both outcomes.', text: 'Choose the outcome in the panel: engulfed in the giant’s outer layers, or surviving as a molten cinder at ~1.5 AU.' },
  { id: 'nebula', t: 7.79e9, range: '~7.8 billion years; lasts ~10,000 years', title: 'Planetary nebula', tag: 'MODEL', focus: 'sun', uncertainty: 'A Sun-mass star is near the lower limit for a visible nebula; it may be faint.', text: 'After the helium-burning phase the Sun sheds its outer layers in a glowing shell lit by the exposed hot core.' },
  { id: 'whitedwarf', t: 7.8e9, range: 'from ~7.8 billion years', title: 'White-dwarf Sun', tag: 'MODEL', focus: 'sun', uncertainty: 'Final mass ~0.52–0.55 M☉; outer-planet orbits expand by ~1.85× as the Sun loses mass.', text: 'An Earth-sized ember of carbon and oxygen remains. Surviving planets orbit further out; some may be destabilised over time.' },
  // ---- far future ----
  { id: 'blackdwarf', t: 1e15, range: '~10¹⁵ years', title: 'Black dwarf', tag: 'MODEL', focus: 'sun', uncertainty: 'Cooling time depends on crystallisation physics; no black dwarf exists yet — the universe is too young.', text: 'The white dwarf fades to a cold, dark sphere.' },
  { id: 'starsend', t: 1e14, range: '~10¹²–10¹⁴ years', title: 'The last stars die', tag: 'MODEL', uncertainty: 'Red dwarfs live trillions of years; star formation ends as gas runs out.', text: 'The stelliferous era closes. The sky goes dark except for stellar remnants.', fate: ['heat', 'crunch'] },
  { id: 'ejection', t: 1e16, range: '~10¹⁵–10¹⁷ years', title: 'Planets scattered', tag: 'MODEL', uncertainty: 'Rare stellar encounters over vast times detach planets from their stars.', text: 'Close passes by other stellar remnants strip planets away into interstellar space.', fate: ['heat'] },
  { id: 'evaporate', t: 1e19, range: '~10¹⁹–10²⁰ years', title: 'Galaxies evaporate', tag: 'MODEL', uncertainty: 'Order-of-magnitude estimate from stellar dynamics.', text: 'Gravitational encounters fling most remnants out of galaxies; the rest spiral into central black holes.', fate: ['heat'] },
  { id: 'protondecay', t: 1e37, range: '>10³⁴ years — if protons decay at all', title: 'Proton decay?', tag: 'SPECULATIVE', uncertainty: 'Never observed: Super-Kamiokande shows the proton lifetime exceeds 1.67×10³⁴ years. Grand unified theories predict decay; it may not happen.', text: 'If protons decay, white and black dwarfs and planets slowly turn into radiation.', fate: ['heat'] },
  { id: 'bhevap', t: 1e67, range: '10⁶⁷ (stellar) – 10¹⁰⁶ years (supermassive)', title: 'Black holes evaporate', tag: 'SPECULATIVE', uncertainty: 'Hawking radiation is well-founded theory but unobserved.', text: 'Black holes slowly radiate away; the largest last about a googol years.', fate: ['heat'] },
  { id: 'dark', t: 1e100, range: '>10¹⁰⁰ years', title: 'The dark era', tag: 'SPECULATIVE', uncertainty: 'Depends on unknown physics (vacuum stability, dark energy).', text: 'A cold, dilute sea of photons, neutrinos and leptons in an ever-expanding universe: heat death.', fate: ['heat'] },
  { id: 'bigrip', t: 2.2e10, range: '~22 billion years for w = −1.5 (none if w ≥ −1)', title: 'Big Rip', tag: 'SPECULATIVE', uncertainty: 'Requires "phantom" dark energy (w < −1); current data are consistent with w ≈ −1, which gives no rip.', text: 'Accelerating expansion tears apart galaxies, then the Solar System, then planets and finally atoms.', fate: ['rip'] },
  { id: 'bigcrunch', t: 3e10, range: 'tens of billions of years, if dark energy decays', title: 'Big Crunch', tag: 'SPECULATIVE', uncertainty: '2024–25 DESI hints that dark energy may weaken over time; a recollapse needs it to turn negative. Not favoured but not excluded.', text: 'Expansion halts and reverses; the sky heats up as everything falls together.', fate: ['crunch'] },
  // ---- civilisation branches (all SPECULATIVE) ----
  { id: 'civA', t: 1e5, range: 'speculative', title: 'A: a planetary civilisation that fades', tag: 'SPECULATIVE', branch: ['A'], focus: 'earth', uncertainty: 'Pure scenario.', text: 'Humanity never leaves Earth in a big way. Over hundreds of thousands of years the lights go out.' },
  { id: 'civB', t: 1e3, range: 'speculative', title: 'B: a Kardashev Type I world', tag: 'SPECULATIVE', branch: ['B'], focus: 'earth', uncertainty: 'Pure scenario; Type I = 10¹⁶ W in Sagan’s scale.', text: 'Orbital rings and space elevators; the planet’s whole energy budget is managed — until the brightening Sun ends the story.' },
  { id: 'civC', t: 3e4, range: 'speculative', title: 'C: a Type II Dyson-swarm era', tag: 'SPECULATIVE', branch: ['C'], focus: 'sun', uncertainty: 'Pure scenario; needs dismantling planets for material.', text: 'A swarm of collectors captures most of the Sun’s light, glowing in the infrared with waste heat.' },
  { id: 'civD', t: 5e8, range: 'speculative', title: 'D: moving Earth outward', tag: 'SPECULATIVE', branch: ['D'], focus: 'earth', uncertainty: 'Based on Korycansky, Laughlin & Adams (2001): repeated asteroid gravity assists every ~6,000 years could migrate Earth’s orbit. Hypothetical engineering.', text: 'Earth is nudged outward, keeping insolation near today’s value as the Sun brightens — until the red giant.' },
  { id: 'civE', t: 1e7, range: 'speculative', title: 'E: a Type III galactic civilisation', tag: 'SPECULATIVE', branch: ['E'], focus: 'sun', uncertainty: 'Pure scenario; at 0.1c the Milky Way is crossed in ~1 million years.', text: 'Self-replicating settlement spreads across the galaxy; the Milky Way dims in visible light and glows in the infrared.' },
  { id: 'civF', t: 500, range: 'speculative', title: 'F: an empty, silent Solar System', tag: 'SPECULATIVE', branch: ['F'], focus: 'earth', uncertainty: 'Pure scenario.', text: 'No one remains. Satellites decay, cities are buried, and the planets carry on exactly as physics dictates.' },
];

export const BRANCHES: { id: Branch; label: string; short: string; color: string }[] = [
  { id: 'none', label: 'Physics only (no civilisation choice)', short: '—', color: '#9fd8ff' },
  { id: 'A', label: 'A · Fading back to a planetary civilisation', short: 'A', color: '#7fb0ff' },
  { id: 'B', label: 'B · Kardashev Type I world', short: 'B', color: '#6dffa8' },
  { id: 'C', label: 'C · Type II Dyson swarm era', short: 'C', color: '#ffb347' },
  { id: 'D', label: 'D · Earth’s orbit migrated outward', short: 'D', color: '#5ad7ff' },
  { id: 'E', label: 'E · Type III galactic expansion', short: 'E', color: '#ff6bd5' },
  { id: 'F', label: 'F · An empty, silent Solar System', short: 'F', color: '#8592ad' },
];

export function visibleEvents(branch: Branch, fate: Fate): DeepEvent[] {
  return EVENTS.filter((e) => (!e.branch || e.branch.includes(branch)) && (!e.fate || e.fate.includes(fate))).sort((a, b) => a.t - b.t);
}
