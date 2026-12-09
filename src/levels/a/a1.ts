import * as THREE from 'three';
import type { LevelDef } from '../../core/types';
import { glowSprite, orbitLine, textSprite } from '../../scenes/common';
import { PLANETS, meanLongitude } from '../../physics/orbits';

interface Bead { name: string; col: THREE.Color; r: number; mass: number; a: number; period: number; L0: number; mesh: THREE.Mesh; x: number; v: number; drop: THREE.Line; ghost: THREE.Mesh }

const scaleA = (a: number) => 3 + 7 * Math.sqrt(a);

export const A1: LevelDef = {
  key: 'a1',
  wing: 'a',
  short: '1',
  title: '1D · Line-world',
  subtitle: 'One dimension: Earth is a point on a line. Everything can only move left or right.',
  tags: ['MODEL'],
  tagNote: 'A thought experiment: the shadow of the real Solar System on a line, and toy 1D gravity.',
  body: `<h3>Life on a line</h3>
    <p>In a one-dimensional universe every object is a segment on a line. You can only move <b>left or right</b>, you can never pass your neighbours, and your whole field of view is <b>two points</b>: whoever is immediately to your left and right.</p>
    <p><b>Shadow mode</b> shows the real Solar System (real periods) projected onto a line: each world slides back and forth like a piston. Their shadows pass through each other, which true line-beings never could.</p>
    <p><b>True 1D physics</b> switches on toy line-gravity. In 1D, Gauss’s law makes the pull <b>constant with distance</b>, so there is no stable orbit: everything falls together, collides and bounces.</p>
    <div class="eq">F = G₁ m₁ m₂ · sign(x₂ − x₁)   (independent of distance)</div>
    <p>Nothing can go around anything in 1D: orbits, knots and even simple nerves need more room.</p>`,
  scale: 12.5,
  create(ctx) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x010207);
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 160, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.6, 2.2) }));
    line.rotation.z = Math.PI / 2;
    scene.add(line);
    for (let i = -40; i <= 40; i++) {
      const tk = new THREE.Mesh(new THREE.BoxGeometry(0.03, i % 5 ? 0.25 : 0.6, 0.03), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.6, 0.8) }));
      tk.position.x = i * 2;
      scene.add(tk);
    }
    const ghosts = new THREE.Group();
    ghosts.position.y = 0;
    scene.add(ghosts);
    const beads: Bead[] = [];
    const sun = new THREE.Mesh(new THREE.SphereGeometry(1.1, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.6, 1) }));
    scene.add(sun, glowSprite(0xffaa55, 10, 1.2));
    const pick = ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter'];
    for (const name of pick) {
      const p = PLANETS.find((x) => x.name === name)!;
      const col = name === 'Earth' ? new THREE.Color(0.4, 1.6, 2.6) : new THREE.Color(p.color[0]).multiplyScalar(1.6);
      const r = name === 'Earth' ? 0.55 : name === 'Jupiter' ? 0.8 : 0.4;
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 12), new THREE.MeshBasicMaterial({ color: col }));
      scene.add(mesh);
      const lbl = textSprite(name.toUpperCase(), name === 'Earth' ? '#7ff6ff' : '#9fb0d0', 0.7);
      lbl.position.y = 1.3;
      mesh.add(lbl);
      const ghost = new THREE.Mesh(new THREE.SphereGeometry(r * 0.7, 16, 8), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35 }));
      const ol = orbitLine(scaleA(p.a), 0x335577, 0.35);
      ghosts.add(ol, ghost);
      const drop = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineDashedMaterial({ color: col, dashSize: 0.3, gapSize: 0.25, transparent: true, opacity: 0.5 }));
      scene.add(drop);
      beads.push({ name, col, r, mass: name === 'Jupiter' ? 3 : 1, a: p.a, period: p.period, L0: p.L0, mesh, x: 0, v: 0, drop, ghost });
    }
    const retina = new THREE.Group();
    const pxL = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const pxR = pxL.clone();
    pxR.material = new THREE.MeshBasicMaterial({ color: 0xffffff });
    pxL.position.x = -0.35;
    pxR.position.x = 0.35;
    const rl = textSprite('EARTH’S ENTIRE VIEW', '#7ff6ff', 0.55);
    rl.position.y = 0.75;
    retina.add(pxL, pxR, rl);
    scene.add(retina);

    let mode: 'shadow' | 'physics' = ctx.params.mode === 'physics' ? 'physics' : 'shadow';
    const seen = ctx.hud.readout('Earth sees', 'big');
    ctx.hud.section('Mode');
    const resetPhysics = () => {
      for (const b of beads) {
        const L = meanLongitude(b, ctx.time.days);
        b.x = scaleA(b.a) * Math.cos(L);
        b.v = 0;
      }
    };
    ctx.hud.button('Shadow of the real Solar System', () => { mode = 'shadow'; ctx.setParam('mode', null); });
    ctx.hud.button('True 1D gravity (no orbits)', () => { mode = 'physics'; resetPhysics(); ctx.setParam('mode', 'physics'); });
    let showSrc = true;
    ctx.hud.toggle('Show the 3D source of the shadow', true, (v) => (showSrc = v));
    resetPhysics();
    ctx.camera.position.set(0, 10, 34);
    ctx.controls.target.set(0, 0, 0);
    const sunB = { x: 0, v: 0, mass: 8 };

    return {
      scene,
      usesTime: true,
      bloom: { strength: 0.9, radius: 0.4, threshold: 0.5 },
      update(dt) {
        ghosts.visible = showSrc && mode === 'shadow';
        if (mode === 'shadow') {
          for (const b of beads) {
            const L = meanLongitude(b, ctx.time.days);
            const r = scaleA(b.a);
            b.x = r * Math.cos(L);
            b.ghost.position.set(b.x, 0, -r * Math.sin(L));
            const pos = b.drop.geometry.attributes.position as THREE.BufferAttribute;
            pos.setXYZ(0, b.x, 0, -r * Math.sin(L));
            pos.setXYZ(1, b.x, 0, 0);
            pos.needsUpdate = true;
            b.drop.computeLineDistances();
            b.drop.visible = showSrc;
          }
          sunB.x = 0;
        } else {
          // toy 1D gravity with elastic collisions; sun is a heavy bead too
          const all = [sunB, ...beads];
          const steps = 8;
          const h = Math.min(dt, 0.05) / steps;
          for (let s = 0; s < steps; s++) {
            for (const a of all) {
              let acc = 0;
              for (const b of all) if (a !== b) acc += 0.35 * b.mass * Math.sign(b.x - a.x);
              a.v += acc * h;
            }
            for (const a of all) a.x += a.v * h;
            const sorted = [...all].sort((p, q) => p.x - q.x);
            for (let i = 0; i < sorted.length - 1; i++) {
              const p = sorted[i], q = sorted[i + 1];
              const gap = 1.0;
              if (q.x - p.x < gap && p.v > q.v) {
                const m1 = p.mass, m2 = q.mass;
                const v1 = ((m1 - m2) * p.v + 2 * m2 * q.v) / (m1 + m2);
                const v2 = ((m2 - m1) * q.v + 2 * m1 * p.v) / (m1 + m2);
                p.v = v1 * 0.98; q.v = v2 * 0.98;
              }
            }
          }
          for (const b of beads) b.drop.visible = false;
        }
        sun.position.x = sunB.x;
        for (const b of beads) b.mesh.position.set(b.x, 0, 0);
        const order = [{ name: 'Sun', x: sunB.x, col: new THREE.Color(4, 2.6, 1) }, ...beads.map((b) => ({ name: b.name, x: b.x, col: b.col }))].sort((p, q) => p.x - q.x);
        const ei = order.findIndex((o) => o.name === 'Earth');
        const L = order[ei - 1];
        const R = order[ei + 1];
        (pxL.material as THREE.MeshBasicMaterial).color.copy(L ? L.col : new THREE.Color(0.02, 0.02, 0.05));
        (pxR.material as THREE.MeshBasicMaterial).color.copy(R ? R.col : new THREE.Color(0.02, 0.02, 0.05));
        const e = beads.find((b) => b.name === 'Earth')!;
        retina.position.set(e.x, 2.6, 0);
        seen.set(`← ${L ? L.name : 'darkness'} · ${R ? R.name : 'darkness'} →`);
      },
      tourCamera(p) {
        if (p > 0.55 && mode === 'shadow') { mode = 'physics'; resetPhysics(); }
        if (p < 0.1) mode = 'shadow';
        ctx.camera.position.set(Math.sin(p * 0.8 - 0.4) * 34, 14 - p * 8, Math.cos(p * 0.8 - 0.4) * 34);
        ctx.controls.target.set(0, 0, 0);
      },
    };
  },
};
