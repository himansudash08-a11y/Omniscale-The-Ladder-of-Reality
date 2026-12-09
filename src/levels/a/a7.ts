import * as THREE from 'three';
import type { LevelDef } from '../../core/types';
import { Earth, starfield, rng, textSprite, glowSprite } from '../../scenes/common';

interface Seg { a: THREE.Vector3; b: THREE.Vector3; depth: number; hue: number }

function grow(depth: number, seed: number): { segs: Seg[]; tips: Seg[] } {
  const R = rng(seed);
  const segs: Seg[] = [];
  const tips: Seg[] = [];
  const rec = (a: THREE.Vector3, dir: THREE.Vector3, len: number, d: number, hue: number) => {
    const b = a.clone().addScaledVector(dir, len);
    const s = { a, b, depth: d, hue };
    segs.push(s);
    if (d >= depth) { tips.push(s); return; }
    const side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(R() - 0.5, 0, R() - 0.5)).normalize();
    for (const k of [-1, 1]) {
      const nd = dir.clone().applyAxisAngle(side, k * (0.38 + R() * 0.2)).applyAxisAngle(dir, R() * 1.2).normalize();
      nd.y = Math.max(nd.y, 0.45);
      rec(b, nd.normalize(), len * (0.78 + R() * 0.08), d + 1, hue + k * Math.pow(0.5, d + 1) * 0.5);
    }
  };
  rec(new THREE.Vector3(0, -10, 0), new THREE.Vector3(0, 1, 0), 4.2, 0, 0.5);
  return { segs, tips };
}

export const A7: LevelDef = {
  key: 'a7',
  wing: 'a',
  short: '7',
  title: '7D · Branching histories',
  subtitle: 'A popular framing: a “7th dimension” in which every possible history branches from each event.',
  tags: ['SPECULATIVE'],
  tagNote: 'Pop-science framing. Many-Worlds is a real interpretation of quantum mechanics but is untested and not a “dimension”.',
  body: `<h3>Every outcome, somewhere?</h3>
    <p>Hugh Everett’s 1957 <b>Many-Worlds interpretation</b> says the quantum wavefunction never collapses: when a measurement has several outcomes, the universe <b>decoheres</b> into branches that no longer interact. Each glowing tip here is one such branch of Earth’s history, starting from a single event at the root.</p>
    <p>Careful with the picture:</p>
    <p>• Branching is driven by <b>quantum decoherence</b>, not by human decisions or choices.<br>• Branches are not places you can travel to, and they don’t sit in a spatial “7th dimension”; calling it one is a popular-science metaphor, not part of M-theory.<br>• Many-Worlds makes the same predictions as other interpretations, so <b>no experiment</b> can currently tell them apart.</p>
    <div class="eq">|ψ⟩ = α|world A⟩ + β|world B⟩   (probabilities |α|², |β|²)</div>`,
  scale: 7,
  create(ctx) {
    const scene = new THREE.Scene();
    scene.add(starfield(ctx.q.stars, 6000, 7));
    let depth = Math.max(3, Math.min(8, parseInt(ctx.params.depth ?? '7') || 7));
    if (ctx.q.test) depth = Math.min(depth, 6);
    const root = new Earth({ radius: 1.4, seg: 64 });
    root.group.position.set(0, -11.4, 0);
    scene.add(root.group);
    const lbl = textSprite('ONE EVENT (a quantum measurement)', '#ff9ae6', 0.8);
    lbl.position.set(0, -5.2, 0);
    scene.add(lbl, glowSprite(0xff66cc, 3, 1.5).translateY(-5.8));
    const u = { uTime: { value: 0 }, uGrow: { value: 0 }, uMax: { value: depth } };
    const branchMat = new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: `attribute float aDepth; attribute float aHue; varying float vY; varying float vD; varying float vH;
        void main(){ vY = position.y + 0.5; vD = aDepth; vH = aHue; gl_Position = projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform float uTime, uGrow, uMax; varying float vY; varying float vD; varying float vH;
        vec3 hue(float h){ return 0.5+0.5*cos(6.2831*(h + vec3(0.0,0.33,0.67))); }
        void main(){ float prog = uGrow*(uMax+1.0) - vD; if (vY > prog) discard;
          float pulse = pow(0.5+0.5*sin((vY + vD)*9.0 - uTime*5.0), 10.0);
          vec3 c = mix(vec3(1.0,0.5,0.9), hue(vH), clamp(vD/uMax,0.0,1.0))*(0.9 + 2.5*pulse);
          gl_FragColor = vec4(c, 1.0); }`,
    });
    const tipMat = new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: `attribute float aHue; varying float vH; varying vec3 vN; varying vec3 vO;
        void main(){ vH = aHue; vO = position; vN = normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform float uGrow; varying float vH; varying vec3 vN; varying vec3 vO;
        vec3 hue(float h){ return 0.5+0.5*cos(6.2831*(h + vec3(0.0,0.33,0.67))); }
        void main(){ if (uGrow < 0.98) discard;
          float land = step(0.15, sin(vO.x*9.0+vH*30.0)*sin(vO.y*7.0)*sin(vO.z*8.0+vH*11.0));
          vec3 base = mix(vec3(0.05,0.15,0.45), hue(vH)*0.8, land);
          float d = max(dot(normalize(vN), normalize(vec3(0.5,0.6,0.6))), 0.0);
          gl_FragColor = vec4(base*(0.2+d*1.4) + hue(vH)*0.4, 1.0); }`,
    });
    let branches: THREE.InstancedMesh | null = null;
    let tips: THREE.InstancedMesh | null = null;
    const build = () => {
      if (branches) { scene.remove(branches, tips!); branches.geometry.dispose(); tips!.geometry.dispose(); }
      const { segs, tips: tp } = grow(depth, 7);
      const geo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
      const dA = new Float32Array(segs.length), hA = new Float32Array(segs.length);
      branches = new THREE.InstancedMesh(geo, branchMat, segs.length);
      const m4 = new THREE.Matrix4();
      const up = new THREE.Vector3(0, 1, 0);
      segs.forEach((s, i) => {
        const d = s.b.clone().sub(s.a);
        const len = d.length();
        const q = new THREE.Quaternion().setFromUnitVectors(up, d.normalize());
        const w = 0.16 * Math.pow(0.8, s.depth);
        m4.compose(s.a.clone().lerp(s.b, 0.5), q, new THREE.Vector3(w, len, w));
        branches!.setMatrixAt(i, m4);
        dA[i] = s.depth;
        hA[i] = s.hue;
      });
      geo.setAttribute('aDepth', new THREE.InstancedBufferAttribute(dA, 1));
      geo.setAttribute('aHue', new THREE.InstancedBufferAttribute(hA, 1));
      const tgeo = new THREE.SphereGeometry(1, 16, 10);
      const th = new Float32Array(tp.length);
      tips = new THREE.InstancedMesh(tgeo, tipMat, tp.length);
      tp.forEach((s, i) => {
        m4.compose(s.b, new THREE.Quaternion(), new THREE.Vector3().setScalar(0.32 * Math.pow(0.9, depth - 3)));
        tips!.setMatrixAt(i, m4);
        th[i] = s.hue;
      });
      tgeo.setAttribute('aHue', new THREE.InstancedBufferAttribute(th, 1));
      scene.add(branches, tips);
      u.uMax.value = depth;
      u.uGrow.value = 0;
      count.set(`${tp.length} histories`);
    };
    const count = ctx.hud.readout('Branches shown', 'big');
    ctx.hud.slider('Number of branchings', { min: 3, max: ctx.q.test ? 6 : 8, step: 1, value: depth, fmt: (v) => `${v} → ${2 ** v} worlds` }, (v) => { depth = v; ctx.setParam('depth', v); build(); });
    ctx.hud.button('Regrow from the root', () => (u.uGrow.value = 0));
    ctx.hud.note('Real quantum branching would be astronomically more prolific: every decoherent interaction, everywhere, all the time.');
    build();
    ctx.camera.position.set(0, 4, 30);
    ctx.controls.target.set(0, 2, 0);
    ctx.controls.autoRotate = true;
    let hold = 0;

    return {
      scene,
      bloom: { strength: 1.1, radius: 0.6, threshold: 0.5 },
      update(dt, t) {
        u.uTime.value = t;
        if (u.uGrow.value < 1) u.uGrow.value = Math.min(1, u.uGrow.value + dt / 12);
        else if ((hold += dt) > 10) { hold = 0; u.uGrow.value = 0; }
        root.update(ctx.time.days, new THREE.Vector3(100, 50, 100), t);
      },
      tourCamera(p) {
        if (p < 0.02) u.uGrow.value = 0.2;
        const a = p * 2;
        ctx.camera.position.set(Math.sin(a) * 28, 0 + p * 8, Math.cos(a) * 28);
        ctx.controls.target.set(0, 2, 0);
      },
    };
  },
};
