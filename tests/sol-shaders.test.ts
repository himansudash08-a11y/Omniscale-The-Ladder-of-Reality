import { describe, it, expect } from 'vitest';
import { installDom, compileShader } from './harness';
installDom();

describe('Solar System observatory shaders compile', async () => {
  const { bakeMaterial, RECIPES } = await import('../src/sol/bake');
  it('texture baker (all recipes share one program)', () => {
    compileShader(bakeMaterial(), false, 'bake');
    expect(RECIPES.length).toBeGreaterThan(25);
  });
});

describe('observatory render materials compile', async () => {
  const M = await import('../src/sol/materials');
  const THREE = await import('three');
  const mats: [string, () => any][] = [
    ['surface', M.surfaceMaterial], ['clouds', M.cloudMaterial], ['aurora', M.auroraMaterial], ['atmosphere', M.atmosphereMaterial], ['rings', M.ringMaterial],
    ['sun', M.sunMaterial], ['corona', M.coronaMaterial], ['nebula', M.nebulaMaterial], ['rocks', M.rockMaterial],
    ['beltPoints', M.beltPointsMaterial], ['oort', M.oortMaterial], ['tail', () => M.tailMaterial(new THREE.Color(1, 1, 1), 0.2)],
    ['coma', M.comaMaterial], ['marker', M.markerMaterial], ['galaxy', M.galaxyMaterial],
  ];
  for (const [n, f] of mats) it(n, () => compileShader(f(), false, n));
  it('swarm (instanced)', () => compileShader(M.swarmMaterial(), true, 'swarm'));
});

describe('geomagnetic pole', () => {
  it('sits ~9.3° from the rotation pole, towards 72.7°W', async () => {
    const { geomagneticPole } = await import('../src/sol/materials');
    const p = geomagneticPole();
    expect(Math.acos(p.y) * 180 / Math.PI).toBeCloseTo(9.3, 1);
    expect(p.length()).toBeCloseTo(1, 9);
    // west longitude → +Z with east towards −Z
    expect(p.z).toBeGreaterThan(0);
  });
});
