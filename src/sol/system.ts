import * as THREE from 'three';
import { Q } from '../core/quality';
import { BODIES, BODY, poleEcliptic, helioElements, type BodyDef } from '../physics/bodies';
import { AU_KM, DEG, K_DEG, COMETS, cometElements, earthHelioKm, moonGeocentric, planetElements, planetHelio, positionFromElements, toScene, type Vec3, type Elements, type CometDef } from '../physics/kepler';
import * as DT from '../physics/deeptime';
import { RING_EXTENT, ringProfile, type RingKind } from '../physics/rings';
import { CRAFT, PARKER, craftPosition, parkerPosition } from '../physics/craft';
import { crispSky, crispStarMaterial, tempToRgb, radecToVec, eqToScene, starAppearance } from '../render/stars';
import { Baker, disposeBaked, type Baked } from './bake';
import * as M from './materials';
import { radialMap, displayRadius, moonDistance as moonDisp, AU } from './scale';

/** What the Future Engine is showing. */
export interface SimState {
  /** years from now (float64) */
  t: number;
  /** J2000 days of "now" (t = 0) */
  nowDays: number;
  /** 0 true scale … 1 explorer scale */
  s: number;
  branch: DT.Branch;
  fate: DT.Fate;
  efate: DT.EarthFate;
  orbits: boolean;
  belts: boolean;
  comets: boolean;
  craft: boolean;
  oort: boolean;
}

export interface BodyRT {
  def: BodyDef;
  group: THREE.Group; // positioned camera-relative
  tilt: THREE.Group; // pole orientation
  spin: THREE.Group; // prime meridian rotation
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial | null;
  atmo?: THREE.Mesh;
  clouds?: THREE.Mesh;
  aurora?: THREE.Mesh;
  ring?: THREE.Mesh;
  abs: Vec3; // display position, km, scene frame, float64
  rel: THREE.Vector3;
  rDisp: number;
  rTrue: number;
  visible: boolean;
  baked: Baked | null;
  bakedSize: number;
  wantSize: number;
  occ: string[];
  orbit?: THREE.Line;
  orbitKey: string;
  tiltQ: THREE.Quaternion;
  poleScene: THREE.Vector3;
  nodeScene: THREE.Vector3;
}

const sc = (v: Vec3): Vec3 => toScene(v);
const UNIT_SPHERE = (seg: number) => new THREE.SphereGeometry(1, seg, Math.max(8, seg >> 1));

function frameFromPole(def: BodyDef): { q: THREE.Quaternion; pole: THREE.Vector3; node: THREE.Vector3 } {
  const P = new THREE.Vector3(...sc(poleEcliptic(def.pole[0], def.pole[1])));
  const eps = 23.4392911 * DEG;
  const zEq = new THREE.Vector3(...sc([0, Math.sin(eps), Math.cos(eps)]));
  let X = new THREE.Vector3().crossVectors(zEq, P);
  if (X.lengthSq() < 1e-10) X = new THREE.Vector3(1, 0, 0);
  X.normalize();
  const Z = new THREE.Vector3().crossVectors(X, P).normalize();
  const m = new THREE.Matrix4().makeBasis(X, P, Z);
  return { q: new THREE.Quaternion().setFromRotationMatrix(m), pole: P, node: X };
}

const seeded = (seed: number) => {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
};
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(2 * Math.PI * r());

/** Build the per-instance Kepler attributes for a belt population. */
export function beltElements(kind: 'asteroid' | 'kuiper', n: number, seed = 3): { orb: Float32Array; orb2: Float32Array; col: Float32Array; seed: Float32Array } {
  const r = seeded(seed);
  const orb = new Float32Array(n * 4), orb2 = new Float32Array(n * 4), col = new Float32Array(n * 3), sd = new Float32Array(n);
  const jup = planetElements('jupiter', 0);
  const gaps = [2.502, 2.825, 2.958, 3.279];
  for (let k = 0; k < n; k++) {
    let a = 0, e = 0, inc = 0, node = r() * 360, peri = r() * 360, M0 = r() * 360, rad = 1;
    let c: [number, number, number] = [0.3, 0.28, 0.25];
    if (kind === 'asteroid') {
      const p = r();
      if (p < 0.08) {
        // Jupiter trojans at L4/L5
        a = 5.2 + gauss(r) * 0.05; e = Math.abs(gauss(r)) * 0.07; inc = Math.abs(gauss(r)) * 12;
        node = jup.node / DEG + gauss(r) * 20; peri = jup.peri / DEG;
        M0 = jup.M / DEG + (r() < 0.5 ? 60 : -60) + gauss(r) * 12;
        c = [0.22, 0.17, 0.14];
      } else if (p < 0.11) {
        a = 3.97 + gauss(r) * 0.04; e = 0.1 + Math.abs(gauss(r)) * 0.08; inc = Math.abs(gauss(r)) * 8; // Hildas
        c = [0.18, 0.16, 0.15];
      } else {
        for (let tries = 0; tries < 20; tries++) {
          a = 2.1 + r() * 1.25;
          if (!gaps.some((g) => Math.abs(a - g) < 0.025)) break;
        }
        e = Math.min(0.35, Math.abs(0.13 + gauss(r) * 0.07)); inc = Math.abs(gauss(r)) * 7;
        const sType = a < 2.6 ? 0.7 : a < 2.9 ? 0.45 : 0.2;
        c = r() < sType ? [0.38, 0.3, 0.22] : [0.17, 0.16, 0.15];
      }
      rad = Math.min(250, 1.5 * Math.pow(Math.max(1e-3, r()), -0.75));
    } else {
      const p = r();
      if (p < 0.25) { a = 39.4 + gauss(r) * 0.2; e = 0.1 + r() * 0.2; inc = Math.abs(gauss(r)) * 12; } // plutinos
      else if (p < 0.75) { a = 42 + r() * 5.5; e = Math.abs(gauss(r)) * 0.05; inc = Math.abs(gauss(r)) * (r() < 0.5 ? 2.5 : 12); } // classical cold/hot
      else { a = 50 + r() * 60; e = 0.3 + r() * 0.35; inc = Math.abs(gauss(r)) * 18; } // scattered disc
      rad = Math.min(400, 20 * Math.pow(Math.max(1e-3, r()), -0.6));
      c = r() < 0.5 ? [0.45, 0.3, 0.24] : [0.42, 0.4, 0.4];
    }
    const nRad = (K_DEG * DEG) / Math.pow(a, 1.5);
    orb.set([a, e, inc * DEG, node * DEG], k * 4);
    orb2.set([(peri - node) * DEG, M0 * DEG, nRad, rad], k * 4);
    const v = 0.8 + r() * 0.4;
    col.set([c[0] * v, c[1] * v, c[2] * v], k * 3);
    sd[k] = r();
  }
  return { orb, orb2, col, seed: sd };
}

interface CometRT {
  def: CometDef;
  group: THREE.Group;
  nucleus: THREE.Mesh;
  coma: THREE.Mesh;
  ion: THREE.Mesh;
  dust: THREE.Mesh;
  orbit: THREE.Line;
  abs: Vec3;
  rel: THREE.Vector3;
  activity: number;
  visible: boolean;
}

interface CraftRT {
  id: string;
  name: string;
  color: string;
  note: string;
  abs: Vec3;
  rel: THREE.Vector3;
  visible: boolean;
  trail: THREE.Line;
  trailKey: number;
}

export class SolarSystem2 {
  scene = new THREE.Scene();
  bodies: BodyRT[] = [];
  byId: Record<string, BodyRT> = {};
  comets: CometRT[] = [];
  craft: CraftRT[] = [];
  sky: THREE.Points;
  sunMat = M.sunMaterial();
  corona: THREE.Mesh;
  nebula: THREE.Mesh;
  swarm: THREE.InstancedMesh;
  swarmN: number;
  swarmS = -1;
  belts: { mesh: THREE.Mesh; pts: THREE.Points; rock: THREE.ShaderMaterial; dot: THREE.ShaderMaterial }[] = [];
  oort: THREE.Points;
  andromeda: THREE.Mesh;
  gliese: THREE.Points;
  markers: THREE.Points;
  b1: THREE.Group; // Type I world: orbital ring + elevators
  phobosRing: THREE.Mesh;
  private baker: Baker;
  private ringTex: Partial<Record<RingKind | 'phobos', THREE.DataTexture>> = {};
  private bakeQueue: BodyRT[] = [];
  private cloudBake: Baked | null = null;
  private rockBake: Baked | null = null;
  sun: DT.SunState = DT.sunAt(0);
  earth: DT.EarthState = DT.earthState(0, 'none', 'engulfed');
  sunCol = new THREE.Color();
  far = 1e12;
  private orbitFrame = 0;
  private ripF = 0;

  constructor(private renderer: THREE.WebGLRenderer) {
    this.baker = new Baker(renderer);
    const scene = this.scene;
    scene.background = new THREE.Color(0, 0, 0);
    this.sky = crispSky({ frame: 'ecliptic', count: Q.stars, radius: 6000, seed: 11 });
    scene.add(this.sky);

    // shared small textures
    for (const k of ['saturn', 'uranus', 'neptune', 'jupiter'] as RingKind[]) this.ringTex[k] = this.dataTex(ringProfile(k, k === 'saturn' ? 2048 : 1024));
    const ph = new Uint8Array(256 * 4);
    for (let i = 0; i < 256; i++) {
      const x = i / 255;
      ph.set([Math.round(255 * 0.5 * Math.exp(-(((x - 0.5) / 0.22) ** 2)) * (0.7 + 0.3 * Math.sin(i * 0.9))), 200, 40, 255], i * 4);
    }
    this.ringTex.phobos = this.dataTex(ph);
    this.cloudBake = this.baker.bake('clouds', Q.test ? 512 : Math.min(Q.settings.tex, 2048), 5);
    this.rockBake = this.baker.bake('rock', 256, 9);

    for (const def of BODIES) this.addBody(def);
    for (const b of this.bodies) b.occ = this.occludersFor(b.def);

    // Sun extras
    const sunRT = this.byId.sun;
    this.corona = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), M.coronaMaterial());
    this.corona.frustumCulled = false;
    sunRT.group.add(this.corona);
    this.nebula = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), M.nebulaMaterial());
    this.nebula.visible = false;
    this.nebula.frustumCulled = false;
    sunRT.group.add(this.nebula);

    // Dyson swarm (branches C/E)
    this.swarmN = Q.n(5000);
    this.swarm = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 6), M.swarmMaterial(), this.swarmN);
    this.swarm.frustumCulled = false;
    this.swarm.count = 0;
    sunRT.group.add(this.swarm);

    // belts
    this.addBelt('asteroid', Q.n(7000));
    this.addBelt('kuiper', Q.n(5000));
    // Oort cloud overview
    {
      const n = Q.n(6000);
      const r = seeded(77);
      const pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const R = Math.pow(10, 3.3 + r() * 1.7);
        const u = 2 * r() - 1, ph2 = r() * Math.PI * 2;
        const flat = R < 2e4 ? 0.5 : 1;
        const s = Math.sqrt(1 - u * u);
        pos.set([R * s * Math.cos(ph2), R * u * flat, R * s * Math.sin(ph2)], i * 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.oort = new THREE.Points(g, M.oortMaterial());
      this.oort.frustumCulled = false;
      scene.add(this.oort);
    }
    // comets
    for (const c of COMETS) this.addComet(c);
    // spacecraft
    for (const c of [...CRAFT.map((x) => ({ id: x.id, name: x.name, color: x.color, note: x.note })), { id: PARKER.id, name: PARKER.name, color: PARKER.color, note: PARKER.note }]) {
      const trail = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: c.color, transparent: true, opacity: 0.55, depthWrite: false }));
      trail.frustumCulled = false;
      scene.add(trail);
      this.craft.push({ ...c, abs: [0, 0, 0], rel: new THREE.Vector3(), visible: false, trail, trailKey: NaN });
    }
    {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.craft.length * 3), 3));
      const col = new Float32Array(this.craft.length * 3);
      this.craft.forEach((c, i) => {
        const cc = new THREE.Color(c.color);
        col.set([cc.r, cc.g, cc.b], i * 3);
      });
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      this.markers = new THREE.Points(g, M.markerMaterial());
      this.markers.frustumCulled = false;
      this.markers.renderOrder = 10;
      scene.add(this.markers);
    }
    // Andromeda / Milkomeda
    this.andromeda = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), M.galaxyMaterial());
    this.andromeda.frustumCulled = false;
    this.andromeda.renderOrder = -9;
    scene.add(this.andromeda);
    // Gliese 710
    {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array([1, 0.6, 0.4]), 3));
      g.setAttribute('radius', new THREE.BufferAttribute(new Float32Array([1]), 1));
      this.gliese = new THREE.Points(g, crispStarMaterial({ uTime: { value: 0 }, uPR: { value: Q.pixelRatio }, uBright: { value: 1 } }));
      this.gliese.frustumCulled = false;
      scene.add(this.gliese);
    }
    // Type I world hardware around Earth
    {
      this.b1 = new THREE.Group();
      const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.4, 1.1) });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.07, 0.0035, 8, 384), glow);
      ring.rotation.x = Math.PI / 2;
      this.b1.add(ring);
      for (let i = 0; i < 3; i++) {
        const tether = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 5.6, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 0.9, 1.0) }));
        const a = (i / 3) * Math.PI * 2;
        tether.position.set(Math.cos(a) * 3.8, 0, -Math.sin(a) * 3.8);
        tether.rotation.z = Math.PI / 2;
        tether.rotation.y = a;
        const station = new THREE.Mesh(new THREE.OctahedronGeometry(0.03), glow);
        station.position.set(Math.cos(a) * 6.6, 0, -Math.sin(a) * 6.6);
        this.b1.add(tether, station);
      }
      this.b1.visible = false;
      this.byId.earth.tilt.add(this.b1);
    }
    // Phobos debris ring (far future)
    {
      const m = M.ringMaterial();
      m.uniforms.tProfile.value = this.ringTex.phobos!;
      m.uniforms.uDark.value = 0.85;
      this.phobosRing = new THREE.Mesh(new THREE.RingGeometry(1.3, 3.2, 256, 1), m);
      this.phobosRing.rotation.x = -Math.PI / 2;
      this.phobosRing.visible = false;
      this.byId.mars.tilt.add(this.phobosRing);
      m.uniforms.uIn.value = 1.3;
      m.uniforms.uOut.value = 3.2;
    }
  }

  private dataTex(data: Uint8Array): THREE.DataTexture {
    const t = new THREE.DataTexture(data as Uint8Array<ArrayBuffer>, data.length / 4, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.needsUpdate = true;
    return t;
  }

  private occludersFor(def: BodyDef): string[] {
    const big = (b: BodyDef) => b.rank <= 2 || b.id === 'phobos';
    const list = BODIES.filter((b) => b.id !== def.id && b.kind !== 'star' && ((def.parent && b.id === def.parent && def.kind === 'moon') || (b.parent === def.id && big(b)) || (def.kind === 'moon' && b.parent === def.parent && big(b))));
    return list.sort((a, b) => b.radius - a.radius).slice(0, 4).map((b) => b.id);
  }

  private addBody(def: BodyDef): void {
    const group = new THREE.Group();
    const tilt = new THREE.Group();
    const spin = new THREE.Group();
    group.add(tilt);
    tilt.add(spin);
    const fr = frameFromPole(def);
    tilt.quaternion.copy(fr.q);
    const hero = def.rank <= 1;
    const seg = Q.test ? 32 : def.kind === 'star' ? Q.settings.seg : hero ? Q.settings.seg : def.rank === 2 ? Math.max(64, Q.settings.seg >> 1) : 48;
    let mesh: THREE.Mesh;
    let mat: THREE.ShaderMaterial | null = null;
    if (def.kind === 'star') {
      mesh = new THREE.Mesh(UNIT_SPHERE(seg), this.sunMat);
    } else {
      mat = M.surfaceMaterial();
      const u = mat.uniforms;
      u.uKind.value = def.id === 'earth' ? 1 : ['jupiter', 'saturn', 'uranus', 'neptune'].includes(def.id) ? 2 : def.id === 'mars' ? 3 : 0;
      u.uLimb.value = u.uKind.value === 2 ? 1 : 0;
      if (def.surface === 'icy') (u.uTint.value as THREE.Color).set(1, 1, 1);
      mesh = new THREE.Mesh(UNIT_SPHERE(seg), mat);
      if (def.flattening) mesh.scale.set(1, 1 - def.flattening, 1);
      if (def.id === 'haumea') mesh.scale.set(1.35, 0.69, 1.08);
    }
    mesh.frustumCulled = false;
    spin.add(mesh);
    const rt: BodyRT = {
      def, group, tilt, spin, mesh, mat, abs: [0, 0, 0], rel: new THREE.Vector3(), rDisp: def.radius, rTrue: def.radius, visible: true,
      baked: null, bakedSize: 0, wantSize: 0, occ: [], orbitKey: '', tiltQ: fr.q, poleScene: fr.pole, nodeScene: fr.node,
    };
    if (def.atmo) {
      const am = M.atmosphereMaterial();
      const a = def.atmo;
      am.uniforms.uTop.value = a.top;
      (am.uniforms.uRay.value as THREE.Vector3).set(...a.ray);
      am.uniforms.uMie.value = a.mie;
      am.uniforms.uMieG.value = a.mieG;
      am.uniforms.uHR.value = a.hR;
      am.uniforms.uHM.value = a.hM;
      if (a.mieCol) (am.uniforms.uMieCol.value as THREE.Color).setRGB(...a.mieCol);
      am.uniforms.uInt.value = a.intensity ?? 1;
      rt.atmo = new THREE.Mesh(UNIT_SPHERE(96), am);
      rt.atmo.frustumCulled = false;
      rt.atmo.renderOrder = 2;
      tilt.add(rt.atmo);
    }
    if (def.id === 'earth' && this.cloudBake) {
      const cm = M.cloudMaterial();
      cm.uniforms.tCloud.value = this.cloudBake.map;
      rt.clouds = new THREE.Mesh(UNIT_SPHERE(seg), cm);
      rt.clouds.frustumCulled = false;
      rt.clouds.renderOrder = 1;
      tilt.add(rt.clouds);
      mat!.uniforms.tCloud.value = this.cloudBake.map;
      mat!.uniforms.uCloudOn.value = 1;
      rt.aurora = new THREE.Mesh(UNIT_SPHERE(Math.min(seg, 128)), M.auroraMaterial());
      rt.aurora.scale.setScalar(1.018); // ~110 km: the green 557.7 nm oxygen line
      rt.aurora.frustumCulled = false;
      rt.aurora.renderOrder = 3;
      spin.add(rt.aurora);
    }
    if (def.ring) {
      const rm = M.ringMaterial();
      const [a, b] = RING_EXTENT[def.ring];
      rm.uniforms.tProfile.value = this.ringTex[def.ring]!;
      rm.uniforms.uIn.value = a / def.radius;
      rm.uniforms.uOut.value = b / def.radius;
      if (def.ring !== 'saturn') rm.uniforms.uDark.value = def.ring === 'uranus' ? 0.85 : 0.6;
      rt.ring = new THREE.Mesh(new THREE.RingGeometry(a / def.radius, b / def.radius, Q.test ? 64 : 512, 1), rm);
      rt.ring.rotation.x = -Math.PI / 2; // ring plane = body equator (local XZ)
      rt.ring.frustumCulled = false;
      rt.ring.renderOrder = 3;
      tilt.add(rt.ring);
      if (mat) {
        mat.uniforms.tRing.value = this.ringTex[def.ring]!;
        mat.uniforms.uRingOn.value = def.ring === 'saturn' ? 1 : 0;
      }
    }
    // a first, small bake so everything has a surface immediately
    if (def.kind !== 'star') {
      rt.wantSize = def.id === 'earth' || def.id === 'moon' ? (Q.test ? 512 : Math.min(2048, Q.settings.tex)) : Q.test ? 128 : def.rank <= 1 ? 1024 : 512;
      this.bakeNow(rt, rt.wantSize);
    }
    this.scene.add(group);
    this.bodies.push(rt);
    this.byId[def.id] = rt;
    // orbit line
    if (def.kind !== 'star' && (def.rank <= 2 || def.id === 'phobos' || def.id === 'deimos')) {
      const line = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: new THREE.Color(def.color).multiplyScalar(0.8), transparent: true, opacity: 0.45, depthWrite: false }));
      line.frustumCulled = false;
      this.scene.add(line);
      rt.orbit = line;
    }
  }

  private bakeNow(b: BodyRT, size: number): void {
    if (!b.mat) return;
    const old = b.baked;
    const tint = b.def.surface === 'icy' ? new THREE.Color(b.def.color) : undefined;
    b.baked = this.baker.bake(b.def.surface, size, b.def.id.length * 7 + b.def.radius * 0.001, tint);
    b.bakedSize = size;
    const u = b.mat.uniforms;
    u.tMap.value = b.baked.map;
    u.tNormal.value = b.baked.normal;
    u.uHasNormal.value = b.baked.normal ? 1 : 0;
    u.tAux.value = b.baked.aux ?? b.baked.map;
    if (!u.tCloud.value) u.tCloud.value = b.baked.map;
    if (!u.tRing.value) u.tRing.value = b.baked.map;
    disposeBaked(old);
  }

  /** Ask for a sharper bake of one body (focused / close up); runs one bake per frame. */
  requestDetail(id: string, size = Q.settings.tex): void {
    const b = this.byId[id];
    if (!b || !b.mat || b.bakedSize >= size || this.bakeQueue.includes(b)) return;
    b.wantSize = size;
    this.bakeQueue.push(b);
  }

  private addBelt(kind: 'asteroid' | 'kuiper', n: number): void {
    const el = beltElements(kind, n, kind === 'asteroid' ? 3 : 8);
    const base = new THREE.IcosahedronGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute('position', base.getAttribute('position'));
    g.setAttribute('normal', base.getAttribute('normal'));
    g.setAttribute('uv', base.getAttribute('uv'));
    g.setAttribute('aOrb', new THREE.InstancedBufferAttribute(el.orb, 4));
    g.setAttribute('aOrb2', new THREE.InstancedBufferAttribute(el.orb2, 4));
    g.setAttribute('aCol', new THREE.InstancedBufferAttribute(el.col, 3));
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(el.seed, 1));
    g.instanceCount = n;
    const rock = M.rockMaterial();
    const mesh = new THREE.Mesh(g, rock);
    mesh.frustumCulled = false;
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    pg.setAttribute('aOrb', new THREE.BufferAttribute(el.orb, 4));
    pg.setAttribute('aOrb2', new THREE.BufferAttribute(el.orb2, 4));
    pg.setAttribute('aCol', new THREE.BufferAttribute(el.col, 3));
    const dot = M.beltPointsMaterial();
    dot.uniforms.uPR.value = Q.pixelRatio;
    const pts = new THREE.Points(pg, dot);
    pts.frustumCulled = false;
    this.scene.add(mesh, pts);
    this.belts.push({ mesh, pts, rock, dot });
  }

  private addComet(def: CometDef): void {
    const group = new THREE.Group();
    const nm = M.surfaceMaterial();
    nm.uniforms.tMap.value = this.rockBake!.map;
    nm.uniforms.tNormal.value = this.rockBake!.normal;
    nm.uniforms.uHasNormal.value = 1;
    nm.uniforms.tAux.value = this.rockBake!.map;
    nm.uniforms.tCloud.value = this.rockBake!.map;
    nm.uniforms.tRing.value = this.rockBake!.map;
    (nm.uniforms.uTint.value as THREE.Color).setRGB(0.35, 0.33, 0.32);
    const nucleus = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), nm);
    nucleus.scale.set(1.3, 0.8, 0.9);
    const coma = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), M.comaMaterial());
    const ion = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 32, 24, true), M.tailMaterial(new THREE.Color(0.35, 0.6, 1.4), 0));
    const dust = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 32, 24, true), M.tailMaterial(new THREE.Color(1.2, 1.0, 0.75), 0.25));
    for (const m of [nucleus, coma, ion, dust]) m.frustumCulled = false;
    group.add(nucleus, coma, ion, dust);
    this.scene.add(group);
    const orbit = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x7fd0ff, transparent: true, opacity: 0.3, depthWrite: false }));
    orbit.frustumCulled = false;
    this.scene.add(orbit);
    this.comets.push({ def, group, nucleus, coma, ion, dust, orbit, abs: [0, 0, 0], rel: new THREE.Vector3(), activity: 0, visible: true });
  }

  // ------------------------------------------------------------------ per-frame
  /** Ephemeris days for a sim time (real ephemeris within ±5,000 yr; beyond that phases are illustrative). */
  daysFor(st: SimState): number {
    return st.nowDays + st.t * 365.25;
  }

  /** True heliocentric (or parent-relative for moons) position in km, scene frame. */
  private trueHelio(def: BodyDef, days: number, expand: number): Vec3 {
    let v: Vec3;
    if (def.id === 'earth') v = earthHelioKm(days);
    else if (def.jpl) v = planetHelio(def.jpl, days).map((x) => x * AU_KM) as Vec3;
    else v = positionFromElements(helioElements(def.helio!, days)).map((x) => x * AU_KM) as Vec3;
    const s = sc(v);
    return [s[0] * expand, s[1] * expand, s[2] * expand];
  }

  private moonOffset(b: BodyRT, days: number, t: number): Vec3 {
    const def = b.def;
    if (def.id === 'moon') {
      const g = sc(moonGeocentric(days));
      const k = DT.moonDistance(t) / Math.hypot(...g);
      return [g[0] * k, g[1] * k, g[2] * k];
    }
    const o = def.moon!;
    let a = o.a;
    if (def.id === 'phobos' && t > 0) a = Math.max(6000, o.a - (t / 4e7) * 3300);
    const p = this.byId[def.parent!];
    const th = (o.phase + (360 * days) / o.P) * DEG;
    const inc = (o.inc ?? 0) * DEG;
    const X = p.nodeScene, Y = p.poleScene;
    const Z = new THREE.Vector3().crossVectors(X, Y);
    // prograde = rotation about the pole that takes X towards −Z
    const c = Math.cos(th), s = Math.sin(th);
    const v = new THREE.Vector3().addScaledVector(X, c).addScaledVector(Z, -s * Math.cos(inc)).addScaledVector(Y, s * Math.sin(inc));
    return [v.x * a, v.y * a, v.z * a];
  }

  update(dt: number, time: number, st: SimState, camAbs: Vec3, camera: THREE.PerspectiveCamera): void {
    const days = this.daysFor(st);
    const t = st.t;
    const sun = (this.sun = DT.sunAt(t));
    const earth = (this.earth = DT.earthState(t, st.branch, st.efate));
    const expand = DT.orbitExpansion(t);
    const s = st.s;
    const deep = Math.abs(t) > 5000;
    const ageGyr = sun.ageGyr;
    const tipR = DT.sunRadiusAU(DT.sunState(DT.RGB_TIP_GYR).R);
    const engulfR = ageGyr >= DT.RGB_TIP_GYR ? tipR : DT.sunRadiusAU(sun.R);
    this.ripF = st.fate === 'rip' ? smooth(1.9e10, 2.2e10, t) : 0;
    const crunchF = st.fate === 'crunch' ? smooth(2.4e10, 3e10, t) : 0;
    const scattered = st.fate === 'heat' && t > 1e17;

    // ---- the Sun ----
    const sunRT = this.byId.sun;
    sunRT.abs = [0, 0, 0];
    sunRT.rTrue = sun.R * 695700;
    sunRT.rDisp = displayRadius(sunRT.rTrue, s, true);
    const rgb = tempToRgb(Math.max(1000, sun.T));
    const lum = Math.min(4, Math.max(0.004, Math.pow(sun.L, 0.25)));
    this.sunCol.setRGB(rgb[0], rgb[1], rgb[2]).multiplyScalar(2.7 * lum);
    const su = this.sunMat.uniforms;
    (su.uCol.value as THREE.Color).setRGB(rgb[0], rgb[1], rgb[2]);
    su.uInt.value = sun.phase === 'bd' ? 0.02 : sun.phase === 'wd' ? 14 * Math.min(1, Math.pow(sun.T / 20000, 2)) + 0.05 : sun.phase === 'rgb' || sun.phase === 'agb' ? 2.5 : 6;
    su.uCells.value = 1 / Math.sqrt(Math.max(1, sun.R));
    su.uSpots.value = sun.phase === 'main' || sun.phase === 'young' ? 1 : 0;
    su.uTime.value = time;
    su.uDim.value = DT.swarmCoverage(t, st.branch) * 0.85;
    const cm = (this.corona.material as THREE.ShaderMaterial).uniforms;
    this.corona.visible = sun.phase === 'main' || sun.phase === 'young' || sun.phase === 'subgiant';
    cm.uTime.value = time;
    (cm.uCol.value as THREE.Color).setRGB(rgb[0], rgb[1] * 0.92, rgb[2] * 0.8);
    // planetary nebula
    const pnAge = (ageGyr - DT.PN_START_GYR) * 1e9; // years since ejection
    this.nebula.visible = pnAge > 0 && pnAge < 6e5;
    if (this.nebula.visible) {
      const rKm = Math.max(1, 20 * 3.156e7 * pnAge);
      this.nebula.scale.setScalar(radialMap(rKm, s));
      (this.nebula.material as THREE.ShaderMaterial).uniforms.uAlpha.value = smooth(0, 2e3, pnAge) * (1 - smooth(5e4, 6e5, pnAge)) * 1.2;
      (this.nebula.material as THREE.ShaderMaterial).uniforms.uTime.value = time;
    }

    // ---- planets, dwarfs, moons ----
    for (const b of this.bodies) {
      const def = b.def;
      if (def.kind === 'star') continue;
      b.rTrue = def.radius;
      b.rDisp = displayRadius(def.radius, s);
      if (def.kind !== 'moon') {
        let ex = expand;
        if (def.id === 'earth') ex = earth.aAU / 1.0;
        const v = this.trueHelio(def, days, ex);
        const r = Math.hypot(...v);
        const k = r > 0 ? radialMap(r, s) / r * (1 + this.ripF * 30) : 1;
        b.abs = [v[0] * k, v[1] * k, v[2] * k];
        const aAU = r / AU_KM;
        b.visible = !scattered && !(aAU < engulfR * 0.995 && ageGyr > 12.0) && !(def.id === 'earth' && !earth.present);
      }
    }
    for (const b of this.bodies) {
      const def = b.def;
      if (def.kind !== 'moon') continue;
      const p = this.byId[def.parent!];
      const off = this.moonOffset(b, days, t);
      const a = Math.hypot(...off);
      const k = moonDisp(a, p.def.radius, s) / a * (1 + this.ripF * 30);
      b.abs = [p.abs[0] + off[0] * k, p.abs[1] + off[1] * k, p.abs[2] + off[2] * k];
      b.visible = p.visible && !(def.id === 'phobos' && t > 4e7);
    }

    // ---- floating origin: everything relative to the camera ----
    const rel = (a: Vec3, out: THREE.Vector3) => out.set(a[0] - camAbs[0], a[1] - camAbs[1], a[2] - camAbs[2]);
    const sunRel = rel([0, 0, 0], new THREE.Vector3());
    const occTmp = new THREE.Vector3();
    for (const b of this.bodies) {
      rel(b.abs, b.rel);
      b.group.position.copy(b.rel);
      b.group.visible = b.visible && (this.ripF < 0.98);
      b.spin.rotation.y = (((b.def.W0 + b.def.Wd * days) % 360) * DEG);
      b.spin.scale.setScalar(b.rDisp);
      if (b.atmo) b.atmo.scale.setScalar(b.rDisp * (1 + b.def.atmo!.top));
      if (b.ring) b.ring.scale.setScalar(b.rDisp);
      if (b.def.id === 'mars') this.phobosRing.scale.setScalar(b.rDisp);
      if (b.def.id === 'earth') this.b1.scale.setScalar(b.rDisp);
      if (b.clouds) {
        b.clouds.scale.setScalar(b.rDisp * 1.006);
        b.clouds.rotation.y = b.spin.rotation.y + ((days * 0.02) % (Math.PI * 2));
      }
    }
    this.byId.sun.spin.scale.setScalar(sunRT.rDisp);
    this.corona.scale.setScalar(sunRT.rDisp * 6);
    (this.corona.material as THREE.ShaderMaterial).uniforms.uSize.value = 6;
    // corona is a child of the sun group (unrotated), so orienting it like the camera faces it to the viewer
    this.corona.quaternion.copy(camera.quaternion);

    // ---- lighting uniforms per body ----
    const rotM = new THREE.Matrix3();
    const q = new THREE.Quaternion();
    for (const b of this.bodies) {
      if (!b.group.visible) continue;
      const mats: THREE.ShaderMaterial[] = [];
      if (b.mat) mats.push(b.mat);
      if (b.atmo) mats.push(b.atmo.material as THREE.ShaderMaterial);
      if (b.clouds) mats.push(b.clouds.material as THREE.ShaderMaterial);
      if (b.aurora) {
        const au = (b.aurora.material as THREE.ShaderMaterial).uniforms;
        au.uTime.value = time;
        // substorm cycle (~3 h) on top of a quieter baseline; fades in the deep future with the Sun's wind
        au.uAct.value = (0.55 + 0.45 * Math.sin(days * 8 + Math.sin(days * 1.3) * 2)) * (Math.abs(t) < 2e9 ? 1 : 0.3);
        mats.push(b.aurora.material as THREE.ShaderMaterial);
      }
      if (b.ring) mats.push(b.ring.material as THREE.ShaderMaterial);
      if (b.def.id === 'mars') mats.push(this.phobosRing.material as THREE.ShaderMaterial);
      for (const m of mats) {
        const u = m.uniforms;
        (u.uSunPos.value as THREE.Vector3).copy(sunRel);
        u.uSunR.value = sunRT.rDisp;
        (u.uSunCol.value as THREE.Color).copy(this.sunCol);
        let n = 0;
        for (const id of b.occ) {
          const o = this.byId[id];
          if (!o.group.visible) continue;
          (u.uOcc.value as THREE.Vector4[])[n++].set(o.rel.x, o.rel.y, o.rel.z, o.rDisp);
        }
        u.uNOcc.value = n;
        if (b.ring && b.def.ring === 'saturn') {
          (u.uRingC.value as THREE.Vector3).copy(b.rel);
          occTmp.copy(b.poleScene);
          (u.uRingN.value as THREE.Vector3).copy(occTmp);
          u.uRingIn.value = (RING_EXTENT.saturn[0] / b.def.radius) * b.rDisp;
          u.uRingOut.value = (RING_EXTENT.saturn[1] / b.def.radius) * b.rDisp;
        }
      }
      if (b.ring || b.def.id === 'mars') {
        const rms = [b.ring?.material, b.def.id === 'mars' ? this.phobosRing.material : null].filter(Boolean) as THREE.ShaderMaterial[];
        for (const rm of rms) {
          (rm.uniforms.uPC.value as THREE.Vector3).copy(b.rel);
          rm.uniforms.uPR.value = b.rDisp;
          (rm.uniforms.uNw.value as THREE.Vector3).copy(b.poleScene);
          if (rm === b.ring?.material) rm.uniforms.uFade.value = b.def.ring === 'saturn' ? 1 - 0.85 * smooth(1e8, 1e9, t) : 1;
        }
      }
      if (b.atmo) {
        const am = (b.atmo.material as THREE.ShaderMaterial).uniforms;
        (am.uC.value as THREE.Vector3).copy(b.rel);
        am.uRp.value = b.rDisp;
        const inside = b.rel.length() < b.rDisp * (1 + b.def.atmo!.top);
        const amat = b.atmo.material as THREE.ShaderMaterial;
        amat.side = inside ? THREE.BackSide : THREE.FrontSide;
        amat.depthTest = !inside;
      }
      if (b.mat) {
        q.copy(b.tilt.quaternion).multiply(b.spin.quaternion);
        rotM.setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q));
        (b.mat.uniforms.uRot.value as THREE.Matrix3).copy(rotM);
        b.mat.uniforms.uTime.value = time;
      }
    }
    // ---- Earth deep-time state ----
    {
      const e = this.byId.earth;
      const u = e.mat!.uniforms;
      u.uOcean.value = earth.ocean;
      u.uIce.value = earth.ice;
      u.uDesert.value = earth.desert;
      u.uLife.value = earth.life;
      u.uLights.value = earth.lights;
      u.uHaze.value = earth.haze;
      u.uSuper.value = earth.supercontinent;
      u.uScorch.value = Math.min(1, earth.scorched);
      u.uMolten.value = earth.molten;
      u.uCloudRot.value = e.clouds ? e.clouds.rotation.y - e.spin.rotation.y : 0;
      const cover = earth.ocean * (1 - earth.molten) * (1 - Math.min(1, earth.scorched));
      if (e.clouds) {
        (e.clouds.material as THREE.ShaderMaterial).uniforms.uCover.value = cover;
        e.clouds.visible = cover > 0.02;
      }
      u.uCloudOn.value = cover;
      const am = (e.atmo!.material as THREE.ShaderMaterial).uniforms;
      const ray = BODY.earth.atmo!.ray;
      const thin = 0.25 + 0.75 * Math.max(earth.ocean, 1 - Math.min(1, earth.scorched));
      (am.uRay.value as THREE.Vector3).set(ray[0] * thin, ray[1] * thin, ray[2] * thin);
      am.uMie.value = BODY.earth.atmo!.mie * (1 + earth.haze * 6 + earth.molten * 10);
      (am.uMieCol.value as THREE.Color).setRGB(1, 1 - 0.35 * earth.haze - 0.5 * earth.molten, 1 - 0.7 * earth.haze - 0.8 * earth.molten);
      this.b1.visible = st.branch === 'B' && t > 200 && t < 1.1e9;
    }
    {
      // Mars dust-storm season peaks near perihelion (REAL tendency; storm size illustrative)
      const mEl = planetElements('mars', days);
      const stormy = Math.pow(Math.max(0, Math.cos(mEl.M)), 6);
      this.byId.mars.mat!.uniforms.uDust.value = 0.1 + 0.55 * stormy;
      this.phobosRing.visible = t > 4e7 && t < 1.5e8 && this.byId.mars.visible;
      (this.phobosRing.material as THREE.ShaderMaterial).uniforms.uFade.value = 1 - smooth(1e8, 1.5e8, t);
    }

    // ---- orbit lines ----
    this.orbitFrame++;
    for (const b of this.bodies) {
      if (!b.orbit) continue;
      const show = st.orbits && b.group.visible && this.ripF < 0.5;
      b.orbit.visible = show;
      if (!show) continue;
      const isMoon = b.def.kind === 'moon';
      const parent = isMoon ? this.byId[b.def.parent!] : this.byId.sun;
      b.orbit.position.copy(parent.rel);
      const key = `${s.toFixed(3)}|${isMoon ? (b.def.id === 'moon' ? Math.floor(days / 3) + '|' + Math.round(DT.moonDistance(t)) : Math.round(parent.rDisp)) : expand.toFixed(4) + (b.def.id === 'earth' ? earth.aAU.toFixed(4) : '') + (deep ? '' : '|' + Math.floor(days / 3650))}`;
      if (key !== b.orbitKey) {
        b.orbitKey = key;
        b.orbit.geometry.dispose();
        b.orbit.geometry = this.orbitGeometry(b, days, t, s, expand, earth.aAU);
      }
      // fade an orbit when the camera is far smaller than it (avoids clutter) or it is a moon seen from afar
      const R = isMoon ? Math.hypot(b.abs[0] - parent.abs[0], b.abs[1] - parent.abs[1], b.abs[2] - parent.abs[2]) : Math.hypot(...b.abs);
      const camD = parent.rel.length();
      const mat = b.orbit.material as THREE.LineBasicMaterial;
      mat.opacity = (isMoon ? 0.35 : 0.42) * smooth(R * 60, R * 8, camD) * (isMoon ? 1 : smooth(R * 0.002, R * 0.02, Math.max(camD, b.rel.length())));
    }

    // ---- belts and Oort cloud ----
    const beltDays = deep ? days % 3.6525e7 : days;
    for (const bl of this.belts) {
      for (const m of [bl.rock, bl.dot]) {
        const u = m.uniforms;
        (u.uSunRel.value as THREE.Vector3).copy(sunRel);
        u.uDays.value = beltDays;
        u.uAU.value = AU;
        u.uExp.value = s;
        u.uOrbScale.value = expand;
        (u.uSunCol.value as THREE.Color).copy(this.sunCol);
      }
      bl.mesh.visible = st.belts && this.ripF < 0.5;
      bl.pts.visible = st.belts && this.ripF < 0.5;
      bl.dot.uniforms.uAlpha.value = 0.9;
    }
    {
      const u = (this.oort.material as THREE.ShaderMaterial).uniforms;
      (u.uSunRel.value as THREE.Vector3).copy(sunRel);
      u.uExp.value = s;
      u.uPR.value = Q.pixelRatio;
      const camSun = sunRel.length() / AU;
      u.uAlpha.value = (st.oort ? 1 : 0) * smooth(radialMap(200 * AU, s) / AU, radialMap(3000 * AU, s) / AU, camSun);
      this.oort.visible = u.uAlpha.value > 0.01;
    }

    // ---- comets ----
    for (const c of this.comets) {
      const el = cometElements(c.def, days);
      const v = sc(positionFromElements(el));
      const r = Math.hypot(...v);
      const k = (radialMap(r * AU_KM, s) / r) * expand;
      c.abs = [v[0] * k, v[1] * k, v[2] * k];
      c.visible = st.comets && !deep && this.ripF < 0.5;
      c.group.visible = c.visible;
      c.orbit.visible = c.visible && st.orbits;
      rel(c.abs, c.rel);
      c.group.position.copy(c.rel);
      c.activity = smooth(5, 0.7, r);
      const nucR = displayRadius(c.def.id === 'halebopp' ? 30 : 5.5, s);
      c.nucleus.scale.set(nucR * 1.3, nucR * 0.8, nucR * 0.9);
      const nmu = (c.nucleus.material as THREE.ShaderMaterial).uniforms;
      (nmu.uSunPos.value as THREE.Vector3).copy(sunRel);
      nmu.uSunR.value = sunRT.rDisp;
      (nmu.uSunCol.value as THREE.Color).copy(this.sunCol);
      nmu.uNOcc.value = 0;
      (nmu.uRot.value as THREE.Matrix3).identity();
      const anti = new THREE.Vector3(c.abs[0], c.abs[1], c.abs[2]).normalize();
      const lenTrue = 1.2e8 * c.activity * Math.min(2.5, 1 / Math.sqrt(Math.max(r, 0.2)));
      const len = lenTrue * (1 - s + s * (0.5 / Math.sqrt(Math.max(r, 0.1))));
      const width = len * 0.06 + nucR * 20 * c.activity;
      const vNext = sc(positionFromElements(cometElements(c.def, days + 1)));
      const vel = new THREE.Vector3(vNext[0] - v[0], vNext[1] - v[1], vNext[2] - v[2]).normalize();
      const dustDir = anti.clone().addScaledVector(vel, -0.35).normalize();
      for (const [m, dir, w] of [[c.ion, anti, 0.6], [c.dust, dustDir, 1.0]] as const) {
        m.visible = c.activity > 0.01;
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        m.scale.set(width * w, len * (w === 1 ? 0.7 : 1), width * w);
        (m.material as THREE.ShaderMaterial).uniforms.uInt.value = c.activity * (w === 1 ? 0.9 : 1.1);
      }
      c.coma.visible = c.activity > 0.01;
      c.coma.scale.setScalar(nucR * 40 + width * 0.6);
      c.coma.quaternion.copy(camera.quaternion);
      (c.coma.material as THREE.ShaderMaterial).uniforms.uInt.value = 0.3 + c.activity;
      if (c.orbit.visible) {
        c.orbit.position.copy(sunRel);
        const key = s.toFixed(3) + expand.toFixed(4);
        if (c.orbit.userData.key !== key) {
          c.orbit.userData.key = key;
          c.orbit.geometry.dispose();
          c.orbit.geometry = this.ellipse(el, s, expand, 720);
        }
      }
    }

    // ---- spacecraft ----
    {
      const pos = this.markers.geometry.getAttribute('position') as THREE.BufferAttribute;
      this.craft.forEach((c, i) => {
        const def = CRAFT.find((x) => x.id === c.id);
        const p = def ? craftPosition(def, days) : parkerPosition(days);
        c.visible = !!p && st.craft && Math.abs(t) < 3000;
        if (p) {
          const v = sc(p);
          const r = Math.hypot(...v) * AU_KM;
          const k = r > 0 ? radialMap(r, s) / r : 1;
          c.abs = [v[0] * AU_KM * k, v[1] * AU_KM * k, v[2] * AU_KM * k];
        }
        rel(c.abs, c.rel);
        pos.setXYZ(i, c.visible ? c.rel.x : 0, c.visible ? c.rel.y : 0, c.visible ? c.rel.z : -1e30);
        c.trail.visible = c.visible && st.orbits;
        if (c.trail.visible) {
          c.trail.position.copy(sunRel);
          const key = Math.floor(days / 20) + s * 1000;
          if (key !== c.trailKey) {
            c.trailKey = key;
            const launch = def ? def.launch : PARKER.launch;
            const end = def ? days : Math.min(days, PARKER.launch + 4000);
            const start = def ? launch : Math.max(launch, end - 88);
            const N = 400;
            const arr = new Float32Array(N * 3);
            for (let j = 0; j < N; j++) {
              const d = start + ((end - start) * j) / (N - 1);
              const q2 = def ? craftPosition(def, d) : parkerPosition(d);
              if (!q2) continue;
              const v = sc(q2);
              const r = Math.hypot(...v) * AU_KM;
              const k = r > 0 ? radialMap(r, s) / r : 1;
              arr.set([v[0] * AU_KM * k, v[1] * AU_KM * k, v[2] * AU_KM * k], j * 3);
            }
            c.trail.geometry.dispose();
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
            c.trail.geometry = g;
          }
        }
      });
      pos.needsUpdate = true;
      (this.markers.material as THREE.ShaderMaterial).uniforms.uPR.value = Q.pixelRatio;
    }

    // ---- Dyson swarm ----
    const cov = DT.swarmCoverage(t, st.branch);
    if (cov > 0 && Math.abs(this.swarmS - s) > 0.01) this.layoutSwarm(s);
    this.swarm.count = Math.floor(this.swarmN * Math.min(1, cov / 0.9));
    this.swarm.visible = this.swarm.count > 0 && this.byId.sun.group.visible;
    this.swarm.rotation.y = (days / 365.25) * 0.5;
    {
      const u = (this.swarm.material as THREE.ShaderMaterial).uniforms;
      (u.uSunRel.value as THREE.Vector3).copy(sunRel);
      (u.uSunCol.value as THREE.Color).copy(this.sunCol);
    }

    // ---- sky: stars, Milky Way, Andromeda, Gliese 710 ----
    this.sky.position.set(0, 0, 0);
    this.sky.scale.setScalar((this.far * 0.4) / 6000);
    const skyB = DT.skyBrightness(t, st.fate) * (st.branch === 'E' && t > 1e7 ? 0.45 : 1) * (1 + crunchF * 8);
    (this.sky.material as THREE.ShaderMaterial).uniforms.uBright.value = skyB;
    (this.scene.background as THREE.Color).setRGB(crunchF * 0.5, crunchF * 0.25, crunchF * 0.12);
    {
      const kpc = DT.andromedaKpc(t);
      const merge = smooth(4.5e9, 7e9, t);
      const angDeg = Math.min(150, 3.2 * (765 / Math.max(kpc, 5)) + merge * 120);
      const dir = new THREE.Vector3(...eqToScene(radecToVec(10.68, 41.27)));
      const dist = this.far * 0.3;
      this.andromeda.position.copy(dir).multiplyScalar(dist);
      this.andromeda.lookAt(0, 0, 0);
      this.andromeda.rotateZ(0.66);
      const size = 2 * dist * Math.tan(Math.min(80, angDeg / 2) * DEG);
      this.andromeda.scale.set(size, size, 1);
      const gu = (this.andromeda.material as THREE.ShaderMaterial).uniforms;
      gu.uMerge.value = merge;
      gu.uInt.value = (t < 0 ? 1 : 1 + smooth(1e9, 4.5e9, t) * 2) * DT.skyBrightness(t, st.fate);
      this.andromeda.visible = this.ripF < 0.5 && t < 1e14;
    }
    {
      const m = DT.gliese710Magnitude(t);
      const dir = eqToScene(radecToVec(274.8, -1.94));
      const p = this.gliese.geometry.getAttribute('position') as THREE.BufferAttribute;
      const d = this.far * 0.38;
      p.setXYZ(0, dir[0] * d, dir[1] * d, dir[2] * d);
      p.needsUpdate = true;
      const app = starAppearance(m);
      (this.gliese.geometry.getAttribute('radius') as THREE.BufferAttribute).setX(0, app.r);
      (this.gliese.geometry.getAttribute('radius') as THREE.BufferAttribute).needsUpdate = true;
      (this.gliese.material as THREE.ShaderMaterial).uniforms.uBright.value = Math.min(2.2, app.b);
      this.gliese.visible = t > 0 && t < 2e7 && m < 6;
    }

    // ---- progressive detail bakes ----
    const next = this.bakeQueue.shift();
    if (next) this.bakeNow(next, next.wantSize);
  }

  private layoutSwarm(s: number): void {
    this.swarmS = s;
    const r = seeded(42);
    const m = new THREE.Matrix4();
    const qq = new THREE.Quaternion();
    const dummy = new THREE.Object3D();
    for (let i = 0; i < this.swarmN; i++) {
      const rad = (0.55 + r() * 0.5) * AU;
      const rd = radialMap(rad, s);
      const u = 2 * r() - 1, ph = r() * Math.PI * 2;
      const sq = Math.sqrt(1 - u * u);
      dummy.position.set(rd * sq * Math.cos(ph), rd * u * 0.7, rd * sq * Math.sin(ph));
      dummy.lookAt(0, 0, 0);
      dummy.scale.setScalar(rd * 0.006 * (0.6 + r() * 0.8));
      dummy.updateMatrix();
      m.copy(dummy.matrix);
      this.swarm.setMatrixAt(i, m);
      qq.identity();
    }
    this.swarm.instanceMatrix.needsUpdate = true;
  }

  private ellipse(el: Elements, s: number, expand: number, n: number): THREE.BufferGeometry {
    const arr = new Float32Array((n + 1) * 3);
    for (let j = 0; j <= n; j++) {
      // sample uniformly in eccentric anomaly for even spacing near perihelion
      const E = (j / n) * Math.PI * 2;
      const M2 = E - el.e * Math.sin(E);
      const v = sc(positionFromElements({ ...el, M: M2 }));
      const r = Math.hypot(...v) * AU_KM * expand;
      const k = r > 0 ? radialMap(r, s) / Math.hypot(...v) : 0;
      arr.set([v[0] * k, v[1] * k, v[2] * k], j * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    return g;
  }

  private orbitGeometry(b: BodyRT, days: number, t: number, s: number, expand: number, earthA: number): THREE.BufferGeometry {
    const def = b.def;
    if (def.kind !== 'moon') {
      const el = def.jpl ? planetElements(def.jpl, days) : helioElements(def.helio!, days);
      const ex = def.id === 'earth' ? earthA : expand;
      return this.ellipse({ ...el, a: el.a }, s, ex, 720);
    }
    const p = this.byId[def.parent!];
    const N = 256;
    const arr = new Float32Array((N + 1) * 3);
    for (let j = 0; j <= N; j++) {
      let off: Vec3;
      if (def.id === 'moon') off = this.moonOffset(b, days - 13.66 + (27.3217 * j) / N, t);
      else {
        const o = def.moon!;
        const save = o.phase;
        const th = (j / N) * 360;
        o.phase = th - (360 * days) / o.P;
        off = this.moonOffset(b, days, t);
        o.phase = save;
      }
      const a = Math.hypot(...off);
      const k = moonDisp(a, p.def.radius, s) / a;
      arr.set([off[0] * k, off[1] * k, off[2] * k], j * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    return g;
  }

  /** Distance from the camera to the nearest visible surface (km, display units). */
  nearestSurface(): number {
    let d = Infinity;
    for (const b of this.bodies) if (b.group.visible) d = Math.min(d, b.rel.length() - b.rDisp * (b.def.id === 'haumea' ? 1.35 : 1));
    for (const c of this.comets) if (c.visible) d = Math.min(d, c.rel.length() - c.nucleus.scale.x);
    return d;
  }

  dispose(): void {
    for (const b of this.bodies) disposeBaked(b.baked);
    disposeBaked(this.cloudBake);
    disposeBaked(this.rockBake);
    for (const t of Object.values(this.ringTex)) t?.dispose();
    this.baker.dispose();
  }
}

function smooth(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}
