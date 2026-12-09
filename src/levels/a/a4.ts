import * as THREE from 'three';
import type { LevelDef } from '../../core/types';
import { starfield, makeSun, Earth, textSprite } from '../../scenes/common';
import { PLANETS, MOON, meanLongitude } from '../../physics/orbits';

const AU = 6; // display units per AU (true ratio between planets in this level)
const LIGHT_AU_DAYS = 499.004784 / 86400; // light travel time for 1 AU, in days
const C_DISPLAY = AU / LIGHT_AU_DAYS; // display units per day travelled by light
const K_YEAR = 12 / 365.25; // 1 year = 12 units of height

const WL_VERT = /* glsl */ `
uniform float uK, uW, uR, uPhase, uOmega, uR2, uPhase2, uOmega2, uTube;
varying float vU; varying vec3 vN; varying vec3 vW;
void main(){
  float u = uv.x; float ang = uv.y*6.2831853;
  float dt = (u-0.5)*uW;
  float a = uPhase + uOmega*dt; float b = uPhase2 + uOmega2*dt;
  vec3 c = vec3(uR*cos(a) + uR2*cos(b), uK*dt, -uR*sin(a) - uR2*sin(b));
  vec3 T = normalize(vec3(-uR*uOmega*sin(a) - uR2*uOmega2*sin(b), uK, -uR*uOmega*cos(a) - uR2*uOmega2*cos(b)));
  vec3 rad = uR2 > 0.0 ? vec3(cos(b),0.0,-sin(b)) : vec3(cos(a),0.0,-sin(a));
  vec3 N = normalize(rad - dot(rad,T)*T); vec3 B = cross(T,N);
  vec3 off = cos(ang)*N + sin(ang)*B;
  vU = u; vN = normalize(mat3(modelMatrix)*off);
  vec4 w = modelMatrix*vec4(c + uTube*off, 1.0); vW = w.xyz;
  gl_Position = projectionMatrix*viewMatrix*w;
}`;
const WL_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uBlock; uniform float uTime;
varying float vU; varying vec3 vN; varying vec3 vW;
void main(){
  float d = abs(vU-0.5)*2.0;
  float nowGlow = exp(-d*d*900.0)*(1.0-uBlock);
  float past = step(vU, 0.5);
  vec3 col = uColor*mix(mix(0.45, 1.0, past), 1.0, uBlock);
  float fade = mix(1.0 - 0.8*d, 0.95, uBlock);
  float pulse = 0.5+0.5*sin(vU*140.0 - uTime*3.0);
  vec3 V = normalize(cameraPosition - vW);
  float fres = pow(1.0-abs(dot(normalize(vN),V)), 2.0);
  vec3 c = col*(0.35 + 0.9*fres)*fade*(0.75+0.25*pulse) + vec3(1.0,0.95,0.9)*nowGlow*3.0;
  gl_FragColor = vec4(c*1.2, 1.0);
}`;

function worldline(color: number, tube: number, segs: number) {
  const u = {
    uK: { value: K_YEAR }, uW: { value: 1 }, uR: { value: 0 }, uPhase: { value: 0 }, uOmega: { value: 0 },
    uR2: { value: 0 }, uPhase2: { value: 0 }, uOmega2: { value: 0 }, uTube: { value: tube },
    uColor: { value: new THREE.Color(color) }, uBlock: { value: 0 }, uTime: { value: 0 },
  };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, segs, 8), new THREE.ShaderMaterial({ uniforms: u, vertexShader: WL_VERT, fragmentShader: WL_FRAG, side: THREE.DoubleSide }));
  m.frustumCulled = false;
  return { mesh: m, u };
}

function lightCone(future: boolean) {
  const g = new THREE.ConeGeometry(1, 1, 96, 24, true);
  g.translate(0, -0.5, 0); // apex at origin, opening downward (past)
  if (future) g.rotateX(Math.PI);
  const u = { uTime: { value: 0 }, uCol: { value: new THREE.Color(future ? 0xffc46b : 0x6bb8ff) }, uFuture: { value: future ? 1 : 0 } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: `varying float vH; varying vec2 vUv; void main(){ vH = abs(position.y); vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime; uniform vec3 uCol; uniform float uFuture; varying float vH; varying vec2 vUv;
      void main(){ float wave = pow(0.5+0.5*sin(vH*28.0 - uTime*4.0*(uFuture*2.0-1.0)), 6.0);
        float rays = pow(0.5+0.5*sin(vUv.x*6.2831*24.0), 30.0);
        float a = (0.07 + 0.35*wave + 0.25*rays)*smoothstep(1.0, 0.6, vH);
        gl_FragColor = vec4(uCol*a*1.6, a); }`,
    transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  return { mesh: m, u };
}

export const A4: LevelDef = {
  key: 'a4',
  wing: 'a',
  short: '4',
  title: '4D · Time as the fourth dimension',
  subtitle: 'Spacetime: Earth is not a ball but a helix-shaped worldline around the Sun’s worldline.',
  tags: ['REAL', 'MODEL'],
  tagNote: 'Spacetime, worldlines & light cones: REAL (relativity). The “block universe” is an interpretation, not a measurement.',
  body: `<h3>Spacetime</h3>
    <p>Stack every instant of the Solar System on top of the last and space+time become one 4D object. Here two space axes are drawn flat and <b>time points up</b>. The Sun is a straight glowing column; <b>Earth is a helix</b> winding once per 365.256 days; the Moon braids around Earth; Venus and Mars wind at their own real periods.</p>
    <div class="eq">ds² = −c²dt² + dx² + dy² + dz²</div>
    <p><b>Light cones</b> mark what the present event can influence (future, gold) or be influenced by (past, blue). Their slope here is the <i>real</i> speed of light for the chosen time scale: on a scale of years they are almost flat discs — light crosses the Solar System in hours.</p>
    <p>Slide the time axis to <b>light units</b> (c at 45°): Earth’s worldline becomes almost vertical, because Earth moves at only 0.0001 c. The yellow line is sunlight that left the Sun 8 min 19 s ago.</p>
    <p><b>Block universe</b> (toggle) is an <i>interpretation</i>: past and future worldline “exist equally” and “now” is not special. Relativity is compatible with it, but does not prove it.</p>`,
  scale: 11.6,
  create(ctx) {
    const scene = new THREE.Scene();
    scene.add(starfield(ctx.q.stars, 6000, 4));
    scene.fog = new THREE.FogExp2(0x02030a, 0.004);
    const sun = makeSun(0.8);
    sun.glow.scale.setScalar(6);
    scene.add(sun.group);
    const sunLine = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 140, 24, 1, true), new THREE.ShaderMaterial({
      vertexShader: `varying float vY; void main(){ vY = position.y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `varying float vY; uniform float uTime; void main(){ float f = exp(-abs(vY)*0.035); float p = 0.6+0.4*sin(vY*3.0 - uTime*2.0); gl_FragColor = vec4(vec3(3.0,1.8,0.6)*f*p, 1.0); }`,
      uniforms: { uTime: { value: 0 } },
    }));
    scene.add(sunLine);
    const earthWL = worldline(0x4ef0ff, 0.13, ctx.q.test ? 600 : 1400);
    const moonWL = worldline(0xcfd6ff, 0.05, ctx.q.test ? 1200 : 3200);
    const venusWL = worldline(0xf0c27a, 0.08, 900);
    const marsWL = worldline(0xff6a4a, 0.08, 900);
    scene.add(earthWL.mesh, moonWL.mesh, venusWL.mesh, marsWL.mesh);
    const earth = new Earth({ radius: 0.32, seg: 64 });
    scene.add(earth.group);
    const fut = lightCone(true);
    const past = lightCone(false);
    scene.add(fut.mesh, past.mesh);
    // now-slice
    const nowU = { uTime: { value: 0 }, uA: { value: 1 } };
    const nowPlane = new THREE.Mesh(new THREE.CircleGeometry(34, 96), new THREE.ShaderMaterial({
      uniforms: nowU,
      vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `varying vec2 vP; uniform float uA; void main(){ vec2 g = abs(fract(vP/2.0)-0.5); float l = smoothstep(0.47,0.5,max(g.x,g.y)); float r = length(vP);
        float ring = smoothstep(0.08,0.0,abs(r-6.0))*0.8; float a = (0.04 + l*0.22 + ring)*smoothstep(34.0,10.0,r)*uA; gl_FragColor = vec4(vec3(0.35,0.75,1.0)*a*1.5, a); }`,
      transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    nowPlane.rotation.x = -Math.PI / 2;
    scene.add(nowPlane);
    const nowLabel = textSprite('NOW — one slice of spacetime', '#9fe8ff', 1.1);
    nowLabel.position.set(-24, 0.8, 10);
    const futLabel = textSprite('FUTURE ↑', '#c9a6ff', 1.2);
    futLabel.position.set(0, 24, 0);
    const pastLabel = textSprite('PAST ↓', '#7fb6ff', 1.2);
    pastLabel.position.set(0, -24, 0);
    scene.add(nowLabel, futLabel, pastLabel);
    // sunlight signal: from the Sun 499 s ago to Earth now
    const sig = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: new THREE.Color(4, 3.2, 1.2) }));
    scene.add(sig);

    let s = parseFloat(ctx.params.c ?? '0');
    let block = ctx.params.block === '1';
    const kOf = (x: number) => K_YEAR * Math.pow(C_DISPLAY / K_YEAR, x);
    ctx.hud.section('Time axis');
    const read = ctx.hud.readout('1 unit of height =');
    const slope = ctx.hud.readout('Light-cone slope');
    ctx.hud.slider('Years ↔ light units (c = 45°)', { min: 0, max: 1, step: 0.001, value: s, fmt: (v) => (v * 100).toFixed(0) + '%' }, (v) => { s = v; ctx.setParam('c', v.toFixed(3)); });
    ctx.hud.toggle('Block-universe view (interpretation)', block, (v) => { block = v; ctx.setParam('block', v ? 1 : null); });
    ctx.hud.readout('Earth orbital speed').set('29.78 km/s = 9.9×10⁻⁵ c');
    ctx.hud.readout('Worldline tilt (c units)').set('0.0057° from vertical');

    ctx.camera.position.set(26, 13, 30);
    ctx.controls.target.set(0, 1, 0);
    const earthB = PLANETS[2];
    const fmtTime = (days: number) => days >= 2 ? `${days.toFixed(1)} days` : days * 24 >= 1 ? `${(days * 24).toFixed(2)} hours` : `${(days * 86400).toFixed(1)} s`;

    return {
      scene,
      usesTime: true,
      bloom: { strength: 1.0, radius: 0.55, threshold: 0.6 },
      update(dt, t) {
        const now = ctx.time.days;
        const k = kOf(s);
        const W = 64 / k; // visible time window (days)
        const set = (wl: ReturnType<typeof worldline>, r: number, period: number, L0: number) => {
          wl.u.uK.value = k; wl.u.uW.value = W; wl.u.uR.value = r;
          wl.u.uOmega.value = (Math.PI * 2) / period;
          wl.u.uPhase.value = meanLongitude({ L0, period }, now);
          wl.u.uBlock.value += ((block ? 1 : 0) - wl.u.uBlock.value) * Math.min(1, dt * 3);
          wl.u.uTime.value = t;
        };
        set(earthWL, AU, earthB.period, earthB.L0);
        set(moonWL, AU, earthB.period, earthB.L0);
        moonWL.u.uR2.value = 0.75; // exaggerated (real: 0.0026 AU)
        moonWL.u.uOmega2.value = (Math.PI * 2) / MOON.period;
        moonWL.u.uPhase2.value = meanLongitude({ L0: 218.316, period: MOON.period }, now);
        set(venusWL, AU * PLANETS[1].a, PLANETS[1].period, PLANETS[1].L0);
        set(marsWL, AU * PLANETS[3].a, PLANETS[3].period, PLANETS[3].L0);
        const L = earthWL.u.uPhase.value;
        const ep = new THREE.Vector3(Math.cos(L) * AU, 0, -Math.sin(L) * AU);
        earth.group.position.copy(ep);
        earth.update(now, new THREE.Vector3(), t);
        // light cones with the real slope
        const sl = C_DISPLAY / k; // horizontal units per vertical unit
        const rr = Math.min(26, 14 * sl);
        const h = rr / sl;
        for (const c of [fut, past]) {
          c.mesh.position.copy(ep);
          c.mesh.scale.set(rr, Math.max(h, 0.002), rr);
          c.u.uTime.value = t;
        }
        const pos = sig.geometry.attributes.position as THREE.BufferAttribute;
        pos.setXYZ(0, 0, -k * LIGHT_AU_DAYS, 0);
        pos.setXYZ(1, ep.x, 0, ep.z);
        pos.needsUpdate = true;
        sun.u.uTime.value = t;
        (sunLine.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
        nowU.uA.value = block ? 0.25 : 1;
        read.set(fmtTime(1 / k));
        slope.set(sl > 100 ? `${sl.toExponential(1)} : 1 (nearly flat)` : `${sl.toFixed(2)} : 1`);
      },
      scaleExp: () => 11.2 + Math.log10(ctx.camera.position.distanceTo(ctx.controls.target) / 6),
      tourCamera(p) {
        s = p < 0.55 ? 0 : Math.min(1, (p - 0.55) / 0.35);
        const a = 0.6 + p * 1.2;
        ctx.camera.position.set(Math.cos(a) * 34, 10 + p * 8, Math.sin(a) * 34);
        ctx.controls.target.set(0, 0, 0);
      },
    };
  },
};
