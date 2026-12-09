import { Engine } from './core/engine';
import { Hud } from './core/hud';
import { parseHash, toHash, routeKey, keyToRoute, type Route } from './core/route';
import { findLevel, siblingsOf, WING_A, WING_B, HUB } from './levels/registry';
import { TRUTH } from './content/truth';
import { Q } from './core/quality';
import { TourPlayer } from './core/tour';
import { Music } from './core/audio';
import { GfxPanel } from './core/gfx';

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
const gfx = new GfxPanel(engine, document.getElementById('hud')!);
{
  const b = document.createElement('button');
  b.className = 'btn';
  b.textContent = '⚙ Graphics';
  b.title = 'Graphics report and quality (O) · Crisp/Cinematic (C)';
  b.onclick = () => gfx.toggle();
  document.querySelector('.h-btns')?.append(b);
}
const tour = new TourPlayer(engine, hud, findLevel);
const music = new Music();
engine.onFrame = (dt) => tour.frame(dt);
let lastWing = '';
engine.onLevel = (def) => {
  const mood = def.wing === 'a' ? 'a' : def.wing === 'b' ? 'b' : 'hub';
  music.setMood(mood);
  if (lastWing) music.whoosh();
  lastWing = def.wing;
};
// audio needs a user gesture in most browsers; the tour itself runs with zero input
const kick = () => music.start();
addEventListener('pointerdown', kick);
addEventListener('keydown', kick);
// clicking the canvas during the tour drops you into free-explore at the current level
engine.renderer.domElement.addEventListener('pointerdown', () => {
  if (!tour.active || !engine.current) return;
  const key = engine.current.def.key;
  tour.stop();
  route = keyToRoute(key, {});
  history.replaceState(null, '', location.pathname + location.search + toHash(route));
  hud.toast('Free explore — drag to orbit, WASD to fly, T resumes the tour, ? for help');
});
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
  if (key === 'tour') {
    tour.start();
    music.start();
    return;
  }
  tour.stop();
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
    if (!hud.closeOverlays() && tour.active) navigate('hub');
    return;
  }
  if (lk === 'm') { hud.toast(music.toggleMute() ? 'Music muted' : 'Music on'); return; }
  if (tour.active) {
    if (k === 'ArrowRight') return tour.skip(1);
    if (k === 'ArrowLeft') return tour.skip(-1);
    if (k === ' ') { e.preventDefault(); tour.paused = !tour.paused; hud.toast(tour.paused ? 'Tour paused' : 'Tour playing'); return; }
  }
  if (k === '?' || k === '/') return hud.toggleHelp();
  if (lk === 'i') return hud.toggleTruth();
  if (lk === 'p') return hud.togglePanel();
  if (lk === 'o') return gfx.toggle();
  if (lk === 'c' && !tour.active) { gfx.setLook(Q.look === 'crisp' ? 'cinematic' : 'crisp'); hud.toast('Look: ' + Q.look); return; }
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
    if (lk === 's') return navigate('sol');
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

// ---- touch controls (stretch c) ----
const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
if (coarse) {
  const pad = document.createElement('div');
  pad.className = 'touchpad';
  const step = (d: number) => {
    if (tour.active) return tour.skip(d);
    const cur = engine.current?.def ?? HUB;
    const sibs = siblingsOf(cur);
    if (!sibs.length) return navigate(d > 0 ? WING_B[0].key : WING_A[0].key);
    const i = sibs.findIndex((x) => x.key === cur.key);
    navigate(sibs[(i + d + sibs.length) % sibs.length].key);
  };
  const mk = (label: string, fn?: () => void, key?: string) => {
    const b = document.createElement('button');
    b.className = 'btn tp';
    b.textContent = label;
    if (fn) b.onclick = (e) => { e.stopPropagation(); fn(); };
    if (key) {
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); engine.setKey(key, true); });
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => engine.setKey(key, false));
    }
    pad.append(b);
  };
  mk('◀', () => step(-1));
  mk('⌂', () => navigate('hub'));
  mk('▲', undefined, 'w');
  mk('▼', undefined, 's');
  mk('▶︎ Tour', () => navigate('tour'));
  mk('?', () => hud.toggleHelp());
  mk('▶', () => step(1));
  document.getElementById('hud')!.append(pad);
  if (innerWidth < 820) hud.togglePanel();
}

applyRoute();
engine.start();
if (Q.test) hud.toast('Test mode: low quality');
else if (!location.hash || location.hash === '#/hub') setTimeout(() => hud.toast('Press ? for keyboard help · T for the Grand Tour'), 1500);
(window as any).omniscale = { engine, navigate, tour, music, gfx };
