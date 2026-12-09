import * as THREE from 'three';
import type { LevelDef } from '../../core/types';
import * as DT from '../../physics/deeptime';
import { BODIES } from '../../physics/bodies';
import { SolarSystem2, type SimState } from '../../sol/system';
import { SpaceCam, type Target } from '../../sol/camera';
import { SolUI, readoutHtml, type LabelItem } from '../../sol/ui';
import { RATES, SWEEP, advance, parseSol, solParams, stepEvent } from '../../sol/timectl';

const J2000_MS = Date.UTC(2000, 0, 1, 12);
const QUICK = ['sun', 'mercury', 'venus', 'earth', 'moon', 'mars', 'ceres', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'eris'];

export const SOL: LevelDef = {
  key: 'sol',
  wing: 's',
  short: '☉',
  title: 'Solar System · Future Engine',
  subtitle: 'Every planet, major moon and dwarf planet on real Keplerian orbits — then drag time from the Solar System’s birth to 10¹⁰⁰ years.',
  tags: ['REAL', 'MODEL', 'SPECULATIVE'],
  tagNote: 'Bodies, orbits, sizes and the present sky: REAL. Deep-time stellar evolution and planetary fates: MODEL with stated ranges. Civilisation futures and the far tail (proton decay, Big Rip): SPECULATIVE. Each event card carries its own tag.',
  body: `<h3>The real Solar System</h3>
    <p>Planet positions come from JPL’s Keplerian elements (Standish), solved with Newton’s method on Kepler’s equation; the Moon from a truncated Meeus series; moons from mean orbits. Sizes, masses, tilts, rotation and IAU pole orientations are measured values.</p>
    <div class="eq">M = E − e sin E      r = a(1 − e cos E)</div>
    <p><b>True scale</b> shows how empty space is: at 1:1 the planets are invisible specks. <b>Explorer scale</b> compresses distance (√r) and enlarges bodies so you can see everything at once.</p>
    <h3>The Future Engine</h3>
    <p>The timeline is logarithmic in both directions. The Sun brightens ~1% per 100 Myr (MODEL), becomes a red giant in ~5 Gyr, sheds a planetary nebula and cools as a white dwarf. Click a tick for each event’s range and uncertainty.</p>`,
  scale: 11,
  create(ctx) {
    const sys = new SolarSystem2(ctx.renderer);
    const scene = sys.scene;
    const camera = ctx.camera;
    camera.fov = 45;
    const cam = new SpaceCam(camera, ctx.renderer.domElement);
    const url = parseSol(ctx.params);
    const st: SimState = {
      t: url.t,
      nowDays: (Date.now() - J2000_MS) / 86400000,
      s: url.s,
      branch: url.branch,
      fate: url.fate,
      efate: url.efate,
      orbits: true,
      belts: true,
      comets: true,
      craft: true,
      oort: false,
    };
    let sTarget = url.s;
    let rate = url.rate;
    let dir: 1 | -1 = 1;
    ctx.time.playing = true;
    cam.focus = url.focus;
    cam.dist = 4.5e4;

    const items = (): LabelItem[] => {
      const out: LabelItem[] = [];
      for (const b of sys.bodies) out.push({ id: b.def.id, name: b.def.name, rank: b.def.rank, rel: b.rel, radius: b.rDisp, visible: b.group.visible, color: b.def.color });
      if (st.comets) for (const c of sys.comets) out.push({ id: 'comet:' + c.def.id, name: c.def.name, rank: 3, rel: c.rel, radius: c.nucleus.scale.x, visible: c.visible, color: '#9feaff' });
      if (st.craft) for (const c of sys.craft) out.push({ id: 'craft:' + c.id, name: c.name, rank: 3, rel: c.rel, radius: 1, visible: c.visible, color: c.color });
      return out;
    };
    const target = (id: string): Target | null => {
      const b = sys.byId[id];
      if (b) return { id, abs: b.abs, radius: b.rDisp, solid: true, orient: b.tilt.quaternion.clone().multiply(b.spin.quaternion) };
      if (id.startsWith('comet:')) {
        const c = sys.comets.find((x) => 'comet:' + x.def.id === id);
        if (c) return { id, abs: c.abs, radius: Math.max(1, c.nucleus.scale.x), solid: true };
      }
      if (id.startsWith('craft:')) {
        const c = sys.craft.find((x) => 'craft:' + x.id === id);
        if (c) return { id, abs: c.abs, radius: 1, solid: false };
      }
      return null;
    };
    const focusCard = (id: string) => {
      const def = BODIES.find((b) => b.id === id);
      if (def) return ui.showBody(def);
      const c = sys.comets.find((x) => 'comet:' + x.def.id === id);
      if (c) return ui.showBody(null, { title: c.def.name, tag: 'REAL', html: `<p>Orbit: a = ${c.def.a.toFixed(2)} AU, e = ${c.def.e.toFixed(3)}, i = ${c.def.i.toFixed(1)}°. Tails always point away from the Sun; the ion tail is straight, the dust tail curves. Tail length grows as 1/r² near perihelion (MODEL).</p>` });
      const k = sys.craft.find((x) => 'craft:' + x.id === id);
      if (k) return ui.showBody(null, { title: k.name, tag: 'MODEL', html: `<p>${k.note}</p><p>Trajectory interpolated between real flyby dates and distances, then along the real escape direction (approximate, not a navigation ephemeris).</p>` });
      ui.showBody(null);
    };
    const pick = (id: string) => {
      const tg = target(id);
      if (!tg) return;
      const cur = target(cam.focus);
      const gap = cur ? Math.hypot(tg.abs[0] - cur.abs[0], tg.abs[1] - cur.abs[1], tg.abs[2] - cur.abs[2]) : 1e8;
      const dist = id === 'sun' ? tg.radius * 6 : Math.max(tg.radius * 4.2, id.startsWith('craft:') ? 2e4 : 0);
      cam.flyTo(id, dist, gap);
      focusCard(id);
      wasFlying = true;
    };
    let wasFlying = false;

    const setT = (t: number) => {
      st.t = Math.max(DT.T_PAST, Math.min(DT.T_END, t));
    };
    const setBranch = (b: DT.Branch) => {
      st.branch = b;
      refreshEvents();
      if (b !== 'none') {
        const first = DT.visibleEvents(b, st.fate).find((e) => e.branch?.includes(b));
        if (first) {
          setT(first.t);
          ui.showEvent(first, true);
        }
      }
    };
    const refreshEvents = () => {
      ui.setEvents(DT.visibleEvents(st.branch, st.fate));
      ui.setChoices(st.branch, st.fate, st.efate);
    };
    const stepEv = (d: 1 | -1) => {
      const e = stepEvent(DT.visibleEvents(st.branch, st.fate), st.t, d);
      if (!e) return;
      setT(e.t);
      ui.showEvent(e, true);
      ctx.time.playing = false;
      if (e.focus) pick(e.focus);
    };

    const ui = new SolUI({
      pick,
      setT: (t) => {
        setT(t);
        ctx.time.playing = false;
      },
      togglePlay: () => (ctx.time.playing = !ctx.time.playing),
      setRate: (d) => (rate = Math.max(0, Math.min(RATES.length - 1, rate + d))),
      reverse: () => (dir = dir > 0 ? -1 : 1),
      step: stepEv,
      now: () => {
        setT(0);
        rate = 3;
        dir = 1;
        ui.hideEvent();
      },
      setBranch,
      setFate: (f) => {
        st.fate = f;
        refreshEvents();
      },
      setEFate: (f) => {
        st.efate = f;
        refreshEvents();
      },
      camMode: (m) => {
        if (m === 'free') cam.toFree();
        else if (m === 'land') cam.land();
        else cam.mode = m;
      },
    });
    refreshEvents();
    focusCard(cam.focus);
    // populate positions once so the first camera frame frames the focus body correctly
    sys.update(0, 0, st, [0, 0, 0], camera);
    const t0 = target(cam.focus);
    if (t0) cam.dist = cam.focus === 'sun' ? t0.radius * 6 : t0.radius * 4.2;
    const rz = !!(ctx.renderer.capabilities as unknown as { reverseDepthBuffer?: boolean })?.reverseDepthBuffer;
    cam.onPick = (x, y) => {
      camera.updateMatrixWorld();
      const id = ui.pickAt(x, y, items(), camera);
      if (id) pick(id);
    };

    // ---- left panel ----
    const h = ctx.hud;
    h.section('Scale');
    const scaleBtn = h.button(st.s > 0.5 ? 'Switch to TRUE scale' : 'Switch to EXPLORER scale', () => {
      sTarget = sTarget > 0.5 ? 0 : 1;
      scaleBtn.textContent = sTarget > 0.5 ? 'Switch to TRUE scale' : 'Switch to EXPLORER scale';
      ctx.hud.toast(sTarget > 0.5 ? 'Explorer scale: √distance, enlarged bodies' : 'True scale: real sizes and distances');
    });
    h.section('Show');
    h.toggle('Orbits', st.orbits, (v) => (st.orbits = v));
    h.toggle('Asteroid & Kuiper belts', st.belts, (v) => (st.belts = v));
    h.toggle('Comets', st.comets, (v) => (st.comets = v));
    h.toggle('Spacecraft (approx.)', st.craft, (v) => (st.craft = v));
    h.toggle('Oort cloud overview', st.oort, (v) => {
      st.oort = v;
      if (v) {
        cam.focus = 'sun';
        cam.flyTo('sun', 3e13, 0, 4);
      }
    });
    h.section('Go to');
    const chips = h.note(QUICK.map((id) => `<button class="btn chip" data-id="${id}">${BODIES.find((b) => b.id === id)?.name}</button>`).join(''));
    chips.addEventListener?.('click', (e: Event) => {
      const id = (e.target as HTMLElement)?.dataset?.id;
      if (id) pick(id);
    });
    h.section('Camera');
    h.note('<span class="kbd">Drag</span> orbit · <span class="kbd">Wheel</span> zoom · <span class="kbd">Click</span> a body or label to fly · <span class="kbd">F</span> follow · <span class="kbd">X</span> free-fly (WASD QE, Shift) · <span class="kbd">L</span> land · <span class="kbd">Space</span> play · <span class="kbd">, .</span> rate · <span class="kbd">R</span> reverse · <span class="kbd">J K</span> events · <span class="kbd">N</span> now · <span class="kbd">U</span> futures');
    const camRead = h.readout('Mode');

    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || e.metaKey || e.ctrlKey || e.altKey || ctx.touring) return;
      const k = e.key.toLowerCase();
      if (k === 'f') cam.mode = cam.mode === 'follow' ? 'orbit' : 'follow';
      else if (k === 'x') cam.mode === 'free' ? (cam.mode = 'orbit') : cam.toFree();
      else if (k === 'l') cam.mode === 'surface' ? (cam.mode = 'orbit') : cam.land();
      else if (k === ',') rate = Math.max(0, rate - 1);
      else if (k === '.') rate = Math.min(RATES.length - 1, rate + 1);
      else if (k === 'r') dir = dir > 0 ? -1 : 1;
      else if (k === 'j') stepEv(-1);
      else if (k === 'k') stepEv(1);
      else if (k === 'n') setT(0);
      else if (k === 'u') ui.toggleTree();
    };
    addEventListener('keydown', onKey);

    let urlTimer = 0, lastUrl = '';
    let detailTimer = 1;
    let sweepEnd = false;

    return {
      scene,
      ownsCamera: true,
      usesTime: false,
      bloom: { strength: 0.55, radius: 0.3, threshold: 0.92 },
      exposure: 1,
      update(dt, time) {
        const dtc = Math.min(dt, 0.1);
        if (ctx.time.playing) {
          const nt = advance(st.t, rate, dtc, dir);
          sweepEnd = nt === st.t;
          st.t = nt;
        }
        st.s += (sTarget - st.s) * Math.min(1, dtc * 1.4);
        if (Math.abs(sTarget - st.s) < 1e-4) st.s = sTarget;

        cam.update(dtc, target, sys.nearestSurface());
        if (wasFlying && !cam.flying) {
          wasFlying = false;
          if (sys.byId[cam.focus]) sys.requestDetail(cam.focus);
        }
        sys.update(dtc, time, st, cam.camAbs, camera);
        // clip planes from the nearest surface: tight near plane, huge far with reversed-Z
        const near = Math.max(1e-4, Math.min(sys.nearestSurface() * 0.3, 1e8));
        const far = Math.max(near * (rz ? 1e13 : 2e7), 2e10);
        camera.near = near;
        camera.far = far;
        sys.far = far;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        ui.updateLabels(items(), camera, cam.focus);
        const earth = sys.byId.earth;
        ui.updateBar(st.t, ctx.time.playing && !sweepEnd, rate, dir, readoutHtml(sys.sun, st.t, sys.earth.aAU, earth.group.visible));
        if (ctx.time.playing && rate >= 9) ui.autoEvent(st.t);
        camRead.set(`${cam.mode} · ${target(cam.focus) ? (BODIES.find((b) => b.id === cam.focus)?.name ?? cam.focus.split(':')[1]) : ''}`);
        // periodic: sharper textures for whatever is big on screen, URL state
        detailTimer -= dtc;
        if (detailTimer < 0) {
          detailTimer = 1.5;
          for (const b of sys.bodies) if (b.group.visible && b.rDisp / Math.max(1, b.rel.length()) > 0.05) sys.requestDetail(b.def.id);
        }
        urlTimer -= dtc;
        if (urlTimer < 0 && !ctx.touring) {
          urlTimer = 0.6;
          const p = solParams({ t: st.t, focus: cam.focus, s: sTarget, rate, branch: st.branch, fate: st.fate, efate: st.efate });
          const key = JSON.stringify(p);
          if (key !== lastUrl) {
            lastUrl = key;
            for (const [k, v] of Object.entries(p)) ctx.setParam(k, v);
          }
        }
      },
      scaleExp() {
        const d = cam.mode === 'orbit' || cam.mode === 'follow' ? cam.dist : Math.max(1, sys.nearestSurface());
        return Math.log10(Math.max(1e-3, d) * 1000);
      },
      tourCamera(p) {
        // 0–0.3: Earth today; 0.3–1: sweep from now to the white dwarf while the camera pulls back to the Sun
        if (p < 0.3) {
          st.t = 0;
          if (cam.focus !== 'earth') pick('earth');
          cam.yaw += 0.002;
        } else {
          const f = (p - 0.3) / 0.7;
          st.t = DT.uToTime(DT.timeToU(1) + f * (DT.timeToU(8e9) - DT.timeToU(1)));
          if (cam.focus !== 'sun') {
            cam.flyTo('sun', 5e8, 1.5e8, 4);
            focusCard('sun');
          }
          cam.yaw += 0.0015;
        }
        ui.autoEvent(st.t);
      },
      dispose() {
        removeEventListener('keydown', onKey);
        cam.dispose();
        ui.dispose();
        sys.dispose();
        camera.near = 0.01;
        camera.far = 20000;
        camera.fov = 50;
        camera.updateProjectionMatrix();
      },
    };
  },
};

export { SWEEP };
