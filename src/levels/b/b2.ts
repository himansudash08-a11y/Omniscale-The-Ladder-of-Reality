import * as THREE from 'three';
import type { LevelDef } from '../../core/types';
import { NOISE } from '../../core/glsl';
import { DEFINES, Earth, makeSun, orbitLine, planetMaterial, rng, starfield, textSprite } from '../../scenes/common';
import { kardashevK, swarmPower, fmtW, shkadovAccel, AU, LY } from '../../physics/kardashev';
import { kGauge } from './ui';

const SWARM_VERT = /* glsl */ `
attribute vec4 aOrb; attribute float aSeed;
uniform float uTime, uBuild;
varying vec3 vN; varying vec3 vW; varying float vSun; varying float vSeed; varying vec2 vL;
void main(){
  float r = aOrb.x;
  float th = aOrb.w + uTime*0.09*pow(16.0/r, 1.5);
  vec3 p = vec3(cos(th)*r, 0.0, -sin(th)*r);
  float ci = cos(aOrb.y), si = sin(aOrb.y);
  p = vec3(p.x, p.y*ci - p.z*si, p.y*si + p.z*ci);
  float cn = cos(aOrb.z), sn = sin(aOrb.z);
  p = vec3(p.x*cn + p.z*sn, p.y, -p.x*sn + p.z*cn);
  vec3 N = normalize(p);
  vec3 T = normalize(cross(N, abs(N.y) > 0.9 ? vec3(1.0,0.0,0.0) : vec3(0.0,1.0,0.0)));
  vec3 B = cross(N, T);
  vec3 lp = position * uBuild;
  vec3 wp = p + lp.x*T + lp.y*N + lp.z*B;
  vec3 wn = normal.x*T + normal.y*N + normal.z*B;
  vN = normalize(mat3(modelMatrix)*wn); vSun = normal.y; vSeed = aSeed; vL = position.xz;
  vec4 w4 = modelMatrix*vec4(wp, 1.0); vW = w4.xyz;
  gl_Position = projectionMatrix*viewMatrix*w4;
}`;
const SWARM_FRAG = /* glsl */ `
uniform float uTime;
varying vec3 vN; varying vec3 vW; varying float vSun; varying float vSeed; varying vec2 vL;
void main(){
  vec3 n = normalize(vN); vec3 L = normalize(-vW); vec3 V = normalize(cameraPosition - vW);
  float lit = max(dot(n, L), 0.0);
  float cells = step(0.12, abs(fract(vL.x*6.0)-0.5))*step(0.12, abs(fract(vL.y*6.0)-0.5));
  vec3 inner = mix(vec3(0.9,0.55,0.15), vec3(0.15,0.08,0.02), cells)*(0.5 + 2.2*lit) + vec3(1.0,0.9,0.6)*pow(max(dot(reflect(-L,n),V),0.0), 30.0)*3.0;
  float flick = 0.75 + 0.25*sin(uTime*1.7 + vSeed*40.0);
  vec3 outer = vec3(0.75,0.16,0.05)*flick*(0.6 + 0.4*cells);
  vec3 edge = vec3(0.55,0.5,0.45)*(0.15 + lit);
  vec3 c = vSun < -0.5 ? inner : (vSun > 0.5 ? outer : edge);
  gl_FragColor = vec4(c, 1.0);
}`;

export const B2: LevelDef = {
  key: 'b2',
  wing: 'b',
  short: 'II',
  title: 'Type II · A Dyson swarm',
  subtitle: 'Harvesting the output of an entire star: ~10²⁶ W. Slide the swarm’s coverage and watch the watts.',
  tags: ['REAL', 'SPECULATIVE'],
  tagNote: 'Solar luminosity, radiation pressure & waste heat: REAL physics. The swarm, star-lifting and Shkadov thruster are SPECULATIVE engineering.',
  body: `<h3>Englobing the Sun</h3>
    <p>Freeman Dyson (1960) noted that a technological species will eventually want its star’s whole output, <b>L☉ = 3.83×10²⁶ W</b>. Not a rigid shell (mechanically unstable) but a <b>swarm</b> of independent collectors on their own orbits, like these thousands of instanced panels: gold sides face the Sun, dull red backs radiate <b>waste heat</b>.</p>
    <div class="eq">P = f · L☉     K = (log₁₀P − 6)/10   (full swarm: K ≈ 2.06)</div>
    <p><b>Star lifting</b> (plume) uses magnetic fields to pull material off the Sun — fuel, metals, and a longer-lived star. A <b>Shkadov thruster</b> is a giant curved mirror that reflects light back, turning the Sun into a slow rocket: it could move the Solar System thousands of light-years in a billion years.</p>
    <p>Building a swarm with 1 kg/m² collectors at 1 AU needs a planet’s worth of mass — Mercury is often proposed.</p>`,
  scale: 11.4,
  create(ctx) {
    const scene = new THREE.Scene();
    scene.add(starfield(ctx.q.stars, 6000, 22));
    const sun = makeSun(5, new THREE.Color(4.6, 2.8, 1.1));
    sun.glow.scale.setScalar(60);
    scene.add(sun.group);
    // swarm
    const N = ctx.q.test ? 1500 : ctx.q.low ? 5000 : 9000;
    const R = rng(2);
    const orb = new Float32Array(N * 4);
    const seed = new Float32Array(N);
    const SHELLS = 40;
    const shells = Array.from({ length: SHELLS }, (_, s) => ({ inc: Math.acos(1 - 2 * ((s + 0.5) / SHELLS)), node: s * 2.399 }));
    for (let i = 0; i < N; i++) {
      const s = shells[i % SHELLS];
      orb.set([14 + (i % 7) * 0.9 + R() * 0.6, s.inc + (R() - 0.5) * 0.05, s.node, R() * Math.PI * 2], i * 4);
      seed[i] = R();
    }
    const hex = new THREE.CylinderGeometry(0.62, 0.62, 0.05, 6);
    hex.setAttribute('aOrb', new THREE.InstancedBufferAttribute(orb, 4));
    hex.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1));
    const swU = { uTime: { value: 0 }, uBuild: { value: 1 } };
    const swarm = new THREE.InstancedMesh(hex, new THREE.ShaderMaterial({ uniforms: swU, vertexShader: SWARM_VERT, fragmentShader: SWARM_FRAG }), N);
    swarm.frustumCulled = false;
    scene.add(swarm);
    // energy-flow rings
    const flowU = { uTime: { value: 0 }, uF: { value: 0 } };
    const flowMat = new THREE.ShaderMaterial({
      uniforms: flowU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform float uTime, uF; varying vec2 vUv; void main(){ float p = pow(0.5+0.5*sin(vUv.x*6.2831*14.0 - uTime*5.0), 10.0);
        gl_FragColor = vec4(vec3(1.0,0.75,0.35)*(0.15+2.5*p)*uF, 1.0); }`,
    });
    const flows = new THREE.Group();
    for (let k = 0; k < 6; k++) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(19 + k * 0.4, 0.05, 6, 256), flowMat);
      t.rotation.set(k * 0.53, k * 1.1, 0);
      flows.add(t);
    }
    scene.add(flows);
    // Earth for scale + power beam
    const earth = new Earth({ radius: 0.55, seg: 48 });
    scene.add(earth.group, orbitLine(34, 0xffb347, 0.25));
    const beamGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const beam = new THREE.Line(beamGeo, new THREE.LineBasicMaterial({ color: new THREE.Color(3, 2, 0.8) }));
    scene.add(beam);
    // Mercury: the classic quarry for a swarm (mined away during the time-lapse)
    const mercury = new THREE.Mesh(new THREE.SphereGeometry(0.8, 48, 24), planetMaterial(0x8c8580, 0x4a4540, false, new THREE.Vector3()));
    const mLbl = textSprite('MERCURY · quarry', '#d8c8b0', 0.8);
    mLbl.position.y = 1.4;
    mercury.add(mLbl);
    scene.add(mercury, orbitLine(10.5, 0x998877, 0.2));
    // star-lifting plume
    const plumeU = { uTime: { value: 0 } };
    const plumeGeo = new THREE.CylinderGeometry(3.2, 0.5, 34, 48, 40, true);
    plumeGeo.translate(0, 17 + 4.6, 0);
    const plume = new THREE.Mesh(plumeGeo, new THREE.ShaderMaterial({
      defines: DEFINES(), uniforms: plumeU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vW; void main(){ vP = position; vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: NOISE + `uniform float uTime; varying vec3 vP; varying vec3 vN; varying vec3 vW;
        void main(){ float h = (vP.y - 4.6)/34.0; float n = fbm(vec3(vP.x*0.6, vP.y*0.25 - uTime*1.5, vP.z*0.6));
          float edge = pow(abs(dot(normalize(vN), normalize(cameraPosition - vW))), 1.5);
          float a = smoothstep(1.0, 0.0, h)*(0.35 + 0.65*smoothstep(-0.3, 0.6, n))*edge;
          vec3 c = mix(vec3(3.0,1.6,0.5), vec3(1.2,0.3,0.6), h);
          gl_FragColor = vec4(c*a, a); }`,
    }));
    const coil = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.12, 12, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 2.2, 3) }));
    coil.rotation.x = Math.PI / 2;
    coil.position.y = 6.2;
    const lift = new THREE.Group();
    lift.add(plume, coil);
    scene.add(lift);
    // Shkadov thruster: a spherical-cap mirror on one side
    const mirU = { uTime: { value: 0 } };
    const mirror = new THREE.Mesh(new THREE.SphereGeometry(27, 96, 48, 0, Math.PI * 2, 0, Math.PI / 3.2), new THREE.ShaderMaterial({
      uniforms: mirU, side: THREE.DoubleSide, transparent: true,
      vertexShader: `varying vec3 vN; varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform float uTime; varying vec3 vN; varying vec3 vW; varying vec2 vUv;
        void main(){ vec3 n = normalize(vN); vec3 V = normalize(cameraPosition - vW); vec3 L = normalize(-vW);
          float fres = pow(1.0 - abs(dot(n, V)), 3.0);
          float spec = pow(max(dot(reflect(-L, n), V), 0.0), 8.0);
          vec2 g = abs(fract(vUv*vec2(90.0, 18.0)) - 0.5); float seam = step(0.46, max(g.x, g.y));
          vec3 c = vec3(0.55,0.6,0.7)*(0.08 + 0.5*fres) + vec3(1.0,0.8,0.5)*spec*1.6 + vec3(1.0,0.7,0.3)*seam*0.25;
          gl_FragColor = vec4(c, 0.55 + 0.4*fres); }`,
    }));
    mirror.rotation.z = Math.PI / 2; // cap faces −x
    const arrow = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 6, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.5, 3) }));
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.4, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.5, 3) }));
    tip.position.y = 3.6;
    arrow.add(shaft, tip);
    arrow.rotation.z = Math.PI / 2;
    arrow.position.set(-36, 0, 0);
    const tl = textSprite('THRUST → the Sun drifts toward the mirror', '#8ff3ff', 1.1);
    tl.position.set(-36, 2.5, 0);
    const shk = new THREE.Group();
    shk.add(mirror, arrow, tl);
    scene.add(shk);

    // HUD
    let lf = Math.log10(parseFloat(ctx.params.cov ?? '0.05'));
    const gauge = kGauge(ctx);
    ctx.hud.section('Swarm');
    const covS = ctx.hud.slider('Coverage fraction f (log)', { min: -6, max: 0, step: 0.01, value: lf, fmt: (v) => { const f = Math.pow(10, v); return f >= 0.01 ? (f * 100).toFixed(1) + '%' : f.toExponential(1); } }, (v) => { lf = v; ctx.setParam('cov', Math.pow(10, v).toPrecision(3)); });
    const pw = ctx.hud.readout('Captured power', 'big');
    const kr = ctx.hud.readout('Kardashev K');
    const area = ctx.hud.readout('Collectors (1 km² each)');
    const mass = ctx.hud.readout('Mass at 1 kg/m²');
    let showLift = ctx.params.lift !== '0';
    let showShk = ctx.params.shk !== '0';
    ctx.hud.toggle('Star-lifting plume', showLift, (v) => { showLift = v; ctx.setParam('lift', v ? null : 0); });
    ctx.hud.toggle('Shkadov thruster', showShk, (v) => { showShk = v; ctx.setParam('shk', v ? null : 0); });
    ctx.hud.section('Dyson swarm builder (time-lapse)');
    let building = false;
    let year = 0;
    let td = 12;
    const yr = ctx.hud.readout('Construction year', 'big');
    const mined = ctx.hud.readout('Mercury mined');
    ctx.hud.slider('Factory doubling time', { min: 4, max: 40, step: 1, value: td, fmt: (v) => v + ' yr' }, (v) => (td = v));
    const bBtn = ctx.hud.button('▶ Build over centuries', () => {
      building = !building;
      if (building && Math.pow(10, lf) >= 0.999) year = 0;
      if (building && year === 0) lf = -9;
      bBtn.textContent = building ? '❚❚ Pause construction' : '▶ Build over centuries';
    });
    ctx.hud.note('Self-replicating factories on Mercury double the swarm every few years: from one collector to a full swarm in a few centuries, at the cost of most of a planet.');
    const a = shkadovAccel(0.5);
    const tG = 3.156e16;
    ctx.hud.note(`Shkadov (mirror reflecting half the light): a = ${a.toExponential(2)} m/s² → after 1 Gyr Δv ≈ ${(a * tG / 1000).toFixed(0)} km/s, distance ≈ ${((0.5 * a * tG * tG) / LY).toFixed(0)} ly.`);
    ctx.camera.position.set(30, 16, 46);
    ctx.controls.target.set(0, 2, 0);
    const N1 = N;

    return {
      scene,
      usesTime: true,
      bloom: { strength: 1.2, radius: 0.6, threshold: 0.75 },
      update(dt, t) {
        if (building) {
          year += dt * td; // one doubling per real second
          lf = Math.min(0, -9 + (year / td) * Math.log10(2));
          covS.set(lf);
          if (lf >= 0) { building = false; bBtn.textContent = '▶ Build over centuries'; }
        }
        const f = Math.pow(10, lf);
        const usedM = Math.min(0.95, (f * 4 * Math.PI * AU * AU) / 3.3e23);
        mercury.scale.setScalar(Math.cbrt(1 - usedM));
        const mL = ((252.25 + (360 * ctx.time.days) / 87.969) * Math.PI) / 180;
        mercury.position.set(Math.cos(mL) * 10.5, 0, -Math.sin(mL) * 10.5);
        yr.set(year > 0 ? `+${year.toFixed(0)} years` : '—');
        mined.set(`${(usedM * 100).toFixed(usedM < 0.01 ? 4 : 1)}%`);
        swarm.count = Math.max(1, Math.min(N1, Math.ceil(f * N1)));
        swU.uTime.value = t;
        flowU.uTime.value = t;
        flowU.uF.value = Math.min(1, Math.pow(f, 0.3));
        sun.u.uTime.value = t;
        (sun.glow.material as THREE.SpriteMaterial).opacity = 1 - 0.85 * f;
        plumeU.uTime.value = t;
        lift.visible = showLift;
        shk.visible = showShk;
        mirU.uTime.value = t;
        const days = ctx.time.days;
        const L = ((100.46 + (360 * days) / 365.256) * Math.PI) / 180;
        earth.group.position.set(Math.cos(L) * 34, 0, -Math.sin(L) * 34);
        earth.update(days, new THREE.Vector3(), t);
        const bp = beamGeo.attributes.position as THREE.BufferAttribute;
        const src = earth.group.position.clone().setLength(16);
        bp.setXYZ(0, src.x, src.y, src.z);
        bp.setXYZ(1, earth.group.position.x, 0, earth.group.position.z);
        bp.needsUpdate = true;
        beam.visible = f > 1e-4;
        const P = swarmPower(f);
        gauge.set(P);
        pw.set(fmtW(P));
        kr.set(kardashevK(P).toFixed(3));
        const A = f * 4 * Math.PI * AU * AU;
        area.set((A / 1e6).toExponential(2));
        mass.set(`${(A / 3.3e23).toPrecision(2)} Mercury masses`);
      },
      scaleExp: () => 11.2 + Math.log10(ctx.camera.position.distanceTo(ctx.controls.target) / 34),
      tourCamera(p) {
        lf = -4 + p * 4;
        const a = 0.4 + p * 1.3;
        const d = 58 - p * 14;
        ctx.camera.position.set(Math.sin(a) * d, 12 + p * 10, Math.cos(a) * d);
        ctx.controls.target.set(0, 2, 0);
      },
    };
  },
};
