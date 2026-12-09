/** Minimal DOM stubs so level modules can be instantiated in Node (no browser, no WebGL). */
import * as THREE from 'three';
import type { Ctx } from '../src/core/types';

export function anyStub(): any {
  const f: any = function () {};
  return new Proxy(f, {
    get: (_t, p) => (p === 'then' ? undefined : p === Symbol.toPrimitive ? () => 0 : anyStub()),
    apply: () => anyStub(),
    set: () => true,
  });
}

function element(): any {
  const e: any = {
    style: {}, dataset: {}, children: [], classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    append() {}, appendChild() {}, remove() {}, addEventListener() {}, removeEventListener() {}, setAttribute() {},
    querySelectorAll: () => [], querySelector: () => null, getContext: () => ctx2d(), width: 0, height: 0,
    innerHTML: '', textContent: '', getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
  };
  return e;
}
function ctx2d(): any {
  return new Proxy({}, {
    get: (_t, p) => (p === 'measureText' ? () => ({ width: 40 }) : p === 'createRadialGradient' || p === 'createLinearGradient' ? () => ({ addColorStop() {} }) : p === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : () => {}),
    set: () => true,
  });
}

export function installDom(): void {
  const g = globalThis as any;
  if (g.document) return;
  g.document = { createElement: () => element(), body: element(), getElementById: () => element(), activeElement: null, addEventListener() {} };
  g.window = g;
  g.innerWidth = 1280;
  g.innerHeight = 720;
  g.devicePixelRatio = 1;
  g.addEventListener = () => {};
  g.removeEventListener = () => {};
  g.requestAnimationFrame = () => 0;
  g.location = { hash: '', search: '', pathname: '/' };
}

export function fakeCtx(): Ctx {
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.01, 20000);
  const controls: any = { target: new THREE.Vector3(), enabled: true, autoRotate: false, minDistance: 0, maxDistance: 1e9, enablePan: true, update() {}, object: camera };
  const ctx: any = {
    renderer: anyStub(),
    camera,
    controls,
    q: { test: false, low: false, pixelRatio: 1, bloom: true, octaves: 5, stars: 500, n: (c: number) => c, seg: (s: number) => s },
    params: {},
    setParam(k: string, v: any) { if (v == null) delete ctx.params[k]; else ctx.params[k] = String(v); },
    time: { days: 9800, speed: 1, playing: true },
    hud: anyStub(),
    touring: false,
  };
  return ctx;
}

/** Build GLSL ES 3.00 sources the way three.js r170 prefixes ShaderMaterial programs. */
export function shaderSources(m: THREE.ShaderMaterial, instanced: boolean): { vert: string; frag: string } {
  const defs = Object.entries(m.defines ?? {}).map(([k, v]) => `#define ${k} ${v}`).join('\n');
  const resolve = (s: string): string => s.replace(/^[ \t]*#include +<([\w\d./]+)>/gm, (_m, n) => resolve((THREE.ShaderChunk as any)[n] ?? ''));
  const vert = `#version 300 es
#define attribute in
#define varying out
#define texture2D texture
precision highp float;
precision highp int;
${defs}
${instanced ? '#define USE_INSTANCING' : ''}
uniform mat4 modelMatrix; uniform mat4 modelViewMatrix; uniform mat4 projectionMatrix; uniform mat4 viewMatrix; uniform mat3 normalMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic;
#ifdef USE_INSTANCING
attribute mat4 instanceMatrix;
#endif
${m.vertexColors ? 'attribute vec3 color;' : ''}
attribute vec3 position; attribute vec3 normal; attribute vec2 uv;
${resolve(m.vertexShader)}`;
  const frag = `#version 300 es
#define varying in
layout(location = 0) out highp vec4 pc_fragColor;
#define gl_FragColor pc_fragColor
#define texture2D texture
precision highp float;
precision highp int;
${defs}
uniform mat4 viewMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic;
${resolve(m.fragmentShader)}`;
  return { vert, frag };
}

import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const hasGlslang = (() => { try { execFileSync('glslangValidator', ['--version'], { stdio: 'ignore' }); return true; } catch { return false; } })();
const glslDir = hasGlslang ? mkdtempSync(join(tmpdir(), 'omni-glsl2-')) : '';
let glslN = 0;
/** Compile a ShaderMaterial with glslangValidator (no-op if unavailable); throws with the log on error. */
export function compileShader(m: THREE.ShaderMaterial, instanced: boolean, label: string): void {
  if (!hasGlslang) return;
  const { vert, frag } = shaderSources(m, instanced);
  for (const [src, ext] of [[vert, 'vert'], [frag, 'frag']] as const) {
    const f = join(glslDir, `m${++glslN}.${ext}`);
    writeFileSync(f, src);
    try { execFileSync('glslangValidator', [f], { encoding: 'utf8' }); }
    catch (e: any) { throw new Error(`${label} ${ext} shader failed:\n${e.stdout}`); }
  }
}
