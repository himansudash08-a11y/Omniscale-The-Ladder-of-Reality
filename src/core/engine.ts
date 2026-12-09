import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Q } from './quality';
import type { Ctx, LevelDef, LevelInstance, TimeState } from './types';
import type { Hud } from './hud';
import { daysSinceJ2000 } from '../physics/orbits';

/** Warp transition + cinematic grade (vignette, grain, chromatic fringe) in one pass. */
export const WarpShader = {
  uniforms: {
    tDiffuse: { value: null },
    uWarp: { value: 0 },
    uTime: { value: 0 },
    uTint: { value: new THREE.Color(0.6, 0.85, 1.0) },
    uAspect: { value: 1 },
    uVig: { value: 0 },
    uGrain: { value: 0 },
    uChroma: { value: 0 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uWarp; uniform float uTime; uniform vec3 uTint; uniform float uAspect; uniform float uVig; uniform float uGrain; uniform float uChroma;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 c = vUv - 0.5; c.x *= uAspect;
      float r = length(c); float w = uWarp;
      float ang = w*w*5.0*(1.0 - clamp(r,0.0,1.0));
      float cs = cos(ang), sn = sin(ang);
      vec2 cc = mat2(cs,-sn,sn,cs)*c; cc.x /= uAspect;
      vec3 col = vec3(0.0);
      if (w < 0.001 && uChroma < 0.001) {
        col = texture2D(tDiffuse, vUv).rgb;
      } else {
      const int N = 10;
      for(int i=0;i<N;i++){
        float s = 1.0 - w*0.45*float(i)/float(N);
        vec2 u = cc*s + 0.5;
        vec2 off = cc*(uChroma*0.004 + w*0.03);
        col.r += texture2D(tDiffuse, u + off).r;
        col.g += texture2D(tDiffuse, u).g;
        col.b += texture2D(tDiffuse, u - off).b;
      }
      col /= float(N);
      }
      float a = atan(c.y, c.x);
      float streak = pow(abs(sin(a*37.0 + uTime*3.0)), 24.0) * w * smoothstep(0.05, 0.7, r);
      col += uTint * streak * 3.0;
      col = mix(col, uTint * 2.5, smoothstep(0.82, 1.0, w));
      // grade: vignette + subtle grain
      float vig = smoothstep(1.05, 0.25, r);
      col *= mix(1.0 - 0.45*uVig, 1.0, vig);
      col += (hash(vUv*vec2(1920.0,1080.0) + fract(uTime)*91.0) - 0.5) * 0.015 * uGrain;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export class Engine {
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  composer: EffectComposer;
  renderPass: RenderPass;
  bloom: UnrealBloomPass;
  warp: ShaderPass;
  hud: Hud;
  ctx: Ctx;
  time: TimeState = { days: daysSinceJ2000(new Date()), speed: 1, playing: true };
  current: { def: LevelDef; inst: LevelInstance } | null = null;
  private pending: { def: LevelDef; params: Record<string, string> } | null = null;
  private warpT = 0; // 0..2 transition timeline, -1 idle
  private warpActive = false;
  private keys = new Set<string>();
  private clock = new THREE.Clock();
  private elapsed = 0;
  private emptyScene = new THREE.Scene();
  onParam: ((k: string, v: string | null) => void) | null = null;
  onFrame: ((dt: number, t: number) => void) | null = null;
  onLevel: ((def: LevelDef) => void) | null = null;
  siblings: (def: LevelDef) => LevelDef[] = () => [];
  touring = false;

  constructor(canvas: HTMLCanvasElement, hud: Hud) {
    this.hud = hud;
    // The composer renders into its own MSAA HDR target, so canvas antialiasing would be wasted work.
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', reverseDepthBuffer: Q.reverseZ } as any);
    this.renderer.setPixelRatio(Q.pixelRatio);
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.info.autoReset = false;
    this.renderer.toneMapping = Q.agx ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.01, 20000);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;

    // HDR (half-float) render target with MSAA; float depth so reversed-Z actually gains precision.
    const pr = Q.pixelRatio;
    const rt = new THREE.WebGLRenderTarget(Math.floor(innerWidth * pr), Math.floor(innerHeight * pr), {
      type: THREE.HalfFloatType,
      samples: Math.min(Q.msaa, this.renderer.capabilities.maxSamples || 0),
    });
    if (Q.reverseZ && this.renderer.capabilities.reverseDepthBuffer) {
      rt.depthTexture = new THREE.DepthTexture(rt.width, rt.height, THREE.FloatType);
    }
    this.composer = new EffectComposer(this.renderer, rt);
    this.renderPass = new RenderPass(this.emptyScene, this.camera);
    this.composer.addPass(this.renderPass);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.9, 0.6, 0.75);
    this.bloom.enabled = Q.bloom;
    this.composer.addPass(this.bloom);
    this.warp = new ShaderPass(WarpShader);
    this.warp.enabled = false;
    this.warp.uniforms.uVig.value = Q.vignette ? 1 : 0;
    this.warp.uniforms.uGrain.value = Q.grain ? 1 : 0;
    this.warp.uniforms.uChroma.value = Q.chroma ? 1 : 0;
    this.composer.addPass(this.warp);
    this.composer.addPass(new OutputPass());

    const self = this;
    this.ctx = {
      renderer: this.renderer,
      camera: this.camera,
      controls: this.controls,
      q: Q,
      params: {},
      setParam(k, v) {
        if (v == null) delete self.ctx.params[k];
        else self.ctx.params[k] = String(v);
        self.onParam?.(k, v == null ? null : String(v));
      },
      time: this.time,
      hud,
      touring: false,
    };

    addEventListener('resize', () => this.resize());
    addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      this.keys.add(e.key.toLowerCase());
    });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.keys.clear());
    this.resize();
  }

  /** Virtual key state for on-screen touch controls. */
  setKey(k: string, down: boolean): void {
    if (down) this.keys.add(k);
    else this.keys.delete(k);
  }

  resize(): void {
    const w = innerWidth;
    const h = innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    // composer.setSize already sizes every pass (bloom included) at the pixel ratio.
    this.composer.setSize(w, h);
    this.warp.uniforms.uAspect.value = w / h;
  }

  /** Switch level with a shader warp; if the same level, only update params. */
  go(def: LevelDef, params: Record<string, string>, instant = false): void {
    if (this.current && this.current.def.key === def.key && !this.pending) {
      Object.assign(this.ctx.params, params);
      return;
    }
    if (instant || Q.test || !this.current) {
      this.swap(def, params);
      return;
    }
    this.pending = { def, params };
    if (!this.warpActive) {
      this.warpActive = true;
      this.warpT = 0;
      this.warp.enabled = true;
    }
    const tint = def.wing === 'a' ? [0.3, 0.9, 1.0] : def.wing === 'b' ? [1.0, 0.7, 0.3] : def.wing === 's' ? [0.55, 1.0, 0.8] : [0.75, 0.8, 1.0];
    (this.warp.uniforms.uTint.value as THREE.Color).setRGB(tint[0], tint[1], tint[2]);
  }

  private swap(def: LevelDef, params: Record<string, string>): void {
    if (this.current) {
      try {
        this.current.inst.dispose?.();
      } catch (e) {
        console.warn(e);
      }
      disposeScene(this.current.inst.scene);
    }
    this.ctx.params = { ...params };
    // reset camera/controls defaults; level create() customises
    this.controls.enabled = true;
    this.controls.autoRotate = false;
    this.controls.autoRotateSpeed = 0.5;
    this.controls.minDistance = 0.01;
    this.controls.maxDistance = 5000;
    this.controls.enablePan = true;
    this.controls.target.set(0, 0, 0);
    this.camera.position.set(0, 2, 10);
    this.camera.fov = 50;
    this.camera.near = 0.01;
    this.camera.far = 20000;
    this.camera.up.set(0, 1, 0);
    this.camera.updateProjectionMatrix();
    this.hud.setLevel(def, this.siblings(def));
    let inst: LevelInstance;
    try {
      inst = def.create(this.ctx);
    } catch (e) {
      console.error('Level failed to build', def.key, e);
      const scene = new THREE.Scene();
      inst = { scene, update() {} };
      this.hud.toast('This level failed to load: ' + (e as Error).message);
    }
    this.current = { def, inst };
    this.renderPass.scene = inst.scene;
    const b = inst.bloom ?? { strength: 0.9, radius: 0.6, threshold: 0.75 };
    this.levelBloom = b;
    this.applyLook();
    this.renderer.toneMappingExposure = inst.exposure ?? 1.0;
    this.hud.showTime(!!inst.usesTime && !this.touring);
    this.hud.setScale(inst.scaleExp ? inst.scaleExp() : def.scale);
    this.controls.update();
    this.onLevel?.(def);
  }

  private levelBloom = { strength: 0.9, radius: 0.6, threshold: 0.75 };
  /** Crisp: only genuinely bright HDR pixels glow, no grade pass. Cinematic: the level's own (v1) bloom. */
  applyLook(): void {
    const b = this.levelBloom;
    if (Q.crisp) {
      this.bloom.strength = Math.min(b.strength * 0.45, 0.4);
      this.bloom.radius = Math.min(b.radius, 0.35);
      this.bloom.threshold = Math.max(b.threshold, 0.95);
    } else {
      this.bloom.strength = b.strength;
      this.bloom.radius = b.radius;
      this.bloom.threshold = b.threshold;
    }
    this.gradeOn = !Q.crisp && (Q.vignette || Q.grain || Q.chroma);
  }
  private gradeOn = false;

  /** Rebuild the current level in place (after a look/quality toggle). */
  rebuild(): void {
    if (this.current) this.swap(this.current.def, { ...this.ctx.params });
  }

  /** Live numbers for the Graphics report panel. */
  stats = { fps: 0, ms: 0, calls: 0, tris: 0, w: 0, h: 0, pr: Q.pixelRatio, samples: 0, reverseZ: false };
  private fpsAcc = 0;
  private fpsN = 0;

  start(): void {
    const loop = () => {
      requestAnimationFrame(loop);
      const dt = Math.min(this.clock.getDelta(), 0.1);
      this.elapsed += dt;
      this.frame(dt);
    };
    loop();
  }

  /** Adaptive resolution: keep ~60 fps on mid-range GPUs without a manual setting. */
  private perfAcc = 0;
  private perfN = 0;
  private pr = Q.pixelRatio;
  private adapt(dt: number): void {
    if (Q.test || this.warpActive) return;
    this.perfAcc += dt;
    if (++this.perfN < 90) return;
    const avg = this.perfAcc / this.perfN;
    this.perfAcc = 0;
    this.perfN = 0;
    let next = this.pr;
    const floor = Math.max(0.75, Q.pixelRatio * 0.6);
    if (avg > 1 / 40 && this.pr > floor) next = Math.max(floor, this.pr - 0.15);
    else if (avg < 1 / 58 && this.pr < Q.pixelRatio) next = Math.min(Q.pixelRatio, this.pr + 0.1);
    if (next !== this.pr) {
      this.pr = next;
      this.renderer.setPixelRatio(next);
      this.composer.setPixelRatio(next);
      this.resize();
    }
  }

  private frame(dt: number): void {
    const t = this.elapsed;
    this.adapt(dt);
    // transition timeline: 0→1 warp in (0.55 s), swap, 1→2 warp out (0.75 s)
    if (this.warpActive) {
      const before = this.warpT;
      this.warpT += dt / (this.warpT < 1 ? 0.55 : 0.75);
      if (before < 1 && this.warpT >= 1 && this.pending) {
        const p = this.pending;
        this.pending = null;
        this.swap(p.def, p.params);
      }
      if (this.warpT >= 2) {
        this.warpActive = false;
        this.warpT = 0;
      }
    }
    const w = this.warpActive ? (this.warpT < 1 ? this.warpT : 2 - this.warpT) : 0;
    this.warp.uniforms.uWarp.value = w * w * (3 - 2 * w);
    this.warp.enabled = !Q.test && (this.warpActive || this.gradeOn);
    this.warp.uniforms.uTime.value = t;

    if (this.time.playing) this.time.days += dt * this.time.speed;
    const owns = !!this.current?.inst.ownsCamera;
    if (!owns) this.flyKeys(dt);
    if (this.current) {
      try {
        this.current.inst.update(dt, t);
      } catch (e) {
        console.error(e);
      }
      if (this.current.inst.scaleExp) this.hud.setScale(this.current.inst.scaleExp());
    }
    this.onFrame?.(dt, t);
    if (!owns) this.controls.update();
    this.hud.updateTime(this.time);
    this.renderer.info.reset();
    this.composer.render(dt);
    this.fpsAcc += dt;
    if (++this.fpsN >= 20) {
      const st = this.stats;
      st.ms = (this.fpsAcc / this.fpsN) * 1000;
      st.fps = 1000 / Math.max(st.ms, 0.001);
      this.fpsAcc = 0;
      this.fpsN = 0;
      const sz = this.renderer.getDrawingBufferSize(new THREE.Vector2());
      st.w = sz.x;
      st.h = sz.y;
      st.pr = this.pr;
      st.calls = this.renderer.info.render.calls;
      st.tris = this.renderer.info.render.triangles;
      st.samples = (this.composer.renderTarget1 as any).samples ?? 0;
      st.reverseZ = this.renderer.capabilities.reverseDepthBuffer && Q.reverseZ;
    }
  }

  private flyKeys(dt: number): void {
    if (this.touring || !this.keys.size) return;
    const k = this.keys;
    const f = (k.has('w') ? 1 : 0) - (k.has('s') ? 1 : 0);
    const r = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0);
    const u = (k.has('e') ? 1 : 0) - (k.has('q') ? 1 : 0);
    if (!f && !r && !u) return;
    const dist = this.camera.position.distanceTo(this.controls.target);
    const speed = Math.max(0.5, dist) * 0.8 * (k.has('shift') ? 4 : 1) * dt;
    const fwd = new THREE.Vector3();
    this.camera.getWorldDirection(fwd);
    const right = new THREE.Vector3().crossVectors(fwd, this.camera.up).normalize();
    const move = fwd.multiplyScalar(f).add(right.multiplyScalar(r)).add(this.camera.up.clone().multiplyScalar(u)).multiplyScalar(speed);
    this.camera.position.add(move);
    this.controls.target.add(move);
  }
}

export function disposeScene(scene: THREE.Object3D): void {
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (mat) (Array.isArray(mat) ? mat : [mat]).forEach((x) => {
      for (const v of Object.values(x as any)) if (v instanceof THREE.Texture) v.dispose();
      x.dispose();
    });
  });
}
