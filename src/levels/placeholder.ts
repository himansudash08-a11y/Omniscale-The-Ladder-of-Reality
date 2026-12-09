import * as THREE from 'three';
import type { LevelDef, Tag, Wing } from '../core/types';
import { starfield } from '../scenes/common';

/** Temporary level shown while a scene is under construction (keeps every commit runnable). */
export function placeholder(key: string, wing: Wing, short: string, title: string, tags: Tag[]): LevelDef {
  return {
    key, wing, short, title, tags,
    subtitle: 'Under construction.',
    body: '<p>This level is being built.</p>',
    scale: 7,
    create() {
      const scene = new THREE.Scene();
      scene.add(starfield(2000));
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(2, 1), new THREE.MeshBasicMaterial({ color: wing === 'a' ? 0x4ef0ff : 0xffb347, wireframe: true }));
      scene.add(m);
      return { scene, update(dt) { m.rotation.y += dt * 0.3; } };
    },
  };
}
