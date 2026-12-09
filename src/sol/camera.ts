import * as THREE from 'three';
import type { Vec3 } from '../physics/kepler';

export type CamMode = 'orbit' | 'follow' | 'free' | 'surface';

export interface Target {
  id: string;
  abs: Vec3;
  radius: number;
  /** body-fixed orientation (for surface mode) */
  orient?: THREE.Quaternion;
  solid: boolean;
}

const lerp = (a: number, b: number, f: number) => a + (b - a) * f;
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

/** Log-distance fly-to path with a cinematic pull-back on long hops (pure; unit-tested). */
export function flyProfile(fromDist: number, toDist: number, gap: number, f: number): number {
  const e = ease(Math.min(1, Math.max(0, f)));
  const base = lerp(Math.log(fromDist), Math.log(toDist), e);
  const hump = Math.max(0, Math.log((gap * 0.6) / Math.max(fromDist, toDist)));
  return Math.exp(base + hump * Math.sin(Math.PI * e));
}

/**
 * Camera for the Observatory. Keeps an absolute float64 position (km, scene frame);
 * the three.js camera itself always sits at the origin (floating origin).
 */
export class SpaceCam {
  mode: CamMode = 'orbit';
  focus = 'earth';
  yaw = 0.6;
  pitch = 0.25;
  dist = 4e4;
  camAbs: Vec3 = [0, 0, 0];
  lookAbs: Vec3 = [0, 0, 0];
  // free / surface look
  lookYaw = 0;
  lookPitch = 0;
  lat = 20;
  lon = 0;
  alt = 0.002;
  private fly: { fromLook: Vec3; fromDist: number; toDist: number; t: number; dur: number } | null = null;
  private keys = new Set<string>();
  private drag: { x: number; y: number; moved: number } | null = null;
  private pointers = new Map<number, { x: number; y: number }>();
  private pinch = 0;
  onPick: ((x: number, y: number) => void) | null = null;
  q = new THREE.Quaternion();
  enabled = true;

  constructor(private camera: THREE.PerspectiveCamera, private el: HTMLElement) {
    el.addEventListener('pointerdown', this.down);
    addEventListener('pointermove', this.move);
    addEventListener('pointerup', this.up);
    el.addEventListener('wheel', this.wheel, { passive: false });
    addEventListener('keydown', this.kd);
    addEventListener('keyup', this.ku);
    addEventListener('blur', this.blur);
  }

  dispose(): void {
    this.el.removeEventListener('pointerdown', this.down);
    removeEventListener('pointermove', this.move);
    removeEventListener('pointerup', this.up);
    this.el.removeEventListener('wheel', this.wheel);
    removeEventListener('keydown', this.kd);
    removeEventListener('keyup', this.ku);
    removeEventListener('blur', this.blur);
  }

  get flying(): boolean {
    return !!this.fly;
  }

  /** Fly to a new focus body, framing it at `dist`. */
  flyTo(id: string, dist: number, gapKm: number, dur = 2.8): void {
    this.fly = { fromLook: [...this.lookAbs] as Vec3, fromDist: this.mode === 'free' ? Math.max(this.dist, dist) : this.dist, toDist: dist, t: 0, dur: Math.min(5, dur + Math.log10(Math.max(1, gapKm / 1e6)) * 0.35) };
    this.focus = id;
    if (this.mode === 'free' || this.mode === 'surface') this.mode = 'orbit';
  }

  private blur = () => this.keys.clear();
  private kd = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.tagName === 'INPUT' || e.metaKey || e.ctrlKey) return;
    this.keys.add(e.key.toLowerCase());
  };
  private ku = (e: KeyboardEvent) => this.keys.delete(e.key.toLowerCase());
  private down = (e: PointerEvent) => {
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinch = Math.hypot(a.x - b.x, a.y - b.y);
    }
    this.drag = { x: e.clientX, y: e.clientY, moved: 0 };
  };
  private move = (e: PointerEvent) => {
    if (!this.pointers.has(e.pointerId) || !this.drag || !this.enabled) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (this.pinch > 0) this.zoom(Math.log(this.pinch / d) * 3);
      this.pinch = d;
      return;
    }
    const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
    this.drag.x = e.clientX;
    this.drag.y = e.clientY;
    this.drag.moved += Math.abs(dx) + Math.abs(dy);
    const k = 0.005;
    if (this.mode === 'orbit' || this.mode === 'follow') {
      this.yaw -= dx * k;
      this.pitch = Math.max(-1.53, Math.min(1.53, this.pitch + dy * k));
    } else {
      this.lookYaw -= dx * k * 0.6;
      this.lookPitch = Math.max(-1.5, Math.min(1.5, this.lookPitch - dy * k * 0.6));
    }
  };
  private up = (e: PointerEvent) => {
    const d = this.drag;
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = 0;
    if (d && d.moved < 5 && e.target === this.el) this.onPick?.(e.clientX, e.clientY);
    if (!this.pointers.size) this.drag = null;
  };
  private wheel = (e: WheelEvent) => {
    e.preventDefault();
    if (!this.enabled) return;
    this.zoom(Math.max(-3, Math.min(3, e.deltaY * 0.0015)));
  };
  zoom(amount: number): void {
    if (this.mode === 'surface') this.alt = Math.max(0.0002, Math.min(0.5, this.alt * Math.exp(amount)));
    else this.dist *= Math.exp(amount);
  }

  /** Advance one frame. `get` returns live display positions for body ids. */
  update(dt: number, get: (id: string) => Target | null, nearestSurfaceKm: number): void {
    const tgt = get(this.focus);
    if (!tgt) return;
    const minDist = tgt.radius * 1.04;
    const k = this.keys;
    // keyboard
    const f = (k.has('w') ? 1 : 0) - (k.has('s') ? 1 : 0);
    const r = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0);
    const u = (k.has('e') ? 1 : 0) - (k.has('q') ? 1 : 0);
    const boost = k.has('shift') ? 5 : 1;
    if (this.mode === 'orbit' || this.mode === 'follow') {
      if (f) this.dist *= Math.exp(-f * dt * 1.5 * boost);
      if (r) this.yaw -= r * dt * 1.2;
      if (u) this.pitch = Math.max(-1.53, Math.min(1.53, this.pitch + u * dt));
    }
    this.dist = Math.max(minDist, Math.min(4e14, this.dist));

    if (this.mode === 'orbit' || this.mode === 'follow') {
      let yaw = this.yaw;
      if (this.mode === 'follow') yaw += Math.atan2(tgt.abs[0], tgt.abs[2]); // keep the Sun on the same side
      let look: Vec3 = tgt.abs;
      let dist = this.dist;
      if (this.fly) {
        const fl = this.fly;
        fl.t += dt / fl.dur;
        const e = ease(Math.min(1, fl.t));
        look = [lerp(fl.fromLook[0], tgt.abs[0], e), lerp(fl.fromLook[1], tgt.abs[1], e), lerp(fl.fromLook[2], tgt.abs[2], e)];
        const gap = Math.hypot(tgt.abs[0] - fl.fromLook[0], tgt.abs[1] - fl.fromLook[1], tgt.abs[2] - fl.fromLook[2]);
        dist = Math.max(minDist, flyProfile(fl.fromDist, fl.toDist, gap, fl.t));
        if (fl.t >= 1) {
          this.fly = null;
          this.dist = fl.toDist;
        }
      }
      const cp = Math.cos(this.pitch);
      const off: Vec3 = [dist * cp * Math.sin(yaw), dist * Math.sin(this.pitch), dist * cp * Math.cos(yaw)];
      this.lookAbs = [...look] as Vec3;
      this.camAbs = [look[0] + off[0], look[1] + off[1], look[2] + off[2]];
      const m = new THREE.Matrix4().lookAt(new THREE.Vector3(...off), new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0));
      this.q.setFromRotationMatrix(m);
    } else if (this.mode === 'free') {
      const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.lookYaw);
      const qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), this.lookPitch);
      this.q.copy(qy).multiply(qx);
      const speed = Math.max(50, nearestSurfaceKm) * 0.9 * boost;
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.q);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.q);
      const mv = fwd.multiplyScalar(f).add(right.multiplyScalar(r)).add(new THREE.Vector3(0, u, 0)).multiplyScalar(speed * dt);
      this.camAbs = [this.camAbs[0] + mv.x, this.camAbs[1] + mv.y, this.camAbs[2] + mv.z];
      const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(this.q).multiplyScalar(Math.max(1000, nearestSurfaceKm));
      this.lookAbs = [this.camAbs[0] + ahead.x, this.camAbs[1] + ahead.y, this.camAbs[2] + ahead.z];
    } else {
      // surface: stand on the rotating body at lat/lon, look around the local horizon
      if (f || r) {
        const step = dt * 57.3 * 0.15 * boost * (this.alt + 0.002) * 30; // degrees
        const cy = Math.cos(this.lookYaw), sy = Math.sin(this.lookYaw);
        const cl = Math.max(0.2, Math.cos((this.lat * Math.PI) / 180));
        this.lat = Math.max(-89, Math.min(89, this.lat + (cy * f - sy * r) * step));
        this.lon += ((sy * f + cy * r) * step) / cl;
      }
      const o = tgt.orient ?? new THREE.Quaternion();
      const la = (this.lat * Math.PI) / 180, lo = (this.lon * Math.PI) / 180;
      // body-fixed direction (lon 0 on +X, east towards −Z, matching the texture layout)
      const up = new THREE.Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)).applyQuaternion(o).normalize();
      const northPole = new THREE.Vector3(0, 1, 0).applyQuaternion(o);
      let east = new THREE.Vector3().crossVectors(northPole, up);
      if (east.lengthSq() < 1e-8) east = new THREE.Vector3(1, 0, 0);
      east.normalize();
      const north = new THREE.Vector3().crossVectors(up, east).normalize();
      const h = tgt.radius * (1 + this.alt);
      this.camAbs = [tgt.abs[0] + up.x * h, tgt.abs[1] + up.y * h, tgt.abs[2] + up.z * h];
      // heading = lookYaw (0 = north), pitch above horizon
      const dir = north.clone().multiplyScalar(Math.cos(this.lookYaw)).addScaledVector(east, Math.sin(this.lookYaw));
      const fwd = dir.multiplyScalar(Math.cos(this.lookPitch)).addScaledVector(up, Math.sin(this.lookPitch)).normalize();
      const m = new THREE.Matrix4().lookAt(new THREE.Vector3(0, 0, 0), fwd, up);
      this.q.setFromRotationMatrix(m);
      this.lookAbs = [this.camAbs[0] + fwd.x * h, this.camAbs[1] + fwd.y * h, this.camAbs[2] + fwd.z * h];
    }
    this.camera.position.set(0, 0, 0);
    this.camera.quaternion.copy(this.q);
  }

  /** Switch into free flight keeping the current view. */
  toFree(): void {
    const e = new THREE.Euler().setFromQuaternion(this.q, 'YXZ');
    this.lookYaw = e.y;
    this.lookPitch = e.x;
    this.mode = 'free';
    this.fly = null;
  }

  land(): void {
    this.mode = 'surface';
    this.alt = 0.004;
    this.lookPitch = 0.12;
    this.lookYaw = 0;
    this.fly = null;
  }
}
