import * as THREE from 'three';
import type { LevelDef } from '../core/types';
import { Earth, makeSun, planetMaterial, starfield } from '../scenes/common';
import { MOON, meanLongitude } from '../physics/orbits';

function portal(color: THREE.Color): { group: THREE.Group; u: { uTime: { value: number }; uHover: { value: number } } } {
  const u = { uTime: { value: 0 }, uCol: { value: color }, uHover: { value: 0 } };
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(2.2, 96),
    new THREE.ShaderMaterial({
      uniforms: u as any,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform float uTime; uniform vec3 uCol; uniform float uHover; varying vec2 vUv;
        void main(){ vec2 p = vUv-0.5; float r = length(p)*2.0; float a = atan(p.y,p.x);
          float sw = sin(a*6.0 + 1.0/(r+0.08)*2.2 - uTime*2.5)*0.5+0.5;
          float rings = sin(r*30.0 - uTime*4.0)*0.5+0.5;
          float core = smoothstep(0.55, 0.0, r);
          vec3 c = uCol*(sw*0.7 + rings*0.25)*smoothstep(1.0,0.2,r)*(1.2+uHover) + vec3(1.0)*core*0.6*(1.0+uHover);
          float alpha = smoothstep(1.0, 0.9, r);
          gl_FragColor = vec4(c*1.4, alpha*0.92); }`,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.25, 0.05, 16, 160), new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(4) }));
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.012, 8, 160), new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(2.5) }));
  const g = new THREE.Group();
  g.add(disc, ring, ring2);
  g.userData.rings = [ring, ring2];
  return { group: g, u };
}

export const HUB: LevelDef = {
  key: 'hub',
  wing: 'hub',
  short: 'Hub',
  title: 'The Ladder of Reality',
  subtitle: 'Choose a ladder. Every scene is tagged REAL, MODEL or SPECULATIVE.',
  tags: ['REAL'],
  tagNote: 'Earth, Moon & Sun lighting are real; surface continents are procedural, not real geography.',
  body: '',
  scale: 7.3,
  create(ctx) {
    const scene = new THREE.Scene();
    scene.add(starfield());
    const earth = new Earth({ radius: 3, seg: 160 });
    scene.add(earth.group);
    const sunPos = new THREE.Vector3(700, 90, -520);
    const sun = makeSun(14);
    sun.group.position.copy(sunPos);
    sun.glow.scale.setScalar(260);
    scene.add(sun.group);
    const moonMat = planetMaterial(0x9a9a9a, 0x5e5e5e, false, sunPos);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(0.82, 64, 32), moonMat);
    scene.add(moon);

    const A = portal(new THREE.Color(0.25, 0.9, 1.0));
    const B = portal(new THREE.Color(1.0, 0.62, 0.2));
    A.group.position.set(-9.2, 0.6, -3);
    B.group.position.set(9.2, 0.6, -3);
    A.group.rotation.y = 0.35;
    B.group.rotation.y = -0.35;
    scene.add(A.group, B.group);

    ctx.camera.position.set(0, 1.6, 17);
    ctx.controls.target.set(0, 0.4, 0);
    ctx.controls.minDistance = 5;
    ctx.controls.maxDistance = 80;

    const layer = ctx.hud.hubContent(`
      <div class="hub-title"><h1>OMNISCALE</h1><p>The Ladder of Reality</p></div>
      <div class="doors">
        <button class="glass door a" data-go="a1"><small>Wing A · press A</small><h2>The Dimensional Ladder</h2>
          <p>Earth and the Solar System through the 11 dimensions of M-theory — from a 1D line-world to colliding branes. Plus a real 4D-rotation viewer.</p></button>
        <button class="glass door b" data-go="b1"><small>Wing B · press B</small><h2>The Kardashev Ladder</h2>
          <p>Civilisations measured in watts: humanity at K≈0.73, then Type I to Type VII — Dyson swarms, harvested galaxies, and beyond.</p></button>
        <button class="glass door s" data-go="sol"><small>Observatory · press S</small><h2>Solar System &amp; Future Engine</h2>
          <p>Every planet, major moon and dwarf planet on real orbits, true or explorer scale — then drag time from 4.6 billion years ago to the far future.</p></button>
      </div>
      <div class="hub-tour"><button class="btn" data-go="tour">▶ Grand Tour (auto, ~4.5 min) · T</button></div>`);
    layer.querySelectorAll<HTMLElement>('[data-go]').forEach((b) => (b.onclick = () => ctx.hud.onNav?.(b.dataset.go!)));

    // portal hover/click via raycast
    const ray = new THREE.Raycaster();
    const mouse = new THREE.Vector2(9, 9);
    let hover: 'a' | 'b' | null = null;
    const onMove = (e: PointerEvent) => mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    let downAt = 0;
    const onDown = () => (downAt = performance.now());
    const onUp = () => {
      if (hover && performance.now() - downAt < 250) ctx.hud.onNav?.(hover === 'a' ? 'a1' : 'b1');
    };
    const canvas = ctx.renderer.domElement;
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointerup', onUp);

    const base = ctx.camera.position.clone();
    return {
      scene,
      usesTime: false,
      bloom: { strength: 1.0, radius: 0.7, threshold: 0.7 },
      update(dt, t) {
        const days = ctx.time.days;
        earth.update(days, sunPos, t);
        const ml = meanLongitude({ L0: 218.316, period: MOON.period }, days);
        moon.position.set(Math.cos(ml + t * 0.05) * 9, 1.5, -Math.sin(ml + t * 0.05) * 9 - 4);
        sun.u.uTime.value = t;
        A.u.uTime.value = t;
        B.u.uTime.value = t * 1.1;
        for (const P of [A, B]) {
          const [r1, r2] = P.group.userData.rings as THREE.Mesh[];
          r1.rotation.z = t * 0.3;
          r2.rotation.z = -t * 0.2;
          r2.rotation.x = Math.sin(t * 0.5) * 0.3;
        }
        if (!ctx.touring && ctx.controls.enabled && !ctx.controls.autoRotate) {
          // gentle cinematic drift
          base.y = 1.6 + Math.sin(t * 0.21) * 0.4;
        }
        ray.setFromCamera(mouse, ctx.camera);
        const hits = ray.intersectObjects([A.group, B.group], true);
        hover = hits.length ? (hits[0].object.parent === A.group ? 'a' : 'b') : null;
        A.u.uHover.value += ((hover === 'a' ? 1 : 0) - A.u.uHover.value) * Math.min(1, dt * 6);
        B.u.uHover.value += ((hover === 'b' ? 1 : 0) - B.u.uHover.value) * Math.min(1, dt * 6);
        canvas.style.cursor = hover ? 'pointer' : '';
      },
      dispose() {
        canvas.removeEventListener('pointermove', onMove);
        canvas.removeEventListener('pointerdown', onDown);
        canvas.removeEventListener('pointerup', onUp);
        canvas.style.cursor = '';
      },
      scaleExp() {
        return Math.log10(ctx.camera.position.distanceTo(ctx.controls.target) * (6.371e6 / 3) * 2);
      },
      tourCamera(p) {
        const a = p * 0.9 - 0.45;
        ctx.camera.position.set(Math.sin(a) * 18, 1.5 + p * 1.5, Math.cos(a) * 18);
        ctx.controls.target.set(0, 0.4, 0);
      },
    };
  },
};
