import * as THREE from 'three';
import type { LevelDef } from '../../core/types';
import { NOISE } from '../../core/glsl';
import { DEFINES, glowSprite, rng, starfield, textSprite } from '../../scenes/common';
import { kardashevK, MILKY_WAY_W, fmtW, expansionYears } from '../../physics/kardashev';
import { kGauge } from './ui';

/** Generate a two-armed logarithmic-spiral galaxy. 1 display unit = 1,000 ly. */
function galaxy(N: number, seed: number) {
  const R = rng(seed);
  const gauss = () => { let s = 0; for (let i = 0; i < 4; i++) s += R(); return (s - 2) / 0.58; };
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const size = new Float32Array(N);
  const c = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const bulge = R() < 0.16;
    let x: number, y: number, z: number;
    if (bulge) {
      const r = -Math.log(1 - R() * 0.98) * 2.6;
      const th = R() * Math.PI * 2, ph = Math.acos(2 * R() - 1);
      x = r * Math.sin(ph) * Math.cos(th); y = r * Math.cos(ph) * 0.55; z = r * Math.sin(ph) * Math.sin(th);
      c.setHSL(0.09 + R() * 0.04, 0.7, 0.62 + R() * 0.2);
    } else {
      const r = Math.min(52, 2 + -Math.log(1 - R() * 0.995) * 11);
      const arm = R() < 0.7 ? (R() < 0.5 ? 0 : Math.PI) : (R() < 0.5 ? Math.PI / 2 : -Math.PI / 2);
      const th = arm + Math.log(r) / Math.tan((13 * Math.PI) / 180) + gauss() * (0.22 + 6 / (r + 8));
      x = r * Math.cos(th); z = r * Math.sin(th); y = gauss() * (0.25 + 0.6 * Math.exp(-r / 8));
      const inArm = Math.abs(gauss()) < 0.8;
      c.setHSL(inArm ? 0.58 + R() * 0.06 : 0.1 + R() * 0.05, inArm ? 0.55 : 0.5, 0.6 + R() * 0.25);
    }
    pos.set([x, y, z], i * 3);
    col.set([c.r, c.g, c.b], i * 3);
    size[i] = 0.6 + Math.pow(R(), 8) * 5;
  }
  return { pos, col, size };
}

export const B3: LevelDef = {
  key: 'b3',
  wing: 'b',
  short: 'III',
  title: 'Type III · A galactic civilisation',
  subtitle: 'Harvesting the light of a galaxy: ~10³⁶–10³⁷ W. A wave of Dyson swarms spreads from the Sun.',
  tags: ['REAL', 'SPECULATIVE'],
  tagNote: 'Galaxy structure, luminosity, infrared waste heat & travel times: REAL physics. The civilisation: SPECULATIVE.',
  body: `<h3>Englobing the galaxy</h3>
    <p>The Milky Way shines with roughly <b>2.5×10¹⁰ L☉ ≈ 10³⁷ W</b> from 100–400 billion stars across 100,000 light-years. A Type III civilisation would capture a large fraction of it.</p>
    <p>Slide the <b>fraction harvested</b>: Dyson swarms spread outward from our Sun, nearest stars first. In visible light those stars <b>vanish</b>; switch to <b>infrared</b> and they <b>glow with waste heat</b> — energy can be used, but never destroyed, and must leave as ~300 K infrared radiation.</p>
    <div class="eq">t ≈ D / v  +  (D / hop) · pause</div>
    <p>Even at 0.1 c, crossing the galaxy takes about a million years — a blink against its 13-billion-year age. That is why the absence of visible Type III civilisations (the <b>Great Silence</b>) is a real puzzle.</p>`,
  scale: 20.9,
  create(ctx) {
    const scene = new THREE.Scene();
    scene.add(starfield(ctx.q.stars / 2, 6000, 33));
    const N = ctx.q.test ? 30000 : ctx.q.low ? 80000 : 140000;
    const g = galaxy(N, 3);
    const sunPos = new THREE.Vector3(26 * Math.cos(2.2), 0.1, 26 * Math.sin(2.2));
    // rank stars by distance from the Sun
    const d = new Float32Array(N);
    for (let i = 0; i < N; i++) d[i] = Math.hypot(g.pos[i * 3] - sunPos.x, g.pos[i * 3 + 1] - sunPos.y, g.pos[i * 3 + 2] - sunPos.z);
    const order = Array.from({ length: N }, (_, i) => i).sort((a, b) => d[a] - d[b]);
    const rank = new Float32Array(N);
    order.forEach((idx, k) => (rank[idx] = k / N));
    const sortedD = order.map((i) => d[i]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(g.pos, 3));
    geo.setAttribute('aCol', new THREE.BufferAttribute(g.col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(g.size, 1));
    geo.setAttribute('aRank', new THREE.BufferAttribute(rank, 1));
    const su = { uF: { value: 0.05 }, uIR: { value: 0 }, uPR: { value: ctx.q.pixelRatio }, uTime: { value: 0 } };
    const stars = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: su, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float aRank; attribute vec3 aCol; attribute float aSize; uniform float uF, uIR, uPR, uTime; varying vec3 vC;
        void main(){ float h = step(aRank, uF);
          float edge = smoothstep(uF - 0.004, uF, aRank)*h;
          vec3 vis = aCol*mix(1.0, 0.1, h) + vec3(0.3,0.06,0.0)*h + vec3(1.0,0.8,0.4)*edge*2.0;
          vec3 ir = mix(aCol*0.07, vec3(1.7,0.42,0.1)*(0.8+0.2*sin(uTime + aRank*900.0)), h);
          vC = mix(vis, ir, uIR);
          vec4 mv = modelViewMatrix*vec4(position,1.0);
          gl_PointSize = min(14.0, aSize*uPR*(70.0/-mv.z)*mix(1.0, 1.0+1.2*h, uIR));
          gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `varying vec3 vC; void main(){ float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, r); gl_FragColor = vec4(vC*a, a); }`,
    }));
    stars.frustumCulled = false;
    scene.add(stars);
    // solid bulge with glow
    const bulgeU = { uIR: su.uIR };
    const bulge = new THREE.Mesh(new THREE.SphereGeometry(3.2, 48, 24), new THREE.ShaderMaterial({
      uniforms: bulgeU,
      vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform float uIR; varying vec3 vN; varying vec3 vW; void main(){ float m = abs(dot(normalize(vN), normalize(cameraPosition - vW)));
        gl_FragColor = vec4(mix(vec3(2.2,1.6,0.9), vec3(0.4,0.15,0.05), uIR)*pow(m, 1.5), 1.0); }`,
    }));
    bulge.scale.set(1, 0.6, 1);
    const bglow = glowSprite(0xffc58a, 34, 0.9);
    scene.add(bulge, bglow);
    // dust lanes
    const dustU = { uTime: { value: 0 }, uIR: su.uIR };
    const dust = new THREE.Mesh(new THREE.CircleGeometry(50, 128), new THREE.ShaderMaterial({
      defines: DEFINES(), uniforms: dustU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: NOISE + `uniform float uIR; varying vec2 vP; void main(){ float r = length(vP); float th = atan(vP.y, vP.x);
        float arm = pow(abs(sin(th - log(max(r,1.0))/tan(0.227) + 0.35)), 6.0);
        float n = fbm(vec3(vP*0.15, 1.0));
        float a = arm*smoothstep(0.0, 0.6, n+0.3)*smoothstep(48.0, 20.0, r)*smoothstep(3.0, 8.0, r)*0.55*(1.0-uIR);
        gl_FragColor = vec4(vec3(0.06,0.03,0.015), a); }`,
    }));
    dust.rotation.x = -Math.PI / 2;
    dust.renderOrder = 2;
    scene.add(dust);
    // Sun marker + colonisation front
    const mark = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.5, 1.5), side: THREE.DoubleSide }));
    mark.rotation.x = -Math.PI / 2;
    mark.position.copy(sunPos);
    const sl = textSprite('SUN · start of the wave', '#8fffc8', 1.4);
    sl.position.copy(sunPos).add(new THREE.Vector3(0, 2.2, 0));
    scene.add(mark, sl);
    const frontU = { uTime: { value: 0 } };
    const front = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), new THREE.ShaderMaterial({
      uniforms: frontU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform float uTime; varying vec3 vN; varying vec3 vW; void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vW))), 3.0);
        gl_FragColor = vec4(vec3(1.0,0.6,0.2)*f*(0.5+0.2*sin(uTime*2.0)), 1.0); }`,
    }));
    front.position.copy(sunPos);
    scene.add(front);

    // HUD
    let f = parseFloat(ctx.params.f ?? '0.05');
    let ir = ctx.params.ir === '1';
    let v = 0.1, pause = 0;
    const gauge = kGauge(ctx);
    ctx.hud.section('Harvest');
    ctx.hud.slider('Fraction of stars harvested', { min: 0, max: 1, step: 0.001, value: f, fmt: (x) => (x * 100).toFixed(1) + '%' }, (x) => { f = x; ctx.setParam('f', x.toFixed(3)); });
    ctx.hud.toggle('Infrared view (waste heat)', ir, (x) => { ir = x; ctx.setParam('ir', x ? 1 : null); });
    const pw = ctx.hud.readout('Captured power', 'big');
    const kk = ctx.hud.readout('Kardashev K');
    const ns = ctx.hud.readout('Stars englobed (of ~2×10¹¹)');
    ctx.hud.section('Expansion-time calculator');
    const reach = ctx.hud.readout('Wavefront radius');
    const tt = ctx.hud.readout('Time to get there', 'big');
    const full = ctx.hud.readout('Time for whole galaxy');
    ctx.hud.slider('Probe speed', { min: 0.01, max: 0.5, step: 0.01, value: v, fmt: (x) => x.toFixed(2) + ' c' }, (x) => (v = x));
    ctx.hud.slider('Pause to build per 10 ly hop', { min: 0, max: 2000, step: 10, value: pause, fmt: (x) => x.toFixed(0) + ' yr' }, (x) => (pause = x));
    ctx.hud.button('Open the Great Silence overlay', () => ctx.hud.onNav?.('bsilence'));
    ctx.camera.position.set(-30, 52, 70);
    ctx.controls.target.set(0, 0, 0);
    const fmtY = (y: number) => (y >= 1e6 ? (y / 1e6).toFixed(2) + ' million yr' : y.toFixed(0) + ' yr');

    return {
      scene,
      bloom: { strength: 1.1, radius: 0.6, threshold: 0.4 },
      update(dt, t) {
        su.uF.value = f;
        su.uIR.value += ((ir ? 1 : 0) - su.uIR.value) * Math.min(1, dt * 3);
        su.uTime.value = t;
        frontU.uTime.value = t;
        dustU.uTime.value = t;
        (bglow.material as THREE.SpriteMaterial).opacity = 1 - 0.8 * su.uIR.value;
        const rf = f <= 0 ? 0.01 : sortedD[Math.min(N - 1, Math.floor(f * N))];
        front.scale.setScalar(Math.max(0.01, rf));
        front.visible = f > 0;
        stars.rotation.y = dust.rotation.z = 0;
        const P = Math.max(f * MILKY_WAY_W, 3.828e26);
        gauge.set(P);
        pw.set(fmtW(P));
        kk.set(kardashevK(P).toFixed(3));
        ns.set((f * 2e11).toExponential(2));
        reach.set(`${(rf * 1000).toFixed(0)} ly`);
        tt.set(fmtY(expansionYears(rf * 1000, v, 10, pause)));
        full.set(fmtY(expansionYears(sortedD[N - 1] * 1000, v, 10, pause)));
      },
      scaleExp: () => 20.9 + Math.log10(ctx.camera.position.distanceTo(ctx.controls.target) / 90),
      tourCamera(p) {
        f = Math.min(1, p * p * 1.3);
        ir = p > 0.6;
        const a = 1.9 + p * 1.2;
        const dd = 95 - p * 25;
        ctx.camera.position.set(Math.cos(a) * dd, 40 + p * 15, Math.sin(a) * dd);
        ctx.controls.target.set(0, 0, 0);
      },
    };
  },
};
