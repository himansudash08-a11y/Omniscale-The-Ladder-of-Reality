import * as THREE from 'three';
import { Q, TIERS, saveSetting, type Tier } from './quality';
import type { Engine } from './engine';

/**
 * "Graphics" panel: the live report (fps, frame time, drawing-buffer size, draw calls,
 * triangles, MSAA, depth mode, tier) plus the quality and look settings.
 * Toggle with O or the ⚙ button.
 */
export class GfxPanel {
  el: HTMLElement;
  private rep: HTMLElement;
  private timer = 0;

  constructor(private engine: Engine, root: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'glass gfx';
    this.el.innerHTML = `<div class="gfx-h"><b>Graphics</b><button class="btn small gfx-x" title="Close (O)">✕</button></div>
      <div class="gfx-rep"></div><div class="gfx-set"></div>`;
    this.rep = this.el.querySelector('.gfx-rep')!;
    (this.el.querySelector('.gfx-x') as HTMLElement).onclick = () => this.toggle(false);
    const set = this.el.querySelector('.gfx-set')!;

    // tier
    const tierRow = row('Quality tier');
    const sel = document.createElement('select');
    sel.className = 'gfx-sel';
    const opts: (Tier | 'auto')[] = ['auto', ...TIERS];
    for (const o of opts) {
      const op = document.createElement('option');
      op.value = o;
      op.textContent = o === 'auto' ? `Auto (${Q.autoTier})` : o[0].toUpperCase() + o.slice(1);
      sel.append(op);
    }
    sel.value = Q.tierIsAuto ? 'auto' : Q.tier;
    sel.onchange = () => saveSetting('tier', sel.value);
    tierRow.append(sel);
    set.append(tierRow);

    // look
    const lookRow = row('Look');
    const seg = document.createElement('div');
    seg.className = 'gfx-seg';
    for (const l of ['crisp', 'cinematic'] as const) {
      const b = document.createElement('button');
      b.className = 'btn small' + (Q.look === l ? ' on' : '');
      b.textContent = l === 'crisp' ? 'Crisp' : 'Cinematic';
      b.onclick = () => this.setLook(l);
      seg.append(b);
    }
    lookRow.append(seg);
    set.append(lookRow);

    set.append(
      this.check('AgX tone mapping (default ACES)', Q.agx, (on) => {
        Q.agx = on;
        saveSetting('agx', on ? '1' : '0', false);
        engine.renderer.toneMapping = on ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping;
      }),
      this.check('Vignette (Cinematic only)', Q.vignette, (on) => {
        Q.vignette = on;
        saveSetting('vig', on ? '1' : '0', false);
        engine.warp.uniforms.uVig.value = on ? 1 : 0;
        engine.applyLook();
      }),
      this.check('Film grain (Cinematic only)', Q.grain, (on) => {
        Q.grain = on;
        saveSetting('grain', on ? '1' : '0', false);
        engine.warp.uniforms.uGrain.value = on ? 1 : 0;
        engine.applyLook();
      }),
      this.check('Chromatic aberration (Cinematic only)', Q.chroma, (on) => {
        Q.chroma = on;
        saveSetting('chroma', on ? '1' : '0', false);
        engine.warp.uniforms.uChroma.value = on ? 1 : 0;
        engine.applyLook();
      }),
      this.check('Reversed-Z depth (reloads)', Q.reverseZ, (on) => saveSetting('rz', on ? '1' : '0')),
    );
    const note = document.createElement('div');
    note.className = 'c-note';
    note.textContent = 'Changing the tier or depth mode reloads the page so every buffer and texture is rebuilt at the new size.';
    set.append(note);
    root.append(this.el);
    document.body.classList.toggle('crisp', Q.crisp);
  }

  setLook(l: 'crisp' | 'cinematic'): void {
    Q.look = l;
    saveSetting('look', l, false);
    document.body.classList.toggle('crisp', l === 'crisp');
    this.el.querySelectorAll('.gfx-seg .btn').forEach((b, i) => b.classList.toggle('on', (i === 0) === (l === 'crisp')));
    this.engine.applyLook();
    this.engine.rebuild();
  }

  toggle(force?: boolean): void {
    const on = this.el.classList.toggle('on', force);
    clearInterval(this.timer);
    if (on) {
      this.render();
      this.timer = window.setInterval(() => this.render(), 500);
    }
  }

  private render(): void {
    const s = this.engine.stats;
    const r = (k: string, v: string) => `<div class="c-read"><span>${k}</span><span class="c-rv">${v}</span></div>`;
    this.rep.innerHTML =
      r('FPS', `${s.fps.toFixed(0)} <small>(${s.ms.toFixed(1)} ms)</small>`) +
      r('Resolution', `${s.w}×${s.h} @ ${s.pr.toFixed(2)}×`) +
      r('Draw calls', String(s.calls)) +
      r('Triangles', s.tris > 1e6 ? (s.tris / 1e6).toFixed(2) + ' M' : (s.tris / 1e3).toFixed(1) + ' k') +
      r('MSAA', s.samples ? s.samples + '×' : 'off') +
      r('Depth', s.reverseZ ? 'reversed-Z, float32' : '24-bit standard') +
      r('Tier', `${Q.tier}${Q.tierIsAuto ? ' (auto)' : ''}`) +
      r('Look', Q.look) +
      (Q.gpu ? `<div class="c-note gfx-gpu">${escapeHtml(Q.gpu)}</div>` : '');
  }

  private check(label: string, on: boolean, fn: (on: boolean) => void): HTMLElement {
    const l = document.createElement('label');
    l.className = 'c-row c-toggle';
    const i = document.createElement('input');
    i.type = 'checkbox';
    i.checked = on;
    i.onchange = () => fn(i.checked);
    l.append(i, document.createTextNode(label));
    return l;
  }
}

function row(label: string): HTMLElement {
  const d = document.createElement('div');
  d.className = 'gfx-row';
  const s = document.createElement('span');
  s.textContent = label;
  d.append(s);
  return d;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}
