import * as THREE from 'three';
import type { LevelDef } from '../../core/types';
import { NOISE } from '../../core/glsl';
import { DEFINES, Earth, rng, starfield, textSprite } from '../../scenes/common';

const S = 7; // half-size of the cube
const NODES: { v: [number, number, number]; name: string; tested: boolean }[] = [
  { v: [0, 0, 0], name: 'Newtonian mechanics', tested: true },
  { v: [1, 0, 0], name: 'Special relativity', tested: true },
  { v: [0, 1, 0], name: 'Newtonian gravity', tested: true },
  { v: [0, 0, 1], name: 'Quantum mechanics', tested: true },
  { v: [1, 1, 0], name: 'General relativity', tested: true },
  { v: [1, 0, 1], name: 'Quantum field theory · Standard Model', tested: true },
  { v: [0, 1, 1], name: 'Non-relativistic quantum gravity', tested: false },
  { v: [1, 1, 1], name: 'Quantum gravity / “theory of everything” ?', tested: false },
];
const pos = (v: [number, number, number]) => new THREE.Vector3((v[0] * 2 - 1) * S, (v[2] * 2 - 1) * S, (v[1] * 2 - 1) * S);

export const A10: LevelDef = {
  key: 'a10',
  wing: 'a',
  short: '10',
  title: '10D · The space of all consistent laws',
  subtitle: 'A stylised map of physical theories — and the vast unknown territory of laws that could have been.',
  tags: ['SPECULATIVE'],
  tagNote: 'The c–G–ħ “cube of theories” (Bronstein, Zelmanov, Okun) is a real teaching map. A “space of all laws” is speculative.',
  body: `<h3>A map of theories</h3>
    <p>The <b>cube of physical theories</b> organises physics by which fundamental constants matter: <b>1/c</b> (relativity), <b>G</b> (gravity) and <b>ħ</b> (quantum). Each corner is a theory; each edge is a <b>limit</b> where one constant can be ignored. Everyday Earth lives near the Newtonian corner.</p>
    <p>Five corners are spectacularly confirmed. The far corner — a <b>quantum theory of gravity</b> — is unknown. String theory and loop quantum gravity are candidates.</p>
    <p>Beyond the cube, speculative ideas imagine a whole <b>space of possible laws</b>: the string <b>landscape</b> (perhaps 10⁵⁰⁰ vacua, the drifting points) surrounded by the <b>swampland</b> (red haze) of effective theories that look fine but cannot be completed with gravity. Mathematical universe ideas (Tegmark) go further still. None of this is established.</p>`,
  scale: -10,
  create(ctx) {
    const scene = new THREE.Scene();
    scene.add(starfield(ctx.q.stars, 6000, 10));
    // swampland haze
    const hazeU = { uTime: { value: 0 } };
    const haze = new THREE.Mesh(new THREE.SphereGeometry(30, 48, 24), new THREE.ShaderMaterial({
      defines: DEFINES(), uniforms: hazeU, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: NOISE + `uniform float uTime; varying vec3 vD; void main(){ float n = fbm(vD*3.0 + uTime*0.02);
        gl_FragColor = vec4(vec3(0.5,0.05,0.12)*smoothstep(0.0,0.7,n)*0.6 + vec3(0.1,0.05,0.25)*smoothstep(-0.4,0.3,n)*0.4, 1.0); }`,
    }));
    scene.add(haze);
    // edges as glowing tubes (limits)
    const eu = { uTime: { value: 0 } };
    const edgeMat = new THREE.ShaderMaterial({
      uniforms: eu,
      vertexShader: `attribute float aSpec; varying float vY; varying float vS; void main(){ vY = position.y; vS = aSpec; gl_Position = projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform float uTime; varying float vY; varying float vS; void main(){ float p = pow(0.5+0.5*sin(vY*12.0 - uTime*3.0), 6.0);
        vec3 c = mix(vec3(0.3,1.2,1.6), vec3(1.6,0.3,1.2), vS)*(0.6 + 2.0*p); gl_FragColor = vec4(c, 1.0); }`,
    });
    const edges: [number, number][] = [];
    NODES.forEach((a, i) => NODES.forEach((b, j) => { if (j > i && a.v.reduce((s, x, k) => s + Math.abs(x - b.v[k]), 0) === 1) edges.push([i, j]); }));
    const egeo = new THREE.CylinderGeometry(0.06, 0.06, 1, 8, 1, true);
    const spec = new Float32Array(edges.length);
    const eMesh = new THREE.InstancedMesh(egeo, edgeMat, edges.length);
    const m4 = new THREE.Matrix4();
    edges.forEach(([i, j], k) => {
      const A = pos(NODES[i].v), B = pos(NODES[j].v);
      const d = B.clone().sub(A);
      m4.compose(A.clone().lerp(B, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), new THREE.Vector3(1, d.length(), 1));
      eMesh.setMatrixAt(k, m4);
      spec[k] = NODES[i].tested && NODES[j].tested ? 0 : 1;
    });
    egeo.setAttribute('aSpec', new THREE.InstancedBufferAttribute(spec, 1));
    scene.add(eMesh);
    const nodeU = { uTime: { value: 0 } };
    const nodeMeshes: THREE.Mesh[] = [];
    NODES.forEach((n) => {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(n.tested ? 0.55 : 0.75, 3), new THREE.ShaderMaterial({
        uniforms: { ...nodeU, uC: { value: n.tested ? new THREE.Color(0.4, 1.8, 1.2) : new THREE.Color(2.2, 0.4, 1.8) } },
        vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
        fragmentShader: `uniform vec3 uC; uniform float uTime; varying vec3 vN; varying vec3 vW; void main(){ float f = pow(1.0-abs(dot(normalize(vN), normalize(cameraPosition-vW))), 1.5); gl_FragColor = vec4(uC*(0.4+1.4*f)*(0.85+0.15*sin(uTime*3.0)), 1.0); }`,
      }));
      m.position.copy(pos(n.v));
      const l = textSprite(n.name, n.tested ? '#9fffd0' : '#ff9ae6', 0.75);
      l.position.y = 1.2;
      m.add(l);
      scene.add(m);
      nodeMeshes.push(m);
    });
    const axes: [string, [number, number, number]][] = [['1/c →', [0.5, -0.12, -0.12]], ['G →', [-0.12, 0.5, -0.12]], ['ħ →', [-0.12, -0.12, 0.5]]];
    for (const [t, v] of axes) { const s = textSprite(t, '#ffffff', 1.2); s.position.copy(pos(v)); scene.add(s); }
    // Earth at the Newtonian corner
    const earth = new Earth({ radius: 0.9, seg: 48 });
    earth.group.position.copy(pos([0, 0, 0])).add(new THREE.Vector3(-2.2, -1.2, -1.5));
    scene.add(earth.group);
    const el = textSprite('everyday Earth', '#7ff6ff', 0.6);
    el.position.copy(earth.group.position).add(new THREE.Vector3(0, 1.4, 0));
    scene.add(el);
    // the landscape: drifting vacua near the unknown corner
    const R = rng(10);
    const V = ctx.q.n(1500);
    const vac = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.07, 0), new THREE.MeshBasicMaterial(), V);
    const centre = pos([1, 1, 1]);
    const vdat: { o: THREE.Vector3; s: number }[] = [];
    for (let i = 0; i < V; i++) {
      const o = new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).normalize().multiplyScalar(2 + Math.pow(R(), 0.6) * 9);
      vdat.push({ o, s: R() });
      vac.setColorAt(i, new THREE.Color().setHSL(0.75 + R() * 0.25, 0.8, 0.5 + R() * 0.3).multiplyScalar(1.5));
    }
    scene.add(vac);
    const ours = textSprite('our vacuum?', '#ffd76a', 0.6);
    scene.add(ours);
    ctx.hud.readout('Confirmed corners').set('5 of 8');
    ctx.hud.readout('Landscape estimate').set('~10⁵⁰⁰ vacua (disputed)');
    ctx.camera.position.set(19, 12, 22);
    ctx.controls.autoRotate = true;
    ctx.controls.autoRotateSpeed = 0.35;

    return {
      scene,
      bloom: { strength: 1.0, radius: 0.6, threshold: 0.55 },
      update(dt, t) {
        eu.uTime.value = t;
        nodeU.uTime.value = t;
        hazeU.uTime.value = t;
        earth.update(ctx.time.days, new THREE.Vector3(100, 80, 60), t);
        vdat.forEach((d, i) => {
          const a = t * 0.05 * (0.5 + d.s);
          const p = d.o.clone().applyAxisAngle(new THREE.Vector3(0.3, 1, 0.2).normalize(), a).add(centre);
          m4.makeTranslation(p.x, p.y, p.z);
          vac.setMatrixAt(i, m4);
        });
        vac.instanceMatrix.needsUpdate = true;
        ours.position.copy(centre).add(vdat[0].o.clone().applyAxisAngle(new THREE.Vector3(0.3, 1, 0.2).normalize(), t * 0.05 * (0.5 + vdat[0].s))).add(new THREE.Vector3(0, 0.5, 0));
        nodeMeshes.forEach((m, i) => (m.rotation.y = t * 0.2 + i));
      },
      tourCamera(p) {
        const a = p * 1.8;
        ctx.camera.position.set(Math.cos(a) * 28, 10 + p * 6, Math.sin(a) * 28);
        ctx.controls.target.set(0, 0, 0);
      },
    };
  },
};
