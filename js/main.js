(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ═══════════ TRAMA: se genera nueva para cada zona con las reglas de la fuente ═══════════
   · retícula fija (paso p) y módulos que nunca se salen de su celda
   · la trama se organiza en nubes; cada nube = UNA forma y UN color
   · el módulo es máximo en el centro de la nube y se disuelve hacia los bordes, en 5 escalones
   · tres niveles: 1 puntos grandes macizos · 2 anillos, cruces, aspas, rombos, cuadrados · 3 puntitos claros
   · paleta de la fuente
   La densidad general (env) hace que sea una única masa que se degrada: más trama en un borde, menos hacia el otro. */
const PAL = { dark: '#221b31', plum: '#483a63', violet: '#7a6b99', lav: '#b6a8c7', coral: '#e17358', peach: '#e9c8ba' };
const HAZE = [236, 231, 224];
function hash2(i, j, s) { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y, s) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
const pick = (arr, h) => arr[Math.min(arr.length - 1, Math.floor(h * arr.length))];
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/* Cómo está hecha la trama de los edificios (analizado capa a capa en la fuente):
   · 3 niveles × 6 colores = 18 capas. Cada capa es un color.
   · Nivel 1: BLOQUES RECTANGULARES de puntos macizos sobre la retícula (módulo hasta 1,14 celdas, se tocan).
   · Nivel 2: BLOQUES de malla de una sola forma (cruces +, aspas ×, rombos, cuadrados, anillos), módulo de hasta 1,9 celdas para que se unan.
   · Nivel 3: puntitos (0,25–0,5 celdas) en parches ralos y regueros verticales.
   · Alrededor de cada bloque hay un halo de módulos sueltos que van siendo más pequeños y escasos.
   · Los bloques se apilan sobre el mismo punto (un "foco" = un edificio) y se superponen.
   · El módulo es máximo en el centro de cada bloque y baja por escalones hacia el borde. */
const COLORS = ['plum', 'violet', 'lav', 'coral', 'dark', 'peach'];
const SZ1 = [0, .3, .5, .7, .9, 1.14], SZ2 = [0, .5, .8, 1.1, 1.6, 1.9], SZ2b = [0, .4, .6, .8, 1, 1.14], SZ3 = [0, .24, .3, .36, .42, .48];
const MESH = ['plus', 'x', 'diamond', 'x', 'plus', 'square', 'ring'];
function genOps(cols, rows, o) {
  const seed = o.seed || 1, R = (() => { let a = seed * 2654435761 >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
  const ri = (a, b) => a + Math.floor(R() * (b - a + 1)), rc = () => COLORS[ri(0, 5)];
  const ops = [], put = (i, j, tier, shape, color, L) => { if (i >= 0 && j >= 0 && i < cols && j < rows && L > 0) ops.push({ i, j, tier, shape, color, L }); };
  const env = o.env, gx = o.gx || 8, gy = o.gy || 6;
  function block(cx, cy, w, h, tier, shape, color, e) {
    const x0 = Math.round(cx - w / 2), y0 = Math.round(cy - h / 2);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const u = Math.abs(i + .5 - w / 2) / (w / 2), v = Math.abs(j + .5 - h / 2) / (h / 2), d = Math.max(u, v);
      if (u > .72 && v > .72 && R() < .75) continue;                       // esquinas cortadas
      if (d > .62 && R() < (d - .5) * 1.3) continue;                       // borde irregular
      let L = Math.round(5.4 - 2.6 * d * d + (R() - .5) * .9); L = clamp(Math.round(L * (.55 + .45 * e)), 1, 5);
      put(x0 + i, y0 + j, tier, shape, color, L);
    }
    return { x0, y0, w, h };
  }
  function halo(b, n, tier, shape, color, e) {
    for (let k = 0; k < n; k++) {
      const ang = R() * 6.2832, dist = .5 + Math.pow(R(), 1.6) * 6, i = Math.round(b.x0 + b.w / 2 + Math.cos(ang) * (b.w / 2 + dist)), j = Math.round(b.y0 + b.h / 2 + Math.sin(ang) * (b.h / 2 + dist));
      const L = clamp(Math.round(4 - dist * .6 + (R() - .5) * 1.6), 1, 3);
      put(i, j, tier, shape === 'mix' ? MESH[ri(0, 6)] : shape, color, L);
    }
  }
  for (let gj = -1; gj <= Math.ceil(rows / gy); gj++) for (let gi = -1; gi <= Math.ceil(cols / gx); gi++) {
    const fx = (gi + .5 + (R() - .5) * .9) * gx, fy = (gj + .5 + (R() - .5) * .9) * gy, e = env(clamp(Math.round(fx), 0, cols - 1), clamp(Math.round(fy), 0, rows - 1));
    if (e <= .02 || R() > Math.pow(e, .75) * 1.15) continue;
    const sc = .55 + .45 * e;
    // nivel 1: bloques de puntos macizos
    for (let k = ri(1, 2); k--;) { const c = rc(), b = block(fx + (R() - .5) * 5, fy + (R() - .5) * 4, Math.max(3, Math.round(ri(4, 8) * sc)), Math.max(3, Math.round(ri(3, 8) * sc)), 1, 'dot', c, e); halo(b, Math.round(6 * e + 2), 1, 'dot', c, e); }
    // nivel 2: bloque de malla, una sola forma
    for (let k = ri(1, 2); k--;) { const c = rc(), sh = MESH[ri(0, 6)], b = block(fx + (R() - .5) * 6, fy + (R() - .5) * 5, Math.max(3, Math.round(ri(4, 9) * sc)), Math.max(3, Math.round(ri(4, 8) * sc)), 2, sh, c, e); halo(b, Math.round(5 * e + 2), 2, 'mix', c, e); }
    // nivel 3: puntitos en parche ralo + reguero
    { const c = rc(), w = ri(7, 13), h = ri(5, 9), x0 = Math.round(fx - w / 2 + (R() - .5) * 6), y0 = Math.round(fy - h / 2 + (R() - .5) * 4), st = R() < .5 ? 1 : 2;
      for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += st) if (R() < .7 * (.4 + .6 * e)) put(x0 + i, y0 + j, 3, 'small', c, ri(1, 4));
      if (R() < .6) { const rx = Math.round(fx + (R() - .5) * 8), len = ri(3, 8), cc = rc(); for (let k = 0; k < len; k++) if (R() < .85) put(rx, Math.round(fy + 2 + k), 3, 'small', cc, clamp(4 - (k >> 1), 1, 4)); } }
  }
  const order = { 1: 0, 2: 1, 3: 2 }; ops.sort((a, b) => order[a.tier] - order[b.tier]);
  return ops;
}
function drawModule(ctx, op, cx, cy, p, L) {
  if (L <= 0) return; const col = PAL[op.color]; ctx.fillStyle = ctx.strokeStyle = col;
  if (op.tier === 1) { ctx.beginPath(); ctx.arc(cx, cy, p * SZ1[L] / 2, 0, 6.2832); ctx.fill(); return; }
  if (op.tier === 3) { ctx.beginPath(); ctx.arc(cx, cy, Math.max(.6, p * SZ3[L] / 2), 0, 6.2832); ctx.fill(); return; }
  const sh = op.shape, big = sh === 'plus' || sh === 'x', d = p * (big ? SZ2[L] : SZ2b[L]);
  ctx.lineWidth = Math.max(.8, p * (big ? .1 : .12));
  switch (sh) {
    case 'plus': { const h = d / 2; ctx.beginPath(); ctx.moveTo(cx - h, cy); ctx.lineTo(cx + h, cy); ctx.moveTo(cx, cy - h); ctx.lineTo(cx, cy + h); ctx.stroke(); break; }
    case 'x': { const h = d / 2 * .72; ctx.beginPath(); ctx.moveTo(cx - h, cy - h); ctx.lineTo(cx + h, cy + h); ctx.moveTo(cx + h, cy - h); ctx.lineTo(cx - h, cy + h); ctx.stroke(); break; }
    case 'diamond': { const h = d / 2 * .9; ctx.beginPath(); ctx.moveTo(cx, cy - h); ctx.lineTo(cx + h, cy); ctx.lineTo(cx, cy + h); ctx.lineTo(cx - h, cy); ctx.closePath(); ctx.stroke(); break; }
    case 'square': { const s = d * .8; ctx.strokeRect(cx - s / 2, cy - s / 2, s, s); break; }
    case 'ring': ctx.beginPath(); ctx.arc(cx, cy, Math.max(.8, d / 2 * .85), 0, 6.2832); ctx.stroke(); break;
  }
}
function paintOps(ctx, ops, p) { for (const op of ops) drawModule(ctx, op, (op.i + .5) * p, (op.j + .5) * p, p, op.L); }
function sizedCanvas(el) {
  const W = el.clientWidth, H = el.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1); if (!W || !H) return null;
  let cv = el.querySelector('canvas'); if (!cv) { cv = document.createElement('canvas'); el.appendChild(cv); }
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.lineCap = 'butt'; return { ctx, W, H };
}
// zonas: cada una tiene su propia trama (otra semilla, otra forma de degradarse)
const ZONES = {
  fBand: (cols, rows) => ({ seed: 11, env: (i, j) => { const d = (j + .5) / rows, n = vnoise(i * .09, j * .22, 5); return clamp(1.1 - Math.pow(d, 1.5) * 1.25 + (n - .5) * .28, 0, 1); } }),
  fFoot: (cols, rows) => ({ seed: 23, env: (i, j) => { const d = (rows - j - .5) / rows, n = vnoise(i * .09, j * .3, 8), base = 1 - smooth(.15 + (n - .5) * .25, 1.05, d), wx = Math.abs((i + .5) / cols - .5) / .27, clear = (1 - smooth(.8, 1.2, wx + (n - .5) * .25)) * smooth(.26, .46, (j + .5) / rows); return base * (1 - clear); } }),
  //fIntro: (cols, rows) => ({ seed: 5, env: (i, j) => { const dx = (cols - i - .5) / cols, dy = Math.abs((j + .5) / rows - .5) * 2, n = vnoise(i * .12, j * .12, 2); return (1 - smooth(.2 + (n - .5) * .25, 1.0, dx)) * (1 - smooth(.6, 1.05, dy + (n - .5) * .3)); } }),
  fVideo: (cols, rows) => ({ seed: 3, env: (i, j) => .92 + (vnoise(i * .1, j * .1, 4) - .5) * .2 }),
};
const MASK = { on: false };
function buildFields() {
  for (const id in ZONES) {
    const el = document.getElementById(id), c = el && sizedCanvas(el); if (!c) continue;
    const p = clamp(Math.round(c.W / 185), 6, 8), cols = Math.ceil(c.W / p), rows = Math.ceil(c.H / p), ops = genOps(cols, rows, ZONES[id](cols, rows));
    if (id === 'fBand') { setupReveal(el, c, ops, p); continue; }
    paintOps(c.ctx, ops, p);
  }
}
/* la trama de la cabecera tapa el título; el cursor (o el dedo) la va apartando y poco a poco vuelve */
function setupReveal(el, c, ops, p) {
  const W = c.W, H = c.H, cols = Math.ceil(W / p), rows = Math.ceil(H / p), ctx = c.ctx;
  const clr = new Float32Array(cols * rows), tg = new Float32Array(cols * rows), jit = new Float32Array(cols * rows);
  for (let k = 0; k < jit.length; k++) jit[k] = hash2(k % cols, (k / cols) | 0, 91);
  const R = Math.max(12, Math.min(26, W / p * .13)); let raf = 0, last = null, busy = 0, prev = 0;
  const draw = () => {
    ctx.clearRect(0, 0, W, H);
    for (const op of ops) { const q = clr[op.j * cols + op.i]; const L = q > 0 ? Math.round(op.L * (1 - q)) : op.L; if (L > 0) drawModule(ctx, op, (op.i + .5) * p, (op.j + .5) * p, p, L); }
  };
  const loop = now => {
    const dt = Math.min(.05, (now - (prev || now)) / 1000); prev = now; let any = false;
    const f = Math.min(1, dt * 16); for (let k = 0; k < clr.length; k++) { if (tg[k] > 0 && !MASK.inside) tg[k] = Math.max(0, tg[k] - dt * 2.2); const df = tg[k] - clr[k]; if (Math.abs(df) > .004) { clr[k] += df * f; any = true; } else if (clr[k] !== tg[k]) clr[k] = tg[k]; if (tg[k] > 0 && !MASK.inside) any = true; }
    draw(); if (any || busy > 0) { busy--; raf = requestAnimationFrame(loop); } else { raf = 0; prev = 0; }
  };
  const kick = () => { busy = 30; if (!raf) raf = requestAnimationFrame(loop); };
  const hit = (x, y) => {
    const ci = x / p, cj = y / p, r = Math.ceil(R * 1.2);
    for (let j = Math.max(0, Math.floor(cj - r)); j <= Math.min(rows - 1, Math.ceil(cj + r)); j++) for (let i = Math.max(0, Math.floor(ci - r)); i <= Math.min(cols - 1, Math.ceil(ci + r)); i++) {
      const d = Math.hypot(i - ci, j - cj) / R, v = clamp(1.9 - d * 1.3 + (jit[j * cols + i] - .5) * .6, 0, 1), k = j * cols + i; if (v > tg[k]) tg[k] = v;
    }
  };
  const stroke = (x, y) => { if (last) { const dx = x - last[0], dy = y - last[1], n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (R * p * .35))); for (let k = 1; k <= n; k++) hit(last[0] + dx * k / n, last[1] + dy * k / n); } else hit(x, y); last = [x, y]; };
  const host = document.getElementById('mast');
  if (MASK.off) { host.removeEventListener('pointermove', MASK.mv); host.removeEventListener('pointerleave', MASK.lv); host.removeEventListener('pointerenter', MASK.en); }
  MASK.mv = e => { const r = host.getBoundingClientRect(); stroke(e.clientX - r.left, e.clientY - r.top); kick(); };
  MASK.lv = () => { last = null; MASK.inside = false; kick(); }; MASK.en = () => { MASK.inside = true; };
  host.addEventListener('pointermove', MASK.mv); host.addEventListener('pointerleave', MASK.lv); host.addEventListener('pointerenter', MASK.en); MASK.off = true;
  draw();
  const run = () => { const y = H * .6; const t0 = performance.now(); const step = now => { const u = Math.min(1, (now - t0) / 1600); stroke(W * (-.05 + 1.1 * u), y + Math.sin(u * 6) * H * .06); kick(); if (u < 1) requestAnimationFrame(step); else last = null; }; requestAnimationFrame(step); };
  if (!MASK.started) { MASK.started = true; document.addEventListener('boina:reveal', () => setTimeout(run, 500), { once: true }); }
}
let fieldTimer = 0;
buildFields(); addEventListener('resize', () => { clearTimeout(fieldTimer); fieldTimer = setTimeout(buildFields, 150); });

/* ═══════════ PANTALLA DE CARGA ═══════════
   La pantalla se cubre con una masa de trama y se va disolviendo de izquierda a derecha:
   cada módulo baja de tamaño por escalones (5→0), como la contaminación levantándose.            */
const root = document.documentElement;
function revealStart() { document.dispatchEvent(new Event('boina:reveal')); }
async function runLoader() {
  const el = $('#loader'), cv = $('#loaderCanvas'), out = $('#loaderCont');
  if (REDUCED || !el) { root.classList.remove('loading'); revealStart(); return; }
  const W = innerWidth, H = innerHeight, dpr = Math.min(2, devicePixelRatio || 1), p = clamp(Math.round(W / 120), 8, 13);
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cols = Math.ceil(W / p), rows = Math.ceil(H / p);
  const ops = genOps(cols, rows, { seed: 77, gx: 7, gy: 5, env: () => 1 });
  const start = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) start[j * cols + i] = (i / cols) * .5 + (1 - j / rows) * .08 + vnoise(i * .12, j * .12, 6) * .3;
  const draw = k => {
    ctx.clearRect(0, 0, W, H); const u = k * 1.25;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const q = clamp((u - start[j * cols + i]) / .3, 0, 1); if (q >= 1) continue;
      const a = q < .5 ? 1 : 1 - (q - .5) / .5; ctx.fillStyle = `rgba(${HAZE[0]},${HAZE[1]},${HAZE[2]},${a})`; ctx.fillRect(i * p, j * p, p + .6, p + .6);
    }
    for (const op of ops) {
      const q = clamp((u - start[op.j * cols + op.i]) / .3, 0, 1); if (q >= 1) continue;
      drawModule(ctx, op, (op.i + .5) * p, (op.j + .5) * p, p, Math.round(op.L * (1 - q)));
    }
  };
  draw(0);
  await Promise.race([Promise.all([document.fonts.load('400 100px Boina'), document.fonts.ready]), sleep(2500)]).catch(() => {});
  await sleep(250);
  let started = false, skip = false; el.addEventListener('click', () => { skip = true; }, { once: true });
  const D = 2000, t0 = performance.now();
  await new Promise(res => (function frame(t) {
    let k = clamp((t - t0) / D, 0, 1); if (skip) k = 1; const e = k * k * (3 - 2 * k);
    draw(e); out.textContent = String(Math.round(100 * (1 - e))).padStart(3, '0');
    if (!started && e > .4) { started = true; revealStart(); }
    k < 1 ? requestAnimationFrame(frame) : res();
  })(t0));
  if (!started) revealStart();
  el.classList.add('done'); root.classList.remove('loading'); el.remove();
}

/* ═══════════ utilidades ═══════════ */
const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const CITIES = ['madrid1', 'barcelona1', 'londres1', 'nuevayork1', 'rio1', 'sidney1'];
function randomSky(n) { let s = ''; for (let i = 0; i < n; i++) s += (Math.random() < .08 && i > 1 && i < n - 1) ? ' ' : LETTERS[Math.floor(Math.random() * 26)]; return s; }

/* ═══════════ HERO: la tipo, sola, en bucle (no interactiva) ═══════════
   Cada edificio lleva su propio CONT según su posición: limpio a la izquierda, contaminado a la derecha;
   el nivel general sube de 0 a 100 y vuelve a bajar.                                                        */
const heroText = $('#heroText');
let hSpans = [], hX = [], hInView = true;
new IntersectionObserver(e => hInView = e[0].isIntersecting).observe($('#hero'));
function setG(g) {
  hSpans.forEach((s, i) => s.style.setProperty('--cont', clamp(Math.round(g * (.12 + 1.35 * hX[i])), 0, 100)));
}
function buildHero(withCity) {
  heroText.textContent = ''; hSpans = []; hX = [];
  const fs = parseFloat(getComputedStyle(heroText).fontSize), n = Math.ceil(innerWidth / (fs * .2)) + 2;
  const parts = []; if (withCity) parts.push(CITIES[Math.floor(Math.random() * CITIES.length)]);
  const rest = randomSky(n); [...rest].forEach(ch => parts.push(ch));
  parts.forEach((txt, i) => {
    const s = document.createElement('span'); s.textContent = txt; s.style.animationDelay = (i * 55) + 'ms'; s.style.setProperty('--cont', 0);
    heroText.appendChild(s); hSpans.push(s);
  });
}
function measureHero() { const vw = innerWidth; hX = hSpans.map(s => { const r = s.getBoundingClientRect(); return clamp((r.left + r.width / 2) / vw, 0, 1); }); }
async function sweep(ms) {
  const t0 = performance.now();
  await new Promise(res => (function step(t) {
    if (!hInView) { setTimeout(() => requestAnimationFrame(step), 300); return; }
    const k = clamp((t - t0) / ms, 0, 1); setG(100 * (1 - Math.cos(k * 6.2832)) / 2);
    k < 1 ? setTimeout(() => requestAnimationFrame(step), 60) : res();
  })(t0));
}
async function heroLoop() {
  await Promise.race([document.fonts.ready, sleep(2500)]);
  let cycle = 0;
  for (;;) {
    buildHero(cycle % 3 === 1); setG(0); await sleep(60); measureHero(); setG(0);
    await sleep(800); await sweep(6500); await sleep(300);
    heroText.style.transition = 'opacity .6s'; heroText.style.opacity = 0; await sleep(650);
    heroText.style.transition = 'none'; heroText.style.opacity = 1; cycle++;
  }
}
addEventListener('resize', () => { if (hSpans.length) measureHero(); });
document.addEventListener('boina:reveal', () => {
  if (REDUCED) { buildHero(true); measureHero(); setG(70); } else heroLoop();
}, { once: true });

/* ═══════════ CONSTRUYE TU CIUDAD ═══════════ */
const sky = $('#sky'), ed = $('#ed'), trackLabel = $('#trackLabel'), cont = $('#cont');
let contShown = 0, contAnim = 0, placeName = '';
function paintCont(v) { contShown = v; sky.style.setProperty('--cont', v); trackLabel.textContent = 'CONT ' + v; cont.value = v; }
function goCont(to, ms = 900) {
  to = Math.round(clamp(to, 0, 100)); cancelAnimationFrame(contAnim);
  if (REDUCED || ms === 0) return paintCont(to);
  const from = contShown, t0 = performance.now();
  (function step(t) { const k = clamp((t - t0) / ms, 0, 1), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; const v = Math.round(from + (to - from) * e); if (v !== contShown) paintCont(v); if (k < 1) contAnim = requestAnimationFrame(step); })(t0);
}

function clean(s) { s = s.toLowerCase().replace(/ñ/g, '\u0001').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0001/g, 'ñ'); return s.replace(/[^a-zñ0-9 ]/g, ''); }
// el skyline se escribe directamente sobre el dibujo: salen los edificios donde está el cursor y se centran solos
// si el skyline es más ancho que la caja no se encoge: se desliza (arrastrando, con el trackpad o con la rueda + Mayús) y sigue al cursor al teclear
let panning = false, dragged = false;
function edges() { const m = sky.scrollWidth - sky.clientWidth; sky.style.setProperty('--ml', panning && sky.scrollLeft > 4 ? '7%' : '0%'); sky.style.setProperty('--mr', panning && sky.scrollLeft < m - 4 ? '7%' : '0%'); }
function layout() { panning = ed.offsetWidth > sky.clientWidth - 10; sky.classList.toggle('pan', panning); if (!panning) sky.scrollLeft = 0; edges(); }
function follow() {
  if (!panning) return;
  const s = getSelection(); let x = ed.offsetWidth;
  if (s.rangeCount && ed.contains(s.anchorNode)) { const r = s.getRangeAt(0).cloneRange(); r.collapse(true); const q = r.getClientRects()[0]; if (q) x = q.left - ed.getBoundingClientRect().left; }
  sky.scrollTo({ left: Math.max(0, x - sky.clientWidth / 2), behavior: 'smooth' });
}
sky.addEventListener('scroll', edges, { passive: true });
sky.addEventListener('mousedown', e => {
  if (!panning || e.button !== 0) return; e.preventDefault(); dragged = false;
  const x0 = e.clientX, s0 = sky.scrollLeft;
  const mv = ev => { if (Math.abs(ev.clientX - x0) > 4) dragged = true; sky.scrollLeft = s0 - (ev.clientX - x0); };
  const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); sky.classList.remove('grab'); setTimeout(() => dragged = false, 0); };
  sky.classList.add('grab'); addEventListener('mousemove', mv); addEventListener('mouseup', up);
});
const fit = layout;
function caretEnd() { const r = document.createRange(); r.selectNodeContents(ed); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
function caretAt(n) { const t = ed.firstChild; if (!t) return; const r = document.createRange(); r.setStart(t, Math.min(n, t.length)); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
// al teclear, Chrome no forma las ligaduras (madrid1...) hasta que se reescribe el texto: se renueva el nodo y se devuelve el cursor a su sitio
const MAX = 20; // límite de caracteres del skyline
function sanitize() {
  const raw = ed.textContent, c = clean(raw).slice(0, MAX), s = getSelection(), focus = document.activeElement === ed;
  let pos = c.length; if (focus && s.rangeCount && ed.contains(s.anchorNode)) pos = Math.min(c.length, clean(raw.slice(0, s.anchorOffset)).length);
  ed.textContent = c; if (focus) caretAt(pos); layout(); follow();
}
ed.addEventListener('beforeinput', e => { if (e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak') e.preventDefault(); else if (e.inputType.startsWith('insert') && ed.textContent.length >= MAX && getSelection().isCollapsed) e.preventDefault(); });
ed.addEventListener('input', sanitize);
ed.addEventListener('paste', e => { e.preventDefault(); const t = clean((e.clipboardData || window.clipboardData).getData('text')); document.execCommand('insertText', false, t); });
ed.addEventListener('drop', e => e.preventDefault());
sky.addEventListener('click', () => { if (!dragged && document.activeElement !== ed) { ed.focus(); caretEnd(); } });
document.fonts.ready.then(fit); addEventListener('resize', fit);

// desplegable: mapa de teclas (sin edificios; al pasar por una fila se ilumina y dice qué levanta)
const ROWS = [['1234567890', 'Monumentos', 0], ['qwertyuiop', 'Edificios altos', .4], ['asdfghjklñ', 'Casas altas', .75], ['zxcvbnm', 'Casas bajas', 1.25]];
const kb = $('#kb'), keyEls = {};
ROWS.forEach(([chars, name, off]) => {
  const row = document.createElement('div'); row.className = 'krow';
  row.innerHTML = `<span class="rn">${name}</span>`; const keys = document.createElement('div'); keys.className = 'keys'; keys.style.marginLeft = `calc(var(--k) * ${off * 1.16})`;
  [...chars].forEach(ch => { const k = document.createElement('span'); k.className = 'key'; k.textContent = ch; keyEls[ch] = k; keys.appendChild(k); });
  row.appendChild(keys); kb.appendChild(row);
});
{ const row = document.createElement('div'); row.className = 'krow'; row.innerHTML = '<span class="rn">Línea de suelo</span>'; const keys = document.createElement('div'); keys.className = 'keys'; keys.style.marginLeft = 'calc(var(--k) * 2.6)';
  const k = document.createElement('span'); k.className = 'key sp'; k.textContent = 'Espacio'; keyEls[' '] = k; keys.appendChild(k); row.appendChild(keys); kb.appendChild(row); }
ed.addEventListener('keydown', e => { const k = e.key.length === 1 ? clean(e.key) : ''; const el = keyEls[k]; if (el) { el.classList.add('down'); setTimeout(() => el.classList.remove('down'), 160); } });

// calidad del aire real (Open-Meteo)
const CATS = [[20, 'Buena'], [40, 'Aceptable'], [60, 'Moderada'], [80, 'Mala'], [100, 'Muy mala'], [Infinity, 'Extremadamente mala']];
const fmt = n => String(Math.round(n * 10) / 10).replace('.', ',');
const place = $('#place'), note = $('#airNote'); let token = 0;
const PLACES = ['Madrid','Barcelona','Valencia','Sevilla','Lisboa','París','Londres','Ámsterdam','Berlín','Roma','Estambul','Moscú','El Cairo','Lagos','Dubái','Delhi','Bombay','Bangkok','Yakarta','Pekín','Seúl','Tokio','Sídney','Los Ángeles','Nueva York','Ciudad de México','Bogotá','Lima','Santiago de Chile','Buenos Aires','São Paulo','Río de Janeiro'];
const noAcc = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
async function geo(q, n) {
  const get = async name => { const r = await (await fetch('https://geocoding-api.open-meteo.com/v1/search?count=' + n + '&language=es&format=json&name=' + encodeURIComponent(name))).json(); return r.results || []; };
  let r = await get(q); if (!r.length && noAcc(q) !== q) r = await get(noAcc(q)); return r;
}
async function loadAir(q, given) {
  q = (q || '').trim(); if (!q && !given) return; const my = ++token;
  note.textContent = 'Buscando el aire de ' + q + '…';
  try {
    let loc = given; if (!loc) { loc = await geo(q, 1).then(r => r[0]); if (my !== token) return; }
    if (!loc) { note.textContent = 'No encuentro esa ciudad. Prueba con otro nombre.'; return; }
    const _x = loc; const a = await (await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${loc.latitude}&longitude=${loc.longitude}&current=european_aqi,pm2_5,pm10,nitrogen_dioxide,uv_index&timezone=auto`)).json();
    if (my !== token) return;
    const c = a.current || {}, aqi = c.european_aqi;
    if (aqi == null) { note.textContent = `No hay datos de calidad del aire para ${loc.name} ahora mismo.`; return; }
    const v = Math.min(100, Math.round(aqi)); placeName = loc.name;
    $('#airPlace').textContent = 'Aire ahora · ' + loc.name; $('#aqiNum').textContent = Math.round(aqi); $('#aqiCat').textContent = CATS.find(x => aqi <= x[0])[1];
    const rows = []; if (c.pm2_5 != null) rows.push('PM2.5 · ' + fmt(c.pm2_5) + ' µg/m³'); if (c.nitrogen_dioxide != null) rows.push('NO₂ · ' + fmt(c.nitrogen_dioxide) + ' µg/m³'); if (c.uv_index != null) rows.push('UV · ' + fmt(c.uv_index));
    $('#airList').innerHTML = rows.map(r => `<li>${r}</li>`).join('');
    note.textContent = 'Datos en directo de Open-Meteo · CONT = índice europeo (máx. 100).';
    goCont(v, 1100);
  } catch (err) {
    if (my !== token) return;
    $('#aqiNum').textContent = '—'; $('#aqiCat').textContent = 'Sin datos'; $('#airList').innerHTML = '';
    note.textContent = 'No he podido consultar los datos ahora mismo.';
  }
}
const sug = $('#placeSug'); let sugT = 0, sugList = [], sugI = -1, sugTok = 0;
const label = r => [r.name, r.admin1 && r.admin1 !== r.name ? r.admin1 : '', r.country || ''].filter(Boolean).join(', ');
function showSug(list) { sugList = list; sugI = list.length ? 0 : -1; sug.innerHTML = list.map((r, k) => `<li role="option" data-k="${k}"${k === 0 ? ' class="on"' : ''}><b>${r.name}</b><span>${[r.admin1 && r.admin1 !== r.name ? r.admin1 : '', r.country || ''].filter(Boolean).join(' · ')}</span></li>`).join(''); sug.hidden = !list.length; }
function pickPlace(r) { place.value = r.name; sug.hidden = true; loadAir(r.name, r); }
place.addEventListener('focus', () => place.select());
place.addEventListener('input', () => { clearTimeout(sugT); const q = place.value.trim(); if (!q) resetAir(); if (q.length < 2) { sug.hidden = true; return; } const my = ++sugTok; sugT = setTimeout(async () => { try { const r = await geo(q, 8); if (my === sugTok) showSug(r); } catch (e) {} }, 220); });
sug.addEventListener('mousedown', e => { const li = e.target.closest('li'); if (li) { e.preventDefault(); pickPlace(sugList[+li.dataset.k]); } });
place.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!sugList.length) return; e.preventDefault(); sugI = (sugI + (e.key === 'ArrowDown' ? 1 : -1) + sugList.length) % sugList.length; [...sug.children].forEach((li, k) => li.classList.toggle('on', k === sugI)); }
  else if (e.key === 'Enter') { e.preventDefault(); if (!sug.hidden && sugList[sugI]) pickPlace(sugList[sugI]); else { sug.hidden = true; if (place.value.trim()) loadAir(place.value); else resetAir(); } place.blur(); }
  else if (e.key === 'Escape') sug.hidden = true;
});
place.addEventListener('blur', () => { setTimeout(() => { sug.hidden = true; }, 120); });
function resetAir() { ++token; placeName = ''; $('#airPlace').textContent = 'Aire ahora'; $('#aqiNum').textContent = '0'; $('#aqiCat').textContent = 'Elige una ciudad'; $('#airList').innerHTML = ''; note.textContent = 'Escribe una ciudad y selecciónala para ver su aire en directo.'; goCont(0, 600); }
paintCont(0); resetAir();

// vídeo promocional: si existe assets/promo.mp4 se muestra; si no, queda el aviso
const promo = $('#promo'), vbox = $('#videoBox');
promo.addEventListener('loadedmetadata', () => vbox.classList.add('has-video'));

runLoader();

/* ═══════════ FRASE DE LA INTRO: "En <ciudad> el aire ensucia los edificios" con la ciudad cambiando en bucle ═══════════ */
{
  const el = document.getElementById('leadCity');
  const NAMES = [['Madrid','ES'],['Barcelona','ES'],['Leganés','ES'],['Sevilla','ES'],['Valencia','ES'],['Bilbao','ES'],['Nueva Delhi','IN'],['Bombay','IN'],['Calcuta','IN'],['Ciudad de México','MX'],['Guadalajara','MX'],['Monterrey','MX'],['Pekín','CN'],['Shanghái','CN'],['Chengdú','CN'],['El Cairo','EG'],['Alejandría','EG'],['Londres','GB'],['Manchester','GB'],['Lima','PE'],['Arequipa','PE'],['Yakarta','ID'],['Surabaya','ID'],['Nueva York','US'],['Los Ángeles','US'],['Chicago','US'],['Houston','US'],['Sídney','AU'],['Melbourne','AU'],['París','FR'],['Marsella','FR'],['Lyon','FR'],['Lagos','NG'],['Kano','NG'],['Bogotá','CO'],['Medellín','CO'],['Cali','CO'],['Buenos Aires','AR'],['Córdoba','AR'],['Santiago','CL'],['Valparaíso','CL'],['São Paulo','BR'],['Río de Janeiro','BR'],['Brasilia','BR'],['Tokio','JP'],['Osaka','JP'],['Seúl','KR'],['Busan','KR'],['Bangkok','TH'],['Chiang Mai','TH'],['Estambul','TR'],['Ankara','TR'],['Teherán','IR'],['Isfahán','IR'],['Karachi','PK'],['Lahore','PK'],['Daca','BD'],['Manila','PH'],['Hanói','VN'],['Ho Chi Minh','VN'],['Roma','IT'],['Milán','IT'],['Berlín','DE'],['Múnich','DE'],['Varsovia','PL'],['Cracovia','PL'],['Moscú','RU'],['Johannesburgo','ZA'],['Ciudad del Cabo','ZA'],['Nairobi','KE'],['Casablanca','MA'],['Marrakech','MA'],['Lisboa','PT'],['Oporto','PT'],['Toronto','CA'],['Vancouver','CA'],['Dubái','AE'],['Riad','SA'],['Bagdad','IQ'],['Kabul','AF'],['Katmandú','NP'],['Ulán Bator','MN'],['Quito','EC'],['La Paz','BO'],['Caracas','VE'],['La Habana','CU'],['Santo Domingo','DO']]; // [ciudad, país]: se van alternando países distintos
  let last = null, bag = [];
  const nextCity = () => { if (!bag.length) bag = NAMES.map((_, i) => i).sort(() => Math.random() - .5); let n = bag.findIndex(i => !last || NAMES[i][1] !== last); if (n < 0) n = 0; const c = NAMES[bag.splice(n, 1)[0]]; last = c[1]; return c[0]; };
  if (el) {
    let k = 0, running = false, inView = false;
    const loop = async () => {
      if (running) return; running = true;
      while (inView) {
        await sleep(1700); if (!inView) break;
        el.textContent = nextCity(); el.classList.remove('swap'); void el.offsetWidth; el.classList.add('swap');
      }
      running = false;
    };
    if (!REDUCED) new IntersectionObserver(e => { inView = e[0].isIntersecting; if (inView) loop(); }, { threshold: .3 }).observe(el);
  }
}
})();
