import * as THREE from 'three';
import type { LevelDef } from '../../core/types';
import { NOISE } from '../../core/glsl';
import { DEFINES, makeSun, starfield } from '../../scenes/common';
import { planck, shellTemperature, swarmPower } from '../../physics/kardashev';
import { kGauge } from './ui';

export const SILENCE: LevelDef = {
  key: 'bsilence',
  wing: 'b',
  short: 'Silence',
  title: 'The Great Silence · what would our telescopes see?',
  subtitle: 'Energy used must be radiated as waste heat. A Dyson swarm dims a star and makes it glow in the infrared.',
  tags: ['REAL', 'SPECULATIVE'],
  tagNote: 'Thermodynamics, Planck spectra & the WISE/Gaia searches: REAL. The civilisation being searched for: hypothetical.',
  body: `<h3>Looking for waste heat</h3>
    <p>Whatever a civilisation does with energy, the second law of thermodynamics says it ends as <b>heat</b>. A swarm at 1 AU absorbing sunlight must re-radiate it at about <b>394 K</b>, peaking near 7 µm — the <b>mid-infrared</b>.</p>
    <div class="eq">T = ( L / 4π R² σ )^¼     λ_peak = 2898 µm·K / T</div>
    <p>The chart is the star’s spectral energy distribution: visible starlight falls as coverage rises, and an infrared hump appears. Astronomers have looked:</p>
    <p>• <b>Ĝ survey</b> (Wright, Griffith et al. 2014–15): 100,000 galaxies in WISE data — <b>none</b> with more than ~85% of starlight reprocessed; only a few dozen with unusual mid-IR, all natural-looking.<br>• <b>Project Hephaistos</b> (2024): 7 odd infrared stars among 5 million — most likely dusty or background galaxies.<br>• Tabby’s star’s dips turned out to be dust.</p>
    <p>So far: silence. That doesn’t prove no one is there — only that nobody nearby is running Type III-scale engines.</p>`,
  scale: 11.2,
  create(ctx) {
    const scene = new THREE.Scene();
    const stars = starfield(ctx.q.stars, 6000, 99);
    scene.add(stars);
    const sun = makeSun(1.6, new THREE.Color(4.5, 2.9, 1.3));
    sun.glow.scale.setScalar(22);
    scene.add(sun.group);
    const su = { uF: { value: 0.5 }, uIR: { value: 0 }, uTime: { value: 0 } };
    const shell = new THREE.Mesh(new THREE.SphereGeometry(3, 128, 64), new THREE.ShaderMaterial({
      defines: DEFINES(), uniforms: su, side: THREE.DoubleSide, transparent: true,
      vertexShader: `varying vec3 vO; varying vec3 vN; varying vec3 vW; void main(){ vO = normalize(position); vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: NOISE + `uniform float uF, uIR, uTime; varying vec3 vO; varying vec3 vN; varying vec3 vW;
        void main(){
          vec3 q = vO*14.0; vec3 id = floor(q);
          float r = fract(sin(dot(id, vec3(12.9898,78.233,37.719)))*43758.5453);
          if (r > uF) discard;
          vec3 g = abs(fract(q) - 0.5); float seam = step(0.44, max(g.x, max(g.y, g.z)));
          float facing = dot(normalize(vN), normalize(cameraPosition - vW));
          vec3 vis = vec3(0.06,0.05,0.045)*(1.0 - seam) + vec3(0.25,0.18,0.1)*seam;
          vec3 ir = vec3(1.8,0.5,0.12)*(0.7 + 0.3*sin(uTime + r*30.0))*(1.0 - 0.4*seam);
          gl_FragColor = vec4(mix(vis, ir, uIR), 1.0);
        }`,
    }));
    scene.add(shell);

    let f = parseFloat(ctx.params.f ?? '0.5');
    let rAU = parseFloat(ctx.params.r ?? '1');
    let ir = ctx.params.ir === '1';
    const gauge = kGauge(ctx, 'Power captured');
    ctx.hud.section('Swarm seen from afar');
    ctx.hud.slider('Coverage of the star', { min: 0, max: 1, step: 0.01, value: f, fmt: (v) => (v * 100).toFixed(0) + '%' }, (v) => { f = v; ctx.setParam('f', v.toFixed(2)); draw(); });
    ctx.hud.slider('Swarm radius', { min: 0.3, max: 10, step: 0.1, value: rAU, fmt: (v) => v.toFixed(1) + ' AU' }, (v) => { rAU = v; ctx.setParam('r', v.toFixed(1)); draw(); });
    ctx.hud.toggle('Infrared telescope view (e.g. WISE, JWST)', ir, (v) => { ir = v; ctx.setParam('ir', v ? 1 : null); });
    const tr = ctx.hud.readout('Waste-heat temperature', 'big');
    const pk = ctx.hud.readout('Infrared peak');
    const vis = ctx.hud.readout('Visible brightness');
    const note = ctx.hud.note('<div style="color:#9fb0d0;margin-bottom:3px">Spectrum (λF<sub>λ</sub>, log–log) · W1–W4 = WISE bands</div>');
    const cv = document.createElement('canvas');
    cv.width = 600;
    cv.height = 260;
    cv.style.width = '100%';
    cv.style.borderRadius = '6px';
    note.appendChild?.(cv);
    const g = cv.getContext('2d');
    const lam = (x: number) => Math.pow(10, -7 + x * 3); // 0.1 µm … 100 µm
    function curve(T: number): (l: number) => number {
      const peak = 2.898e-3 / T;
      const norm = peak * planck(peak, T);
      return (l: number) => (l * planck(l, T)) / norm;
    }
    function draw(): void {
      const T = shellTemperature(rAU);
      tr.set(`${T.toFixed(0)} K`);
      pk.set(`${(2898 / T).toFixed(1)} µm`);
      vis.set(`${((1 - f) * 100).toFixed(0)}% of normal`);
      gauge.set(Math.max(1, swarmPower(f)));
      if (!g) return;
      const W = 600, Hh = 260, pad = 30;
      g.fillStyle = '#05070d';
      g.fillRect(0, 0, W, Hh);
      const X = (x: number) => pad + x * (W - pad * 2);
      const Y = (v: number) => Hh - pad - ((Math.log10(Math.max(v, 1e-4)) + 4) / 4.2) * (Hh - pad * 2);
      g.strokeStyle = 'rgba(255,255,255,0.12)';
      g.fillStyle = '#8592ad';
      g.font = '16px monospace';
      for (const [l, s] of [[1e-7, '0.1'], [1e-6, '1'], [1e-5, '10'], [1e-4, '100 µm']] as [number, string][]) {
        const x = X((Math.log10(l) + 7) / 3);
        g.beginPath(); g.moveTo(x, pad); g.lineTo(x, Hh - pad); g.stroke();
        g.fillText(s, x - 10, Hh - 8);
      }
      g.fillStyle = 'rgba(120,200,255,0.12)';
      const vx0 = X((Math.log10(0.38e-6) + 7) / 3), vx1 = X((Math.log10(0.75e-6) + 7) / 3);
      g.fillRect(vx0, pad, vx1 - vx0, Hh - pad * 2);
      for (const [b, n] of [[3.4, 'W1'], [4.6, 'W2'], [12, 'W3'], [22, 'W4']] as [number, string][]) {
        const x = X((Math.log10(b * 1e-6) + 7) / 3);
        g.strokeStyle = 'rgba(255,107,213,0.5)';
        g.beginPath(); g.moveTo(x, pad); g.lineTo(x, Hh - pad); g.stroke();
        g.fillStyle = '#ff9ae6';
        g.fillText(n, x - 10, pad - 8);
      }
      const star = curve(5772), heat = curve(T);
      const plot = (fn: (l: number) => number, col: string, w: number) => {
        g.strokeStyle = col; g.lineWidth = w; g.beginPath();
        for (let i = 0; i <= 300; i++) { const x = i / 300; const y = Y(fn(lam(x))); i ? g.lineTo(X(x), y) : g.moveTo(X(x), y); }
        g.stroke(); g.lineWidth = 1;
      };
      plot((l) => (1 - f) * star(l), '#ffd76a', 2);
      plot((l) => f * heat(l), '#ff6a3a', 2);
      plot((l) => (1 - f) * star(l) + f * heat(l), 'rgba(255,255,255,0.8)', 1.5);
      g.fillStyle = '#ffd76a'; g.fillText('starlight', X(0.02), Y(0.9 * (1 - f) + 1e-3) - 6);
      g.fillStyle = '#ff6a3a'; g.fillText('waste heat', X(0.62), pad + 18);
    }
    draw();
    ctx.camera.position.set(0, 2, 13);
    ctx.controls.target.set(0, 0, 0);
    return {
      scene,
      bloom: { strength: 1.2, radius: 0.6, threshold: 0.6 },
      update(dt, t) {
        su.uF.value = f;
        su.uIR.value += ((ir ? 1 : 0) - su.uIR.value) * Math.min(1, dt * 3);
        su.uTime.value = t;
        sun.u.uTime.value = t;
        const irv = su.uIR.value;
        (sun.glow.material as THREE.SpriteMaterial).opacity = (1 - f * 0.92) * (1 - irv * 0.8);
        sun.mesh.visible = irv < 0.95 || f < 0.99;
        (stars.material as THREE.ShaderMaterial).uniforms.uBright.value = 1 - irv * 0.75;
        (stars.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
        shell.rotation.y = t * 0.03;
      },
      tourCamera(p) {
        f = Math.min(0.95, p * 1.4);
        ir = p > 0.5;
        ctx.camera.position.set(Math.sin(p) * 13, 2, Math.cos(p) * 13);
        ctx.controls.target.set(0, 0, 0);
        draw();
      },
    };
  },
};
