import * as THREE from 'three';
import type { LevelDef } from '../../core/types';
import { NOISE } from '../../core/glsl';
import { DEFINES, Earth, makeSun, planetMaterial, rng, starfield, glowSprite } from '../../scenes/common';
import { kardashevK, HUMANITY_W, yearsToReach, fmtW } from '../../physics/kardashev';
import { kGauge, powerBudget } from './ui';

const RE = 4;

/** Overlay drawn just above Earth's surface: fusion grid, ocean cities, controlled storm. */
function infraMaterial(sun: THREE.Vector3) {
  return new THREE.ShaderMaterial({
    defines: DEFINES(),
    uniforms: { uSun: { value: sun }, uTime: { value: 0 } },
    transparent: true, depthWrite: false,
    vertexShader: `varying vec3 vObj; varying vec3 vN; varying vec3 vW;
      void main(){ vObj = normalize(position); vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: NOISE + `uniform vec3 uSun; uniform float uTime; varying vec3 vObj; varying vec3 vN; varying vec3 vW;
      void main(){
        vec3 p = vObj;
        float h = fbm(p*1.7) + 0.25*snoise(p*7.0);
        float land = smoothstep(0.02, 0.04, h);
        float ndl = dot(normalize(vN), normalize(uSun - vW));
        float night = 1.0 - smoothstep(-0.15, 0.1, ndl);
        float lat = asin(clamp(p.y,-1.0,1.0)); float lon = atan(p.z, p.x);
        // continental fusion/superconducting grid: lat-long lines over land + pulses
        float gl = 1.0 - smoothstep(0.0, 0.015, abs(fract(lat*6.0/3.14159) - 0.5)*2.0 - 0.97);
        float gm = 1.0 - smoothstep(0.0, 0.015, abs(fract(lon*8.0/3.14159) - 0.5)*2.0 - 0.97);
        float grid = max(smoothstep(0.96, 1.0, 1.0 - abs(fract(lat*6.0/3.14159)-0.5)*2.0), smoothstep(0.96,1.0,1.0 - abs(fract(lon*8.0/3.14159)-0.5)*2.0));
        float pulse = pow(0.5+0.5*sin(lon*30.0 + lat*20.0 - uTime*4.0), 8.0);
        vec3 col = vec3(1.0,0.75,0.3)*grid*land*(0.35 + 1.6*pulse)*(0.25 + night);
        // floating ocean cities: hexagonal clusters on the sea
        float site = smoothstep(0.55, 0.62, snoise(p*5.0 + 11.0));
        vec2 hx = vec2(lon*40.0, lat*46.0); vec2 hi = floor(hx); float cell = fract(sin(dot(hi, vec2(12.9,78.2)))*43758.5);
        float hex = step(0.55, cell)*smoothstep(0.5, 0.2, length(fract(hx)-0.5));
        col += vec3(0.4,0.9,1.0)*site*hex*(1.0-land)*(0.4 + 2.5*night);
        // weather control: a hurricane held in check by a satellite constellation
        vec3 c0 = normalize(vec3(0.6, 0.32, -0.74));
        float d = acos(clamp(dot(p, c0), -1.0, 1.0));
        vec3 t1 = normalize(cross(c0, vec3(0.0,1.0,0.0))); vec3 t2 = cross(c0, t1);
        float a = atan(dot(p,t2), dot(p,t1));
        float spiral = 0.5+0.5*sin(a*2.0 + log(d+0.01)*7.0 - uTime*0.6);
        float storm = smoothstep(0.32, 0.0, d)*spiral*smoothstep(0.0,0.03,d);
        float ring = smoothstep(0.012, 0.0, abs(d - 0.34))*(0.5+0.5*sin(a*12.0+uTime*2.0));
        vec3 sc = vec3(1.0)*storm*0.85*max(ndl,0.05) + vec3(0.6,1.0,1.0)*ring*1.2;
        float alpha = clamp(max(max(col.r,col.b), storm*0.85 + ring), 0.0, 1.0);
        gl_FragColor = vec4(col + sc, alpha);
      }`,
  });
}

export const B1: LevelDef = {
  key: 'b1',
  wing: 'b',
  short: 'I',
  title: 'Type I · A planetary civilisation',
  subtitle: 'Using all the power available on one planet: ~10¹⁶ W — 500× what humanity uses today.',
  tags: ['REAL', 'SPECULATIVE'],
  tagNote: 'Energy numbers & the K formula: REAL. The megastructures shown are SPECULATIVE engineering concepts.',
  body: `<h3>The Kardashev scale</h3>
    <p>In 1964 Nikolai Kardashev ranked civilisations by the power they command. Carl Sagan made it continuous:</p>
    <div class="eq">K = (log₁₀ P[W] − 6) / 10</div>
    <p>so Type I = 10¹⁶ W, II = 10²⁶ W, III = 10³⁶ W. Humanity uses about <b>1.9×10¹³ W</b>, giving <b>K ≈ 0.73</b>.</p>
    <p>Type I is ~6% of all sunlight striking Earth. Here a Type I Earth runs a <b>fusion grid</b> (gold, night side), <b>floating ocean cities</b> (cyan), an <b>orbital ring</b> reached by <b>space elevators</b>, <b>orbital solar collectors</b> beaming power to ground, a <b>lunar base</b>, and <b>weather control</b> holding a hurricane in check.</p>
    <p>Kardashev’s original Type I was 4×10¹² W (Earth’s 1964 use); Sagan’s 10¹⁶ W is used throughout. Structures are not to scale.</p>`,
  scale: 7.3,
  create(ctx) {
    const scene = new THREE.Scene();
    scene.add(starfield(ctx.q.stars, 6000, 21));
    const sunPos = new THREE.Vector3(500, 120, 380);
    const sun = makeSun(9, new THREE.Color(4.5, 2.9, 1.3));
    sun.group.position.copy(sunPos);
    sun.glow.scale.setScalar(180);
    scene.add(sun.group);
    const earth = new Earth({ radius: RE, seg: 160 });
    earth.u.uCity.value = 2.2;
    scene.add(earth.group);
    const infraM = infraMaterial(earth.u.uSun.value);
    const infra = new THREE.Mesh(new THREE.SphereGeometry(RE * 1.004, ctx.q.seg(128), ctx.q.seg(64)), infraM);
    earth.spin.add(infra);

    // orbital ring + habitats (co-rotating, equatorial)
    const ringR = RE * 1.55;
    const ringU = { uTime: { value: 0 }, uSun: earth.u.uSun };
    const ring = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.07, 10, 360), new THREE.ShaderMaterial({
      uniforms: ringU,
      vertexShader: `varying vec3 vW; varying vec3 vN; varying vec3 vL; void main(){ vL = position; vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform vec3 uSun; uniform float uTime; varying vec3 vW; varying vec3 vN; varying vec3 vL;
        void main(){ float d = max(dot(normalize(vN), normalize(uSun - vW)), 0.0); float a = atan(vL.y, vL.x);
          float win = step(0.6, fract(a*300.0))*step(0.5, fract(a*37.0 + 0.3));
          float flow = pow(0.5+0.5*sin(a*24.0 - uTime*3.0), 12.0);
          vec3 c = vec3(0.55,0.58,0.62)*(0.05 + d) + vec3(1.0,0.8,0.45)*win*(1.2 - d) + vec3(1.0,0.7,0.3)*flow*1.5;
          gl_FragColor = vec4(c, 1.0); }`,
    }));
    ring.rotation.x = Math.PI / 2;
    const infraGroup = new THREE.Group(); // equatorial frame that co-rotates with Earth
    earth.spin.add(infraGroup);
    infraGroup.add(ring);
    const H = ctx.q.n(90);
    const hab = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.18, 0.5, 12), new THREE.MeshStandardMaterial({ color: 0x9aa4b0, metalness: 0.6, roughness: 0.35, emissive: new THREE.Color(0.9, 0.55, 0.2), emissiveIntensity: 0.25 }), H);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < H; i++) {
      const a = (i / H) * Math.PI * 2;
      m4.compose(new THREE.Vector3(Math.cos(a) * ringR, 0, Math.sin(a) * ringR), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, -a, 0)), new THREE.Vector3(1, i % 3 ? 0.6 : 1.4, 1));
      hab.setMatrixAt(i, m4);
    }
    infraGroup.add(hab);
    // space elevators: 4 tethers from the equator through the ring to counterweights
    const climbers: THREE.Mesh[] = [];
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.4;
      const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const len = RE * 1.15;
      const teth = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, len, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 1.4, 1.8) }));
      teth.position.copy(dir.clone().multiplyScalar(RE + len / 2));
      teth.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      const cw = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 1.5, 0.8) }));
      cw.position.copy(dir.clone().multiplyScalar(RE + len));
      const cl = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.12, 0.07), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.2, 1) }));
      cl.userData = { dir, ph: k * 0.7 };
      climbers.push(cl);
      infraGroup.add(teth, cw, cl);
    }
    // orbital solar collectors (inclined band), facing the Sun, beaming to ground
    const NC = ctx.q.n(260);
    const R = rng(1);
    const colU = { uTime: { value: 0 } };
    const collectors = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.55, 0.32), new THREE.ShaderMaterial({
      uniforms: colU, side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.0); }`,
      fragmentShader: `varying vec2 vUv; uniform float uTime; void main(){ vec2 g = abs(fract(vUv*vec2(8.0,4.0))-0.5); float cell = step(0.42, max(g.x,g.y));
        vec3 c = mix(vec3(0.05,0.12,0.35), vec3(0.6,0.7,0.9), cell) + vec3(0.2,0.5,1.0)*0.3*(0.5+0.5*sin(uTime*2.0+vUv.x*6.0)); gl_FragColor = vec4(c*1.2, 1.0); }`,
    }), NC);
    const cdat = Array.from({ length: NC }, () => ({ a: R() * Math.PI * 2, r: RE * (1.9 + R() * 0.4), y: (R() - 0.5) * 0.6 }));
    const band = new THREE.Group();
    band.rotation.z = 0.35;
    band.add(collectors);
    scene.add(band);
    const NB = Math.min(24, NC);
    const beamPos = new Float32Array(NB * 6);
    const beamGeo = new THREE.BufferGeometry();
    beamGeo.setAttribute('position', new THREE.BufferAttribute(beamPos, 3));
    const beams = new THREE.LineSegments(beamGeo, new THREE.LineBasicMaterial({ color: new THREE.Color(0.6, 1.8, 3), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending }));
    beams.frustumCulled = false;
    scene.add(beams);
    // weather-control constellation
    const NW = 16;
    const wsat = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.06), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 2.5, 2.5) }), NW);
    earth.spin.add(wsat);
    // lunar base
    const moonPivot = new THREE.Group();
    scene.add(moonPivot);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(1.1, 64, 32), planetMaterial(0x9a9a9a, 0x555555, false, sunPos));
    moon.position.set(15, 1.5, 0);
    moonPivot.add(moon);
    for (let i = 0; i < 7; i++) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.09 + (i % 3) * 0.04, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 1.8, 0.9) }));
      const n = new THREE.Vector3(-1, 0.25 + i * 0.05, (i - 3) * 0.12).normalize();
      d.position.copy(n.clone().multiplyScalar(1.08));
      d.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
      moon.add(d);
    }
    const driver = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.2, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2, 3) }));
    driver.position.set(-0.95, -0.3, 0.45);
    driver.rotation.z = 1.1;
    moon.add(driver, glowSprite(0xffcc88, 0.9, 1).translateX(-1.1).translateY(0.3));
    scene.add(new THREE.AmbientLight(0x223344, 0.4));
    const dl = new THREE.DirectionalLight(0xffeedd, 2.2);
    dl.position.copy(sunPos);
    scene.add(dl);

    // HUD
    const gauge = kGauge(ctx);
    gauge.set(1e16);
    ctx.hud.readout('This scene', 'big').set('10¹⁶ W · K = 1.00');
    ctx.hud.readout('vs. today').set(`${(1e16 / HUMANITY_W).toFixed(0)}× humanity (K ${kardashevK(HUMANITY_W).toFixed(2)})`);
    ctx.hud.section('Road to Type I');
    const yrs = ctx.hud.readout('Years from today');
    ctx.hud.slider('Energy growth per year', { min: 0.005, max: 0.05, step: 0.001, value: 0.02, fmt: (v) => (v * 100).toFixed(1) + '%' }, (v) => yrs.set(`${yearsToReach(HUMANITY_W, 1e16, v).toFixed(0)} years`));
    yrs.set(`${yearsToReach(HUMANITY_W, 1e16, 0.02).toFixed(0)} years`);
    powerBudget(ctx, (p) => gauge.set(p));
    ctx.hud.note(`At Type I, waste heat alone (${fmtW(1e16)}) would add ~6% to the sunlight Earth must radiate away — a real climate constraint.`);
    ctx.camera.position.set(-2, 4, 17);
    ctx.controls.target.set(0, 0, 0);
    ctx.controls.minDistance = 5.5;
    const up = new THREE.Vector3(0, 1, 0);

    return {
      scene,
      usesTime: true,
      bloom: { strength: 1.0, radius: 0.55, threshold: 0.7 },
      update(dt, t) {
        earth.update(ctx.time.days, sunPos, t);
        sun.u.uTime.value = t;
        infraM.uniforms.uTime.value = t;
        ringU.uTime.value = t;
        colU.uTime.value = t;
        climbers.forEach((c) => {
          const f = 0.5 + 0.5 * Math.sin(t * 0.4 + c.userData.ph);
          c.position.copy((c.userData.dir as THREE.Vector3).clone().multiplyScalar(RE + 0.1 + f * RE * 1.0));
        });
        const sunDir = sunPos.clone().normalize();
        const q = new THREE.Quaternion();
        cdat.forEach((c, i) => {
          const a = c.a + t * 0.05 * Math.pow(RE * 2 / c.r, 1.5);
          const p = new THREE.Vector3(Math.cos(a) * c.r, c.y, Math.sin(a) * c.r);
          q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), sunDir);
          m4.compose(p, q, new THREE.Vector3(1, 1, 1));
          collectors.setMatrixAt(i, m4);
          if (i < NB) {
            const w = p.clone().applyEuler(band.rotation);
            const g = w.clone().setLength(RE * 1.01);
            beamPos.set([w.x, w.y, w.z, g.x, g.y, g.z], i * 6);
          }
        });
        collectors.instanceMatrix.needsUpdate = true;
        beamGeo.attributes.position.needsUpdate = true;
        (beams.material as THREE.LineBasicMaterial).opacity = 0.45 + 0.35 * Math.sin(t * 6);
        for (let i = 0; i < NW; i++) {
          const a = (i / NW) * Math.PI * 2 + t * 0.15;
          const c0 = new THREE.Vector3(0.6, 0.32, -0.74).normalize();
          const t1 = new THREE.Vector3().crossVectors(c0, up).normalize();
          const t2 = new THREE.Vector3().crossVectors(c0, t1);
          const p = c0.clone().multiplyScalar(Math.cos(0.34)).add(t1.multiplyScalar(Math.sin(0.34) * Math.cos(a))).add(t2.multiplyScalar(Math.sin(0.34) * Math.sin(a))).multiplyScalar(RE * 1.18);
          m4.makeTranslation(p.x, p.y, p.z);
          wsat.setMatrixAt(i, m4);
        }
        wsat.instanceMatrix.needsUpdate = true;
        moonPivot.rotation.y = t * 0.03;
        moon.rotation.y = -t * 0.03 + Math.PI;
      },
      scaleExp: () => Math.log10(ctx.camera.position.distanceTo(ctx.controls.target) * (6.371e6 / RE) * 2),
      tourCamera(p) {
        const a = -0.3 + p * 1.5;
        const d = 17 - p * 5;
        ctx.camera.position.set(Math.sin(a) * d, 3 + Math.sin(p * 3) * 2, Math.cos(a) * d);
        ctx.controls.target.set(0, 0, 0);
      },
    };
  },
};
