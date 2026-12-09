import type * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Hud } from './hud';
import type { Quality } from './quality';

export type Tag = 'REAL' | 'MODEL' | 'SPECULATIVE';
export type Wing = 'hub' | 'a' | 'b' | 's' | 'tour';

export interface TimeState {
  days: number; // days since J2000
  speed: number; // sim days per real second
  playing: boolean;
}

export interface Ctx {
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  q: Quality;
  params: Record<string, string>;
  setParam(k: string, v: string | number | null): void;
  time: TimeState;
  hud: Hud;
  /** True while the Grand Tour is driving the camera. */
  touring: boolean;
}

export interface LevelInstance {
  scene: THREE.Scene;
  update(dt: number, t: number): void;
  dispose?(): void;
  /** Current log10(metres) of the view, for the Powers-of-Ten ruler. */
  scaleExp?(): number;
  usesTime?: boolean;
  bloom?: { strength: number; radius: number; threshold: number };
  exposure?: number;
  /** The level drives the camera itself: the engine skips OrbitControls and WASD fly keys. */
  ownsCamera?: boolean;
  /** Called by the tour to animate the camera in a level-appropriate way (0..1 progress). */
  tourCamera?(p: number): void;
}

export interface LevelDef {
  key: string;
  wing: Wing;
  short: string; // nav pill label
  title: string;
  subtitle: string;
  tags: Tag[];
  tagNote?: string;
  body: string; // physics panel HTML
  scale: number; // default log10 metres
  create(ctx: Ctx): LevelInstance;
}
