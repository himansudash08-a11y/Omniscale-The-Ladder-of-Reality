import * as THREE from 'three';
import type { LevelDef } from '../../core/types';
import { SolarSystem, solarScaleExp } from '../../scenes/solar';
import { starfield } from '../../scenes/common';
import { PLANETS } from '../../physics/orbits';

export const A3: LevelDef = {
  key: 'a3',
  wing: 'a',
  short: '3',
  title: '3D · Our World',
  subtitle: 'Three dimensions of space: the Sun, Earth, Moon and planets on their real clocks.',
  tags: ['REAL'],
  tagNote: 'Real periods, tilts and phases; distances & sizes compressed so everything fits on screen.',
  body: `<h3>Three spatial dimensions</h3>
    <p>Everything you have ever touched can be located with three numbers. In 3D, gravity and light spread over the surface of a sphere, so their strength falls as <b>1/r²</b> — and that inverse-square law is what allows <b>stable planetary orbits</b>.</p>
    <div class="eq">Kepler III: T² = 4π² a³ / GM☉</div>
    <p>Every planet here moves at its <b>real sidereal period</b> (Earth 365.256 d, Jupiter 4332.6 d…), from its J2000 mean longitude. Earth spins once per 23 h 56 m with its <b>23.44° tilt</b> fixed in space, so the seasons and day/night terminator are physically correct. The Moon shows real phases because it is lit by the Sun.</p>
    <p>Use the time bar to scrub ±100 years. Drag to orbit, WASD to fly.</p>`,
  scale: 11,
  create(ctx) {
    const scene = new THREE.Scene();
    scene.add(starfield());
    const sol = new SolarSystem({ labels: true, orbitColor: 0x4ef0ff });
    scene.add(sol.group);
    let follow: number = 2; // index of planet followed, -1 = sun
    const last = new THREE.Vector3();
    const focus = (i: number, dist: number) => {
      follow = i;
      sol.update(ctx.time.days, 0);
      const p = i < 0 ? new THREE.Vector3() : sol.planets[i].holder.getWorldPosition(new THREE.Vector3());
      ctx.controls.target.copy(p);
      ctx.camera.position.copy(p).add(new THREE.Vector3(dist * 0.55, dist * 0.35, dist));
      last.copy(p);
    };
    focus(2, 7);
    ctx.hud.section('Focus');
    ctx.hud.button('Earth & Moon', () => focus(2, 7));
    ctx.hud.button('Sun', () => focus(-1, 40));
    ctx.hud.button('Inner system', () => { focus(-1, 70); follow = -2; });
    ctx.hud.button('Whole system', () => { focus(-1, 210); follow = -2; });
    ctx.hud.button('Jupiter', () => focus(4, 14));
    ctx.hud.button('Saturn', () => focus(5, 14));
    const yr = ctx.hud.readout('Earth year progress');
    ctx.hud.note('Speed: [ and ] (or « »). Planet periods: ' + PLANETS.map((p) => `${p.name} ${p.period.toFixed(p.period < 1000 ? 1 : 0)} d`).join(', ') + '.');
    return {
      scene,
      usesTime: true,
      bloom: { strength: 1.1, radius: 0.6, threshold: 0.8 },
      update(dt, t) {
        sol.update(ctx.time.days, t);
        if (follow >= 0 || follow === -1) {
          const p = follow < 0 ? new THREE.Vector3() : sol.planets[follow].holder.getWorldPosition(new THREE.Vector3());
          const d = p.clone().sub(last);
          ctx.camera.position.add(d);
          ctx.controls.target.add(d);
          last.copy(p);
        }
        const frac = (((ctx.time.days - 0.0) / 365.256363) % 1 + 1) % 1;
        yr.set((frac * 100).toFixed(1) + '%');
      },
      scaleExp: () => solarScaleExp(ctx.camera.position.distanceTo(ctx.controls.target)),
      tourCamera(p) {
        const e = sol.earthWorld();
        const a = p * 1.6 + 0.4;
        const d = 9 + p * 40;
        ctx.controls.target.copy(e).multiplyScalar(1 - p);
        ctx.camera.position.set(e.x * (1 - p) + Math.cos(a) * d, 3 + p * 25, e.z * (1 - p) + Math.sin(a) * d);
        follow = -2;
      },
    };
  },
};
