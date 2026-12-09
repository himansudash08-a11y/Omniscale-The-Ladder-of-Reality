import * as THREE from 'three';
import { NOISE } from '../core/glsl';
import { Q } from '../core/quality';

/**
 * A naked-eye star catalogue approximation:
 * - ~65 real bright stars (approximate J2000 RA/Dec, V magnitude, B−V colour),
 *   so Orion, the Plough and Cassiopeia are recognisable;
 * - a procedural fill whose magnitudes follow N(<m) ∝ 10^(0.45 m) (close to the
 *   observed ~2.8× more stars per magnitude), concentrated towards the galactic
 *   plane as stars get fainter, with B−V drawn from a realistic mix;
 * - colour from B−V → temperature (Ballesteros 2012) → blackbody RGB;
 * - drawn as crisp, analytically antialiased discs whose radius follows flux.
 * Plus an optional Milky Way band placed with the real galactic pole and centre.
 */

// name, RA°, Dec°, V, B−V
export const BRIGHT_STARS: [string, number, number, number, number][] = [
  ['Sirius', 101.287, -16.716, -1.46, 0.0], ['Canopus', 95.988, -52.696, -0.74, 0.15], ['Rigil Kentaurus', 219.9, -60.83, -0.27, 0.71],
  ['Arcturus', 213.915, 19.182, -0.05, 1.23], ['Vega', 279.234, 38.784, 0.03, 0.0], ['Capella', 79.172, 45.998, 0.08, 0.8],
  ['Rigel', 78.634, -8.202, 0.13, -0.03], ['Procyon', 114.825, 5.225, 0.34, 0.42], ['Achernar', 24.429, -57.237, 0.46, -0.16],
  ['Betelgeuse', 88.793, 7.407, 0.5, 1.85], ['Hadar', 210.956, -60.373, 0.61, -0.23], ['Altair', 297.696, 8.868, 0.77, 0.22],
  ['Acrux', 186.65, -63.099, 0.77, -0.24], ['Aldebaran', 68.98, 16.509, 0.85, 1.54], ['Antares', 247.352, -26.432, 0.96, 1.83],
  ['Spica', 201.298, -11.161, 0.97, -0.23], ['Pollux', 116.329, 28.026, 1.14, 1.0], ['Fomalhaut', 344.413, -29.622, 1.16, 0.09],
  ['Deneb', 310.358, 45.28, 1.25, 0.09], ['Mimosa', 191.93, -59.689, 1.25, -0.23], ['Regulus', 152.093, 11.967, 1.35, -0.11],
  ['Adhara', 104.656, -28.972, 1.5, -0.21], ['Castor', 113.65, 31.888, 1.58, 0.03], ['Shaula', 263.402, -37.104, 1.62, -0.22],
  ['Gacrux', 187.791, -57.113, 1.63, 1.59], ['Bellatrix', 81.283, 6.35, 1.64, -0.22], ['Elnath', 81.573, 28.608, 1.65, -0.13],
  ['Miaplacidus', 138.3, -69.717, 1.67, 0.07], ['Alnilam', 84.053, -1.202, 1.69, -0.18], ['Alnair', 332.058, -46.961, 1.74, -0.13],
  ['Alnitak', 85.19, -1.943, 1.77, -0.21], ['Alioth', 193.507, 55.96, 1.77, -0.02], ['Dubhe', 165.932, 61.751, 1.79, 1.07],
  ['Mirfak', 51.081, 49.861, 1.79, 0.48], ['Wezen', 107.098, -26.393, 1.83, 0.68], ['Sargas', 264.33, -42.998, 1.86, 0.4],
  ['Kaus Australis', 276.043, -34.385, 1.85, -0.03], ['Avior', 125.629, -59.51, 1.86, 1.28], ['Alkaid', 206.885, 49.313, 1.86, -0.1],
  ['Menkalinan', 89.882, 44.948, 1.9, 0.03], ['Atria', 252.166, -69.028, 1.91, 1.44], ['Alhena', 99.428, 16.399, 1.92, 0.0],
  ['Peacock', 306.412, -56.735, 1.94, -0.2], ['Polaris', 37.955, 89.264, 1.98, 0.6], ['Mirzam', 95.675, -17.956, 1.98, -0.23],
  ['Alphard', 141.897, -8.659, 1.99, 1.44], ['Hamal', 31.793, 23.462, 2.0, 1.15], ['Diphda', 10.897, -17.987, 2.04, 1.02],
  ['Nunki', 283.816, -26.297, 2.05, -0.13], ['Menkent', 211.671, -36.37, 2.06, 1.01], ['Mirach', 17.433, 35.621, 2.07, 1.58],
  ['Alpheratz', 2.097, 29.091, 2.07, -0.11], ['Rasalhague', 263.734, 12.56, 2.08, 0.15], ['Kochab', 222.676, 74.156, 2.08, 1.47],
  ['Saiph', 86.939, -9.67, 2.07, -0.18], ['Denebola', 177.265, 14.572, 2.13, 0.09], ['Algol', 47.042, 40.956, 2.12, -0.05],
  ['Mintaka', 83.002, -0.299, 2.23, -0.22], ['Mizar', 200.981, 54.925, 2.23, 0.02], ['Schedar', 10.127, 56.537, 2.24, 1.17],
  ['Caph', 2.295, 59.15, 2.28, 0.34], ['Merak', 165.46, 56.383, 2.37, -0.02], ['Phecda', 178.458, 53.695, 2.44, 0.04],
  ['Navi', 14.177, 60.717, 2.47, -0.15], ['Ruchbah', 21.454, 60.235, 2.68, 0.13], ['Megrez', 183.857, 57.033, 3.31, 0.08],
  ['Segin', 28.599, 63.67, 3.38, -0.15],
];

const DEG = Math.PI / 180;
const OBLIQUITY = 23.4393 * DEG;

/** Equatorial→galactic rotation (J2000, Hipparcos convention); rows map eq → gal. */
export const EQ_TO_GAL = [
  [-0.0548755604, -0.873437090, -0.4838350155],
  [0.4941094279, -0.44482963, 0.7469822445],
  [-0.867666149, -0.1980763734, 0.4559837762],
];

/** Unit vector from RA/Dec (degrees), equatorial frame. */
export function radecToVec(ra: number, dec: number): [number, number, number] {
  const a = ra * DEG, d = dec * DEG;
  return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)];
}

/** Equatorial unit vector → three.js scene vector in the ecliptic frame (X = x_ecl, Y = z_ecl, Z = −y_ecl). */
export function eqToScene(v: [number, number, number]): [number, number, number] {
  const c = Math.cos(OBLIQUITY), s = Math.sin(OBLIQUITY);
  const xe = v[0];
  const ye = v[1] * c + v[2] * s;
  const ze = -v[1] * s + v[2] * c;
  return [xe, ze, -ye];
}

export function galToEq(l: number, b: number): [number, number, number] {
  const g = [Math.cos(b) * Math.cos(l), Math.cos(b) * Math.sin(l), Math.sin(b)];
  const M = EQ_TO_GAL;
  // transpose: eq = Mᵀ · gal
  return [M[0][0] * g[0] + M[1][0] * g[1] + M[2][0] * g[2], M[0][1] * g[0] + M[1][1] * g[1] + M[2][1] * g[2], M[0][2] * g[0] + M[1][2] * g[1] + M[2][2] * g[2]];
}

/** B−V colour index → effective temperature (K), Ballesteros (2012). */
export function bvToTemp(bv: number): number {
  return 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
}

/** Blackbody temperature → linear RGB (normalised so the max channel is 1). */
export function tempToRgb(T: number): [number, number, number] {
  const t = T / 100;
  let r: number, g: number, b: number;
  if (t <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(t) - 161.1195681661;
    b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(t - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(t - 60, -0.0755148492);
    b = 255;
  }
  const c = (x: number) => Math.pow(Math.min(255, Math.max(0, x)) / 255, 2.2);
  const out: [number, number, number] = [c(r), c(g), c(b)];
  const m = Math.max(...out);
  return [out[0] / m, out[1] / m, out[2] / m];
}

/** Inverse-CDF magnitude sample for N(<m) ∝ 10^(k m), m ≤ mLim. */
export function sampleMagnitude(u: number, mLim: number, mMin = 2.5, k = 0.45): number {
  const lo = Math.pow(10, k * (mMin - mLim));
  const x = lo + (1 - lo) * u; // CDF value in [lo, 1]
  return mLim + Math.log10(x) / k;
}

/** Disc radius in CSS pixels and HDR brightness for a magnitude. */
export function starAppearance(m: number, mLim = 6.5): { r: number; b: number } {
  const f = Math.pow(10, -0.4 * (m - mLim));
  return { r: Math.min(4.6, Math.max(0.7, 0.62 * Math.pow(f, 0.23))), b: Math.min(2.2, Math.max(0.1, f / 40)) };
}

function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}
function gauss(r: () => number): number {
  return Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(2 * Math.PI * r());
}

export interface SkyOpts {
  count?: number;
  radius?: number;
  /** 'ecliptic' = real sky orientation in the scene's ecliptic frame; 'free' = as-is equatorial. */
  frame?: 'ecliptic' | 'free';
  milkyWay?: boolean;
  seed?: number;
  mLim?: number;
}

/** Crisp catalogue sky. Returns Points (with the Milky Way mesh as a child) whose material has uTime/uPR/uBright uniforms. */
export function crispSky(o: SkyOpts = {}): THREE.Points {
  const count = o.count ?? Q.stars;
  const radius = o.radius ?? 6000;
  const mLim = o.mLim ?? (count > 10000 ? 7.2 : 6.5);
  const r = rng(o.seed ?? 7);
  const toScene = o.frame === 'free' ? (v: [number, number, number]): [number, number, number] => [v[0], v[2], -v[1]] : eqToScene;
  const n = BRIGHT_STARS.length + count;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const rad = new Float32Array(n);
  let i = 0;
  const put = (v: [number, number, number], m: number, bv: number) => {
    const s = toScene(v);
    pos.set([s[0] * radius, s[1] * radius, s[2] * radius], i * 3);
    const c = tempToRgb(bvToTemp(bv));
    const a = starAppearance(m, mLim);
    col.set([c[0] * a.b, c[1] * a.b, c[2] * a.b], i * 3);
    rad[i] = a.r;
    i++;
  };
  for (const [, ra, dec, m, bv] of BRIGHT_STARS) put(radecToVec(ra, dec), m, bv);
  for (let k = 0; k < count; k++) {
    const m = sampleMagnitude(r(), mLim);
    const faint = (m - 2.5) / (mLim - 2.5);
    // galactic latitude concentration grows with faintness
    let b = 0;
    for (let tries = 0; tries < 8; tries++) {
      b = Math.asin(2 * r() - 1);
      const w = (1 + 2.5 * faint * Math.exp(-((b / 0.3) ** 2))) / (1 + 2.5 * faint);
      if (r() < w) break;
    }
    const l = r() * Math.PI * 2;
    const p = r();
    const bv = Math.max(-0.3, Math.min(2.0, p < 0.35 ? 0.05 + 0.15 * gauss(r) : p < 0.75 ? 1.1 + 0.2 * gauss(r) : 0.55 + 0.15 * gauss(r)));
    put(galToEq(l, b), m, bv);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('radius', new THREE.BufferAttribute(rad, 1));
  const uniforms = { uTime: { value: 0 }, uPR: { value: Q.pixelRatio }, uBright: { value: 1 } };
  const m = crispStarMaterial(uniforms);
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  pts.renderOrder = -10;
  pts.name = 'crispSky';
  if (o.milkyWay !== false) pts.add(milkyWay(radius * 0.995, uniforms.uBright, o.frame ?? 'ecliptic'));
  return pts;
}

/** Shared crisp-disc star shader (attributes: position, color, radius). */
export function crispStarMaterial(uniforms: { uTime: { value: number }; uPR: { value: number }; uBright: { value: number } }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `attribute float radius; attribute vec3 color; varying vec3 vC; varying float vR; varying float vS;
      uniform float uPR; uniform float uBright;
      void main(){
        vR = radius * uPR;
        vS = 2.0 * vR + 2.0;
        vC = color * uBright;
        gl_PointSize = vS;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `varying vec3 vC; varying float vR; varying float vS;
      void main(){
        float d = length(gl_PointCoord - 0.5) * vS;      // distance from centre in device pixels
        float a = clamp(vR + 0.5 - d, 0.0, 1.0);          // 1-pixel analytic edge
        // sub-pixel stars keep their energy instead of shrinking into shimmer
        float e = vR < 1.0 ? vR : 1.0;
        if (a <= 0.0) discard;
        gl_FragColor = vec4(vC * a * e, a);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/** Milky Way band on a back-faced sphere: galactic latitude falloff, bulge towards Sagittarius, dust rift. */
export function milkyWay(radius: number, bright: { value: number }, frame: 'ecliptic' | 'free'): THREE.Mesh {
  // scene → galactic matrix: invert the scene mapping, then apply EQ_TO_GAL
  const c = Math.cos(OBLIQUITY), s = Math.sin(OBLIQUITY);
  // scene (X,Y,Z) → equatorial (x,y,z)
  const sceneToEq =
    frame === 'free'
      ? new THREE.Matrix3().set(1, 0, 0, 0, 0, -1, 0, 1, 0)
      : // ecliptic: xe=X, ye=-Z, ze=Y; eq: x=xe, y=ye c − ze s, z=ye s + ze c
        new THREE.Matrix3().set(1, 0, 0, 0, -s, -c, 0, c, -s);
  const M = EQ_TO_GAL;
  const eqToGal = new THREE.Matrix3().set(M[0][0], M[0][1], M[0][2], M[1][0], M[1][1], M[1][2], M[2][0], M[2][1], M[2][2]);
  const toGal = new THREE.Matrix3().multiplyMatrices(eqToGal, sceneToEq);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uBright: bright, uToGal: { value: toGal } },
    defines: { OCTAVES: Math.max(4, Q.octaves) },
    vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `${NOISE}
      uniform float uBright; uniform mat3 uToGal; varying vec3 vDir;
      void main(){
        vec3 g = uToGal * normalize(vDir);
        float b = asin(clamp(g.z, -1.0, 1.0));
        float l = atan(g.y, g.x);                       // 0 at the galactic centre
        float band = exp(-pow(b / 0.16, 2.0));
        float bulge = exp(-(l*l) / 0.45 - (b*b) / 0.05);
        float n = fbm(g * 7.0) * 0.5 + 0.5;
        float fine = fbm(g * 22.0 + 3.0) * 0.5 + 0.5;
        // Great Rift: dark lanes slightly north of the plane from Cygnus to Sagittarius
        float rift = exp(-pow((b - 0.03 - 0.02*sin(l*3.0)) / 0.035, 2.0)) * smoothstep(1.4, 0.2, abs(l + 0.4)) * smoothstep(0.35, 0.65, n);
        float I = (band * (0.35 + 0.65 * n * fine) + bulge * 1.4) * (1.0 - 0.8 * rift);
        vec3 col = mix(vec3(0.55, 0.62, 0.85), vec3(1.0, 0.86, 0.68), clamp(bulge * 1.5 + 0.25, 0.0, 1.0));
        gl_FragColor = vec4(col * I * 0.055 * uBright, 1.0);
      }`,
    side: THREE.BackSide,
    depthWrite: false,
    transparent: true,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 32), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -11;
  mesh.name = 'milkyWay';
  return mesh;
}
