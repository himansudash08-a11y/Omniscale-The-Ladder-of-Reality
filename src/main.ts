import { Engine } from './core/engine';
import { Hud } from './core/hud';
import { parseHash, toHash, routeKey, keyToRoute, type Route } from './core/route';
import { findLevel, siblingsOf, WING_A, WING_B, HUB } from './levels/registry';
import { TRUTH } from './content/truth';
import { Q } from './core/quality';

const hud = new Hud(document.getElementById('hud')!);
hud.truthHtml = TRUTH;
let engine: Engine;
try {
  engine = new Engine(document.getElementById('gl') as HTMLCanvasElement, hud);
} catch (e) {
  document.getElementById('hud')!.innerHTML = '<div class="overlay glass on"><h2>WebGL2 unavailable</h2><p>OMNISCALE needs a WebGL2-capable browser.</p></div>';
  throw e;
}
engine.siblings = siblingsOf;
let route: Route = parseHash(location.hash);

export function navigate(key: string, params: Record<string, string> = {}): void {
  const h = toHash(keyToRoute(key, params));
  if (location.hash === h) applyRoute();
  else location.hash = h;
}
hud.onNav = (k) => navigate(k);

engine.onParam = () => {
  route = { ...route, params: { ...engine.ctx.params } };
  history.replaceState(null, '', location.pathname + location.search + toHash(route));
};

function applyRoute(): void {
  route = parseHash(location.hash);
  const key = routeKey(route);
  const def = findLevel(key) ?? HUB;
  engine.go(def, route.params);
}
addEventListener('hashchange', applyRoute);

const SPEEDS = [1 / 1440, 1 / 24, 0.25, 1, 5, 30, 365];
function speed(dir: number): void {
  let i = SPEEDS.findIndex((s) => s >= engine.time.speed - 1e-9);
  if (i < 0) i = SPEEDS.length - 1;
  i = Math.max(0, Math.min(SPEEDS.length - 1, i + dir));
  engine.time.speed = SPEEDS[i];
}
hud.onTime = (d) => (engine.time.days = d);
hud.onPlay = () => (engine.time.playing = !engine.time.playing);
hud.onSpeed = speed;

addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement)?.tagName === 'INPUT' || e.metaKey || e.ctrlKey || e.altKey) return;
  const cur = engine.current?.def ?? HUB;
  const sibs = siblingsOf(cur);
  const k = e.key;
  const lk = k.toLowerCase();
  if (k === 'Escape') {
    if (!hud.closeOverlays() && cur.wing === 'tour') navigate('hub');
    return;
  }
  if (k === '?' || k === '/') return hud.toggleHelp();
  if (lk === 'i') return hud.toggleTruth();
  if (lk === 'p') return hud.togglePanel();
  if (lk === 'h') return navigate('hub');
  if (lk === 't') return navigate('tour');
  if (lk === 'v') return navigate('a4d');
  if (lk === 'g') return navigate('bsilence');
  if (k === ' ') { e.preventDefault(); engine.time.playing = !engine.time.playing; return; }
  if (k === '[') return speed(-1);
  if (k === ']') return speed(1);
  if (cur.key === 'hub') {
    if (lk === 'a') return navigate(WING_A[0].key);
    if (lk === 'b') return navigate(WING_B[0].key);
  }
  if (sibs.length) {
    const i = sibs.findIndex((s) => s.key === cur.key);
    if (k === 'ArrowRight') return navigate(sibs[(i + 1) % sibs.length].key);
    if (k === 'ArrowLeft') return navigate(sibs[(i - 1 + sibs.length) % sibs.length].key);
    const digit = k === '0' ? 10 : k === '-' ? 11 : /^[1-9]$/.test(k) ? parseInt(k) : 0;
    const main = cur.wing === 'a' ? WING_A : WING_B;
    if (digit && digit <= main.length) return navigate(main[digit - 1].key);
  }
});

applyRoute();
engine.start();
if (Q.test) hud.toast('Test mode: low quality');
(window as any).omniscale = { engine, navigate };
