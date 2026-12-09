import * as THREE from 'three';
import { PLANETS, MOON, heliocentric, displayOrbit, displayRadius, meanLongitude, type Body } from '../physics/orbits';
import { Earth, makeSun, planetMaterial, ringMesh, orbitLine, textSprite } from './common';

export interface SolarOpts {
  orbits?: boolean;
  labels?: boolean;
  orbitColor?: THREE.ColorRepresentation;
  sunRadius?: number;
}

interface PlanetNode {
  body: Body;
  holder: THREE.Group; // positioned on orbit
  tilt: THREE.Group;
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
}

/**
 * Reusable Sun–Earth–Moon–planets system.
 * Real sidereal periods, J2000 mean longitudes, inclinations, axial tilts and rotation periods.
 * Distances and radii are compressed for visibility (see README).
 */
export class SolarSystem {
  group = new THREE.Group();
  sun: ReturnType<typeof makeSun>;
  sunPos = new THREE.Vector3();
  earth: Earth;
  moon: THREE.Mesh;
  moonPivot = new THREE.Group();
  planets: PlanetNode[] = [];
  orbits = new THREE.Group();
  labels = new THREE.Group();

  constructor(o: SolarOpts = {}) {
    this.sun = makeSun(o.sunRadius ?? 4);
    this.group.add(this.sun.group);
    this.earth = new Earth({ radius: 1 });
    const moonMat = planetMaterial(0x9a9a9a, 0x5e5e5e, false, this.sunPos);
    this.moon = new THREE.Mesh(new THREE.SphereGeometry(0.27, 48, 24), moonMat);
    this.moonPivot.rotation.x = (MOON.incl * Math.PI) / 180;
    this.moonPivot.add(this.moon);
    for (const b of PLANETS) {
      const holder = new THREE.Group();
      let mesh: THREE.Mesh;
      let mat: THREE.ShaderMaterial;
      const tilt = new THREE.Group();
      tilt.rotation.x = -(b.tilt * Math.PI) / 180;
      if (b.name === 'Earth') {
        holder.add(this.earth.group, this.moonPivot);
        mesh = this.earth.spin;
        mat = mesh.material as THREE.ShaderMaterial;
      } else {
        mat = planetMaterial(b.color[0], b.color[1], !!b.gas, this.sunPos);
        mesh = new THREE.Mesh(new THREE.SphereGeometry(displayRadius(b.radiusKm), 48, 24), mat);
        tilt.add(mesh);
        if (b.name === 'Saturn') {
          const r = displayRadius(b.radiusKm);
          const ring = ringMesh(r * 1.25, r * 2.3, this.sunPos);
          ring.rotation.x = -Math.PI / 2;
          tilt.add(ring);
        }
        holder.add(tilt);
      }
      this.group.add(holder);
      this.planets.push({ body: b, holder, tilt, mesh, mat });
      if (o.orbits !== false) {
        const ol = orbitLine(displayOrbit(b.a), o.orbitColor ?? 0x6fa8ff, b.name === 'Earth' ? 0.45 : 0.18);
        ol.rotation.x = (b.incl * Math.PI) / 180;
        this.orbits.add(ol);
      }
      if (o.labels) {
        const l = textSprite(b.name.toUpperCase(), '#bcd4ff', 0.9);
        l.position.y = displayRadius(b.radiusKm) + 1.2;
        l.userData.holder = holder;
        holder.add(l);
        this.labels.add(new THREE.Object3D());
      }
    }
    this.group.add(this.orbits);
  }

  get earthNode(): PlanetNode {
    return this.planets[2];
  }

  update(days: number, t: number): void {
    this.sun.u.uTime.value = t;
    this.sun.group.getWorldPosition(this.sunPos);
    for (const p of this.planets) {
      const [x, y, z] = heliocentric(p.body, days);
      const k = displayOrbit(p.body.a) / p.body.a;
      p.holder.position.set(x * k, y * k, z * k);
      if (p.body.name !== 'Earth') {
        p.mesh.rotation.y = ((days / p.body.rotation) % 1) * Math.PI * 2;
        p.mat.uniforms.uTime.value = t;
      }
    }
    this.group.updateMatrixWorld();
    this.sun.group.getWorldPosition(this.sunPos);
    this.earth.update(days, this.sunPos, t);
    const ml = meanLongitude({ L0: 218.316, period: MOON.period }, days);
    this.moon.position.set(Math.cos(ml) * 3.2, 0, -Math.sin(ml) * 3.2);
    this.moon.rotation.y = ml + Math.PI; // tidally locked
  }

  earthWorld(target = new THREE.Vector3()): THREE.Vector3 {
    return this.earthNode.holder.getWorldPosition(target);
  }
}

/** Approximate log10(metres) for a camera distance in solar display units (see README). */
export function solarScaleExp(distUnits: number): number {
  if (distUnits < 3) return Math.log10(Math.max(distUnits, 0.05) * 2 * 6.371e6);
  return Math.log10(3 * 2 * 6.371e6) + (Math.log10(distUnits) - Math.log10(3)) * 3.0;
}
