/** DOM layer for the Solar System & Future Engine: labels, body card, deep-time bar, event card, futures tree. */
import * as THREE from 'three';
import * as DT from '../physics/deeptime';
import { BODIES, type BodyDef } from '../physics/bodies';
import { RATES, SWEEP, bodyRows, sci } from './timectl';

export interface LabelItem {
  id: string;
  name: string;
  rank: number;
  rel: THREE.Vector3;
  radius: number;
  visible: boolean;
  color: string;
}

export interface UiHooks {
  pick(id: string): void;
  setT(t: number): void;
  togglePlay(): void;
  setRate(i: number): void;
  reverse(): void;
  step(dir: 1 | -1): void;
  now(): void;
  setBranch(b: DT.Branch): void;
  setFate(f: DT.Fate): void;
  setEFate(f: DT.EarthFate): void;
  camMode(m: 'follow' | 'free' | 'land' | 'orbit'): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, html?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}

const TAG_CLS: Record<string, string> = { REAL: 'real', MODEL: 'model', SPECULATIVE: 'spec' };
const tagChip = (t: string) => `<span class="tag tag-${t.toLowerCase()} sm">${t}</span>`;

export class SolUI {
  root = el('div', 'sol-ui');
  private labels = el('div', 'sol-labels');
  private labelEls = new Map<string, HTMLDivElement>();
  private card = el('div', 'sol-card glass');
  private cardId = '';
  private bar = el('div', 'sol-bar glass');
  private track = el('div', 'sol-track');
  private cursor = el('div', 'sol-cursor');
  private tRead = el('span', 'sol-t');
  private rateRead = el('span', 'sol-rate');
  private playBtn = el('button', 'btn sol-b', '❚❚');
  private dirBtn = el('button', 'btn sol-b', '▶');
  private stats = el('div', 'sol-stats');
  private evCard = el('div', 'sol-ev glass');
  private evId = '';
  private tree = el('div', 'sol-tree glass');
  private treeBtns = new Map<string, HTMLElement>();
  private fateBtns = new Map<string, HTMLElement>();
  private events: DT.DeepEvent[] = [];
  private ticks = el('div', 'sol-ticks');
  private scrubbing = false;
  private placed: { x: number; y: number; w: number }[] = [];

  constructor(private hooks: UiHooks) {
    this.root.append(this.labels, this.card, this.evCard, this.tree, this.bar);
    this.card.style.display = 'none';
    this.evCard.style.display = 'none';
    this.tree.style.display = 'none';
    this.buildBar();
    this.buildTree();
    // sit under the HUD (panels, overlays) but above the canvas
    const hud = document.getElementById('hud');
    if (hud?.parentElement) hud.parentElement.insertBefore(this.root, hud);
    else document.body.append(this.root);
  }

  // ------------------------------------------------------------------ labels
  updateLabels(items: LabelItem[], camera: THREE.PerspectiveCamera, focus: string): void {
    const w = innerWidth, h = innerHeight;
    const v = new THREE.Vector3();
    this.placed.length = 0;
    const sorted = items.slice().sort((a, b) => a.rank - b.rank || b.radius / b.rel.length() - a.radius / a.rel.length());
    const fovK = h / (2 * Math.tan((camera.fov * Math.PI) / 360));
    for (const it of sorted) {
      let e = this.labelEls.get(it.id);
      if (!e) {
        e = el('div', 'sol-label', `<i style="background:${it.color}"></i><span>${it.name}</span>`);
        e.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this.hooks.pick(it.id);
        });
        this.labels.append(e);
        this.labelEls.set(it.id, e);
      }
      let show = it.visible;
      let x = 0, y = 0;
      if (show) {
        v.copy(it.rel).project(camera);
        show = v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
        x = (v.x * 0.5 + 0.5) * w;
        y = (-v.y * 0.5 + 0.5) * h;
        const dist = it.rel.length();
        const rPx = (it.radius / Math.max(dist, 1e-9)) * fovK;
        if (show && it.id !== focus) {
          // declutter: hide labels too close to an already placed (more important) one
          const lw = 10 + it.name.length * 7;
          for (const p of this.placed) if (Math.abs(p.y - y) < 16 && x < p.x + p.w && x + lw > p.x) show = false;
          if (show) this.placed.push({ x, y, w: lw });
        } else if (show) this.placed.push({ x, y, w: 10 + it.name.length * 7 });
        y += Math.max(6, Math.min(rPx, h)) + 4;
      }
      e.style.display = show ? '' : 'none';
      if (show) {
        e.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translateX(-50%)`;
        e.classList.toggle('focus', it.id === focus);
      }
    }
  }

  /** Screen-space pick: nearest body to (px,py) within its projected disc or 18 px. */
  pickAt(px: number, py: number, items: LabelItem[], camera: THREE.PerspectiveCamera): string | null {
    const w = innerWidth, h = innerHeight;
    const v = new THREE.Vector3();
    const fovK = h / (2 * Math.tan((camera.fov * Math.PI) / 360));
    let best: string | null = null, bestD = Infinity;
    for (const it of items) {
      if (!it.visible) continue;
      v.copy(it.rel).project(camera);
      if (v.z >= 1 || v.z <= -1) continue;
      const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h;
      const rPx = (it.radius / Math.max(it.rel.length(), 1e-9)) * fovK;
      const d = Math.hypot(x - px, y - py);
      const lim = Math.max(18, rPx);
      // prefer the nearer object when discs overlap
      const score = d / lim + it.rel.length() * 1e-15;
      if (d < lim && score < bestD) {
        bestD = score;
        best = it.id;
      }
    }
    return best;
  }

  // ------------------------------------------------------------------ body card
  showBody(def: BodyDef | null, extra?: { title: string; tag: string; html: string }): void {
    if (!def && !extra) {
      this.card.style.display = 'none';
      this.cardId = '';
      return;
    }
    const id = def ? def.id : extra!.title;
    this.card.style.display = '';
    if (id === this.cardId) return;
    this.cardId = id;
    if (def) {
      const parent = def.parent && def.parent !== 'sun' ? BODIES.find((b) => b.id === def.parent)?.name : '';
      const kind = def.kind === 'moon' ? `moon of ${parent}` : def.kind === 'dwarf' ? 'dwarf planet' : def.kind;
      this.card.innerHTML = `<div class="sc-h"><i style="background:${def.color}"></i><b>${def.name}</b><span class="sc-k">${kind}</span>${tagChip('REAL')}</div>
        <table>${bodyRows(def).map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}</table>
        <p class="sc-c"><b>Made of:</b> ${def.composition}</p><p class="sc-f">${def.facts}</p>`;
    } else {
      this.card.innerHTML = `<div class="sc-h"><b>${extra!.title}</b>${tagChip(extra!.tag)}</div>${extra!.html}`;
    }
    const row = el('div', 'sc-btns');
    for (const [label, m] of [['Orbit', 'orbit'], ['Follow (F)', 'follow'], ['Land (L)', 'land'], ['Free fly (X)', 'free']] as const) {
      if (m === 'land' && !def) continue;
      const b = el('button', 'btn', label);
      b.onclick = () => this.hooks.camMode(m);
      row.append(b);
    }
    this.card.append(row);
  }

  // ------------------------------------------------------------------ deep-time bar
  private buildBar(): void {
    const top = el('div', 'sol-row');
    const mk = (label: string, title: string, fn: () => void) => {
      const b = el('button', 'btn sol-b', label);
      b.title = title;
      b.onclick = fn;
      return b;
    };
    this.playBtn.title = 'Play / pause (space)';
    this.playBtn.onclick = () => this.hooks.togglePlay();
    this.dirBtn.title = 'Time direction (R)';
    this.dirBtn.onclick = () => this.hooks.reverse();
    top.append(
      mk('⏮', 'Previous event (J)', () => this.hooks.step(-1)),
      this.playBtn,
      this.dirBtn,
      mk('⏭', 'Next event (K)', () => this.hooks.step(1)),
      mk('−', 'Slower (,)', () => this.hooks.setRate(-1)),
      this.rateRead,
      mk('+', 'Faster (.)', () => this.hooks.setRate(1)),
      mk('Now', 'Return to the present (N)', () => this.hooks.now()),
      this.tRead,
      mk('Futures ⑂', 'Choose a future (U)', () => this.toggleTree()),
    );
    this.track.append(this.bands(), this.ticks, this.cursor);
    const scrub = (e: PointerEvent) => {
      const r = this.track.getBoundingClientRect();
      const u = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      this.hooks.setT(DT.uToTime(u));
    };
    this.track.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement)?.classList?.contains('sol-tick')) return;
      this.scrubbing = true;
      (this.track as any).setPointerCapture?.(e.pointerId);
      scrub(e);
    });
    this.track.addEventListener('pointermove', (e) => this.scrubbing && scrub(e));
    this.track.addEventListener('pointerup', () => (this.scrubbing = false));
    const axis = el('div', 'sol-axis');
    for (const [t, l] of [[-4e9, '−4 Gyr'], [-1e6, '−1 Myr'], [-1e3, '−1 kyr'], [0, 'now'], [1e3, '+1 kyr'], [1e6, '+1 Myr'], [1e9, '+1 Gyr'], [1e12, '+10¹² yr'], [1e14, '10¹⁴'], [1e40, '10⁴⁰'], [1e100, '10¹⁰⁰']] as const) {
      const s = el('span', '', l);
      s.style.left = `${DT.timeToU(t) * 100}%`;
      axis.append(s);
    }
    this.bar.append(top, this.track, axis, this.stats);
  }

  private bands(): HTMLElement {
    const b = el('div', 'sol-bands');
    for (const e of DT.ERAS) {
      const u0 = DT.timeToU(e.from), u1 = DT.timeToU(e.to);
      const s = el('div', 'sol-band');
      s.style.left = `${u0 * 100}%`;
      s.style.width = `${Math.max(0.1, (u1 - u0) * 100)}%`;
      s.style.background = e.color;
      s.title = e.name;
      if (u1 - u0 > 0.045) s.textContent = e.name;
      b.append(s);
    }
    return b;
  }

  setEvents(ev: DT.DeepEvent[]): void {
    this.events = ev;
    this.ticks.innerHTML = '';
    for (const e of ev) {
      const t = el('div', 'sol-tick ' + (TAG_CLS[e.tag] ?? ''));
      t.style.left = `${DT.timeToU(e.t) * 100}%`;
      t.title = `${e.title} · ${e.tag}`;
      t.addEventListener('pointerdown', (p) => {
        p.stopPropagation();
        this.hooks.setT(e.t);
        this.showEvent(e, true);
      });
      this.ticks.append(t);
    }
  }

  updateBar(t: number, playing: boolean, rate: number, dir: number, readouts: string): void {
    this.cursor.style.left = `${DT.timeToU(t) * 100}%`;
    this.tRead.textContent = t === 0 || Math.abs(t) < 1 ? 'Now' : DT.formatYears(t);
    this.playBtn.textContent = playing ? '❚❚' : '▶';
    this.dirBtn.textContent = dir > 0 ? '→' : '←';
    this.rateRead.textContent = RATES[rate].label + (rate === SWEEP ? '' : '');
    if (this.stats.innerHTML !== readouts) this.stats.innerHTML = readouts;
  }

  /** Show the event closest to t on the log bar (within 1.2% of its width), unless one is pinned. */
  autoEvent(t: number): DT.DeepEvent | null {
    const u = DT.timeToU(t);
    let best: DT.DeepEvent | null = null, bd = 0.012;
    for (const e of this.events) {
      const d = Math.abs(DT.timeToU(e.t) - u);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    if (best) this.showEvent(best, false);
    else if (this.evId && !this.evPinned) this.hideEvent();
    return best;
  }
  private evPinned = false;
  showEvent(e: DT.DeepEvent, pin: boolean): void {
    if (pin) this.evPinned = true;
    if (this.evId === e.id) return;
    this.evId = e.id;
    this.evCard.style.display = '';
    this.evCard.innerHTML = `<div class="sc-h"><b>${e.title}</b>${tagChip(e.tag)}</div>
      <div class="ev-r">${e.range}</div><p>${e.text}</p><p class="ev-u"><b>Uncertainty:</b> ${e.uncertainty}</p>`;
    if (e.focus) {
      const b = el('button', 'btn', `Fly to ${BODIES.find((x) => x.id === e.focus)?.name ?? e.focus}`);
      b.onclick = () => this.hooks.pick(e.focus!);
      this.evCard.append(b);
    }
  }
  hideEvent(): void {
    this.evId = '';
    this.evPinned = false;
    this.evCard.style.display = 'none';
  }

  // ------------------------------------------------------------------ futures tree
  toggleTree(force?: boolean): void {
    const on = force ?? this.tree.style.display === 'none';
    this.tree.style.display = on ? '' : 'none';
  }

  private buildTree(): void {
    const head = el('div', 'sc-h', `<b>Choose a future</b>${tagChip('SPECULATIVE')}`);
    const svgNS = 'http://www.w3.org/2000/svg';
    // trunk + 6 branches drawn in plain SVG markup
    const rows = DT.BRANCHES.filter((b) => b.id !== 'none');
    const H = 22 * rows.length + 14;
    let paths = `<path d="M6 ${H / 2} L60 ${H / 2}" stroke="#9fd8ff" stroke-width="2" fill="none"/>`;
    rows.forEach((b, i) => {
      const y = 12 + i * 22;
      paths += `<path d="M60 ${H / 2} C 80 ${H / 2}, 82 ${y}, 104 ${y} L 120 ${y}" stroke="${b.color}" stroke-width="1.6" fill="none" opacity="0.9"/>`;
    });
    const svg = el('div', 'tree-svg', `<svg xmlns="${svgNS}" viewBox="0 0 124 ${H}" width="124" height="${H}">${paths}<circle cx="60" cy="${H / 2}" r="3.5" fill="#fff"/><text x="4" y="${H / 2 - 6}" fill="#9fd8ff" font-size="8" font-family="monospace">now</text></svg>`);
    const list = el('div', 'tree-list');
    for (const b of DT.BRANCHES) {
      const btn = el('button', 'btn tree-b', `<i style="background:${b.color}"></i>${b.label}`);
      btn.onclick = () => this.hooks.setBranch(b.id);
      this.treeBtns.set(b.id, btn);
      list.append(btn);
    }
    const body = el('div', 'tree-body');
    body.append(svg, list);
    const fates = el('div', 'tree-fates');
    const group = (title: string, opts: [string, string][], fn: (v: string) => void) => {
      const g = el('div', 'tree-g', `<span>${title}</span>`);
      for (const [v, l] of opts) {
        const b = el('button', 'btn', l);
        b.onclick = () => fn(v);
        this.fateBtns.set(title + v, b);
        g.append(b);
      }
      fates.append(g);
    };
    group('Earth at the red-giant tip', [['engulfed', 'Engulfed'], ['survives', 'Survives (scorched)']], (v) => this.hooks.setEFate(v as DT.EarthFate));
    group('Cosmic fate', [['heat', 'Heat death'], ['rip', 'Big Rip'], ['crunch', 'Big Crunch']], (v) => this.hooks.setFate(v as DT.Fate));
    const note = el('p', 'tree-note', 'Civilisation branches are SPECULATIVE scenarios layered on the physics. Earth’s fate at the red-giant tip is genuinely uncertain (MODEL); current data favour heat death (dark energy as a cosmological constant), but 2024–25 DESI results hint that dark energy may evolve.');
    this.tree.append(head, body, fates, note);
  }

  setChoices(branch: DT.Branch, fate: DT.Fate, efate: DT.EarthFate): void {
    for (const [id, b] of this.treeBtns) b.classList.toggle('on', id === branch);
    for (const [k, b] of this.fateBtns) b.classList.toggle('on', k === 'Earth at the red-giant tip' + efate || k === 'Cosmic fate' + fate);
  }

  dispose(): void {
    this.root.remove();
  }
}

/** Live physics readouts under the timeline. */
export function readoutHtml(sun: DT.SunState, t: number, earthAU: number, present: boolean): string {
  const phase: Record<DT.SunPhase, string> = { young: 'young Sun', main: 'main sequence', subgiant: 'subgiant', rgb: 'red giant', hb: 'helium burning', agb: 'AGB giant', pn: 'planetary nebula', wd: 'white dwarf', bd: 'black dwarf' };
  const S = DT.insolation(earthAU, sun.L);
  const day = DT.dayLengthHours(t);
  const moon = DT.moonDistance(t);
  const deep = Math.abs(t) > 1.5e10 ? ' (extrapolated)' : '';
  return `<span><b>Sun</b> ${phase[sun.phase]} · L ${sci(sun.L)} L☉ · R ${sci(sun.R)} R☉ · ${Math.round(sun.T).toLocaleString('en-US')} K</span>
    <span><b>Earth</b> ${present ? `${earthAU.toFixed(2)} AU · sunlight ${S.toPrecision(3)}× today` : 'gone'}</span>
    <span><b>Day</b> ${Math.abs(t) < 4.5e9 ? day.toFixed(2) + ' h' : '—'} · <b>Moon</b> ${Math.abs(t) < 4.5e9 && present ? Math.round(moon).toLocaleString('en-US') + ' km' : '—'}${deep}</span>`;
}
