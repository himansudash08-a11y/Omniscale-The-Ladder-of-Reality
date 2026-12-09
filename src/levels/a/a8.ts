import * as THREE from 'three';
import type { LevelDef } from '../../core/types';
import { Earth, makeSun, starfield, textSprite } from '../../scenes/common';

/** Toy scalings for a universe with modified constants (fixed stellar mass and orbit). See README. */
export function universe(g: number, alpha: number, lambda: number) {
  const L = Math.pow(g, 4) * Math.pow(alpha, -2); // solar luminosity / L☉
  const T = 288 * Math.pow(L, 0.25); // Earth surface temperature (K), greenhouse included at baseline
  const life = 10 / L; // main-sequence lifetime (Gyr)
  const Tstar = 5772 * Math.pow(L, 0.25); // photosphere temperature (fixed radius)
  const structure = 1 / (1 + Math.pow(lambda / 300, 2)); // fraction of galaxies that still form (Weinberg-style bound)
  const chem = Math.abs(Math.log(alpha)) < Math.log(1.25);
  const water = T > 273 && T < 373;
  const habitable = water && life > 1 && chem && structure > 0.3;
  return { L, T, life, Tstar, structure, chem, water, habitable };
}

/** Approximate blackbody colour (linear RGB, normalised) for a temperature in K. */
export function blackbody(T: number): THREE.Color {
  const t = T / 100;
  let r: number, g: number, b: number;
  if (t <= 66) { r = 255; g = 99.47 * Math.log(t) - 161.12; b = t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04; }
  else { r = 329.7 * Math.pow(t - 60, -0.1332); g = 288.12 * Math.pow(t - 60, -0.0755); b = 255; }
  const c = new THREE.Color().setRGB(Math.min(255, Math.max(0, r)) / 255, Math.min(255, Math.max(0, g)) / 255, Math.min(255, Math.max(0, b)) / 255, THREE.SRGBColorSpace);
  return c;
}

export const A8: LevelDef = {
  key: 'a8',
  wing: 'a',
  short: '8',
  title: '8D · A landscape of possible universes',
  subtitle: 'Turn the dials of nature’s constants and watch Earth’s sky, Sun and climate respond.',
  tags: ['SPECULATIVE', 'MODEL'],
  tagNote: 'Other universes: SPECULATIVE (string “landscape”, eternal inflation). Responses use crude toy scalings: MODEL.',
  body: `<h3>Fine-tuning dials</h3>
    <p>String theory may allow ~10⁵⁰⁰ stable vacua, each with different constants — a <b>landscape</b>. Whether those universes actually exist is unknown. We can still ask: <i>what would Earth be like with different constants?</i></p>
    <p>Toy scalings (holding the Sun’s mass and Earth’s orbit fixed):</p>
    <div class="eq">L ∝ G⁴ α⁻²   T⊕ ∝ L^¼   t★ ∝ 1/L</div>
    <p>• Stronger <b>gravity G</b> squeezes the Sun: it burns far brighter and dies young.<br>• The <b>fine-structure constant α</b> sets atomic and chemical energies (∝ α²); stray far and chemistry — and the carbon-making Hoyle resonance — changes beyond recognition.<br>• A much larger <b>cosmological constant Λ</b> blows matter apart before galaxies form (Weinberg 1987): the night sky goes dark.</p>
    <p>These are cartoons for intuition, not predictions.</p>`,
  scale: 7.4,
  create(ctx) {
    const scene = new THREE.Scene();
    const stars = starfield(ctx.q.stars, 6000, 8);
    scene.add(stars);
    const earth = new Earth({ radius: 3, seg: 128 });
    scene.add(earth.group);
    const sun = makeSun(10);
    const sunPos = new THREE.Vector3(-420, 60, -380);
    sun.group.position.copy(sunPos);
    sun.glow.scale.setScalar(200);
    scene.add(sun.group);
    // compare mode: a reference Earth from our universe, side by side
    const ref = new Earth({ radius: 3, seg: 96 });
    ref.u.uSunCol.value.copy(blackbody(5772));
    scene.add(ref.group);
    const lblRef = textSprite('OUR UNIVERSE', '#7dffb4', 0.7);
    const lblMod = textSprite('MODIFIED CONSTANTS', '#ff9ae6', 0.7);
    lblRef.position.y = 3.9;
    lblMod.position.y = 3.9;
    ref.group.add(lblRef);
    earth.group.add(lblMod);
    let compare = ctx.params.cmp === '1';
    let split = compare ? 1 : 0;
    let g = parseFloat(ctx.params.G ?? '1');
    let al = parseFloat(ctx.params.alpha ?? '1');
    let lam = parseFloat(ctx.params.L ?? '1');
    ctx.hud.section('Constants (× our values)');
    const log = (v: number) => '×' + (v >= 10 ? v.toFixed(0) : v.toFixed(2));
    ctx.hud.slider('Gravity G', { min: 0.5, max: 1.6, step: 0.01, value: g, fmt: log }, (v) => { g = v; ctx.setParam('G', v.toFixed(2)); });
    ctx.hud.slider('Fine-structure α (1/137)', { min: 0.5, max: 2, step: 0.01, value: al, fmt: log }, (v) => { al = v; ctx.setParam('alpha', v.toFixed(2)); });
    const lamS = ctx.hud.slider('Cosmological constant Λ (log)', { min: 0, max: 4, step: 0.01, value: Math.log10(lam), fmt: (v) => log(Math.pow(10, v)) }, (v) => { lam = Math.pow(10, v); ctx.setParam('L', lam.toFixed(1)); });
    ctx.hud.toggle('Compare side by side with our universe', compare, (v) => { compare = v; ctx.setParam('cmp', v ? 1 : null); if (v) { ctx.camera.position.set(0, 3, 21); ctx.controls.target.set(0, 0, 0); } });
    ctx.hud.button('Reset to our universe', () => { g = 1; al = 1; lam = 1; ctx.setParam('G', null); ctx.setParam('alpha', null); ctx.setParam('L', null); });
    const rL = ctx.hud.readout('Sun’s luminosity');
    const rT = ctx.hud.readout('Earth’s mean temperature');
    const rLife = ctx.hud.readout('Sun’s lifetime');
    const rS = ctx.hud.readout('Galaxies that form');
    const verdict = ctx.hud.readout('Verdict', 'big');
    void lamS;
    ctx.camera.position.set(compare ? 0 : 5, compare ? 3 : 2, compare ? 21 : 11);
    ctx.controls.target.set(0, 0, 0);
    const cur = { sea: 0.02, ice: 0.78, green: 1, cloud: 1, sunI: 1.6, star: 1 };
    const sunCol = new THREE.Color();

    return {
      scene,
      bloom: { strength: 1.0, radius: 0.6, threshold: 0.7 },
      update(dt, t) {
        const U = universe(g, al, lam);
        const k = Math.min(1, dt * 2);
        const T = U.T;
        const tgt = {
          sea: T > 373 ? 0.7 : T > 320 ? 0.02 + (T - 320) / 53 * 0.4 : 0.02,
          ice: T < 273 ? Math.max(-0.05, 0.78 - (273 - T) / 60) : T > 300 ? 1.2 : 0.78 + (T - 288) / 60,
          green: T > 273 && T < 330 && U.chem ? 1 : 0,
          cloud: T > 340 ? 1.6 : T < 230 ? 0.3 : 1,
          sunI: 1.6 * Math.min(3, Math.pow(U.L, 0.3)),
          star: U.structure,
        };
        for (const key of Object.keys(cur) as (keyof typeof cur)[]) cur[key] += (tgt[key] - cur[key]) * k;
        earth.u.uSea.value = cur.sea;
        earth.u.uIce.value = cur.ice;
        earth.u.uGreen.value = cur.green;
        earth.u.uCloud.value = Math.min(1, cur.cloud);
        earth.u.uSunI.value = cur.sunI;
        earth.u.uCity.value = U.habitable ? 1 : 0;
        sunCol.copy(blackbody(U.Tstar));
        earth.u.uSunCol.value.copy(sunCol);
        earth.u.uAtm.value.setRGB(0.3 * al, 0.6, 1.0 / al).multiplyScalar(T > 373 ? 0.6 : 1);
        sun.u.uCol.value.copy(sunCol).multiplyScalar(3.5 * Math.min(2, Math.pow(U.L, 0.15)));
        (sun.glow.material as THREE.SpriteMaterial).color.copy(sunCol).multiplyScalar(1.4 * Math.min(2.5, Math.pow(U.L, 0.25)));
        (stars.material as THREE.ShaderMaterial).uniforms.uBright.value = 0.05 + cur.star;
        (stars.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
        sun.u.uTime.value = t;
        earth.update(ctx.time.days, sunPos, t);
        split += ((compare ? 1 : 0) - split) * Math.min(1, dt * 3);
        ref.group.visible = lblRef.visible = lblMod.visible = split > 0.02;
        earth.group.position.x = split * 3.6;
        ref.group.position.x = -split * 3.6;
        ref.update(ctx.time.days, sunPos, t);
        if (!ctx.touring && split > 0.02) ctx.controls.minDistance = 4 + split * 8;
        rL.set(`${U.L.toFixed(U.L < 10 ? 2 : 0)} L☉ · ${U.Tstar.toFixed(0)} K`);
        rT.set(`${(T - 273.15).toFixed(0)} °C${T > 373 ? ' (oceans boil)' : T < 273 ? ' (snowball)' : ''}`);
        rLife.set(U.life >= 1 ? `${U.life.toFixed(1)} billion yr` : `${(U.life * 1000).toFixed(0)} million yr${U.life < 1 ? ' (too short?)' : ''}`);
        rS.set(`${(U.structure * 100).toFixed(0)}%`);
        verdict.set(U.habitable ? '<span style="color:#7dffb4">Earth-like life plausible</span>' : `<span style="color:#ff8aa0">${!U.chem ? 'Chemistry unrecognisable' : !U.water ? 'No liquid water' : U.life <= 1 ? 'Sun dies too young' : 'Dark, empty sky'}</span>`);
      },
      tourCamera(p) {
        compare = p > 0.2;
        g = p < 0.33 ? 1 : p < 0.66 ? 1 + (p - 0.33) * 1.2 : 1;
        lam = p > 0.66 ? Math.pow(10, (p - 0.66) * 9) : 1;
        ctx.camera.position.set(2 + p * 2, 3, 19 - p * 2);
        ctx.controls.target.set(0, 0, 0);
      },
    };
  },
};
