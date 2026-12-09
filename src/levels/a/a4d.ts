import * as THREE from 'three';
import type { LevelDef } from '../../core/types';
import { starfield } from '../../scenes/common';
import { PLANES, rotation6, apply4, project4to3, tesseractVertices, tesseractEdges, hopf, type Plane, type Vec4 } from '../../physics/rot4d';

const wColor = (w: number, out: THREE.Color) => out.setHSL(0.55 - (w + 1) * 0.28, 0.9, 0.55).multiplyScalar(1.8);

export const A4D: LevelDef = {
  key: 'a4d',
  wing: 'a',
  short: '4D',
  title: '4D rotation viewer',
  subtitle: 'A tesseract and a 3-sphere rotated with real 4×4 rotation matrices, then projected into 3D.',
  tags: ['REAL'],
  tagNote: 'Exact mathematics of 4D Euclidean space. Not a claim that a 4th spatial dimension physically exists.',
  body: `<h3>Rotating in four dimensions</h3>
    <p>In 4D you rotate <b>in a plane</b>, not about an axis, and there are six planes: xy, xz, xw, yz, yw, zw. Each is a Givens matrix; we compose them every frame and apply them to the 4D points, then project to 3D with a perspective “4D camera” on the w-axis.</p>
    <div class="eq">x' = x cos θ − w sin θ<br>w' = x sin θ + w cos θ   (xw-plane)</div>
    <p>The <b>tesseract</b> (16 vertices, 32 edges) seems to turn inside-out: that is what a rigid 4D rotation looks like as a 3D shadow, just as a rotating cube’s 2D shadow seems to deform. Colour shows the hidden w-coordinate (blue = near, red = far).</p>
    <p>The <b>3-sphere</b> is drawn as Hopf fibres: great circles that fill S³, every pair linked once.</p>
    <p>The live matrix below is the actual transform being applied.</p>`,
  scale: 0,
  create(ctx) {
    const scene = new THREE.Scene();
    scene.add(starfield(ctx.q.stars, 6000, 44));
    const speeds: Record<Plane, number> = { xy: 0, xz: 0.12, xw: 0.45, yz: 0, yw: 0.2, zw: 0.3 };
    for (const p of PLANES) if (ctx.params[p] != null) speeds[p] = parseFloat(ctx.params[p]);
    const ang: Record<Plane, number> = { xy: 0, xz: 0, xw: 0, yz: 0, yw: 0, zw: 0 };
    let dist = 3;
    let shape: 'tesseract' | 'sphere' = ctx.params.shape === 'sphere' ? 'sphere' : 'tesseract';
    // tesseract: instanced edge cylinders + vertex spheres
    const V = tesseractVertices();
    const E = tesseractEdges();
    const tess = new THREE.Group();
    const edgeMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 8, 1, true), new THREE.MeshBasicMaterial(), E.length);
    const vertMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 14, 10), new THREE.MeshBasicMaterial(), V.length);
    edgeMesh.frustumCulled = vertMesh.frustumCulled = false;
    tess.add(edgeMesh, vertMesh);
    // translucent "cells" hint: inner/outer cube faces as a soft hull
    scene.add(tess);
    // hopf fibration
    const fibres: [number, number][] = [];
    const etas = ctx.q.test ? [0.4, 0.8, 1.2] : [0.25, 0.5, 0.785, 1.05, 1.32];
    for (const eta of etas) for (let k = 0; k < (ctx.q.test ? 8 : 14); k++) fibres.push([eta, (k / (ctx.q.test ? 8 : 14)) * Math.PI * 2]);
    const SEG = 80;
    const hp = new Float32Array(fibres.length * SEG * 2 * 3);
    const hc = new Float32Array(hp.length);
    const hgeo = new THREE.BufferGeometry();
    hgeo.setAttribute('position', new THREE.BufferAttribute(hp, 3));
    hgeo.setAttribute('color', new THREE.BufferAttribute(hc, 3));
    const hopfLines = new THREE.LineSegments(hgeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95 }));
    hopfLines.frustumCulled = false;
    scene.add(hopfLines);

    ctx.hud.section('Shape');
    ctx.hud.button('Tesseract', () => { shape = 'tesseract'; ctx.setParam('shape', null); });
    ctx.hud.button('3-sphere (Hopf fibres)', () => { shape = 'sphere'; ctx.setParam('shape', 'sphere'); });
    ctx.hud.section('Angular speed in each plane (rad/s)');
    for (const p of PLANES) ctx.hud.slider(p.toUpperCase() + (p.includes('w') ? '  (into 4D)' : ''), { min: -1, max: 1, step: 0.01, value: speeds[p] }, (v) => { speeds[p] = v; ctx.setParam(p, v.toFixed(2)); });
    ctx.hud.slider('4D camera distance', { min: 1.6, max: 8, step: 0.05, value: dist }, (v) => (dist = v));
    ctx.hud.button('Reset angles', () => PLANES.forEach((p) => (ang[p] = 0)));
    const mat = ctx.hud.readout('R(t) =');
    ctx.camera.position.set(0, 1.5, 7.5);
    const m4 = new THREE.Matrix4();
    const col = new THREE.Color();
    const up = new THREE.Vector3(0, 1, 0);
    let tick = 0;

    return {
      scene,
      bloom: { strength: 1.0, radius: 0.45, threshold: 0.5 },
      update(dt) {
        for (const p of PLANES) ang[p] += speeds[p] * dt;
        const R = rotation6(ang);
        tess.visible = shape === 'tesseract';
        hopfLines.visible = shape === 'sphere';
        if (shape === 'tesseract') {
          const P = V.map((v) => apply4(R, v.map((x) => x * 0.9) as Vec4));
          const Q = P.map((v) => new THREE.Vector3(...project4to3(v, dist)));
          P.forEach((v, i) => {
            m4.makeTranslation(Q[i].x, Q[i].y, Q[i].z);
            vertMesh.setMatrixAt(i, m4.scale(new THREE.Vector3().setScalar(dist / (dist - v[3]))));
            vertMesh.setColorAt(i, wColor(v[3], col));
          });
          E.forEach(([a, b], i) => {
            const d = Q[b].clone().sub(Q[a]);
            const len = d.length();
            m4.compose(Q[a].clone().lerp(Q[b], 0.5), new THREE.Quaternion().setFromUnitVectors(up, d.normalize()), new THREE.Vector3(1, len, 1));
            edgeMesh.setMatrixAt(i, m4);
            edgeMesh.setColorAt(i, wColor((P[a][3] + P[b][3]) / 2, col));
          });
          edgeMesh.instanceMatrix.needsUpdate = vertMesh.instanceMatrix.needsUpdate = true;
          if (edgeMesh.instanceColor) edgeMesh.instanceColor.needsUpdate = true;
          if (vertMesh.instanceColor) vertMesh.instanceColor.needsUpdate = true;
        } else {
          let o = 0;
          for (const [eta, phase] of fibres) {
            let prev: [number, number, number] | null = null;
            let pw = 0;
            for (let s = 0; s <= SEG; s++) {
              const th = (s / SEG) * Math.PI * 2;
              const v = apply4(R, hopf(eta, th + phase, th));
              const q = project4to3(v, Math.max(dist, 1.3));
              if (prev) {
                hp.set(prev, o * 3);
                hp.set(q, o * 3 + 3);
                wColor((v[3] + pw) / 2, col);
                hc.set([col.r, col.g, col.b, col.r, col.g, col.b], o * 3);
                o += 2;
              }
              prev = q;
              pw = v[3];
            }
          }
          hgeo.attributes.position.needsUpdate = true;
          hgeo.attributes.color.needsUpdate = true;
        }
        if ((tick += dt) > 0.2) {
          tick = 0;
          const rows = [0, 1, 2, 3].map((i) => R.slice(i * 4, i * 4 + 4).map((x) => (x >= 0 ? ' ' : '') + x.toFixed(2)).join(' '));
          mat.set(`<pre style="margin:0;font-size:11px;line-height:1.3">${rows.join('\n')}</pre>`);
        }
      },
      tourCamera(p) {
        shape = p < 0.55 ? 'tesseract' : 'sphere';
        ctx.camera.position.set(Math.sin(p * 1.5) * 7.5, 1.5, Math.cos(p * 1.5) * 7.5);
        ctx.controls.target.set(0, 0, 0);
      },
    };
  },
};
