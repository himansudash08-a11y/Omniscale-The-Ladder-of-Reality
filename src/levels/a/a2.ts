import * as THREE from 'three';
import type { LevelDef } from '../../core/types';
import { Earth, starfield, rng } from '../../scenes/common';
import { NOISE } from '../../core/glsl';

const R = 4; // Earth display radius
// PREM-style boundaries as fractions of Earth's radius (6371 km)
const LAYERS: [number, string][] = [[1221 / 6371, 'solid inner core (~5400 °C)'], [3480 / 6371, 'liquid outer core'], [5701 / 6371, 'lower mantle'], [6336 / 6371, 'upper mantle'], [1, 'crust']];

export const A2: LevelDef = {
  key: 'a2',
  wing: 'a',
  short: '2',
  title: '2D · Flatland',
  subtitle: 'A 3D Earth passing through a 2D world appears as a circle that grows, then shrinks.',
  tags: ['MODEL'],
  tagNote: 'Thought experiment (Abbott, 1884). Earth’s interior layers use real seismological radii.',
  body: `<h3>A sphere visits Flatland</h3>
    <p>Flatlanders live in a plane. When a 3D object passes through their world they only see its <b>cross-section</b>. Earth sweeping through the plane appears from nowhere as a dot, swells into a circle 12,742 km wide, then shrinks and vanishes.</p>
    <div class="eq">r(h) = √(R² − h²)</div>
    <p>The cut shows Earth’s real internal structure: crust, upper and lower mantle (boundary at 670 km depth), liquid outer core (from 2,891 km) and solid inner core (radius 1,221 km).</p>
    <p>A flatlander can’t even see the circle: their retina is a <b>1D line</b>, shown in the strip below as a segment of crust colour.</p>
    <p>In 2D, gravity falls as <b>1/r</b>: orbits are bound but don’t close (they precess), and sound and light waves leave lingering “tails”.</p>`,
  scale: 7.1,
  create(ctx) {
    const scene = new THREE.Scene();
    scene.add(starfield(ctx.q.stars, 6000, 2));
    const planeU = { uTime: { value: 0 }, uH: { value: 0 }, uRs: { value: 0 } };
    const plane = new THREE.Mesh(new THREE.CircleGeometry(30, 128), new THREE.ShaderMaterial({
      uniforms: planeU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform float uTime, uRs; varying vec2 vP; void main(){
        vec2 g = abs(fract(vP/1.5) - 0.5); vec2 fw = fwidth(vP/1.5);
        float line = 1.0 - min(smoothstep(0.0, fw.x*1.2, g.x), smoothstep(0.0, fw.y*1.2, g.y));
        float r = length(vP);
        float ripple = uRs > 0.01 ? exp(-pow(r - uRs - mod(uTime*3.0, 20.0), 2.0)*0.5)*0.4 : 0.0;
        float a = (0.12 + line*0.35 + ripple)*smoothstep(30.0, 18.0, r);
        vec3 c = mix(vec3(0.95,0.3,0.7), vec3(0.2,0.9,0.85), 0.5+0.5*sin(r*0.15 - uTime*0.4));
        gl_FragColor = vec4(c*1.3, a); }`,
    }));
    plane.rotation.x = -Math.PI / 2;
    scene.add(plane);
    const earth = new Earth({ radius: R, seg: 128 });
    scene.add(earth.group);
    const secU = { uH: { value: 0 }, uR: { value: R }, uRs: { value: 1 }, uTime: { value: 0 } };
    const section = new THREE.Mesh(new THREE.CircleGeometry(1, 160), new THREE.ShaderMaterial({
      defines: { OCTAVES: 3 }, uniforms: secU, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2,
      vertexShader: `uniform float uRs; varying vec2 vP; void main(){ vP = position.xy*uRs; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: NOISE + `uniform float uH, uR, uTime; varying vec2 vP;
        void main(){ float f = sqrt(dot(vP,vP) + uH*uH)/uR;
          float n = snoise(vec3(vP*1.5, uTime*0.1))*0.5+0.5;
          vec3 c;
          if (f < ${LAYERS[0][0].toFixed(4)}) c = mix(vec3(3.0,2.6,1.6), vec3(2.4,1.8,1.0), f*5.0);
          else if (f < ${LAYERS[1][0].toFixed(4)}) c = mix(vec3(2.4,1.0,0.2), vec3(1.6,0.45,0.08), (f-0.19)/0.36) * (0.85+0.3*n);
          else if (f < ${LAYERS[2][0].toFixed(4)}) c = mix(vec3(0.9,0.22,0.06), vec3(0.55,0.14,0.05), (f-0.55)/0.35) * (0.8+0.35*n);
          else if (f < ${LAYERS[3][0].toFixed(4)}) c = vec3(0.6,0.25,0.08)*(0.85+0.3*n);
          else c = vec3(0.35,0.3,0.26);
          float b = 0.0;
          ${LAYERS.slice(0, 4).map(([x]) => `b += smoothstep(0.006, 0.0, abs(f - ${x.toFixed(4)}));`).join(' ')}
          c += vec3(1.0)*b*0.8;
          gl_FragColor = vec4(c, 1.0); }`,
    }));
    section.rotation.x = -Math.PI / 2;
    scene.add(section);
    // flatlanders: little triangles and squares sliding on the plane
    const rnd = rng(2);
    const F = 26;
    const tri = new THREE.InstancedMesh(new THREE.CircleGeometry(0.45, 3), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.6, 1.6), side: THREE.DoubleSide }), F);
    const folk = Array.from({ length: F }, () => ({ a: rnd() * 6.28, r: 7 + rnd() * 18, s: (rnd() - 0.5) * 0.15 }));
    scene.add(tri);
    // flatlander 1D retina (HUD canvas)
    const note = ctx.hud.note('<div style="color:#9fb0d0;margin-bottom:4px">A flatlander’s whole view (1D retina, from the left edge):</div>');
    const cv = document.createElement('canvas');
    cv.width = 300;
    cv.height = 28;
    cv.style.width = '100%';
    cv.style.height = '28px';
    cv.style.borderRadius = '4px';
    note.appendChild?.(cv);
    const g2 = cv.getContext('2d');

    let auto = ctx.params.h == null;
    let hManual = parseFloat(ctx.params.h ?? '0');
    const layer = ctx.hud.readout('Cross-section radius', 'big');
    const centre = ctx.hud.readout('At the centre of the cut');
    const hs = ctx.hud.slider('Height of the plane through Earth', { min: -1.2, max: 1.2, step: 0.01, value: hManual, fmt: (v) => (v * 6371).toFixed(0) + ' km' }, (v) => { auto = false; hManual = v; ctx.setParam('h', v.toFixed(2)); });
    ctx.hud.toggle('Auto sweep', auto, (v) => { auto = v; if (v) ctx.setParam('h', null); });
    let show3D = true;
    ctx.hud.toggle('Show the 3D Earth (what we see)', true, (v) => (show3D = v));
    ctx.camera.position.set(0, 16, 22);
    const sunPos = new THREE.Vector3(200, 120, 160);
    const m4 = new THREE.Matrix4();
    let ph = 0;

    return {
      scene,
      bloom: { strength: 0.8, radius: 0.5, threshold: 0.7 },
      update(dt, t) {
        ph += dt;
        const hf = auto ? Math.sin(ph * 0.33) * 1.15 : hManual;
        if (auto) hs.set(hf);
        const h = hf * R;
        earth.group.position.y = -h;
        earth.update(ctx.time.days, sunPos, t);
        earth.group.visible = show3D;
        const rs = Math.abs(h) < R ? Math.sqrt(R * R - h * h) : 0;
        section.visible = rs > 0.001;
        section.scale.setScalar(Math.max(rs, 0.001));
        secU.uH.value = h;
        secU.uRs.value = rs;
        secU.uTime.value = t;
        planeU.uTime.value = t;
        planeU.uRs.value = rs;
        layer.set(rs > 0 ? `${((rs / R) * 6371).toFixed(0)} km` : 'nothing — Earth is not in Flatland');
        const f = Math.abs(hf);
        centre.set(f >= 1 ? '—' : LAYERS.find(([x]) => f < x)![1]);
        folk.forEach((p, i) => {
          p.a += p.s * dt;
          let x = Math.cos(p.a) * p.r, z = Math.sin(p.a) * p.r;
          const d = Math.hypot(x, z);
          if (d < rs + 0.6) { const k = (rs + 0.6) / d; x *= k; z *= k; }
          m4.makeRotationX(-Math.PI / 2).setPosition(x, 0.02, z);
          tri.setMatrixAt(i, m4.multiply(new THREE.Matrix4().makeRotationZ(p.a * 3 + i)));
        });
        tri.instanceMatrix.needsUpdate = true;
        if (g2) {
          g2.fillStyle = '#05060c';
          g2.fillRect(0, 0, 300, 28);
          if (rs > 0) {
            const dObs = 26; // observer distance in display units
            const ang = Math.asin(Math.min(1, rs / dObs));
            const w = (ang / (Math.PI / 4)) * 150;
            const grd = g2.createLinearGradient(150 - w, 0, 150 + w, 0);
            grd.addColorStop(0, '#2a2a2a');
            grd.addColorStop(0.5, '#a08870');
            grd.addColorStop(1, '#2a2a2a');
            g2.fillStyle = grd;
            g2.fillRect(150 - w, 4, 2 * w, 20);
          }
        }
      },
      scaleExp: () => Math.log10(ctx.camera.position.distanceTo(ctx.controls.target) * (6.371e6 / R) * 2),
      tourCamera(p) {
        auto = true;
        ctx.camera.position.set(Math.sin(p) * 20, 13 - p * 9, Math.cos(p) * 20);
        ctx.controls.target.set(0, 0, 0);
      },
    };
  },
};
