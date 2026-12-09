import type { Ctx } from '../../core/types';
import { kardashevK, HUMANITY_W, EARTH_INTERCEPT_W, fmtW, romanFor } from '../../physics/kardashev';

const KMAX = 7.5;
function polar(K: number, r: number): [number, number] {
  const a = Math.PI * (1 - Math.max(0, Math.min(KMAX, K)) / KMAX);
  return [100 + Math.cos(a) * r, 104 - Math.sin(a) * r];
}

/** Semicircular live Kardashev gauge (0 … VII) with humanity's position marked. */
export function kGauge(ctx: Ctx, title = 'Kardashev gauge'): { set(powerW: number): void } {
  const ticks: string[] = [];
  for (let k = 0; k <= 7; k++) {
    const [x1, y1] = polar(k, 78);
    const [x2, y2] = polar(k, 90);
    const [lx, ly] = polar(k, 66);
    ticks.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${k > 3 ? '#ff6bd5' : '#ffd76a'}" stroke-width="1.5"/>`);
    ticks.push(`<text x="${lx}" y="${ly + 3}" fill="${k > 3 ? '#ff9ae6' : '#ffe6a8'}" font-size="9" text-anchor="middle" font-family="monospace">${k === 0 ? '0' : ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][k - 1]}</text>`);
  }
  const [hx, hy] = polar(kardashevK(HUMANITY_W), 92);
  const [sx, sy] = polar(3, 92);
  const [ex] = polar(KMAX, 92);
  const el = ctx.hud.note(`<div style="color:#ffd76a;letter-spacing:.18em;font-size:10px;text-transform:uppercase;margin:6px 0 2px">${title}</div>
  <svg viewBox="0 0 200 116" style="width:100%;display:block">
    <defs><linearGradient id="kg" x1="0" x2="1"><stop offset="0" stop-color="#ffb347"/><stop offset="0.4" stop-color="#ffd76a"/><stop offset="0.43" stop-color="#ff6bd5"/><stop offset="1" stop-color="#a06bff"/></linearGradient></defs>
    <path d="M 8 104 A 92 92 0 0 1 192 104" fill="none" stroke="url(#kg)" stroke-width="5" opacity="0.85"/>
    <path d="M ${sx} ${sy} A 92 92 0 0 1 ${ex} 104" fill="none" stroke="#000" stroke-width="5" stroke-dasharray="2 3" opacity="0.6"/>
    ${ticks.join('')}
    <circle cx="${hx}" cy="${hy}" r="3.5" fill="#7dffb4"/><text x="${hx - 4}" y="${hy - 6}" fill="#7dffb4" font-size="8" font-family="monospace">us 0.73</text>
    <line class="kneedle" x1="100" y1="104" x2="100" y2="20" stroke="#fff" stroke-width="2" stroke-linecap="round" style="filter:drop-shadow(0 0 3px #ffd76a)"/>
    <circle cx="100" cy="104" r="4" fill="#ffd76a"/>
    <text class="kval" x="100" y="96" fill="#fff" font-size="13" text-anchor="middle" font-family="monospace">K = 0.73</text>
  </svg><div style="font-size:10px;color:#8592ad">Dashed: Types IV–VII are a speculative extension.</div>`);
  const needle = el.querySelector?.('.kneedle') as SVGLineElement | null;
  const val = el.querySelector?.('.kval') as SVGTextElement | null;
  return {
    set(p: number) {
      const K = kardashevK(p);
      const [x, y] = polar(K, 84);
      needle?.setAttribute?.('x2', String(x));
      needle?.setAttribute?.('y2', String(y));
      if (val) val.textContent = `K = ${K.toFixed(2)} · Type ${romanFor(K)}`;
    },
  };
}

/** Humanity power-budget calculator. Calls back with total power in W. */
export function powerBudget(ctx: Ctx, onChange: (p: number) => void): void {
  let pop = 8.1; // billions
  let per = 2.35; // kW per person (primary energy)
  let sun = 0; // fraction of sunlight intercepted by Earth that is captured
  ctx.hud.section('Power-budget calculator');
  const out = ctx.hud.readout('Total power', 'big');
  const kk = ctx.hud.readout('Kardashev K');
  const upd = () => {
    const p = pop * 1e9 * per * 1e3 + sun * EARTH_INTERCEPT_W;
    out.set(fmtW(p));
    kk.set(`${kardashevK(p).toFixed(3)} (${((p / HUMANITY_W) * 100).toFixed(0)}% of today)`);
    onChange(p);
  };
  ctx.hud.slider('Population (billions)', { min: 1, max: 30, step: 0.1, value: pop, fmt: (v) => v.toFixed(1) }, (v) => { pop = v; upd(); });
  ctx.hud.slider('Power per person (log)', { min: -1, max: 4, step: 0.01, value: Math.log10(per), fmt: (v) => { const k = Math.pow(10, v); return k < 10 ? k.toFixed(2) + ' kW' : k.toFixed(0) + ' kW'; } }, (v) => { per = Math.pow(10, v); upd(); });
  ctx.hud.slider('Sunlight on Earth captured (log)', { min: -7, max: 0, step: 0.01, value: -7, fmt: (v) => (v <= -6.99 ? '0%' : (Math.pow(10, v) * 100).toPrecision(2) + '%') }, (v) => { sun = v <= -6.99 ? 0 : Math.pow(10, v); upd(); });
  ctx.hud.note('Today: ~8.1 billion people × ~2.35 kW ≈ 1.9×10¹³ W (≈600 EJ/yr primary energy). Earth intercepts 1.74×10¹⁷ W of sunlight.');
  upd();
}
