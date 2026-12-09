import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { installDom, fakeCtx, shaderSources } from './harness';

installDom();

let hasGlslang = false;
try { execFileSync('glslangValidator', ['--version'], { stdio: 'ignore' }); hasGlslang = true; } catch { /* optional */ }
const dir = mkdtempSync(join(tmpdir(), 'omni-glsl-'));
const checked = new Set<string>();
function compile(m: THREE.ShaderMaterial, instanced: boolean, label: string): void {
  if (!hasGlslang) return;
  const { vert, frag } = shaderSources(m, instanced);
  for (const [src, ext] of [[vert, 'vert'], [frag, 'frag']] as const) {
    if (checked.has(src)) continue;
    checked.add(src);
    const f = join(dir, `s${checked.size}.${ext}`);
    writeFileSync(f, src);
    try {
      execFileSync('glslangValidator', [f], { encoding: 'utf8' });
    } catch (e: any) {
      throw new Error(`${label} ${ext} shader failed:\n${e.stdout}`);
    }
  }
}

describe('every level builds, updates and its shaders compile', async () => {
  const { ALL } = await import('../src/levels/registry');
  const { WarpShader } = await import('../src/core/engine');
  it.skipIf(!hasGlslang)('the shader checker rejects a broken shader', () => {
    const bad = new THREE.ShaderMaterial({ vertexShader: 'void main(){ gl_Position = vec4(position, 1.0); }', fragmentShader: 'void main(){ gl_FragColor = vec4(undefinedThing); }' });
    expect(() => compile(bad, false, 'bad')).toThrow(/undefinedThing/);
  });
  it('warp shader compiles', () => {
    compile(new THREE.ShaderMaterial(WarpShader as any), false, 'warp');
  });
  for (const def of ALL) {
    it(def.key + ' · ' + def.title, () => {
      const ctx = fakeCtx();
      const inst = def.create(ctx);
      expect(inst.scene).toBeInstanceOf(THREE.Scene);
      expect(def.tags.length).toBeGreaterThan(0);
      for (let i = 0; i < 4; i++) inst.update(0.016, i * 0.016 + 1);
      inst.tourCamera?.(0.3);
      inst.tourCamera?.(0.9);
      inst.update(0.016, 2);
      const s = inst.scaleExp ? inst.scaleExp() : def.scale;
      expect(Number.isFinite(s)).toBe(true);
      expect(Number.isFinite(ctx.camera.position.x)).toBe(true);
      inst.scene.traverse((o) => {
        const mats = (o as THREE.Mesh).material;
        if (!mats) return;
        for (const m of Array.isArray(mats) ? mats : [mats]) {
          if ((m as THREE.ShaderMaterial).isShaderMaterial) compile(m as THREE.ShaderMaterial, (o as THREE.InstancedMesh).isInstancedMesh === true, def.key + '/' + (o.name || o.type));
        }
      });
      inst.dispose?.();
      if (hasGlslang) expect(checked.size).toBeGreaterThan(0);
    });
  }
});
