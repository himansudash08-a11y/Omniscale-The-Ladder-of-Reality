import * as THREE from 'three';
import type { LevelDef } from '../../core/types';
import { starfield, Earth, rng } from '../../scenes/common';

const SIZE = 40;
function height(x: number, z: number, t: number): number {
  const r2 = x * x + z * z;
  return -3.2 * Math.exp(-r2 / 30) + 0.18 * Math.sin(x * 0.35 + t * 0.6) * Math.cos(z * 0.3 - t * 0.4);
}

export const A5: LevelDef = {
  key: 'a5',
  wing: 'a',
  short: '5',
  title: '5D · Kaluza–Klein',
  subtitle: 'A tiny curled-up circle at every point of space — and motion around it looks like electric charge.',
  tags: ['MODEL'],
  tagNote: 'Real 1920s theory (Kaluza 1921, Klein 1926). Toy rendering; no extra dimension has been detected.',
  body: `<h3>A fifth dimension, rolled up</h3>
    <p>Theodor Kaluza wrote Einstein’s general relativity in <b>five</b> dimensions and found that the extra equations were exactly <b>Maxwell’s equations of electromagnetism</b>. Oskar Klein explained why we don’t see the fifth direction: it is curled into a circle of radius <b>R</b> perhaps ~10⁻³⁵ m.</p>
    <p>Each sheet point carries such a circle (magnified here — use the slider). A particle’s <b>momentum around the circle is quantised</b> (a whole number n of wavelengths must fit), and in 4D it shows up as <b>electric charge q ∝ n</b>. Clockwise = negative, anticlockwise = positive, no winding = neutral.</p>
    <div class="eq">p₅ = n ħ / R   ⟹   q = n·e₀ ,   m ≳ |n| ħ /(R c)</div>
    <p>The featured particle moves through space while winding around the circle: its path is a <b>helix</b> whose twist is its charge.</p>
    <p><b>Status:</b> the simple theory fails (it predicts charged particles ~10¹⁹ GeV heavy, far from the electron). But compact extra dimensions survive in string theory. Experiments test gravity down to ~50 µm with no deviation.</p>`,
  scale: 7.5,
  create(ctx) {
    const scene = new THREE.Scene();
    scene.add(starfield(ctx.q.stars, 6000, 5));
    const sunPos = new THREE.Vector3(400, 160, -300);
    // spatial sheet
    const sheetU = { uTime: { value: 0 } };
    const sheetGeo = new THREE.PlaneGeometry(SIZE, SIZE, ctx.q.seg(140), ctx.q.seg(140));
    sheetGeo.rotateX(-Math.PI / 2);
    const sheet = new THREE.Mesh(sheetGeo, new THREE.ShaderMaterial({
      uniforms: sheetU,
      vertexShader: `uniform float uTime; varying vec3 vP;
        void main(){ vec3 p = position; float r2 = dot(p.xz,p.xz);
          p.y = -3.2*exp(-r2/30.0) + 0.18*sin(p.x*0.35+uTime*0.6)*cos(p.z*0.3-uTime*0.4);
          vP = p; gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.0); }`,
      fragmentShader: `uniform float uTime; varying vec3 vP;
        void main(){ vec2 g = abs(fract(vP.xz/1.25 + 0.5) - 0.5); vec2 fw = fwidth(vP.xz/1.25);
          float line = 1.0 - min(smoothstep(0.0, fw.x*1.5, g.x), smoothstep(0.0, fw.y*1.5, g.y));
          float r = length(vP.xz); float edge = smoothstep(20.0, 12.0, r);
          float well = smoothstep(0.0, -3.2, vP.y);
          vec3 c = mix(vec3(0.15,0.55,1.0), vec3(0.65,0.35,1.0), well);
          float a = (0.06 + line*0.75)*edge;
          gl_FragColor = vec4(c*a*1.6, a); }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    }));
    scene.add(sheet);

    // earth sitting in its gravity well
    const earth = new Earth({ radius: 2.2, seg: 96 });
    earth.group.position.set(0, 0.2, 0);
    scene.add(earth.group);

    // a tiny circle at every point
    const N = ctx.q.test ? 9 : 17;
    const count = N * N;
    const ringU = { uTime: { value: 0 } };
    const ringGeo = new THREE.TorusGeometry(1, 0.03, 6, 48);
    const rings = new THREE.InstancedMesh(ringGeo, new THREE.ShaderMaterial({
      uniforms: ringU,
      vertexShader: `attribute float aSeed; varying float vA; varying float vS;
        void main(){ vA = atan(position.y, position.x); vS = aSeed; gl_Position = projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform float uTime; varying float vA; varying float vS;
        void main(){ float flow = pow(0.5+0.5*sin(vA*3.0 - uTime*2.0*(vS-0.5)*4.0), 4.0);
          gl_FragColor = vec4(vec3(0.55,0.4,1.0)*(0.5+2.2*flow), 1.0); }`,
    }), count);
    const seeds = new Float32Array(count);
    const R = rng(5);
    const pts: { x: number; z: number; n: number; ph: number }[] = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const x = ((i + 0.5) / N - 0.5) * SIZE * 0.85;
      const z = ((j + 0.5) / N - 0.5) * SIZE * 0.85;
      const n = Math.round((R() - 0.5) * 4.4);
      pts.push({ x, z, n, ph: R() * 6.28 });
      seeds[pts.length - 1] = R();
    }
    ringGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    scene.add(rings);
    const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), count);
    const cPos = new THREE.Color(3.2, 1.4, 0.35);
    const cNeg = new THREE.Color(0.3, 1.8, 3.2);
    const cNeu = new THREE.Color(0.8, 0.8, 0.9);
    pts.forEach((p, i) => beads.setColorAt(i, p.n > 0 ? cPos : p.n < 0 ? cNeg : cNeu));
    scene.add(beads);

    // featured particle: helix through space × circle
    const TRAIL = 500;
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL * 3), 3));
    const trailCol = new Float32Array(TRAIL * 3);
    trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 3));
    const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true }));
    trail.frustumCulled = false;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const headRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 8, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 2, 2.5) }));
    scene.add(trail, head, headRing);

    let zoom = parseFloat(ctx.params.zoom ?? '0.75');
    let charge = parseInt(ctx.params.n ?? '1');
    ctx.hud.section('Extra dimension');
    ctx.hud.slider('Magnify the circle (R ≈ 10⁻³⁵ m → visible)', { min: 0, max: 1, step: 0.01, value: zoom, fmt: (v) => (v < 0.05 ? 'invisible' : '×10^' + (35 * v + 1).toFixed(0)) }, (v) => { zoom = v; ctx.setParam('zoom', v.toFixed(2)); });
    ctx.hud.slider('Featured particle: winding number n', { min: -3, max: 3, step: 1, value: charge, fmt: (v) => (v > 0 ? '+' : '') + v }, (v) => { charge = v; ctx.setParam('n', v); });
    const qr = ctx.hud.readout('Electric charge seen in 4D', 'big');
    const mr = ctx.hud.readout('Kaluza–Klein mass (R = ℓ_P)');
    ctx.hud.note('Bead colours: <span style="color:#ffb060">● positive</span> · <span style="color:#60d0ff">● negative</span> · <span style="color:#ccc">● neutral</span> — all charges are whole multiples, as observed in nature.');

    ctx.camera.position.set(0, 12, 26);
    ctx.controls.target.set(0, -1, 0);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    const v = new THREE.Vector3();
    let travel = 0;
    let phase = 0;

    return {
      scene,
      bloom: { strength: 1.15, radius: 0.5, threshold: 0.55 },
      update(dt, t) {
        sheetU.uTime.value = t;
        ringU.uTime.value = t;
        earth.update(ctx.time.days, sunPos, t);
        const rs = 0.03 + 0.62 * zoom * zoom;
        pts.forEach((p, i) => {
          const y = height(p.x, p.z, t) + rs + 0.05;
          q.setFromAxisAngle(v.set(0, 1, 0), Math.atan2(p.x, p.z) + Math.PI / 2);
          m4.compose(v.set(p.x, y, p.z), q, sc.setScalar(rs));
          rings.setMatrixAt(i, m4);
          const a = p.ph + t * (p.n === 0 ? 0 : p.n) * 1.6;
          const local = new THREE.Vector3(Math.cos(a) * rs, Math.sin(a) * rs, 0).applyQuaternion(q);
          m4.compose(local.add(v.set(p.x, y, p.z)), q, sc.setScalar(p.n === 0 ? 0.6 : 1));
          beads.setMatrixAt(i, m4);
        });
        rings.instanceMatrix.needsUpdate = true;
        beads.instanceMatrix.needsUpdate = true;
        // featured particle
        travel += dt * 2.2;
        phase += dt * charge * 3.2;
        const span = 30;
        const R2 = Math.max(rs * 1.6, 0.35);
        const col = charge > 0 ? cPos : charge < 0 ? cNeg : cNeu;
        const pos = trailGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < TRAIL; i++) {
          const back = (i / TRAIL) * 14;
          const xx = ((travel - back) % span + span) % span - span / 2;
          const zz = 6 * Math.sin((travel - back) * 0.12);
          const ph = phase - back * charge * (3.2 / 2.2);
          const yy = height(xx, zz, t) + R2 + 0.2;
          pos.setXYZ(i, xx, yy + Math.sin(ph) * R2, zz + Math.cos(ph) * R2);
          const f = 1 - i / TRAIL;
          trailCol.set([col.r * f, col.g * f, col.b * f], i * 3);
        }
        pos.needsUpdate = true;
        trailGeo.attributes.color.needsUpdate = true;
        head.position.set(pos.getX(0), pos.getY(0), pos.getZ(0));
        (head.material as THREE.MeshBasicMaterial).color.copy(col).multiplyScalar(1.4);
        const hx = pos.getX(0), hz = pos.getZ(0);
        headRing.position.set(hx, height(hx, 6 * Math.sin(travel * 0.12), t) + R2 + 0.2, 6 * Math.sin(travel * 0.12));
        headRing.scale.setScalar(R2);
        headRing.rotation.set(0, Math.PI / 2, 0);
        qr.set(charge === 0 ? '0 (neutral)' : `${charge > 0 ? '+' : ''}${charge} e₀`);
        mr.set(charge === 0 ? '0 (zero mode)' : `≈ ${(Math.abs(charge) * 1.2).toFixed(1)}×10¹⁹ GeV/c²`);
      },
      scaleExp: () => 7.6 - zoom * 41.5,
      tourCamera(p) {
        zoom = Math.min(1, p * 1.6);
        charge = p < 0.5 ? 1 : -2;
        const a = p * 1.4 - 0.4;
        ctx.camera.position.set(Math.sin(a) * 24, 9 + p * 4, Math.cos(a) * 24);
        ctx.controls.target.set(0, -1, 0);
      },
    };
  },
};
