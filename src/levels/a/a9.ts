import * as THREE from 'three';
import type { LevelDef } from '../../core/types';
import { starfield, rng, textSprite, glowSprite } from '../../scenes/common';

const RMIN = 0.3, RMAX = 4, PMAX = 1.6;
const X = (r: number) => (r - 2) * 6;
const Z = (p: number) => p * 6;
const Y = (h: number) => Math.max(-1.3, Math.min(1.6, h)) * 5;
/** Effective 1D Hamiltonian of Kepler motion, units GM = 1, Earth's orbit r = 1. */
export const H = (r: number, p: number, L: number) => (p * p) / 2 + (L * L) / (2 * r * r) - 1 / r;

export const A9: LevelDef = {
  key: 'a9',
  wing: 'a',
  short: '9',
  title: '9D · Phase space of initial conditions',
  subtitle: 'Every possible starting state of a planet is a point; physics is a flow across this landscape.',
  tags: ['MODEL'],
  tagNote: 'Real Hamiltonian mechanics; we show a 2D slice of the true 6N-dimensional phase space. “9th dimension” is a framing.',
  body: `<h3>All possible beginnings</h3>
    <p>A planet’s state is its position and momentum. The space of <b>all</b> such states — <b>phase space</b> — holds every possible history of the Solar System. For N bodies it has 6N dimensions; we slice it to the two that matter for an orbit around the Sun: distance <b>r</b> and radial momentum <b>p</b> (at fixed angular momentum L).</p>
    <div class="eq">H(r, p) = p²/2 + L²/(2r²) − GM/r</div>
    <p>Height is energy. Physics is <b>Hamiltonian flow</b>: each state slides along its contour of constant energy. <span style="color:#6fe3ff">Closed loops (H&lt;0)</span> are bound orbits — ellipses. <span style="color:#ffb35a">Open curves (H&gt;0)</span> escape the Sun forever. The bright line H = 0 is the parabolic separatrix.</p>
    <p>Earth (e = 0.0167) traces a tiny loop near the bottom of the well. Change L to reshape the whole landscape.</p>`,
  scale: 11.5,
  create(ctx) {
    const scene = new THREE.Scene();
    scene.add(starfield(ctx.q.stars, 6000, 9));
    let L = parseFloat(ctx.params.L ?? '1');
    const NR = ctx.q.test ? 80 : 180, NP = ctx.q.test ? 50 : 110;
    const geo = new THREE.PlaneGeometry(1, 1, NR, NP);
    const hAttr = new THREE.Float32BufferAttribute(new Float32Array((NR + 1) * (NP + 1)), 1);
    geo.setAttribute('aH', hAttr);
    const rebuild = () => {
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let j = 0; j <= NP; j++) for (let i = 0; i <= NR; i++) {
        const k = j * (NR + 1) + i;
        const r = RMIN + ((RMAX - RMIN) * i) / NR;
        const p = -PMAX + (2 * PMAX * j) / NP;
        const h = H(r, p, L);
        pos.setXYZ(k, X(r), Y(h), Z(p));
        hAttr.setX(k, h);
      }
      pos.needsUpdate = true;
      hAttr.needsUpdate = true;
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
    };
    rebuild();
    const surfU = { uTime: { value: 0 } };
    const surf = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: surfU, side: THREE.DoubleSide, transparent: true, depthWrite: false,
      vertexShader: `attribute float aH; varying float vH; varying vec3 vN; varying vec3 vW; void main(){ vH = aH; vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform float uTime; varying float vH; varying vec3 vN; varying vec3 vW;
        void main(){ float h = vH; float f = fract(h*8.0); float w = fwidth(h*8.0);
          float contour = 1.0 - smoothstep(0.0, w*1.5, min(f, 1.0-f));
          float sep = 1.0 - smoothstep(0.0, fwidth(h)*2.0, abs(h));
          vec3 bound = mix(vec3(0.0,0.25,0.5), vec3(0.2,0.85,1.0), clamp(1.0+h, 0.0, 1.0));
          vec3 free = mix(vec3(1.0,0.6,0.2), vec3(0.6,0.15,0.05), clamp(h, 0.0, 1.0));
          vec3 c = h < 0.0 ? bound : free;
          float shade = 0.35 + 0.65*abs(dot(normalize(vN), normalize(vec3(0.3,1.0,0.2))));
          vec3 col = c*shade*0.45 + c*contour*1.2 + vec3(1.0,0.95,0.8)*sep*2.5;
          gl_FragColor = vec4(col, 0.55 + contour*0.4 + sep*0.4); }`,
    }));
    scene.add(surf);
    // flow particles
    const N = ctx.q.n(420);
    const R = rng(9);
    const parts = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshBasicMaterial(), N);
    const st: { r: number; p: number }[] = [];
    const spawn = (i: number) => {
      st[i] = { r: RMIN + 0.2 + R() * (RMAX - RMIN - 0.4), p: (R() - 0.5) * 2 * PMAX * 0.9 };
    };
    for (let i = 0; i < N; i++) spawn(i);
    scene.add(parts);
    // Earth's loop
    const eL = Math.sqrt(1 - 0.0167 * 0.0167);
    const earth = { r: 1 - 0.0167, p: 0 };
    const eMesh = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2, 3) }));
    const eGlow = glowSprite(0x66e0ff, 2.5, 1.2);
    const eLabel = textSprite('EARTH (e = 0.0167)', '#8ff3ff', 0.8);
    eLabel.position.y = 1.2;
    eMesh.add(eGlow, eLabel);
    scene.add(eMesh);
    const axR = textSprite('distance r →', '#9fb0d0', 0.9);
    axR.position.set(X(3.6), -7, Z(-1.9));
    const axP = textSprite('radial momentum p →', '#9fb0d0', 0.9);
    axP.position.set(X(0.2), -7, Z(1.2));
    const axH = textSprite('energy H ↑', '#9fb0d0', 0.9);
    axH.position.set(X(0.1), 8, Z(-1.6));
    scene.add(axR, axP, axH);

    ctx.hud.section('Slice');
    ctx.hud.slider('Angular momentum L', { min: 0.5, max: 1.5, step: 0.01, value: L, fmt: (v) => v.toFixed(2) + (Math.abs(v - 1) < 0.005 ? ' (Earth)' : '') }, (v) => { L = v; ctx.setParam('L', v.toFixed(2)); rebuild(); });
    const rb = ctx.hud.readout('Bound / escaping states');
    ctx.hud.note('Liouville’s theorem: the flow preserves phase-space volume — a blob of initial conditions deforms but never shrinks.');
    ctx.camera.position.set(14, 16, 22);
    ctx.controls.target.set(0, -2, 0);
    const m4 = new THREE.Matrix4();
    const cB = new THREE.Color(0.4, 1.6, 2.4), cF = new THREE.Color(2.6, 1.2, 0.3);
    const step = (s: { r: number; p: number }, Lv: number, h: number) => {
      // leapfrog (symplectic)
      const f = (r: number) => (Lv * Lv) / (r * r * r) - 1 / (r * r);
      s.p += 0.5 * h * f(s.r);
      s.r += h * s.p;
      s.p += 0.5 * h * f(Math.max(s.r, 0.05));
    };

    return {
      scene,
      bloom: { strength: 0.9, radius: 0.5, threshold: 0.6 },
      update(dt, t) {
        surfU.uTime.value = t;
        const h = Math.min(dt, 0.05) / 4;
        let bound = 0;
        for (let i = 0; i < N; i++) {
          const s = st[i];
          for (let k = 0; k < 4; k++) step(s, L, h * 2.2);
          if (s.r < RMIN || s.r > RMAX || Math.abs(s.p) > PMAX) spawn(i);
          const e = H(s.r, s.p, L);
          if (e < 0) bound++;
          m4.makeTranslation(X(s.r), Y(e) + 0.12, Z(s.p));
          parts.setMatrixAt(i, m4);
          parts.setColorAt(i, e < 0 ? cB : cF);
        }
        parts.instanceMatrix.needsUpdate = true;
        if (parts.instanceColor) parts.instanceColor.needsUpdate = true;
        for (let k = 0; k < 8; k++) step(earth, eL, (Math.min(dt, 0.05) / 8) * 2.2);
        eMesh.visible = Math.abs(L - 1) < 0.02;
        eMesh.position.set(X(earth.r), Y(H(earth.r, earth.p, eL)) + 0.3, Z(earth.p));
        rb.set(`${bound} / ${N - bound}`);
      },
      scaleExp: () => 11.2 + Math.log10(ctx.camera.position.distanceTo(ctx.controls.target) / 12),
      tourCamera(p) {
        const a = 0.5 + p * 1.4;
        ctx.camera.position.set(Math.cos(a) * 26, 14 - p * 4, Math.sin(a) * 26);
        ctx.controls.target.set(0, -2, 0);
      },
    };
  },
};
