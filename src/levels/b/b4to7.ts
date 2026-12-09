import * as THREE from 'three';
import type { Ctx, LevelDef } from '../../core/types';
import { NOISE } from '../../core/glsl';
import { DEFINES, glowSprite, rng, starfield, textSprite } from '../../scenes/common';
import { TYPES, MILKY_WAY_W, C, fmtW } from '../../physics/kardashev';
import { kGauge } from './ui';

const SPEC_NOTE = (r: string) => `Type ${r} is not part of Kardashev’s or Sagan’s scale. Definition used here: Sagan’s formula continued, +10 orders of magnitude per type.`;

function typeHud(ctx: Ctx, idx: number): void {
  const T = TYPES[idx];
  const g = kGauge(ctx);
  g.set(T.power);
  ctx.hud.readout('Power by this extension', 'big').set(fmtW(T.power));
  ctx.hud.readout('= Milky Ways’ worth of starlight').set((T.power / MILKY_WAY_W).toExponential(1));
  ctx.hud.note(T.definition);
}

const GALAXY_FRAG = /* glsl */ `uniform float uTime; varying vec2 vUv; varying float vS;
  void main(){ float r = length(vUv)*2.0; float a = atan(vUv.y, vUv.x);
    float arm = pow(0.5+0.5*cos(2.0*a - log(r+0.02)*5.0 + uTime*0.2 + vS*6.0), 3.0);
    float i = (exp(-r*6.0)*1.6 + arm*exp(-r*3.0)*0.8)*smoothstep(1.0,0.7,r);
    vec3 c = vS < 0.55 ? vec3(1.6,0.45,0.12) : mix(vec3(1.0,0.85,0.6), vec3(0.6,0.75,1.0), vS);
    gl_FragColor = vec4(c*i*1.4, i); }`;

// ---------------- Type IV ----------------
export const B4: LevelDef = {
  key: 'b4', wing: 'b', short: 'IV',
  title: 'Type IV · Supercluster engineering',
  subtitle: '10⁴⁶ W: the starlight of about a billion galaxies, channelled along the cosmic web.',
  tags: ['SPECULATIVE'], tagNote: SPEC_NOTE('IV'),
  body: `<h3>Beyond the galaxy</h3>
    <p>Our Milky Way is one of ~100,000 galaxies in the <b>Laniakea supercluster</b>, which streams toward the <b>Great Attractor</b> along filaments of dark matter and gas (REAL structure, shown stylised).</p>
    <p>10⁴⁶ W is the light of ~10⁹ Milky Ways — roughly <b>ten thousand Laniakeas</b>. Here a hypothetical civilisation has englobed most galaxies (red: infrared waste heat) and threads energy along engineered filament conduits.</p>
    <p>Problem: galaxies in different superclusters are being carried apart by cosmic expansion; beyond ~16 billion light-years nothing can ever be reached. A Type IV may be impossible to coordinate at all.</p>`,
  scale: 24.5,
  create(ctx) {
    const scene = new THREE.Scene();
    scene.add(starfield(ctx.q.stars / 2, 6000, 44));
    const R = rng(4);
    const core = glowSprite(0xffd7a0, 22, 2);
    const coreLbl = textSprite('GREAT ATTRACTOR', '#ffd76a', 1.2);
    coreLbl.position.y = 4;
    scene.add(core, coreLbl);
    const curves: THREE.CatmullRomCurve3[] = [];
    const tubeU = { uTime: { value: 0 } };
    const tubeMat = new THREE.ShaderMaterial({
      uniforms: tubeU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform float uTime; varying vec2 vUv; void main(){ float p = pow(0.5+0.5*sin(vUv.x*80.0 + uTime*4.0), 8.0); gl_FragColor = vec4(vec3(1.0,0.6,0.2)*(0.12 + 1.6*p)*smoothstep(0.0,0.1,vUv.x), 1.0); }`,
    });
    for (let k = 0; k < 16; k++) {
      const dir = new THREE.Vector3(R() - 0.5, (R() - 0.5) * 0.6, R() - 0.5).normalize();
      const far = dir.clone().multiplyScalar(45 + R() * 25);
      const side = new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(18);
      const c = new THREE.CatmullRomCurve3([far, far.clone().multiplyScalar(0.6).add(side), far.clone().multiplyScalar(0.3).add(side.clone().multiplyScalar(0.4)), new THREE.Vector3()]);
      curves.push(c);
      scene.add(new THREE.Mesh(new THREE.TubeGeometry(c, 120, 0.18, 6, false), tubeMat));
    }
    const G = ctx.q.n(2600);
    const geo = new THREE.PlaneGeometry(1, 1);
    const seeds = new Float32Array(G);
    const gd = Array.from({ length: G }, (_, i) => { seeds[i] = R(); return { c: i % curves.length, s: R(), off: new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(6 * R()), size: 0.5 + R() * 1.4, rot: new THREE.Euler(R() * 6, R() * 6, 0) }; });
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    const gu = { uTime: { value: 0 } };
    const gals = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      uniforms: gu, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `attribute float aSeed; varying vec2 vUv; varying float vS; void main(){ vUv = uv-0.5; vS = aSeed; gl_Position = projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.0); }`,
      fragmentShader: GALAXY_FRAG,
    }), G);
    gals.frustumCulled = false;
    scene.add(gals);
    typeHud(ctx, 3);
    ctx.hud.note('Red galaxies: englobed (waste heat). Blue-white: untouched. Gold conduits: hypothetical energy channels along real cosmic filaments.');
    ctx.camera.position.set(60, 35, 80);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    return {
      scene,
      bloom: { strength: 1.1, radius: 0.6, threshold: 0.4 },
      update(dt, t) {
        tubeU.uTime.value = t;
        gu.uTime.value = t;
        gd.forEach((g, i) => {
          g.s = (g.s - dt * 0.004 + 1) % 1;
          const p = curves[g.c].getPointAt(Math.max(0.001, g.s)).add(g.off.clone().multiplyScalar(g.s + 0.1));
          q.setFromEuler(g.rot);
          m4.compose(p, q, new THREE.Vector3(g.size, g.size, g.size));
          gals.setMatrixAt(i, m4);
        });
        gals.instanceMatrix.needsUpdate = true;
      },
      scaleExp: () => 24 + Math.log10(ctx.camera.position.distanceTo(ctx.controls.target) / 100),
      tourCamera(p) { const a = p * 1.4; ctx.camera.position.set(Math.cos(a) * 90, 30, Math.sin(a) * 90); ctx.controls.target.set(0, 0, 0); },
    };
  },
};

// ---------------- Type V ----------------
export const B5: LevelDef = {
  key: 'b5', wing: 'b', short: 'V',
  title: 'Type V · Universe-scale control',
  subtitle: '10⁵⁶ W — more power than our entire observable universe could ever supply.',
  tags: ['SPECULATIVE'], tagNote: SPEC_NOTE('V'),
  body: `<h3>Running out of universe</h3>
    <p>The cosmic web — galaxy clusters strung on filaments around vast voids — fills the <b>observable universe</b>, 93 billion light-years across (REAL structure, stylised here).</p>
    <p>A sobering calculation: convert the observable universe’s ordinary matter (~10⁵³ kg) <b>entirely</b> into energy with E = mc², spread over its 13.8-billion-year age, and you get only ~2×10⁵² W. Type V by this extension needs <b>~5,000× more</b>.</p>
    <div class="eq">P_max ≈ M c² / t ≈ (1.5×10⁵³ kg)(9×10¹⁶) / 4.4×10¹⁷ s ≈ 3×10⁵² W</div>
    <p>So a “Type V” would have to tap physics we don’t know (dark energy? the vacuum itself?) — firmly speculative. The geodesic lattice is pure fiction.</p>`,
  scale: 26.9,
  create(ctx) {
    const scene = new THREE.Scene();
    const R = rng(5);
    const N = ctx.q.n(700);
    const nodes: THREE.Vector3[] = [];
    while (nodes.length < N) {
      const p = new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(80);
      if (p.length() > 38) continue;
      // cluster towards a few attractors to mimic voids/walls
      const k = Math.floor(R() * 12);
      const a = new THREE.Vector3(Math.sin(k * 2.1) * 22, Math.cos(k * 1.3) * 18, Math.sin(k * 0.7 + 1) * 22);
      nodes.push(p.lerp(a, 0.35 + R() * 0.3));
    }
    const pts: number[] = [];
    nodes.forEach((p, i) => {
      const near = nodes.map((q, j) => ({ j, d: p.distanceToSquared(q) })).filter((o) => o.j !== i).sort((x, y) => x.d - y.d).slice(0, 3);
      for (const o of near) if (o.d < 120) pts.push(p.x, p.y, p.z, nodes[o.j].x, nodes[o.j].y, nodes[o.j].z);
    });
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    scene.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: new THREE.Color(0.5, 0.35, 1.3), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending })));
    const nm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.6, 0.9) }), N);
    const m4 = new THREE.Matrix4();
    nodes.forEach((p, i) => nm.setMatrixAt(i, m4.makeTranslation(p.x, p.y, p.z)));
    scene.add(nm);
    const shellU = { uTime: { value: 0 } };
    const shell = new THREE.Mesh(new THREE.SphereGeometry(42, 64, 32), new THREE.ShaderMaterial({
      defines: DEFINES(), uniforms: shellU, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec3 vO; varying vec3 vN; varying vec3 vW; void main(){ vO = normalize(position); vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: NOISE + `varying vec3 vO; varying vec3 vN; varying vec3 vW; void main(){ float n = fbm(vO*6.0);
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vW))), 2.0);
        vec3 c = mix(vec3(0.1,0.2,0.9), vec3(1.0,0.35,0.15), smoothstep(-0.4,0.4,n));
        gl_FragColor = vec4(c*(0.05 + f*0.5), 1.0); }`,
    }));
    scene.add(shell);
    const latU = { uTime: { value: 0 } };
    const lattice = new THREE.Mesh(new THREE.IcosahedronGeometry(47, 3), new THREE.ShaderMaterial({
      uniforms: latU, wireframe: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform float uTime; varying vec3 vP; void main(){ float p = pow(0.5+0.5*sin(vP.y*0.4 + uTime*2.0), 6.0); gl_FragColor = vec4(vec3(1.0,0.75,0.3)*(0.08 + 0.9*p), 1.0); }`,
    }));
    scene.add(lattice);
    const lbl = textSprite('OBSERVABLE UNIVERSE · 93 billion ly', '#9fb3ff', 2);
    lbl.position.set(0, 46, 0);
    scene.add(lbl);
    typeHud(ctx, 4);
    const Mc2 = 1.5e53 * C * C;
    ctx.hud.readout('Whole universe, E = mc² ÷ age').set(fmtW(Mc2 / 4.35e17));
    ctx.camera.position.set(70, 30, 90);
    ctx.controls.autoRotate = true;
    ctx.controls.autoRotateSpeed = 0.3;
    return {
      scene,
      bloom: { strength: 1.0, radius: 0.6, threshold: 0.4 },
      update(dt, t) { shellU.uTime.value = t; latU.uTime.value = t; lattice.rotation.y = t * 0.02; },
      scaleExp: () => 26.9,
      tourCamera(p) { const a = p * 1.2; ctx.camera.position.set(Math.cos(a) * 110, 30, Math.sin(a) * 110); ctx.controls.target.set(0, 0, 0); },
    };
  },
};

// ---------------- Type VI ----------------
export const B6: LevelDef = {
  key: 'b6', wing: 'b', short: 'VI',
  title: 'Type VI · Multiverse access',
  subtitle: '10⁶⁶ W: a civilisation that draws on many universes — if other universes exist at all.',
  tags: ['SPECULATIVE'], tagNote: SPEC_NOTE('VI'),
  body: `<h3>Bubbles in the void</h3>
    <p>In <b>eternal inflation</b>, space inflates forever while “bubble universes” nucleate inside it, each possibly with different constants (compare Wing A, level 8). Each bubble here glows with a different hue: different laws of physics.</p>
    <p>Whether bubbles exist, collide or could ever be reached is unknown; cosmologists have searched the CMB for bubble-collision scars and found none. Connecting them (gold bridges) is outright fiction.</p>`,
  scale: 27,
  create(ctx) {
    const scene = new THREE.Scene();
    const R = rng(6);
    const bgU = { uTime: { value: 0 } };
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), new THREE.ShaderMaterial({
      defines: DEFINES(), uniforms: bgU, side: THREE.BackSide, depthWrite: false,
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: NOISE + `uniform float uTime; varying vec3 vD; void main(){ float n = fbm(vD*3.0 + uTime*0.02); gl_FragColor = vec4(vec3(0.06,0.02,0.1) + vec3(0.25,0.08,0.3)*smoothstep(0.0,0.8,n), 1.0); }`,
    })));
    const bubbles: { m: THREE.Mesh; u: { uTime: { value: number }; uHue: { value: number } }; base: number }[] = [];
    const B = 12;
    for (let i = 0; i < B; i++) {
      const u = { uTime: { value: 0 }, uHue: { value: R() } };
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), new THREE.ShaderMaterial({
        defines: DEFINES(), uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `varying vec3 vO; varying vec3 vN; varying vec3 vW; void main(){ vO = position; vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
        fragmentShader: NOISE + `uniform float uTime, uHue; varying vec3 vO; varying vec3 vN; varying vec3 vW;
          vec3 hue(float h){ return 0.5+0.5*cos(6.2831*(h + vec3(0.0,0.33,0.67))); }
          void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vW))), 2.5);
            float web = smoothstep(0.35, 0.6, abs(fbm(vO*4.0 + uTime*0.05)));
            gl_FragColor = vec4(hue(uHue)*(f*1.6 + web*0.25), 1.0); }`,
      }));
      const base = 3 + R() * 7;
      m.position.set((R() - 0.5) * 70, (R() - 0.5) * 30, (R() - 0.5) * 70);
      scene.add(m);
      bubbles.push({ m, u, base });
    }
    const brU = { uTime: { value: 0 } };
    const brMat = new THREE.ShaderMaterial({
      uniforms: brU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform float uTime; varying vec2 vUv; void main(){ float p = pow(0.5+0.5*sin(vUv.x*40.0 - uTime*3.0), 6.0); gl_FragColor = vec4(vec3(1.0,0.7,0.3)*(0.2+1.5*p), 1.0); }`,
    });
    for (let i = 0; i < 7; i++) {
      const a = bubbles[i].m.position, b = bubbles[(i * 5 + 3) % B].m.position;
      const mid = a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, 8, 0));
      scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a.clone(), mid, b.clone()), 64, 0.15, 6, false), brMat));
    }
    typeHud(ctx, 5);
    ctx.camera.position.set(50, 25, 70);
    ctx.controls.autoRotate = true;
    ctx.controls.autoRotateSpeed = 0.25;
    return {
      scene,
      bloom: { strength: 1.0, radius: 0.7, threshold: 0.4 },
      update(dt, t) {
        bgU.uTime.value = t; brU.uTime.value = t;
        bubbles.forEach((b, i) => { b.u.uTime.value = t; b.m.scale.setScalar(b.base * (1 + 0.06 * Math.sin(t * 0.3 + i))); });
      },
      scaleExp: () => 27,
      tourCamera(p) { const a = p * 1.3; ctx.camera.position.set(Math.cos(a) * 85, 20, Math.sin(a) * 85); ctx.controls.target.set(0, 0, 0); },
    };
  },
};

// ---------------- Type VII ----------------
export const B7: LevelDef = {
  key: 'b7', wing: 'b', short: 'VII',
  title: 'Type VII · Beyond',
  subtitle: '10⁷⁶ W: the scale runs out of meaning. Here be dragons — and fractals.',
  tags: ['SPECULATIVE'], tagNote: SPEC_NOTE('VII'),
  body: `<h3>The end of the ladder</h3>
    <p>Pop culture imagines Type VII beings as creators of universes, existing outside space and time. There is no physics here at all: 10⁷⁶ W has no known source, and “outside spacetime” has no operational meaning.</p>
    <p>The scene is a raymarched folding fractal — a symbol of structure repeating without end, not a model of anything. It is a reminder that a ladder of numbers can always be extended on paper, long after it stops describing reality.</p>
    <p><b>Honest summary of Wing B:</b> Types 0.73 → I → II → III are grounded in measured energies. Everything above is extrapolation.</p>`,
  scale: 27,
  create(ctx) {
    const scene = new THREE.Scene();
    const u = { uTime: { value: 0 }, uCamPos: { value: new THREE.Vector3() }, uCamWorld: { value: new THREE.Matrix4() }, uInvProj: { value: new THREE.Matrix4() } };
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: u, depthTest: false, depthWrite: false,
      defines: { STEPS: ctx.q.test ? 40 : ctx.q.low ? 56 : 80, ITER: ctx.q.test ? 6 : 8 },
      vertexShader: `varying vec2 vNdc; void main(){ vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `uniform float uTime; uniform vec3 uCamPos; uniform mat4 uCamWorld; uniform mat4 uInvProj; varying vec2 vNdc;
        mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c,-s,s,c); }
        float trap;
        float de(vec3 p){
          float s = 1.0; trap = 1e9;
          for (int i = 0; i < ITER; i++){
            p = abs(p) - vec3(0.9, 1.1, 0.8);
            if (p.x < p.y) p.xy = p.yx; if (p.x < p.z) p.xz = p.zx; if (p.y < p.z) p.yz = p.zy;
            p.xy = rot(0.15 + 0.1*sin(uTime*0.1))*p.xy;
            p.yz = rot(0.3)*p.yz;
            p = p*1.85 - vec3(1.4, 1.0, 0.6);
            s *= 1.85;
            trap = min(trap, length(p));
          }
          return (length(p) - 1.2)/s;
        }
        float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*43758.5); }
        void main(){
          vec4 v = uInvProj*vec4(vNdc, 1.0, 1.0); v /= v.w;
          vec3 rd = normalize((uCamWorld*vec4(normalize(v.xyz), 0.0)).xyz);
          vec3 ro = uCamPos;
          float t = 0.0; float glow = 0.0; bool hit = false;
          for (int i = 0; i < STEPS; i++){
            float d = de(ro + rd*t);
            glow += exp(-d*30.0)*0.02;
            if (d < 0.0008*t){ hit = true; break; }
            t += d*0.9;
            if (t > 40.0) break;
          }
          vec3 col = vec3(0.0);
          float st = step(0.997, hash(floor(vNdc*400.0)));
          col += vec3(st)*0.8;
          if (hit){
            vec3 p = ro + rd*t; float e = 0.001;
            vec3 n = normalize(vec3(de(p+vec3(e,0,0)) - de(p-vec3(e,0,0)), de(p+vec3(0,e,0)) - de(p-vec3(0,e,0)), de(p+vec3(0,0,e)) - de(p-vec3(0,0,e))));
            float tr = trap;
            vec3 base = 0.5 + 0.5*cos(6.2831*(vec3(0.95,0.6,0.25) + tr*0.35 + uTime*0.02));
            float diff = max(dot(n, normalize(vec3(0.6,0.8,0.4))), 0.0);
            float rim = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);
            col = base*(0.12 + diff*0.9) + vec3(1.0,0.8,0.5)*rim*1.2;
            col *= exp(-t*0.06);
          }
          col += vec3(1.0,0.55,0.9)*glow;
          gl_FragColor = vec4(col, 1.0);
        }`,
    }));
    quad.frustumCulled = false;
    scene.add(quad);
    typeHud(ctx, 6);
    ctx.camera.position.set(0, 0, 9);
    ctx.controls.autoRotate = true;
    ctx.controls.autoRotateSpeed = 0.4;
    ctx.controls.minDistance = 2;
    ctx.controls.maxDistance = 25;
    return {
      scene,
      bloom: { strength: 0.9, radius: 0.6, threshold: 0.6 },
      update(dt, t) {
        u.uTime.value = t;
        ctx.camera.updateMatrixWorld();
        u.uCamPos.value.copy(ctx.camera.position);
        u.uCamWorld.value.copy(ctx.camera.matrixWorld);
        u.uInvProj.value.copy(ctx.camera.projectionMatrixInverse);
      },
      scaleExp: () => 27,
      tourCamera(p) { const a = p * 1.5; const d = 9 - p * 3; ctx.camera.position.set(Math.sin(a) * d, Math.sin(p * 3) * 2, Math.cos(a) * d); ctx.controls.target.set(0, 0, 0); },
    };
  },
};
