import * as THREE from 'three';
import type { LevelDef } from '../../core/types';
import { starfield, Earth } from '../../scenes/common';

type C = [number, number];
const cmul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const cpow = (w: C, p: number): C => {
  const r = Math.hypot(w[0], w[1]);
  if (r === 0) return [0, 0];
  const th = Math.atan2(w[1], w[0]) * p;
  const m = Math.pow(r, p);
  return [m * Math.cos(th), m * Math.sin(th)];
};
const cexpi = (a: number): C => [Math.cos(a), Math.sin(a)];

/**
 * Hanson's (1994) parametrisation of a 2D cross-section of the quintic Calabi–Yau:
 * z1^n + z2^n = 1, with z1 = e^{2πik1/n} cosh(z)^{2/n}, z2 = e^{2πik2/n} sinh(z)^{2/n},
 * z = ξ + iθ, ξ ∈ [-1,1], θ ∈ [0, π/2], for all n² patches (k1, k2).
 */
export function hansonGeometry(n: number, segX: number, segY: number): THREE.BufferGeometry {
  const zs: number[] = [];
  const ks: number[] = [];
  const idx: number[] = [];
  let base = 0;
  for (let k1 = 0; k1 < n; k1++) for (let k2 = 0; k2 < n; k2++) {
    const p1 = cexpi((2 * Math.PI * k1) / n);
    const p2 = cexpi((2 * Math.PI * k2) / n);
    for (let j = 0; j <= segY; j++) for (let i = 0; i <= segX; i++) {
      const xi = -1 + (2 * i) / segX;
      const th = ((Math.PI / 2) * j) / segY;
      const ch: C = [Math.cosh(xi) * Math.cos(th), Math.sinh(xi) * Math.sin(th)];
      const sh: C = [Math.sinh(xi) * Math.cos(th), Math.cosh(xi) * Math.sin(th)];
      const z1 = cmul(p1, cpow(ch, 2 / n));
      const z2 = cmul(p2, cpow(sh, 2 / n));
      zs.push(z1[0], z1[1], z2[0], z2[1]);
      ks.push(k1 / n, k2 / n);
    }
    for (let j = 0; j < segY; j++) for (let i = 0; i < segX; i++) {
      const a = base + j * (segX + 1) + i;
      const b = a + 1;
      const c = a + segX + 1;
      const d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
    base += (segX + 1) * (segY + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('aZ', new THREE.Float32BufferAttribute(zs, 4));
  g.setAttribute('aK', new THREE.Float32BufferAttribute(ks, 2));
  // position is required by three; real positions are computed in the shader
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((zs.length / 4) * 3), 3));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.5);
  return g;
}

const CY_VERT = /* glsl */ `
attribute vec4 aZ; attribute vec2 aK;
uniform float uAlpha, uPhi1, uPhi2, uScale, uBreath, uTime;
varying vec3 vW; varying vec2 vK; varying float vIm;
vec2 rot(vec2 z, float a){ return vec2(z.x*cos(a) - z.y*sin(a), z.x*sin(a) + z.y*cos(a)); }
void main(){
  vec2 z1 = rot(aZ.xy, uPhi1); vec2 z2 = rot(aZ.zw, uPhi2);
  vec3 p = vec3(z1.x, z2.x, cos(uAlpha)*z1.y + sin(uAlpha)*z2.y);
  p *= uScale*(1.0 + uBreath*0.06*sin(uTime*1.3 + length(aZ)*4.0));
  vK = aK; vIm = cos(uAlpha)*z1.y + sin(uAlpha)*z2.y;
  vec4 w = modelMatrix *
  #ifdef USE_INSTANCING
    instanceMatrix *
  #endif
    vec4(p, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix*viewMatrix*w;
}`;
const CY_FRAG = /* glsl */ `
uniform float uTime; uniform float uWire;
varying vec3 vW; varying vec2 vK; varying float vIm;
vec3 pal(float t){ return 0.5 + 0.5*cos(6.2831*(vec3(0.0,0.33,0.67) + t)); }
void main(){
  vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 V = normalize(cameraPosition - vW);
  if (dot(N,V) < 0.0) N = -N;
  float ndv = max(dot(N,V), 0.0);
  float film = vK.x*0.6 + vK.y*0.35 + (1.0-ndv)*0.5 + vIm*0.15 + uTime*0.03;
  vec3 c = pal(film);
  c = mix(c, vec3(0.2,0.9,1.0), 0.25);
  vec3 L = normalize(vec3(0.5,0.8,0.4));
  float diff = 0.35 + 0.65*max(dot(N,L),0.0);
  float spec = pow(max(dot(reflect(-L,N), V), 0.0), 40.0);
  float fres = pow(1.0-ndv, 3.0);
  vec3 col = c*diff*0.9 + vec3(1.0)*spec*0.8 + c*fres*1.8;
  if (uWire > 0.5) col = c*1.6;
  gl_FragColor = vec4(col, 1.0);
}`;

export const A6: LevelDef = {
  key: 'a6',
  wing: 'a',
  short: '6',
  title: '6 extra dimensions · Calabi–Yau',
  subtitle: 'String theory curls six extra dimensions into a Calabi–Yau shape at every point of space.',
  tags: ['MODEL'],
  tagNote: 'Real mathematics (Hanson’s 1994 quintic cross-section). Whether such spaces exist physically is untested.',
  body: `<h3>The hidden six</h3>
    <p>Superstring theory is only consistent in <b>10 dimensions</b> (9 space + time). To match our 4, the extra <b>six</b> are imagined curled into a tiny compact <b>Calabi–Yau</b> space — a shape whose geometry would fix the particle content and forces of our world.</p>
    <p>The object is a real mathematical surface: a <b>2D slice</b> of the quintic Calabi–Yau, solving</p>
    <div class="eq">z₁⁵ + z₂⁵ = 1   (z₁, z₂ ∈ ℂ)</div>
    <p>drawn with Andrew Hanson’s parametrisation: 25 patches z₁ = e^{2πik₁/5}cosh(z)^{2/5}, z₂ = e^{2πik₂/5}sinh(z)^{2/5}. It lives in 4 real dimensions; we project it to 3D with angle α. The animation <b>rotates the surface in its 4D embedding</b> (phases of z₁, z₂) — what you see “morph” is a changing 3D shadow.</p>
    <p>Change the exponent n to see sister surfaces (n=3 is a torus-like elliptic curve). Real Calabi–Yau threefolds have 6 real dimensions and can’t be drawn; there are at least ~10⁵ known topologies.</p>`,
  scale: -34,
  create(ctx) {
    const scene = new THREE.Scene();
    scene.add(starfield(ctx.q.stars, 6000, 6));
    const u = {
      uAlpha: { value: 0.8 }, uPhi1: { value: 0 }, uPhi2: { value: 0 }, uScale: { value: 2.4 },
      uBreath: { value: 1 }, uTime: { value: 0 }, uWire: { value: 0 },
    };
    const uw = { ...u, uWire: { value: 1 } };
    const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: CY_VERT, fragmentShader: CY_FRAG, side: THREE.DoubleSide });
    const wire = new THREE.ShaderMaterial({ uniforms: uw, vertexShader: CY_VERT, fragmentShader: CY_FRAG, wireframe: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    let n = Math.max(3, Math.min(7, parseInt(ctx.params.n ?? '5') || 5));
    const seg = ctx.q.test ? [12, 8] : [30, 18];
    const micro = new THREE.Group();
    let surf = new THREE.Mesh(hansonGeometry(n, seg[0], seg[1]), mat);
    let wf = new THREE.Mesh(hansonGeometry(n, 12, 8), wire);
    wf.scale.setScalar(1.002);
    micro.add(surf, wf);
    scene.add(micro);
    const halo = new THREE.Mesh(new THREE.SphereGeometry(6.5, 48, 24), new THREE.ShaderMaterial({
      vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `varying vec3 vN; varying vec3 vW; void main(){ float a = pow(1.0-abs(dot(normalize(vN), normalize(cameraPosition-vW))), 4.0); gl_FragColor = vec4(vec3(0.3,0.5,1.0)*a*0.6, 1.0); }`,
      side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    }));
    micro.add(halo);

    // macro view: Earth with a lattice of tiny Calabi–Yau spaces "at every point"
    const macro = new THREE.Group();
    const earth = new Earth({ radius: 3, seg: 96 });
    macro.add(earth.group);
    const lu = { ...u, uScale: { value: 0.32 }, uBreath: { value: 0 } };
    const latMat = new THREE.ShaderMaterial({ uniforms: lu, vertexShader: CY_VERT, fragmentShader: CY_FRAG, side: THREE.DoubleSide });
    const L = ctx.q.test ? 4 : 7;
    const lattice = new THREE.InstancedMesh(hansonGeometry(5, 6, 4), latMat, L * L * L);
    const m4 = new THREE.Matrix4();
    let li = 0;
    for (let i = 0; i < L; i++) for (let j = 0; j < L; j++) for (let k = 0; k < L; k++) {
      const p = new THREE.Vector3(i - (L - 1) / 2, j - (L - 1) / 2, k - (L - 1) / 2).multiplyScalar(2.2);
      if (p.length() < 4.2) p.setLength(4.2 + (i + j + k) * 0.05);
      m4.makeRotationFromEuler(new THREE.Euler(i, j * 1.3, k * 0.7)).setPosition(p);
      lattice.setMatrixAt(li++, m4);
    }
    lattice.frustumCulled = false;
    macro.add(lattice);
    macro.visible = false;
    scene.add(macro);

    let zoomOut = ctx.params.view === 'earth';
    let auto = true;
    ctx.hud.section('Surface');
    ctx.hud.slider('Exponent n (n=5: quintic)', { min: 3, max: 7, step: 1, value: n, fmt: (v) => String(v) }, (v) => {
      n = v;
      ctx.setParam('n', v);
      surf.geometry.dispose();
      wf.geometry.dispose();
      surf.geometry = hansonGeometry(n, seg[0], seg[1]);
      wf.geometry = hansonGeometry(n, 12, 8);
    });
    const aS = ctx.hud.slider('Projection angle α', { min: 0, max: 3.14, step: 0.01, value: 0.8 }, (v) => { auto = false; u.uAlpha.value = v; });
    ctx.hud.toggle('Animate 4D rotation', true, (v) => (auto = v));
    ctx.hud.toggle('Wireframe overlay', true, (v) => (wf.visible = v));
    ctx.hud.button('Zoom: Planck scale ↔ Earth', () => { zoomOut = !zoomOut; ctx.setParam('view', zoomOut ? 'earth' : null); });
    ctx.hud.note('Patches: n² = ' + n * n + ' — each colour band is one (k₁, k₂) patch.');
    ctx.camera.position.set(0, 1.5, 9);
    let blend = zoomOut ? 1 : 0;

    return {
      scene,
      bloom: { strength: 0.75, radius: 0.5, threshold: 0.7 },
      update(dt, t) {
        u.uTime.value = t;
        if (auto) {
          u.uAlpha.value = 0.8 + 0.55 * Math.sin(t * 0.23);
          u.uPhi1.value = t * 0.17;
          u.uPhi2.value = -t * 0.11;
          aS.set(u.uAlpha.value);
        }
        lu.uAlpha.value = u.uAlpha.value;
        lu.uPhi1.value = u.uPhi1.value;
        lu.uPhi2.value = u.uPhi2.value;
        lu.uTime.value = t;
        micro.rotation.y += dt * 0.08;
        blend += ((zoomOut ? 1 : 0) - blend) * Math.min(1, dt * 2.5);
        micro.visible = blend < 0.98;
        macro.visible = blend > 0.02;
        micro.scale.setScalar(1 + blend * 6);
        macro.scale.setScalar(0.2 + blend * 0.8);
        earth.update(ctx.time.days, new THREE.Vector3(300, 100, 200), t);
        lattice.rotation.y = t * 0.03;
      },
      scaleExp: () => -34.5 + blend * 41.5,
      tourCamera(p) {
        zoomOut = p > 0.72;
        const a = p * 2.2;
        const d = 8.5 - Math.sin(p * Math.PI) * 2.0 + (zoomOut ? 14 : 0);
        ctx.camera.position.set(Math.sin(a) * d, 1.5 + Math.sin(p * 4) * 1.5, Math.cos(a) * d);
        ctx.controls.target.set(0, 0, 0);
      },
    };
  },
};
