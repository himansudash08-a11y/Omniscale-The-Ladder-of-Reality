import * as THREE from 'three';
import { NOISE } from '../core/glsl';
import { crispSky } from '../render/stars';
import { Q } from '../core/quality';

export const DEFINES = () => ({ OCTAVES: Q.octaves });

/** Radial glow texture generated on a canvas (no external assets). */
export function glowTexture(inner = 'rgba(255,255,255,1)', mid = 'rgba(255,255,255,0.25)'): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, inner);
  grd.addColorStop(0.2, mid);
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function glowSprite(color: THREE.ColorRepresentation, scale: number, intensity = 1): THREE.Sprite {
  // Crisp look: a tighter falloff and a smaller footprint, so glows read as light, not haze.
  const tex = Q.crisp ? glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0.12)') : glowTexture();
  const m = new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(color).multiplyScalar(Q.crisp ? intensity * 0.8 : intensity), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const s = new THREE.Sprite(m);
  s.scale.setScalar(Q.crisp ? scale * 0.7 : scale);
  return s;
}

/** Background starfield with a Milky-Way band, per-star colour temperature and twinkle. */
export function starfield(count = Q.stars, radius = 6000, seed = 1): THREE.Points {
  // v2 Crisp look: catalogue-based sharp discs + Milky Way band (same uniforms, same return type)
  if (Q.crisp) return crispSky({ count: Math.floor(count), radius, seed, frame: 'free' });
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const size = new Float32Array(count);
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const band = new THREE.Vector3(0.2, 1, 0.35).normalize();
  const v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    v.set(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize();
    if (i % 2 === 0) {
      // squash towards a galactic plane
      const d = v.dot(band);
      v.addScaledVector(band, -d * 0.85).normalize();
    }
    v.multiplyScalar(radius);
    pos.set([v.x, v.y, v.z], i * 3);
    const t = rnd();
    const c = new THREE.Color().setHSL(t < 0.7 ? 0.6 - t * 0.1 : 0.08, t < 0.7 ? 0.35 : 0.6, 0.85);
    col.set([c.r, c.g, c.b], i * 3);
    size[i] = Math.pow(rnd(), 6) * 4 + 0.8;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPR: { value: Q.pixelRatio }, uBright: { value: 1 } },
    vertexShader: `attribute float size; attribute vec3 color; varying vec3 vC; uniform float uTime; uniform float uPR; uniform float uBright;
      void main(){ vC = color * uBright * (0.75 + 0.25*sin(uTime*2.0 + position.x*13.0)); gl_PointSize = size*uPR; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vC; void main(){ vec2 p = gl_PointCoord-0.5; float d = length(p); float a = smoothstep(0.5,0.0,d); gl_FragColor = vec4(vC*a*1.4, a); }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  pts.renderOrder = -10;
  return pts;
}

// ---------------- Earth ----------------
export interface EarthOpts {
  radius?: number;
  seg?: number;
}
export interface EarthUniforms {
  uSun: { value: THREE.Vector3 };
  uTime: { value: number };
  uCity: { value: number };
  uSea: { value: number };
  uCloud: { value: number };
  uIce: { value: number };
  uSunI: { value: number };
  uSunCol: { value: THREE.Color };
  uAtm: { value: THREE.Color };
  uGreen: { value: number };
}

export class Earth {
  group = new THREE.Group(); // positioned in the world
  tilt = new THREE.Group(); // axial tilt (fixed in inertial frame)
  spin: THREE.Mesh; // rotates daily
  atmo: THREE.Mesh;
  u: EarthUniforms;
  radius: number;

  constructor(o: EarthOpts = {}) {
    const r = (this.radius = o.radius ?? 1);
    const seg = Q.seg(o.seg ?? 96);
    this.u = {
      uSun: { value: new THREE.Vector3(1000, 0, 0) },
      uTime: { value: 0 },
      uCity: { value: 1 },
      uSea: { value: 0.02 },
      uCloud: { value: 1 },
      uIce: { value: 0.78 },
      uSunI: { value: 1.6 },
      uSunCol: { value: new THREE.Color(1, 0.97, 0.92) },
      uAtm: { value: new THREE.Color(0.3, 0.6, 1.0) },
      uGreen: { value: 1 },
    };
    const mat = new THREE.ShaderMaterial({
      defines: DEFINES(),
      uniforms: this.u as any,
      vertexShader: `varying vec3 vObj; varying vec3 vN; varying vec3 vW;
        void main(){ vObj = normalize(position); vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: NOISE + `
        uniform vec3 uSun; uniform float uTime, uCity, uSea, uCloud, uIce, uSunI, uGreen; uniform vec3 uAtm, uSunCol;
        varying vec3 vObj; varying vec3 vN; varying vec3 vW;
        void main(){
          vec3 p = vObj;
          float h = fbm(p*1.7) + 0.25*snoise(p*7.0);
          float land = smoothstep(uSea, uSea+0.02, h);
          float lat = abs(p.y);
          vec3 ocean = mix(vec3(0.005,0.03,0.11), vec3(0.02,0.16,0.3), smoothstep(uSea-0.3, uSea, h));
          float dry = smoothstep(0.55, 0.95, 1.0-abs(lat-0.32)*3.2) * smoothstep(-0.1,0.3,snoise(p*2.3+5.0));
          vec3 lc = mix(vec3(0.05,0.17,0.04)*uGreen + vec3(0.12,0.1,0.07)*(1.0-uGreen), vec3(0.42,0.33,0.18), dry);
          lc = mix(lc, vec3(0.26,0.24,0.22), smoothstep(uSea+0.28, uSea+0.5, h));
          vec3 base = mix(ocean, lc, land);
          float ice = smoothstep(uIce, uIce+0.04, lat + 0.07*snoise(p*5.0));
          base = mix(base, vec3(0.8,0.86,0.92), ice);
          float cl = smoothstep(0.08, 0.6, fbm(p*2.4 + vec3(uTime*0.004, 0.0, uTime*0.0025))) * uCloud;
          vec3 N = normalize(vN); vec3 L = normalize(uSun - vW); vec3 V = normalize(cameraPosition - vW);
          float ndl = dot(N, L);
          float diff = max(ndl, 0.0);
          vec3 sunc = uSunCol*uSunI;
          vec3 col = base*diff*sunc;
          vec3 H = normalize(L+V);
          col += (1.0-land)*(1.0-ice)*pow(max(dot(N,H),0.0), 70.0)*0.7*sunc*step(0.0, ndl)*(1.0-cl);
          col = mix(col, vec3(0.95)*(diff*0.95+0.015)*sunc, cl*0.9);
          float cityN = smoothstep(0.35, 0.9, snoise(p*38.0)*0.6 + snoise(p*110.0)*0.4 + 0.35);
          float night = 1.0 - smoothstep(-0.18, 0.04, ndl);
          col += vec3(1.0,0.6,0.25)*cityN*land*(1.0-ice)*night*uCity*(1.0-cl*0.6)*1.8;
          float fres = pow(1.0 - max(dot(N,V),0.0), 2.5);
          float tw = smoothstep(-0.35, 0.5, ndl);
          col += uAtm*fres*tw*0.9*uSunI;
          col += vec3(1.0,0.35,0.1)*fres*smoothstep(0.25,0.0,abs(ndl))*0.4*uSunI;
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.spin = new THREE.Mesh(new THREE.SphereGeometry(r, seg, seg / 2), mat);
    const atmoMat = new THREE.ShaderMaterial({
      uniforms: { uSun: this.u.uSun, uAtm: this.u.uAtm, uSunI: this.u.uSunI },
      vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform vec3 uSun; uniform vec3 uAtm; uniform float uSunI; varying vec3 vN; varying vec3 vW;
        void main(){ vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW); vec3 L = normalize(uSun - vW);
          float lit = smoothstep(-0.4, 0.6, dot(N, L));
          // back faces of the shell: a = 0 at the shell's edge, ~0.38 at Earth's limb
          float a = clamp(dot(-N, V), 0.0, 1.0); float glow = pow(clamp(a*2.6, 0.0, 1.0), 2.2)*1.3;
          gl_FragColor = vec4(uAtm*glow*lit*uSunI*0.9, 1.0); }`,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    this.atmo = new THREE.Mesh(new THREE.SphereGeometry(r * 1.08, Q.seg(64), Q.seg(32)), atmoMat);
    this.tilt.add(this.spin);
    this.group.add(this.tilt, this.atmo);
    this.setTilt(23.44);
  }

  setTilt(deg: number): void {
    this.tilt.rotation.set(-(deg * Math.PI) / 180, 0, 0);
  }

  /** days since J2000; sun world position. */
  update(days: number, sunWorld: THREE.Vector3, t: number): void {
    // Greenwich mean sidereal angle: 280.46° + 360.9856474°·d
    this.spin.rotation.y = (((280.46 + 360.9856474 * days) % 360) * Math.PI) / 180;
    this.u.uSun.value.copy(sunWorld);
    this.u.uTime.value = t;
  }
}

// ---------------- Sun ----------------
export function makeSun(radius: number, hot = new THREE.Color(4.2, 2.6, 1.1)): { mesh: THREE.Mesh; u: { uTime: { value: number }; uCol: { value: THREE.Color } }; glow: THREE.Sprite; group: THREE.Group } {
  const u = { uTime: { value: 0 }, uCol: { value: hot } };
  const mat = new THREE.ShaderMaterial({
    defines: DEFINES(),
    uniforms: u as any,
    vertexShader: `varying vec3 vObj; varying vec3 vN; varying vec3 vW; void main(){ vObj=normalize(position); vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: NOISE + `uniform float uTime; uniform vec3 uCol; varying vec3 vObj; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 p = vObj*3.0;
        float g = fbm(p + vec3(0.0, uTime*0.05, uTime*0.03));
        float gr = snoise(vObj*28.0 + uTime*0.2)*0.5+0.5;
        float mu = max(dot(normalize(vN), normalize(cameraPosition - vW)), 0.0);
        float limb = 0.45 + 0.55*pow(mu, 0.6);
        vec3 c = uCol*(0.75 + 0.35*g + 0.15*gr)*limb;
        c += vec3(1.0,0.3,0.05)*pow(1.0-mu, 3.0)*1.5;
        gl_FragColor = vec4(c, 1.0); }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, Q.seg(64), Q.seg(32)), mat);
  const glow = glowSprite(new THREE.Color(1.0, 0.62, 0.3), radius * 9, 1.4);
  const group = new THREE.Group();
  group.add(mesh, glow);
  return { mesh, u, glow, group };
}

// ---------------- Planets ----------------
export function planetMaterial(c1: number, c2: number, gas: boolean, sun: THREE.Vector3): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    defines: { ...DEFINES(), GAS: gas ? 1 : 0 },
    uniforms: { uSun: { value: sun }, uC1: { value: new THREE.Color(c1) }, uC2: { value: new THREE.Color(c2) }, uTime: { value: 0 } },
    vertexShader: `varying vec3 vObj; varying vec3 vN; varying vec3 vW; void main(){ vObj=normalize(position); vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: NOISE + `uniform vec3 uSun, uC1, uC2; uniform float uTime; varying vec3 vObj; varying vec3 vN; varying vec3 vW;
      void main(){
        vec3 p = vObj; float m;
        #if GAS
          m = sin(p.y*18.0 + 2.5*snoise(p*vec3(2.0,6.0,2.0) + uTime*0.02))*0.5+0.5;
        #else
          m = smoothstep(-0.4, 0.6, fbm(p*3.0));
        #endif
        vec3 base = mix(uC1, uC2, m);
        vec3 N = normalize(vN); vec3 L = normalize(uSun - vW);
        float d = max(dot(N, L), 0.0);
        gl_FragColor = vec4(base*(d*1.5 + 0.015), 1.0); }`,
  });
}

export function ringMesh(inner: number, outer: number, sun: THREE.Vector3): THREE.Mesh {
  const g = new THREE.RingGeometry(inner, outer, Q.seg(128), 1);
  const m = new THREE.ShaderMaterial({
    uniforms: { uIn: { value: inner }, uOut: { value: outer }, uSun: { value: sun } },
    vertexShader: `varying float vR; varying vec3 vW; void main(){ vR = length(position.xy); vec4 w = modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float uIn, uOut; uniform vec3 uSun; varying float vR; varying vec3 vW;
      void main(){ float x = (vR-uIn)/(uOut-uIn);
        float b = 0.55 + 0.45*sin(x*90.0)*sin(x*23.0+1.0);
        float gap = smoothstep(0.58,0.6,x)*(1.0-smoothstep(0.63,0.65,x));
        float a = b*(1.0-gap)*smoothstep(0.0,0.05,x)*smoothstep(1.0,0.9,x)*0.85;
        vec3 c = vec3(0.9,0.82,0.65)*(0.6+0.6*b);
        gl_FragColor = vec4(c*1.3, a); }`,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  return new THREE.Mesh(g, m);
}

export function orbitLine(radius: number, color: THREE.ColorRepresentation, opacity = 0.25, segs = 256): THREE.LineLoop {
  const pts: number[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push(Math.cos(a) * radius, 0, -Math.sin(a) * radius);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineLoop(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
}

/** Simple seeded RNG for deterministic procedural content. */
export function rng(seed = 1): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 1_000_000) / 1_000_000;
  };
}

/** Text label as a sprite (canvas texture). */
export function textSprite(text: string, color = '#cfe6ff', size = 1, font = '500 44px system-ui, sans-serif'): THREE.Sprite {
  // Crisp look: 2× (Ultra 3×) resolution canvas, no glow blur, mipmapped + anisotropic.
  const k = Q.crisp ? (Q.tier === 'ultra' ? 3 : 2) : 1;
  const f = k === 1 ? font : font.replace(/(\d+)px/, (_, n) => `${Number(n) * k}px`);
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  g.font = f;
  const w = Math.ceil(g.measureText(text).width) + 24 * k;
  c.width = w;
  c.height = 64 * k;
  g.font = f;
  g.fillStyle = color;
  g.textBaseline = 'middle';
  if (k === 1) {
    g.shadowColor = color;
    g.shadowBlur = 8;
  } else {
    g.lineWidth = 3 * k;
    g.strokeStyle = 'rgba(0,0,0,0.65)';
    g.strokeText(text, 12 * k, 34 * k);
  }
  g.fillText(text, 12 * k, 34 * k);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Q.settings.aniso;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  s.scale.set((size * w) / (64 * k), size, 1);
  return s;
}
