/**
 * Physical data for the Solar System bodies shown in the Observatory.
 * Sources: NASA planetary fact sheets, IAU WGCCRE 2015 rotation models (pole RA/Dec,
 * prime-meridian W = W0 + Ẇ·d), JPL small-body database (dwarf-planet elements),
 * JPL satellite mean elements (moon semi-major axes and periods).
 * Values are rounded; minor-moon orbital phases are illustrative.
 */
import { DEG, K_DEG, type Elements, type Vec3, ymdToDays } from './kepler';

export const G = 6.6743e-20; // km³ kg⁻¹ s⁻²

export type BodyKind = 'star' | 'planet' | 'dwarf' | 'moon';

export interface MoonOrbit {
  /** semi-major axis km */
  a: number;
  /** sidereal period days (negative = retrograde) */
  P: number;
  e?: number;
  /** inclination to the parent's equator, degrees */
  inc?: number;
  /** phase at J2000, degrees (illustrative) */
  phase: number;
}

export interface HelioOrbit {
  a: number;
  e: number;
  i: number;
  node: number;
  peri: number;
  /** mean anomaly (deg) at epoch (days since J2000) */
  M0: number;
  epoch: number;
}

export interface AtmoDef {
  /** shell thickness, fraction of radius */
  top: number;
  /** Rayleigh optical depth per planet radius at the surface (RGB) */
  ray: [number, number, number];
  /** Mie optical depth per radius */
  mie: number;
  mieG: number;
  /** scale heights, fraction of radius */
  hR: number;
  hM: number;
  /** Mie tint */
  mieCol?: [number, number, number];
  intensity?: number;
}

export interface BodyDef {
  id: string;
  name: string;
  kind: BodyKind;
  parent: string | null;
  radius: number; // mean km
  flattening?: number;
  mass: number; // kg
  /** sidereal rotation, hours (negative = retrograde) */
  rotH: number;
  /** obliquity to orbit, degrees */
  tilt: number;
  /** IAU north pole (RA, Dec) degrees and prime meridian W0 + Wd·d */
  pole: [number, number];
  W0: number;
  Wd: number;
  /** planets: key into JPL table; dwarfs: helio elements; moons: orbit around parent */
  jpl?: string;
  helio?: HelioOrbit;
  moon?: MoonOrbit;
  /** sidereal orbital period, days (for info) */
  yearD: number;
  /** surface recipe for the texture baker */
  surface: string;
  color: string;
  composition: string;
  facts: string;
  atmo?: AtmoDef;
  ring?: 'saturn' | 'uranus' | 'neptune' | 'jupiter';
  /** label importance: 0 sun, 1 planets, 2 dwarfs + big moons, 3 small moons */
  rank: number;
}

const E2020 = ymdToDays(2020, 5, 31);

const EARTH_ATMO: AtmoDef = {
  top: 0.0157, // 100 km
  ray: [5.8e-3 * 6371, 13.5e-3 * 6371, 33.1e-3 * 6371],
  mie: 21e-3 * 6371 * 0.2,
  mieG: 0.76,
  hR: 8 / 6371,
  hM: 1.2 / 6371,
  intensity: 1,
};

export const BODIES: BodyDef[] = [
  {
    id: 'sun', name: 'Sun', kind: 'star', parent: null, radius: 695700, mass: 1.9885e30, rotH: 609.12, tilt: 7.25,
    pole: [286.13, 63.87], W0: 84.176, Wd: 14.1844, yearD: 0, surface: 'sun', color: '#ffd27a', rank: 0,
    composition: 'Hydrogen 73%, helium 25%, heavier elements 2% (by mass)',
    facts: 'A 4.6-billion-year-old G2V main-sequence star. Fuses ~600 million tonnes of hydrogen per second; luminosity 3.83×10²⁶ W.',
  },
  {
    id: 'mercury', name: 'Mercury', kind: 'planet', parent: 'sun', radius: 2439.7, mass: 3.3011e23, rotH: 1407.6, tilt: 0.034,
    pole: [281.0103, 61.4155], W0: 329.5988, Wd: 6.1385108, jpl: 'mercury', yearD: 87.969, surface: 'mercury', color: '#b9b2a6', rank: 1,
    composition: 'Iron core ~85% of radius; silicate mantle and crust',
    facts: 'Spins 3 times every 2 orbits (3:2 resonance), so one solar day lasts 176 Earth days. Surface from −180 °C to 430 °C.',
  },
  {
    id: 'venus', name: 'Venus', kind: 'planet', parent: 'sun', radius: 6051.8, mass: 4.8675e24, rotH: -5832.6, tilt: 177.36,
    pole: [272.76, 67.16], W0: 160.2, Wd: -1.4813688, jpl: 'venus', yearD: 224.701, surface: 'venus', color: '#e8d6a6', rank: 1,
    composition: 'Rocky; CO₂ atmosphere (96.5%) at 92 bar, sulfuric-acid clouds',
    facts: 'Retrograde, very slow rotation. Runaway greenhouse: 465 °C surface, hotter than Mercury. Clouds super-rotate every ~4 days.',
    atmo: { top: 0.04, ray: [0.9, 1.2, 1.6], mie: 6.0, mieG: 0.7, hR: 0.0026, hM: 0.006, mieCol: [1.0, 0.86, 0.6], intensity: 1.2 },
  },
  {
    id: 'earth', name: 'Earth', kind: 'planet', parent: 'sun', radius: 6371.0, flattening: 0.00335, mass: 5.97217e24, rotH: 23.9345, tilt: 23.44,
    pole: [0, 90], W0: 190.147, Wd: 360.9856235, jpl: 'earth', yearD: 365.256, surface: 'earth', color: '#6fb6ff', rank: 1,
    composition: 'Iron–nickel core, silicate mantle; 71% ocean surface; N₂/O₂ atmosphere',
    facts: 'The only known world with life and surface liquid water. Moon-stabilised axial tilt gives seasons.',
    atmo: EARTH_ATMO,
  },
  {
    id: 'moon', name: 'Moon', kind: 'moon', parent: 'earth', radius: 1737.4, mass: 7.342e22, rotH: 655.72, tilt: 6.68,
    pole: [266.86, 65.64], W0: 38.3213, Wd: 13.17635815, moon: { a: 384400, P: 27.321661, e: 0.0549, inc: 5.145, phase: 0 }, yearD: 27.3217,
    surface: 'moon', color: '#d6d6d6', rank: 1,
    composition: 'Silicate rock, small iron core; dark basaltic maria, bright anorthosite highlands',
    facts: 'Tidally locked: always shows the same face. Receding ~3.8 cm/yr as tides transfer Earth’s spin to the Moon’s orbit.',
  },
  {
    id: 'mars', name: 'Mars', kind: 'planet', parent: 'sun', radius: 3389.5, flattening: 0.00589, mass: 6.4171e23, rotH: 24.6229, tilt: 25.19,
    pole: [317.681, 52.887], W0: 176.63, Wd: 350.89198226, jpl: 'mars', yearD: 686.98, surface: 'mars', color: '#e07a4f', rank: 1,
    composition: 'Basaltic crust rich in iron oxides; thin CO₂ atmosphere (0.6% of Earth’s pressure)',
    facts: 'Olympus Mons (22 km) and Valles Marineris (4,000 km). Polar caps of water ice topped by seasonal CO₂ frost; global dust storms.',
    atmo: { top: 0.012, ray: [0.02, 0.03, 0.05], mie: 0.25, mieG: 0.65, hR: 11.1 / 3389.5, hM: 11 / 3389.5, mieCol: [1.0, 0.62, 0.38], intensity: 1 },
  },
  {
    id: 'phobos', name: 'Phobos', kind: 'moon', parent: 'mars', radius: 11.27, mass: 1.0659e16, rotH: 7.6538, tilt: 0,
    pole: [317.68, 52.9], W0: 35.06, Wd: 1128.8445850, moon: { a: 9376, P: 0.31891, inc: 1.08, phase: 40 }, yearD: 0.31891,
    surface: 'phobos', color: '#8f8579', rank: 3,
    composition: 'Carbon-rich rubble, possibly captured or impact debris',
    facts: 'Spirals inward ~1.8 m per century; expected to break up into a ring or hit Mars in ~30–50 million years.',
  },
  {
    id: 'deimos', name: 'Deimos', kind: 'moon', parent: 'mars', radius: 6.2, mass: 1.4762e15, rotH: 30.3, tilt: 0,
    pole: [316.65, 53.52], W0: 79.41, Wd: 285.1618970, moon: { a: 23463, P: 1.26244, inc: 1.79, phase: 200 }, yearD: 1.26244,
    surface: 'phobos', color: '#a69a8c', rank: 3,
    composition: 'Carbonaceous regolith', facts: 'Smooth, dust-mantled. Slowly receding from Mars.',
  },
  {
    id: 'ceres', name: 'Ceres', kind: 'dwarf', parent: 'sun', radius: 469.7, mass: 9.3835e20, rotH: 9.074, tilt: 4,
    pole: [291.418, 66.764], W0: 170.65, Wd: 952.1532,
    helio: { a: 2.7675, e: 0.0785, i: 10.588, node: 80.255, peri: 73.42, M0: 60.079, epoch: ymdToDays(2023, 9, 13) }, yearD: 1680,
    surface: 'ceres', color: '#bdb5aa', rank: 2,
    composition: 'Rock and water ice; briny deposits (Occator bright spots)',
    facts: 'Largest object in the asteroid belt (a third of its mass). Visited by NASA Dawn, 2015–2018.',
  },
  {
    id: 'jupiter', name: 'Jupiter', kind: 'planet', parent: 'sun', radius: 69911, flattening: 0.06487, mass: 1.89819e27, rotH: 9.925, tilt: 3.13,
    pole: [268.057, 64.495], W0: 284.95, Wd: 870.536, jpl: 'jupiter', yearD: 4332.59, surface: 'jupiter', color: '#e3c49a', rank: 1, ring: 'jupiter',
    composition: 'Hydrogen and helium; metallic-hydrogen interior; ammonia cloud bands',
    facts: '2.5× the mass of all other planets combined. The Great Red Spot is a storm larger than Earth, shrinking since the 1800s.',
    atmo: { top: 0.012, ray: [0.05, 0.08, 0.14], mie: 0.15, mieG: 0.6, hR: 0.0004, hM: 0.0006, intensity: 0.7 },
  },
  {
    id: 'io', name: 'Io', kind: 'moon', parent: 'jupiter', radius: 1821.6, mass: 8.9319e22, rotH: 42.459, tilt: 0,
    pole: [268.05, 64.5], W0: 200.39, Wd: 203.4889538, moon: { a: 421700, P: 1.769138, inc: 0.05, phase: 106 }, yearD: 1.769138,
    surface: 'io', color: '#e8d45a', rank: 2,
    composition: 'Silicate rock, iron core; sulfur and SO₂ frost surface',
    facts: 'Most volcanically active body known: ~400 active volcanoes driven by tidal heating from the Laplace resonance.',
  },
  {
    id: 'europa', name: 'Europa', kind: 'moon', parent: 'jupiter', radius: 1560.8, mass: 4.7998e22, rotH: 85.228, tilt: 0.1,
    pole: [268.08, 64.51], W0: 36.022, Wd: 101.3747235, moon: { a: 671034, P: 3.551181, inc: 0.47, phase: 176 }, yearD: 3.551181,
    surface: 'europa', color: '#d9cdb8', rank: 2,
    composition: 'Water-ice shell over a global salty ocean; rocky interior',
    facts: 'Probably twice as much liquid water as Earth’s oceans. Target of NASA Europa Clipper (arrives 2030).',
  },
  {
    id: 'ganymede', name: 'Ganymede', kind: 'moon', parent: 'jupiter', radius: 2634.1, mass: 1.4819e23, rotH: 171.71, tilt: 0.2,
    pole: [268.2, 64.57], W0: 44.064, Wd: 50.3176081, moon: { a: 1070412, P: 7.154553, inc: 0.2, phase: 121 }, yearD: 7.154553,
    surface: 'ganymede', color: '#a89c8c', rank: 2,
    composition: 'Ice and rock; subsurface ocean; iron core with its own magnetic field',
    facts: 'Largest moon in the Solar System — bigger than Mercury. Only moon with an intrinsic magnetosphere.',
  },
  {
    id: 'callisto', name: 'Callisto', kind: 'moon', parent: 'jupiter', radius: 2410.3, mass: 1.0759e23, rotH: 400.54, tilt: 0,
    pole: [268.72, 64.83], W0: 259.51, Wd: 21.5710715, moon: { a: 1882709, P: 16.689018, inc: 0.2, phase: 84 }, yearD: 16.689018,
    surface: 'callisto', color: '#7d7468', rank: 2,
    composition: 'Mixed ice and rock, weakly differentiated',
    facts: 'The most heavily cratered surface known: essentially unchanged for 4 billion years.',
  },
  {
    id: 'saturn', name: 'Saturn', kind: 'planet', parent: 'sun', radius: 58232, flattening: 0.09796, mass: 5.6834e26, rotH: 10.656, tilt: 26.73,
    pole: [40.589, 83.537], W0: 38.9, Wd: 810.7939024, jpl: 'saturn', yearD: 10759.22, surface: 'saturn', color: '#e9d7a8', rank: 1, ring: 'saturn',
    composition: 'Hydrogen and helium; less dense than water (0.69 g/cm³)',
    facts: 'Rings 280,000 km wide but mostly ~10 m thick, made of water-ice pieces. A hexagonal jet stream circles the north pole.',
    atmo: { top: 0.012, ray: [0.05, 0.07, 0.1], mie: 0.15, mieG: 0.6, hR: 0.0006, hM: 0.0008, mieCol: [1, 0.9, 0.7], intensity: 0.6 },
  },
  { id: 'mimas', name: 'Mimas', kind: 'moon', parent: 'saturn', radius: 198.2, mass: 3.7493e19, rotH: 22.6, tilt: 0, pole: [40.66, 83.52], W0: 333.46, Wd: 381.994555, moon: { a: 185539, P: 0.942422, inc: 1.57, phase: 10 }, yearD: 0.942422, surface: 'mimas', color: '#cfcfcf', rank: 3, composition: 'Water ice', facts: 'Herschel crater is a third of its diameter.' },
  { id: 'enceladus', name: 'Enceladus', kind: 'moon', parent: 'saturn', radius: 252.1, mass: 1.08022e20, rotH: 32.885, tilt: 0, pole: [40.66, 83.52], W0: 6.32, Wd: 262.7318996, moon: { a: 237948, P: 1.370218, inc: 0.01, phase: 70 }, yearD: 1.370218, surface: 'enceladus', color: '#f4f8ff', rank: 2, composition: 'Ice shell over a salty subsurface ocean', facts: 'Geysers at its south pole feed Saturn’s E ring; the brightest surface in the Solar System.' },
  { id: 'tethys', name: 'Tethys', kind: 'moon', parent: 'saturn', radius: 531.1, mass: 6.17449e20, rotH: 45.307, tilt: 0, pole: [40.66, 83.52], W0: 8.95, Wd: 190.6979085, moon: { a: 294619, P: 1.887802, inc: 1.12, phase: 130 }, yearD: 1.887802, surface: 'icy', color: '#e8e6e0', rank: 3, composition: 'Almost pure water ice', facts: 'Odysseus crater and the 2,000 km Ithaca Chasma.' },
  { id: 'dione', name: 'Dione', kind: 'moon', parent: 'saturn', radius: 561.4, mass: 1.095452e21, rotH: 65.686, tilt: 0, pole: [40.66, 83.52], W0: 357.6, Wd: 131.5349316, moon: { a: 377396, P: 2.736915, inc: 0.02, phase: 250 }, yearD: 2.736915, surface: 'icy', color: '#dcd9d2', rank: 3, composition: 'Ice over rock', facts: 'Bright ice cliffs ("wispy terrain") on its trailing side.' },
  { id: 'rhea', name: 'Rhea', kind: 'moon', parent: 'saturn', radius: 763.8, mass: 2.306518e21, rotH: 108.44, tilt: 0, pole: [40.38, 83.55], W0: 235.16, Wd: 79.6900478, moon: { a: 527108, P: 4.518212, inc: 0.35, phase: 300 }, yearD: 4.518212, surface: 'icy', color: '#d4d0c8', rank: 3, composition: 'Ice (~75%) and rock', facts: 'Saturn’s second-largest moon.' },
  {
    id: 'titan', name: 'Titan', kind: 'moon', parent: 'saturn', radius: 2574.7, mass: 1.3452e23, rotH: 382.68, tilt: 0.3,
    pole: [39.4827, 83.4279], W0: 186.5855, Wd: 22.5769768, moon: { a: 1221870, P: 15.945, inc: 0.35, phase: 160 }, yearD: 15.945,
    surface: 'titan', color: '#e0a450', rank: 2,
    composition: 'Ice and rock; 1.5-bar N₂ atmosphere with methane; hydrocarbon lakes',
    facts: 'The only moon with a thick atmosphere, and the only other world with stable surface liquids (methane/ethane seas). Huygens landed in 2005.',
    atmo: { top: 0.2, ray: [0.4, 0.55, 0.9], mie: 4.5, mieG: 0.65, hR: 0.008, hM: 0.03, mieCol: [1.0, 0.65, 0.25], intensity: 1.3 },
  },
  { id: 'iapetus', name: 'Iapetus', kind: 'moon', parent: 'saturn', radius: 734.5, mass: 1.805635e21, rotH: 1903.7, tilt: 0, pole: [318.16, 75.03], W0: 355.2, Wd: 4.5379572, moon: { a: 3560820, P: 79.3215, inc: 8.3, phase: 20 }, yearD: 79.3215, surface: 'iapetus', color: '#9b8f7d', rank: 3, composition: 'Ice with a dark carbonaceous coating on its leading side', facts: 'Two-toned: one hemisphere as dark as coal, the other as bright as snow; an equatorial ridge 13 km high.' },
  {
    id: 'uranus', name: 'Uranus', kind: 'planet', parent: 'sun', radius: 25362, flattening: 0.0229, mass: 8.681e25, rotH: -17.24, tilt: 97.77,
    pole: [257.311, -15.175], W0: 203.81, Wd: -501.1600928, jpl: 'uranus', yearD: 30688.5, surface: 'uranus', color: '#9fe3e8', rank: 1, ring: 'uranus',
    composition: 'Ice giant: water, ammonia and methane ices over a rocky core; H₂/He/CH₄ atmosphere',
    facts: 'Rolls around the Sun on its side; each pole gets 42 years of daylight then 42 of night. Coldest planetary atmosphere (−224 °C).',
    atmo: { top: 0.02, ray: [0.12, 0.3, 0.35], mie: 0.05, mieG: 0.5, hR: 0.0012, hM: 0.002, intensity: 0.8 },
  },
  { id: 'miranda', name: 'Miranda', kind: 'moon', parent: 'uranus', radius: 235.8, mass: 6.4e19, rotH: 33.92, tilt: 0, pole: [257.43, -15.08], W0: 30.7, Wd: -254.6906892, moon: { a: 129390, P: 1.413479, inc: 4.34, phase: 15 }, yearD: 1.413479, surface: 'icy', color: '#c8c8c8', rank: 3, composition: 'Ice and rock', facts: 'Patchwork terrain and Verona Rupes, possibly the tallest cliff in the Solar System (~20 km).' },
  { id: 'ariel', name: 'Ariel', kind: 'moon', parent: 'uranus', radius: 578.9, mass: 1.251e21, rotH: 60.49, tilt: 0, pole: [257.43, -15.1], W0: 156.22, Wd: -142.8356681, moon: { a: 191020, P: 2.520379, inc: 0.04, phase: 95 }, yearD: 2.520379, surface: 'icy', color: '#d0cdc6', rank: 3, composition: 'Ice and rock', facts: 'The brightest and perhaps youngest surface among Uranus’s moons.' },
  { id: 'umbriel', name: 'Umbriel', kind: 'moon', parent: 'uranus', radius: 584.7, mass: 1.275e21, rotH: 99.46, tilt: 0, pole: [257.43, -15.1], W0: 108.05, Wd: -86.8688923, moon: { a: 266000, P: 4.144177, inc: 0.13, phase: 210 }, yearD: 4.144177, surface: 'icy', color: '#7f7b76', rank: 3, composition: 'Ice and rock, dark surface', facts: 'The darkest of the large Uranian moons.' },
  { id: 'titania', name: 'Titania', kind: 'moon', parent: 'uranus', radius: 788.4, mass: 3.4e21, rotH: 208.94, tilt: 0, pole: [257.43, -15.1], W0: 77.74, Wd: -41.3514316, moon: { a: 435910, P: 8.705872, inc: 0.08, phase: 300 }, yearD: 8.705872, surface: 'icy', color: '#bdb6ad', rank: 3, composition: 'Ice and rock', facts: 'Uranus’s largest moon; huge fault canyons.' },
  { id: 'oberon', name: 'Oberon', kind: 'moon', parent: 'uranus', radius: 761.4, mass: 3.076e21, rotH: 323.12, tilt: 0, pole: [257.43, -15.1], W0: 6.77, Wd: -26.7394932, moon: { a: 583520, P: 13.463239, inc: 0.07, phase: 40 }, yearD: 13.463239, surface: 'icy', color: '#a99f96', rank: 3, composition: 'Ice and rock', facts: 'Old, heavily cratered; a 6 km mountain on its limb.' },
  {
    id: 'neptune', name: 'Neptune', kind: 'planet', parent: 'sun', radius: 24622, flattening: 0.0171, mass: 1.02413e26, rotH: 16.11, tilt: 28.32,
    pole: [299.36, 43.46], W0: 249.978, Wd: 541.1397757, jpl: 'neptune', yearD: 60182, surface: 'neptune', color: '#4f7dff', rank: 1, ring: 'neptune',
    composition: 'Ice giant: water/ammonia/methane mantle; H₂/He/CH₄ atmosphere',
    facts: 'Fastest winds measured in the Solar System (~2,100 km/h). Found in 1846 by mathematics before it was seen.',
    atmo: { top: 0.02, ray: [0.1, 0.22, 0.5], mie: 0.05, mieG: 0.5, hR: 0.0012, hM: 0.002, intensity: 0.8 },
  },
  {
    id: 'triton', name: 'Triton', kind: 'moon', parent: 'neptune', radius: 1353.4, mass: 2.139e22, rotH: -141.04, tilt: 0,
    pole: [299.36, 41.17], W0: 296.53, Wd: -61.2572637, moon: { a: 354759, P: -5.876854, inc: 23, phase: 260 }, yearD: 5.876854,
    surface: 'triton', color: '#e6c9bd', rank: 2,
    composition: 'Nitrogen ice over water ice and rock; nitrogen geysers',
    facts: 'Orbits backwards: almost certainly a captured Kuiper-belt object. Tides are dragging it inward; in ~3.6 billion years it may break into a ring.',
  },
  {
    id: 'pluto', name: 'Pluto', kind: 'dwarf', parent: 'sun', radius: 1188.3, mass: 1.303e22, rotH: -153.29, tilt: 122.53,
    pole: [132.993, -6.163], W0: 302.695, Wd: 56.3625225, jpl: 'pluto', yearD: 90560, surface: 'pluto', color: '#d8b99a', rank: 2,
    composition: 'Rock and water ice; nitrogen, methane and CO ices; thin N₂ atmosphere',
    facts: 'The heart-shaped Tombaugh Regio holds Sputnik Planitia, a 1,000 km glacier of convecting nitrogen ice. Visited by New Horizons in 2015.',
    atmo: { top: 0.15, ray: [0.02, 0.05, 0.12], mie: 0.04, mieG: 0.6, hR: 0.03, hM: 0.04, intensity: 0.8 },
  },
  {
    id: 'charon', name: 'Charon', kind: 'moon', parent: 'pluto', radius: 606, mass: 1.586e21, rotH: -153.29, tilt: 0,
    pole: [132.993, -6.163], W0: 122.695, Wd: 56.3625225, moon: { a: 19591, P: 6.387221, inc: 0, phase: 0 }, yearD: 6.387221,
    surface: 'charon', color: '#a3a09b', rank: 2,
    composition: 'Water ice and rock; reddish tholins at the north pole (Mordor Macula)',
    facts: 'Half Pluto’s size: the two are mutually tidally locked, always showing each other the same face.',
  },
  {
    id: 'haumea', name: 'Haumea', kind: 'dwarf', parent: 'sun', radius: 780, mass: 4.006e21, rotH: 3.9155, tilt: 0,
    pole: [285.1, -10.6], W0: 0, Wd: 2207.3, helio: { a: 43.12, e: 0.1958, i: 28.21, node: 121.8, peri: 240.9, M0: 218.2, epoch: E2020 }, yearD: 103400,
    surface: 'haumea', color: '#e8e8ee', rank: 2,
    composition: 'Rock with a crystalline water-ice surface',
    facts: 'Spins every 3.9 hours, stretching it into an egg shape (≈2,100 × 1,680 × 1,070 km). Has a ring.',
  },
  {
    id: 'makemake', name: 'Makemake', kind: 'dwarf', parent: 'sun', radius: 715, mass: 3.1e21, rotH: 22.83, tilt: 0,
    pole: [0, 90], W0: 0, Wd: 378.4, helio: { a: 45.43, e: 0.161, i: 28.98, node: 79.62, peri: 294.8, M0: 165.5, epoch: E2020 }, yearD: 111845,
    surface: 'makemake', color: '#d9a27c', rank: 2,
    composition: 'Methane, ethane and nitrogen ices; reddish tholins', facts: 'Second-brightest Kuiper-belt object after Pluto.',
  },
  {
    id: 'eris', name: 'Eris', kind: 'dwarf', parent: 'sun', radius: 1163, mass: 1.6466e22, rotH: 378.9, tilt: 0,
    pole: [0, 90], W0: 0, Wd: 22.8, helio: { a: 67.86, e: 0.4361, i: 44.04, node: 35.95, peri: 151.64, M0: 205.99, epoch: E2020 }, yearD: 203830,
    surface: 'eris', color: '#f0f0f0', rank: 2,
    composition: 'Rock and ice; bright methane-frost surface',
    facts: 'Almost Pluto’s size but 27% more massive. Its 2005 discovery led to the IAU defining "dwarf planet".',
  },
  {
    id: 'dysnomia', name: 'Dysnomia', kind: 'moon', parent: 'eris', radius: 350, mass: 8.2e19, rotH: 378.9, tilt: 0,
    pole: [0, 90], W0: 0, Wd: 22.8, moon: { a: 37273, P: 15.786, inc: 0, phase: 90 }, yearD: 15.786, surface: 'icy', color: '#8c8c8c', rank: 3,
    composition: 'Dark ice and rock', facts: 'Eris’s moon; its orbit gave Eris’s mass.',
  },
  {
    id: 'sedna', name: 'Sedna', kind: 'dwarf', parent: 'sun', radius: 500, mass: 1e21, rotH: 10.3, tilt: 0,
    pole: [0, 90], W0: 0, Wd: 838.8, helio: { a: 506, e: 0.85, i: 11.93, node: 144.5, peri: 311.3, M0: 358.17, epoch: E2020 }, yearD: 4.16e6,
    surface: 'sedna', color: '#d7704a', rank: 2,
    composition: 'Ices coated in red tholins',
    facts: 'Candidate dwarf planet on an 11,000-year orbit reaching ~940 AU — a detached object near the inner Oort cloud. Perihelion ~2076.',
  },
];

export const BODY: Record<string, BodyDef> = Object.fromEntries(BODIES.map((b) => [b.id, b]));

// ---------------- derived quantities (shown in the info panel) ----------------
export function surfaceGravity(b: BodyDef): number {
  return (G * b.mass) / (b.radius * b.radius) * 1000; // m/s²
}
export function escapeVelocity(b: BodyDef): number {
  return Math.sqrt((2 * G * b.mass) / b.radius); // km/s
}
export function density(b: BodyDef): number {
  return (b.mass * 1000) / ((4 / 3) * Math.PI * Math.pow(b.radius * 1e5, 3)); // g/cm³
}
/** Mean solar day in hours from sidereal rotation and orbital period (prograde orbit). */
export function solarDayHours(rotH: number, yearD: number): number {
  if (!yearD) return Math.abs(rotH);
  const orbH = yearD * 24;
  const inv = 1 / rotH - 1 / orbH;
  return Math.abs(1 / inv);
}

export function helioElements(o: HelioOrbit, days: number): Elements {
  const n = K_DEG / Math.pow(o.a, 1.5);
  return { a: o.a, e: o.e, i: o.i * DEG, node: o.node * DEG, peri: o.peri * DEG, M: (o.M0 + n * (days - o.epoch)) * DEG };
}

/** Unit vector of a pole (RA/Dec) in the ecliptic frame. */
export function poleEcliptic(ra: number, dec: number): Vec3 {
  const eps = 23.4392911 * DEG;
  const a = ra * DEG, d = dec * DEG;
  const x = Math.cos(d) * Math.cos(a), y = Math.cos(d) * Math.sin(a), z = Math.sin(d);
  return [x, y * Math.cos(eps) + z * Math.sin(eps), -y * Math.sin(eps) + z * Math.cos(eps)];
}

/** Angle between a body's pole and the ecliptic north (deg) — sanity check for obliquity. */
export function poleTiltFromEcliptic(b: BodyDef): number {
  const p = poleEcliptic(b.pole[0], b.pole[1]);
  return Math.acos(Math.max(-1, Math.min(1, p[2]))) / DEG;
}
