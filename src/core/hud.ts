import type { LevelDef, Tag, TimeState } from './types';
import { dateFromDays } from '../physics/orbits';

const TAG_INFO: Record<Tag, string> = {
  REAL: 'Established, experimentally confirmed physics.',
  MODEL: 'A simplified or toy model of real theory. Useful for intuition, not literal.',
  SPECULATIVE: 'Popular-science idea or hypothesis. No experimental support.',
};

/** Ruler landmarks: log10(metres). */
const LANDMARKS: [number, string][] = [
  [-34.8, 'Planck length'],
  [-18, 'string scale?'],
  [-15, 'proton'],
  [-10, 'atom'],
  [-5, 'cell'],
  [0.2, 'human'],
  [7.1, 'EARTH'],
  [9.1, 'Sun'],
  [11.2, '1 AU'],
  [13, 'Solar System'],
  [16, 'light-year'],
  [20.9, 'Milky Way'],
  [24, 'supercluster'],
  [26.9, 'observable universe'],
];
const R_MIN = -35;
const R_MAX = 27;

export interface SliderOpts {
  min: number;
  max: number;
  step: number;
  value: number;
  fmt?: (v: number) => string;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, html?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}

export class Hud {
  root: HTMLElement;
  private title = el('div', 'h-title');
  private subtitle = el('div', 'h-sub');
  private crumb = el('div', 'h-crumb');
  private tags = el('div', 'h-tags');
  private panel = el('div', 'glass h-panel');
  private body = el('div', 'h-body');
  private ctrls = el('div', 'h-ctrls');
  private nav = el('div', 'h-nav');
  private rulerMark = el('div', 'r-mark');
  private rulerVal = el('div', 'r-val');
  private timeBar = el('div', 'glass h-time');
  private timeSlider = el('input') as HTMLInputElement;
  private timeLabel = el('span', 't-label');
  private speedLabel = el('span', 't-speed');
  private playBtn = el('button', 'btn small');
  private caption = el('div', 'h-caption');
  private help = el('div', 'overlay glass h-help');
  private truth = el('div', 'overlay glass h-truth');
  private hubLayer = el('div', 'h-hub');
  private toastEl = el('div', 'h-toast');
  private tourBar = el('div', 'h-tourbar', '<i></i><span>GRAND TOUR · click anywhere to explore freely · ← → skip · Esc exit</span>');
  private lastCaption = '';
  private toastTimer = 0;
  onTime: ((days: number) => void) | null = null;
  onPlay: (() => void) | null = null;
  onSpeed: ((dir: number) => void) | null = null;
  onNav: ((key: string) => void) | null = null;
  truthHtml: Record<string, string> = {};

  constructor(root: HTMLElement) {
    this.root = root;
    const top = el('div', 'h-top');
    const brand = el('div', 'h-brand', '<b>OMNISCALE</b><span>The Ladder of Reality</span>');
    brand.onclick = () => this.onNav?.('hub');
    const head = el('div', 'h-head');
    head.append(this.crumb, this.title, this.subtitle);
    const right = el('div', 'h-right');
    const btns = el('div', 'h-btns');
    btns.append(
      this.btn('Hub', () => this.onNav?.('hub'), 'H'),
      this.btn('Grand Tour', () => this.onNav?.('tour'), 'T'),
      this.btn('What is actually true?', () => this.toggleTruth(), 'I'),
      this.btn('?', () => this.toggleHelp(), '?'),
    );
    right.append(btns, this.tags);
    top.append(brand, head, right);

    const collapse = el('button', 'h-collapse', '–');
    collapse.title = 'Collapse panel (P)';
    collapse.onclick = () => this.togglePanel();
    this.panel.append(collapse, this.body, this.ctrls);

    // ruler
    const ruler = el('div', 'glass h-ruler');
    const track = el('div', 'r-track');
    for (let e = -35; e <= 25; e += 5) {
      const t = el('div', 'r-tick', `<span>10<sup>${e}</sup></span>`);
      t.style.bottom = this.rulerPct(e) + '%';
      track.append(t);
    }
    for (const [e, name] of LANDMARKS) {
      const t = el('div', 'r-land' + (name === 'EARTH' ? ' earth' : ''), `<i></i><span>${name}</span>`);
      t.style.bottom = this.rulerPct(e) + '%';
      track.append(t);
    }
    track.append(this.rulerMark);
    this.rulerMark.append(this.rulerVal);
    ruler.append(el('div', 'r-head', 'POWERS OF TEN · metres'), track);

    // time bar
    this.timeSlider.type = 'range';
    this.timeSlider.min = '-36525';
    this.timeSlider.max = '36525';
    this.timeSlider.step = '0.01';
    this.timeSlider.oninput = () => this.onTime?.(parseFloat(this.timeSlider.value));
    this.playBtn.onclick = () => this.onPlay?.();
    const slower = this.btn('«', () => this.onSpeed?.(-1));
    const faster = this.btn('»', () => this.onSpeed?.(1));
    slower.classList.add('small');
    faster.classList.add('small');
    this.timeBar.append(this.playBtn, slower, this.speedLabel, faster, this.timeSlider, this.timeLabel);

    this.help.innerHTML = HELP_HTML;
    this.help.onclick = () => this.toggleHelp(false);
    this.truth.onclick = (e) => {
      if ((e.target as HTMLElement).classList.contains('x')) this.toggleTruth(false);
    };

    root.append(top, this.panel, ruler, this.nav, this.timeBar, this.caption, this.hubLayer, this.help, this.truth, this.toastEl, this.tourBar);
  }

  private btn(label: string, fn: () => void, key?: string): HTMLButtonElement {
    const b = el('button', 'btn', label);
    if (key) b.title = `${label} (${key})`;
    b.onclick = (e) => {
      e.stopPropagation();
      fn();
      b.blur();
    };
    return b;
  }

  private rulerPct(e: number): number {
    return ((e - R_MIN) / (R_MAX - R_MIN)) * 100;
  }

  setLevel(def: LevelDef, siblings: LevelDef[]): void {
    document.body.dataset.wing = def.wing;
    const wingName = def.wing === 'a' ? 'Wing A · The Dimensional Ladder' : def.wing === 'b' ? 'Wing B · The Kardashev Ladder' : def.wing === 's' ? 'Observatory · Solar System & Future Engine' : def.wing === 'tour' ? 'Grand Tour' : 'Hub';
    this.crumb.textContent = wingName;
    this.title.textContent = def.title;
    this.subtitle.textContent = def.subtitle;
    this.tags.innerHTML = '';
    for (const t of def.tags) {
      const chip = el('span', 'tag tag-' + t.toLowerCase(), t);
      chip.title = TAG_INFO[t];
      this.tags.append(chip);
    }
    if (def.tagNote) this.tags.append(el('div', 'tag-note', def.tagNote));
    this.body.innerHTML = def.body;
    this.ctrls.innerHTML = '';
    this.panel.style.display = def.body ? '' : 'none';
    this.nav.innerHTML = '';
    for (const s of siblings) {
      const p = el('button', 'pill' + (s.key === def.key ? ' on' : ''), s.short);
      p.title = s.title;
      p.onclick = () => this.onNav?.(s.key);
      this.nav.append(p);
    }
    this.nav.style.display = siblings.length > 1 ? '' : 'none';
    this.hubLayer.innerHTML = '';
    this.hubLayer.style.display = 'none';
  }

  /** Container for level-specific HTML (hub doors etc). */
  hubContent(html: string): HTMLElement {
    this.hubLayer.innerHTML = html;
    this.hubLayer.style.display = '';
    return this.hubLayer;
  }

  private lastScale = NaN;
  setScale(exp: number): void {
    const r = Math.round(exp * 10) / 10;
    if (r === this.lastScale) return;
    this.lastScale = r;
    const c = Math.max(R_MIN, Math.min(R_MAX, exp));
    this.rulerMark.style.bottom = this.rulerPct(c) + '%';
    this.rulerVal.innerHTML = `10<sup>${exp.toFixed(1)}</sup> m`;
  }

  showTime(on: boolean): void {
    this.timeBar.style.display = on ? '' : 'none';
  }

  updateTime(t: TimeState): void {
    if (this.timeBar.style.display === 'none') return;
    if (document.activeElement !== this.timeSlider) this.timeSlider.value = String(t.days);
    const d = dateFromDays(t.days);
    this.timeLabel.textContent = isFinite(d.getTime()) ? d.toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : '';
    this.playBtn.textContent = t.playing ? '❚❚' : '▶';
    const s = t.speed;
    this.speedLabel.textContent = s < 1 ? `${(s * 24).toFixed(s * 24 < 1 ? 2 : 0)} h/s` : `${s.toFixed(0)} d/s`;
  }

  // ---- level controls ----
  section(title: string): void {
    this.ctrls.append(el('div', 'c-sec', title));
  }
  slider(label: string, o: SliderOpts, onInput: (v: number) => void): { set(v: number): void; input: HTMLInputElement } {
    const row = el('label', 'c-row');
    const name = el('span', 'c-name', label);
    const val = el('span', 'c-val');
    const input = el('input') as HTMLInputElement;
    input.type = 'range';
    input.min = String(o.min);
    input.max = String(o.max);
    input.step = String(o.step);
    input.value = String(o.value);
    const fmt = o.fmt ?? ((v: number) => v.toFixed(2));
    val.textContent = fmt(o.value);
    input.oninput = () => {
      const v = parseFloat(input.value);
      val.textContent = fmt(v);
      onInput(v);
    };
    row.append(name, val, input);
    this.ctrls.append(row);
    return {
      input,
      set(v: number) {
        input.value = String(v);
        val.textContent = fmt(v);
      },
    };
  }
  readout(label: string, cls = ''): { set(html: string): void } {
    const row = el('div', 'c-read ' + cls, `<span class="c-name">${label}</span>`);
    const v = el('span', 'c-rv');
    row.append(v);
    this.ctrls.append(row);
    return { set: (h: string) => (v.innerHTML = h) };
  }
  button(label: string, fn: () => void): HTMLButtonElement {
    const b = this.btn(label, fn);
    b.classList.add('c-btn');
    this.ctrls.append(b);
    return b;
  }
  toggle(label: string, value: boolean, fn: (v: boolean) => void): void {
    const row = el('label', 'c-row c-toggle');
    const cb = el('input') as HTMLInputElement;
    cb.type = 'checkbox';
    cb.checked = value;
    cb.onchange = () => fn(cb.checked);
    row.append(cb, el('span', 'c-name', label));
    this.ctrls.append(row);
  }
  note(html: string): HTMLElement {
    const n = el('div', 'c-note', html);
    this.ctrls.append(n);
    return n;
  }

  // ---- overlays ----
  setCaption(html: string): void {
    if (html === this.lastCaption) return;
    this.lastCaption = html;
    if (html) this.caption.innerHTML = html;
    this.caption.classList.toggle('on', !!html);
  }
  toggleHelp(force?: boolean): void {
    this.help.classList.toggle('on', force);
  }
  toggleTruth(force?: boolean): void {
    const wing = document.body.dataset.wing || 'hub';
    this.truth.innerHTML = '<button class="btn x">Close ✕</button>' + (this.truthHtml[wing] || this.truthHtml.hub || '');
    this.truth.classList.toggle('on', force);
  }
  togglePanel(): void {
    this.panel.classList.toggle('collapsed');
  }
  closeOverlays(): boolean {
    const was = this.help.classList.contains('on') || this.truth.classList.contains('on');
    this.help.classList.remove('on');
    this.truth.classList.remove('on');
    return was;
  }
  setTourProgress(f: number): void {
    this.tourBar.style.display = f < 0 ? 'none' : '';
    (this.tourBar.firstChild as HTMLElement).style.width = (Math.max(0, f) * 100).toFixed(2) + '%';
  }
  setTouring(on: boolean): void {
    document.body.classList.toggle('touring', on);
  }
  toast(msg: string): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('on'), 1800);
  }
}

const HELP_HTML = `
<h2>Keyboard &amp; controls</h2>
<div class="cols">
<div>
<h3>Navigate</h3>
<p><kbd>H</kbd> hub · <kbd>A</kbd>/<kbd>B</kbd> enter Wing A / B (from the hub)</p>
<p><kbd>←</kbd> <kbd>→</kbd> previous / next level</p>
<p><kbd>1</kbd>–<kbd>9</kbd>, <kbd>0</kbd> = 10, <kbd>-</kbd> = 11 jump to level</p>
<p><kbd>V</kbd> 4D rotation viewer · <kbd>G</kbd> Great Silence overlay</p>
<p><kbd>T</kbd> Grand Tour (auto, loops) · <kbd>Esc</kbd> exit tour / close</p>
</div>
<div>
<h3>Camera (free explore)</h3>
<p>Drag: orbit · Right-drag / two fingers: pan · Wheel / pinch: zoom</p>
<p>Touch: on-screen pad for ◀ ▶ levels, ⌂ hub, hold ▲ ▼ to fly.</p>
<p><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> fly · <kbd>Q</kbd>/<kbd>E</kbd> down / up · <kbd>Shift</kbd> faster</p>
<p>(Inside a wing, A/D fly; use the arrows to change level.)</p>
<h3>Time &amp; panels</h3>
<p><kbd>Space</kbd> play / pause · <kbd>[</kbd> <kbd>]</kbd> slower / faster</p>
<p><kbd>I</kbd> What is actually true? · <kbd>P</kbd> collapse panel · <kbd>M</kbd> mute music · <kbd>?</kbd> this help</p>
<p><kbd>O</kbd> Graphics report and quality tier · <kbd>C</kbd> Crisp / Cinematic look · <kbd>S</kbd> from the hub: Solar System and Future Engine</p>
</div>
</div>
<p class="dim">Tags: <span class="tag tag-real">REAL</span> established physics · <span class="tag tag-model">MODEL</span> simplified / toy model of real theory · <span class="tag tag-speculative">SPECULATIVE</span> hypothesis or popular science. Append <code>?test=1</code> to the URL for low-quality mode.</p>
<p class="dim">Click anywhere to close.</p>`;
