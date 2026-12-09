import * as THREE from 'three';
import type { LevelDef } from '../../core/types';
import { NOISE } from '../../core/glsl';
import { DEFINES, glowSprite, rng, textSprite } from '../../scenes/common';

const BRANE_VERT = /* glsl */ `
uniform float uTime, uRipple, uRippleAmp, uSeed;
varying vec3 vW; varying vec2 vP; varying float vR;
void main(){
  vec3 p = position;
  float w = sin(p.x*0.22 + uTime*0.5 + uSeed)*cos(p.y*0.19 - uTime*0.4)*0.7 + sin(p.x*0.5 - p.y*0.4 + uTime*0.9 + uSeed*2.0)*0.25;
  float r = length(p.xy);
  float rip = uRippleAmp*exp(-pow((r - uRipple)*0.35, 2.0))*sin((r-uRipple)*1.4);
  p.z += w + rip;
  vP = position.xy; vR = r;
  vec4 wp = modelMatrix*vec4(p,1.0); vW = wp.xyz;
  gl_Position = projectionMatrix*viewMatrix*wp;
}`;
const BRANE_FRAG = /* glsl */ `
uniform vec3 uCol; uniform float uHeat, uTime, uRipple;
varying vec3 vW; varying vec2 vP; varying float vR;
void main(){
  vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 V = normalize(cameraPosition - vW);
  float fres = pow(1.0 - abs(dot(N,V)), 2.0);
  vec2 g = abs(fract(vP/1.5) - 0.5); vec2 fw = fwidth(vP/1.5);
  float line = 1.0 - min(smoothstep(0.0, fw.x*1.5, g.x), smoothstep(0.0, fw.y*1.5, g.y));
  float edge = smoothstep(19.0, 13.0, max(abs(vP.x), abs(vP.y)));
  float irid = 0.5+0.5*sin(dot(N, vec3(3.0,2.0,5.0)) + uTime*0.3);
  vec3 c = uCol*(0.15 + 0.6*fres + 0.5*line) + vec3(0.6,0.3,1.0)*irid*fres*0.4;
  float front = exp(-pow((vR - uRipple)*0.5, 2.0));
  c += vec3(1.0,0.75,0.45)*uHeat*3.0 + vec3(1.0,0.8,0.6)*front*step(0.1,uRipple)*2.0;
  float a = (0.18 + 0.5*fres + 0.5*line + uHeat)*edge;
  gl_FragColor = vec4(c*a, a);
}`;

function makeBrane(col: number, seed: number, seg: number) {
  const u = { uTime: { value: 0 }, uRipple: { value: 0 }, uRippleAmp: { value: 0 }, uSeed: { value: seed }, uCol: { value: new THREE.Color(col) }, uHeat: { value: 0 } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(38, 38, seg, seg), new THREE.ShaderMaterial({
    uniforms: u, vertexShader: BRANE_VERT, fragmentShader: BRANE_FRAG,
    transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  m.rotation.x = -Math.PI / 2;
  return { mesh: m, u };
}

export const A11: LevelDef = {
  key: 'a11',
  wing: 'a',
  short: '11',
  title: '11D · M-theory: branes in the bulk',
  subtitle: 'Our whole universe as a membrane floating in a higher-dimensional bulk — and what if two branes collide?',
  tags: ['MODEL', 'SPECULATIVE'],
  tagNote: 'M-theory & branes: MODEL (real theoretical framework, untested). Ekpyrotic brane collisions as the Big Bang: SPECULATIVE.',
  body: `<h3>Eleven dimensions</h3>
    <p>In 1995 Edward Witten showed that the five superstring theories are limits of one <b>11-dimensional</b> theory, <b>M-theory</b>. Its objects include <b>branes</b>: membranes of various dimension.</p>
    <p>In “braneworld” models, everything we see — atoms, light, the Solar System (marked) — is made of <b>open strings whose ends are stuck to our 3-brane</b>. Only gravity, carried by <b>closed strings</b>, can leak into the bulk; that could explain why gravity is so weak.</p>
    <p>The <b>ekpyrotic / cyclic</b> scenario (Khoury, Ovrut, Steinhardt, Turok 2001) proposes that the Big Bang was the <b>collision of two branes</b>: the impact heats the brane, ripples seed structure, matter and galaxies form, the branes separate… and the cycle may repeat.</p>
    <p><b>Status:</b> M-theory is not fully formulated, and there is no experimental evidence for branes or extra dimensions. The ekpyrotic model is one of several speculative alternatives to inflation.</p>`,
  scale: -34,
  create(ctx) {
    const scene = new THREE.Scene();
    // bulk nebula
    const bulkU = { uTime: { value: 0 } };
    const bulk = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({
      defines: DEFINES(), uniforms: bulkU, side: THREE.BackSide, depthWrite: false,
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: NOISE + `uniform float uTime; varying vec3 vD; void main(){ float n = fbm(vD*2.5 + uTime*0.01); float m = fbm(vD*6.0 - uTime*0.008);
        vec3 c = mix(vec3(0.02,0.0,0.06), vec3(0.15,0.05,0.35), smoothstep(-0.3,0.6,n)) + vec3(0.0,0.25,0.3)*smoothstep(0.2,0.8,m)*0.5;
        gl_FragColor = vec4(c, 1.0); }`,
    }));
    scene.add(bulk);
    const seg = ctx.q.test ? 64 : 150;
    const ours = makeBrane(0x4ef0ff, 0, seg);
    const other = makeBrane(0xb070ff, 3.7, seg);
    scene.add(ours.mesh, other.mesh);
    const ourGroup = new THREE.Group(); // things living on our brane
    scene.add(ourGroup);
    // Solar System marker on our brane
    const sunGlow = glowSprite(0xffd27a, 2.2, 3);
    const orbit = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.12, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.6, 2.4), side: THREE.DoubleSide, transparent: true }));
    orbit.rotation.x = -Math.PI / 2;
    const earthDot = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.5, 3) }));
    const here = textSprite('YOU ARE HERE · our 3-brane', '#9ff3ff', 0.9);
    here.position.set(0, 1.6, 0);
    const sol = new THREE.Group();
    sol.add(sunGlow, orbit, earthDot, here);
    sol.position.set(-6, 0, 4);
    ourGroup.add(sol);
    // galaxies on our brane (instanced spiral quads)
    const R = rng(11);
    const G = ctx.q.n(140);
    const galU = { uTime: { value: 0 }, uAlpha: { value: 1 } };
    const galGeo = new THREE.PlaneGeometry(1, 1);
    const galSeed = new Float32Array(G);
    for (let i = 0; i < G; i++) galSeed[i] = R();
    galGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(galSeed, 1));
    const gals = new THREE.InstancedMesh(galGeo, new THREE.ShaderMaterial({
      uniforms: galU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `attribute float aSeed; varying vec2 vUv; varying float vS; void main(){ vUv = uv-0.5; vS = aSeed; gl_Position = projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform float uTime, uAlpha; varying vec2 vUv; varying float vS;
        void main(){ float r = length(vUv)*2.0; float a = atan(vUv.y, vUv.x);
          float arm = pow(0.5+0.5*cos(2.0*a - log(r+0.02)*5.0 + uTime*0.2 + vS*6.0), 3.0);
          float i = (exp(-r*6.0)*1.5 + arm*exp(-r*3.0)*0.8)*smoothstep(1.0,0.7,r);
          vec3 c = mix(vec3(1.0,0.8,0.55), vec3(0.6,0.75,1.0), vS);
          gl_FragColor = vec4(c*i*uAlpha*1.6, i*uAlpha); }`,
    }), G);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < G; i++) {
      const x = (R() - 0.5) * 32, z = (R() - 0.5) * 32;
      const s = 0.4 + R() * 0.9;
      m4.compose(new THREE.Vector3(x, 0.05, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, R() * 6)), new THREE.Vector3(s, s, s));
      gals.setMatrixAt(i, m4);
    }
    ourGroup.add(gals);
    // open strings: arcs whose ends sit on our brane
    const OS = ctx.q.n(40);
    const arcGeo = new THREE.TorusGeometry(0.5, 0.025, 6, 24, Math.PI);
    const open = new THREE.InstancedMesh(arcGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.2, 2.6) }), OS);
    const openData: { x: number; z: number; r: number; s: number }[] = [];
    for (let i = 0; i < OS; i++) openData.push({ x: (R() - 0.5) * 30, z: (R() - 0.5) * 30, r: R() * 6, s: 0.4 + R() * 0.8 });
    ourGroup.add(open);
    // closed strings (gravitons) roaming the bulk
    const CS = ctx.q.n(30);
    const closed = new THREE.InstancedMesh(new THREE.TorusKnotGeometry(0.35, 0.03, 64, 6, 2, 3), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.6, 0.6) }), CS);
    const closedData: THREE.Vector3[] = [];
    for (let i = 0; i < CS; i++) closedData.push(new THREE.Vector3((R() - 0.5) * 34, (R() - 0.5) * 16, (R() - 0.5) * 34));
    scene.add(closed);
    const flash = glowSprite(0xffffff, 1, 6);
    scene.add(flash);
    const lblBulk = textSprite('THE BULK (extra dimension)', '#c9a6ff', 1);
    lblBulk.position.set(15, 0, -14);
    scene.add(lblBulk);

    let auto = ctx.params.auto !== '0';
    let P = parseFloat(ctx.params.phase ?? '0.1');
    ctx.hud.section('Ekpyrotic cycle');
    const stage = ctx.hud.readout('Stage', 'big');
    const ph = ctx.hud.slider('Cycle phase', { min: 0, max: 0.999, step: 0.001, value: P }, (v) => { auto = false; P = v; });
    ctx.hud.button('Trigger collision', () => { auto = true; P = 0.38; });
    ctx.hud.toggle('Auto-cycle', auto, (v) => (auto = v));
    ctx.hud.note('Our brane: cyan. Hidden brane: violet. Gold knots: closed strings (gravitons) free to roam the bulk. Cyan arcs: open strings stuck to our brane.');
    ctx.camera.position.set(24, 12, 24);
    ctx.controls.target.set(0, 0, 0);

    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    const pos = new THREE.Vector3();

    return {
      scene,
      bloom: { strength: 1.2, radius: 0.7, threshold: 0.55 },
      update(dt, t) {
        if (auto) {
          P = (P + dt / 28) % 1;
          ph.set(P);
        }
        const before = P < 0.5;
        const gap = before ? 9 * (1 - Math.pow(P / 0.5, 2.2)) + 0.15 : 0.15 + 9 * Math.pow((P - 0.5) / 0.5, 0.8);
        const heat = before ? Math.exp(-(0.5 - P) * 45) : Math.exp(-(P - 0.5) * 10);
        const rip = before ? 0 : (P - 0.5) * 70;
        for (const b of [ours, other]) {
          b.u.uTime.value = t;
          b.u.uHeat.value = heat;
          b.u.uRipple.value = rip;
          b.u.uRippleAmp.value = before ? 0 : 1.4 * Math.exp(-(P - 0.5) * 4);
        }
        ours.mesh.position.y = gap / 2;
        other.mesh.position.y = -gap / 2;
        ourGroup.position.y = gap / 2 + 0.6;
        galU.uTime.value = t;
        galU.uAlpha.value = P < 0.47 ? 1 - THREE.MathUtils.smoothstep(P, 0.4, 0.47) * 0.7 : THREE.MathUtils.smoothstep(P, 0.6, 0.85);
        sol.visible = P < 0.47 || P > 0.8;
        flash.scale.setScalar(2 + heat * 70);
        (flash.material as THREE.SpriteMaterial).opacity = Math.min(1, heat * 1.5);
        bulkU.uTime.value = t;
        earthDot.position.set(Math.cos(t * 0.8) * 1.08, 0, Math.sin(t * 0.8) * 1.08);
        openData.forEach((o, i) => {
          q.setFromEuler(new THREE.Euler(0, o.r + t * 0.3, 0));
          const wob = 1 + 0.25 * Math.sin(t * 2 + o.r * 3);
          m4.compose(pos.set(o.x, -0.05, o.z), q, sc.set(o.s, o.s * wob, o.s));
          open.setMatrixAt(i, m4);
        });
        open.instanceMatrix.needsUpdate = true;
        closedData.forEach((c, i) => {
          pos.set(c.x + Math.sin(t * 0.2 + i) * 3, c.y + Math.sin(t * 0.33 + i * 2) * 3, c.z + Math.cos(t * 0.17 + i) * 3);
          q.setFromEuler(new THREE.Euler(t * 0.5 + i, t * 0.7, 0));
          m4.compose(pos, q, sc.setScalar(1));
          closed.setMatrixAt(i, m4);
        });
        closed.instanceMatrix.needsUpdate = true;
        stage.set(P < 0.36 ? 'Branes drifting together' : P < 0.5 ? 'Approach — contracting phase' : P < 0.58 ? 'COLLISION: hot Big Bang?' : P < 0.8 ? 'Brane heats, ripples seed structure' : 'Expanding: galaxies form');
      },
      scaleExp: () => -34.5,
      tourCamera(p) {
        if (p < 0.05) P = 0.15;
        auto = true;
        const a = 0.7 + p * 1.5;
        ctx.camera.position.set(Math.cos(a) * 30, 8 + p * 8, Math.sin(a) * 30);
        ctx.controls.target.set(0, 0, 0);
      },
    };
  },
};
