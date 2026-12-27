/* The drawings under the 3D view. Each one is a plain canvas, drawn from the real events. */
import { propagate } from './physics.js';
import { COL } from './colors.js';
export const fit = c => { const r = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); } const g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); return [g, w, h]; };
const HEAD = '"Saira Extra Condensed", "Arial Narrow", sans-serif', ease = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
export const pathOf = (l, v0, stop) => l.path2 ||= propagate(v0 || [0, 0, 0], l.pt, l.eta, l.phi, l.q, stop, 0.12);
const curve = (g, p, k, X, Y) => { const n = Math.max(2, Math.ceil(p.pts.length * k)); g.beginPath(); for (let i = 0; i < Math.min(n, p.pts.length); i++) g[i ? 'lineTo' : 'moveTo'](X(p.pts[i][0]), Y(p.pts[i][1])); g.stroke(); return p.pts[Math.min(n, p.pts.length) - 1]; };

/* a small picture of one event, seen along the beam: only what flew out, no detector */
export function trail(g, e, w, h, z = 1.25, ok = true) {
  const cx = w / 2, cy = h * 0.46, k = z * h / 15, X = x => cx + x * k, Y = y => cy - y * k, blob = (r, stops) => { const q = g.createRadialGradient(cx, cy, 0, cx, cy, r); stops.forEach(([a, c]) => q.addColorStop(a, c)); return q; };
  g.fillStyle = '#07060a'; g.fillRect(0, 0, w, h); g.fillStyle = blob(w * 0.62, ok ? [[0, '#5a2415'], [0.35, '#2a0f14'], [1, '#07060a00']] : [[0, '#33191f'], [0.35, '#1b0f15'], [1, '#07060a00']]); g.fillRect(0, 0, w, h);
  g.strokeStyle = '#ffffff14'; g.lineWidth = 1; for (const r of [1.3, 3.4, 7]) { g.beginPath(); g.arc(cx, cy, r * k, 0, 7); g.stroke(); }
  g.lineCap = g.lineJoin = 'round'; g.globalCompositeOperation = 'lighter';
  for (const j of e.cones || e.jets) if (j[0] > 30 && Math.abs(j[1]) < 2.4) { g.fillStyle = blob(4.5 * k, [[0, '#ff9a5088'], [1, '#ff9a5000']]); g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, 4.5 * k, -j[2] - 0.25, -j[2] + 0.25); g.fill(); }
  const glow = (l, stop, cs) => { const p = pathOf(l, e.vtx[0], stop); cs.forEach((c, i) => { g.strokeStyle = c; g.lineWidth = [13, 7, 3, 1.4][i] * h / 90; curve(g, p, 1, X, Y); }); };
  for (const l of e.el) if (l.pt > 5) glow(l, 'em', ['#30c8ff0d', '#40d0ff26', '#70dcff90', '#e6fbff']);
  for (const m of e.mu) if (m.pt > 3) glow(m, 'mu', ['#ffb0300d', '#ffc23c26', '#ffdf6a90', '#fffbe0']);
  g.fillStyle = blob(h * 0.16, [[0, '#fff'], [0.25, '#ffdf8a99'], [1, '#ffb03000']]); g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
}
const stills = new WeakMap(), still = e => { let c = stills.get(e); if (!c) { c = document.createElement('canvas'); c.width = c.height = 120; trail(c.getContext('2d'), e, 120, 120, 0.98); stills.set(e, c); } return c; };

/* the play button is a small LHC ring. Two protons go round it in opposite directions and meet at the top at the moment of the collision.
   After that the ring fills up with time. During the zoom, three quarks circle instead */
export function drawPlay(c, { t, t0, t1, u, state, now, hot }) {
  const [g, w] = fit(c); g.save(); g.scale(w / 108, w / 108); g.translate(54, 54); const R = 31, top = -Math.PI / 2, zoom = u >= 0, done = state === 'Replay';
  const ball = (a, r, col, core) => { const x = Math.cos(a) * R, y = Math.sin(a) * R, q = g.createRadialGradient(x, y, 0, x, y, r * 2.6); q.addColorStop(0, col); q.addColorStop(0.4, col + '80'); q.addColorStop(1, col + '00'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r * 2.6, 0, 7); g.fill(); g.fillStyle = core; g.beginPath(); g.arc(x, y, r * 0.75, 0, 7); g.fill(); };
  const tail = (a, dir, len, col) => { for (let i = 0; i < 14; i++) { g.strokeStyle = col; g.globalAlpha = (1 - i / 14) * 0.75; g.lineWidth = 4 - i * 0.2; const p = a - dir * len * i / 14, q = a - dir * len * (i + 1.15) / 14; g.beginPath(); g.arc(0, 0, R, Math.min(p, q), Math.max(p, q)); g.stroke(); } g.globalAlpha = 1; };
  const d = g.createRadialGradient(-7, -9, 2, 0, 0, 25); d.addColorStop(0, hot ? '#ff6a70' : '#f2434e'); d.addColorStop(0.55, hot ? '#ee2b39' : '#d81e2c'); d.addColorStop(1, '#8c0f1a'); g.fillStyle = d; g.beginPath(); g.arc(0, 0, 24, 0, 7); g.fill();
  g.strokeStyle = '#ffffff30'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, R, 0, 7); g.stroke();
  const f = zoom ? u : t > 0 ? Math.min(1, t / t1) : 0; if (f > 0) { g.strokeStyle = '#ffe45c'; g.lineWidth = 3.4; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, R, top, top + Math.max(0.01, f) * 6.2832); g.stroke(); g.lineCap = 'butt'; }
  if (zoom) ['#ff5a68', '#4be37a', '#5c9bff'].forEach((q, i) => ball(top + now * 1.7 + i * 2.0944, 3.6, q, '#fff'));
  else if (t < 0) { const k = t / t0 * Math.PI, sway = state === 'Pause' ? 0 : Math.sin(now * 2) * 0.05, len = Math.min(0.9, (1 - t / t0) * 3); tail(top - k + sway, 1, len, '#ff7d86'); tail(top + k - sway, -1, len, '#7fb6ff'); ball(top - k + sway - (k > 3.1 ? -0.16 : 0), 4.4, '#ff6672', '#fff'); ball(top + k - sway - (k > 3.1 ? 0.16 : 0), 4.4, '#6fabff', '#fff'); }
  else if (t < 14) { const a = Math.min(1, t / 3), o = 1 - Math.max(0, (t - 5) / 9); g.save(); g.translate(0, -R); g.lineCap = 'round'; for (let i = 0; i < 9; i++) { const an = -2.95 + i * 0.35 + Math.sin(i * 7.3) * 0.12, L = (13 + 7 * Math.abs(Math.sin(i * 4.1))) * a, b = (i % 2 ? 1 : -1) * 0.35, x = Math.cos(an), y = Math.sin(an); g.strokeStyle = ['#ffe45c', '#ffb072', '#fff3c0'][i % 3]; g.globalAlpha = o; g.lineWidth = i % 3 ? 1.3 : 2.1; g.beginPath(); g.moveTo(x * 3, y * 3); g.quadraticCurveTo(x * L * 0.6, y * L * 0.6, x * L - y * L * b, y * L + x * L * b); g.stroke(); }
    const fl = Math.exp(-t / 1.6), q = g.createRadialGradient(0, 0, 0, 0, 0, 7 + 13 * fl); q.addColorStop(0, '#fff'); q.addColorStop(0.3, '#ffe9a0b0'); q.addColorStop(1, '#ffb03000'); g.globalAlpha = o; g.fillStyle = q; g.beginPath(); g.arc(0, 0, 7 + 13 * fl, 0, 7); g.fill(); g.restore(); }
  if (!zoom && t > 0 && !done) ball(top + f * 6.2832, 3, '#ffe45c', '#fff');
  g.fillStyle = g.strokeStyle = '#fff'; g.lineJoin = 'round';
  if (state === 'Pause') { g.beginPath(); g.roundRect(-8.5, -9.5, 6, 19, 2); g.roundRect(2.5, -9.5, 6, 19, 2); g.fill(); }
  else if (done) { const s = hot ? now * 3 % 6.2832 : 0; g.rotate(s); g.lineWidth = 3.4; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, 9, -0.75, 4.0); g.stroke(); g.save(); g.rotate(-0.75); g.translate(9, 0); g.beginPath(); g.moveTo(-6, 2.5); g.lineTo(6, 2.5); g.lineTo(0.5, -6); g.closePath(); g.fill(); g.restore(); }
  else { g.lineWidth = 3; g.beginPath(); g.moveTo(-5, -8); g.lineTo(9, 0); g.lineTo(-5, 8); g.closePath(); g.fill(); g.stroke(); }
  g.restore();
}

/* the mass ruler: one dot per event. The survivors sit at their mass, the rest are grouped by the cut that removed them.
   one = '' shows both groups side by side, 'kept' or 'gone' shows one of them (small screens) */
export function ruler(c, evs, items, names, lo, hi, one, hot, cur, tone = '#e0515a') {
  const [g, w, h] = fit(c), dots = [], X1 = one ? w - 6 : w * 0.72, x0 = 6, y0 = h - 23, dot = (x, y, r, i, col) => { const on = i === cur, h2 = i === hot; dots.push({ x, y, i }); g.fillStyle = on ? '#fff' : h2 ? '#fff6c4' : col; if (on || h2) { g.shadowColor = on ? '#fff' : col; g.shadowBlur = 16; } g.beginPath(); g.arc(x, y, on || h2 ? Math.max(r + 1.6, 6) : r, 0, 7); g.fill(); g.shadowBlur = 0; };
  g.textBaseline = 'alphabetic'; const late = [];
  if (one !== 'gone') {
    const n = Math.round(hi - lo) / (one ? 2 : 1), bw = (X1 - x0) / n, X = m => x0 + (m - lo) / (hi - lo) * (X1 - x0), cnt = Array(n).fill(0), b = q => Math.max(0, Math.min(n - 1, Math.floor((q.m - lo) / (hi - lo) * n))); for (const q of evs) cnt[b(q)]++; const d = Math.min(bw, (y0 - 5) / Math.max(1, ...cnt), 17), lv = Array(n).fill(0);
    g.strokeStyle = g.fillStyle = '#ffffff66'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, y0 + 0.5); g.lineTo(X1, y0 + 0.5); g.stroke(); g.font = '14px Barlow, sans-serif'; g.textAlign = 'center'; for (let m = 70; m < hi; m += 10) { g.fillStyle = '#ffffff66'; g.fillRect(X(m) - 0.5, y0, 1, 5); g.fillStyle = '#c9bfb6'; g.fillText(m === 70 ? '70 GeV' : m, X(m), y0 + 19); }
    for (const q of evs) { const k = b(q), a = [x0 + (k + 0.5) * bw, y0 - 3 - d / 2 - lv[k]++ * d, Math.max(1.2, d * 0.42), q.i, '#ffe45c']; q.i === hot || q.i === cur ? late.push(a) : dot(...a); }
  }
  if (one !== 'kept') {
    const out = names.map((_, k) => items.filter(q => q.failAt === k)), rows = out.map((l, k) => [names[k], l]).filter(r => r[1].length), L = one ? 6 : w * 0.76, xl = L + 104, span = w - 6 - xl; let p = 11, per, tall; do { p -= 0.25; per = Math.max(1, Math.floor(span / p)); tall = rows.reduce((t, r) => t + Math.max(15, Math.ceil(r[1].length / per) * p) + 4, 0); } while (tall > h - 4 && p > 2);
    let y = 2; g.textAlign = 'left'; g.font = '14px Barlow, sans-serif'; for (const [n, l] of rows) { g.fillStyle = '#c9bfb6'; g.fillText(n, L, y + 12); l.forEach((q, j) => { const a = [xl + (j % per) * p + p / 2, y + 7.5 + Math.floor(j / per) * p, p * 0.4, q.i, tone]; q.i === hot || q.i === cur ? late.push(a) : dot(...a); }); y += Math.max(15, Math.ceil(l.length / per) * p) + 4; }
  }
  late.sort((a, z) => (a[3] === hot) - (z[3] === hot)).forEach(a => dot(...a)); return dots;
}

/* fine lines behind the page: the muons of every surviving event, seen along the beam */
export function backdrop(c, events, cham) {
  const [g, w, h] = fit(c), k = Math.max(w, h) / 9, X = x => w * 0.74 + x * k, Y = y => h * 0.2 - y * k, far = p => ({ pts: p.pts.filter(q => Math.hypot(q[0], q[1]) > 0.9) }); g.globalCompositeOperation = 'lighter';
  g.strokeStyle = '#ffffff0f'; g.lineWidth = 1; for (const q of cham) { g.beginPath(); q.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[1]))); g.closePath(); g.stroke(); }
  for (const e of events) for (const m of e.mu.slice(0, 2)) { const p = far(pathOf(m, e.vtx[0], 'mu')); if (p.pts.length < 3) continue; g.strokeStyle = '#ffd9a007'; g.lineWidth = 9; curve(g, p, 1, X, Y); g.strokeStyle = '#ffe9c41f'; g.lineWidth = 1.2; curve(g, p, 1, X, Y); }
}

/* fallback for tiny screens: a plain grid of places, each plate takes the nearest one left */
function grid(want, pw, ph, w, h, gap) {
  const cols = Math.max(1, Math.floor((w - 8 + gap) / (pw + gap))), rows = Math.max(Math.ceil(want.length / cols), Math.floor((h - 8 + gap) / (ph + gap))), sx = cols > 1 ? (w - 8 - pw) / (cols - 1) : 0, sy = rows > 1 ? (h - 8 - ph) / (rows - 1) : 0, S = []; for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) S.push([4 + i * sx, 4 + j * sy]);
  return want.map(([a, b]) => { S.sort((p, q) => Math.hypot(p[0] - a, p[1] - b) - Math.hypot(q[0] - a, q[1] - b)); return S.shift(); });
}
/* give every plate the free place nearest to where it wants to be, so that no two ever overlap */
export function spread(want, pw, ph, w, h, gap = 8) {
  const used = [], X1 = Math.max(4, w - pw - 4), Y1 = Math.max(4, h - ph - 4), free = (x, y) => used.every(u => Math.abs(u[0] - x) >= pw + gap || Math.abs(u[1] - y) >= ph + gap);
  for (const [a, b] of want) { const x0 = Math.max(4, Math.min(X1, a)), y0 = Math.max(4, Math.min(Y1, b)); let best = null, cost = Infinity;
    if (free(x0, y0)) best = [x0, y0]; else { const xs = [4, x0, X1], ys = [4, y0, Y1]; for (const u of used) { xs.push(u[0] - pw - gap, u[0] + pw + gap); ys.push(u[1] - ph - gap, u[1] + ph + gap); } for (const x of xs) for (const y of ys) { const c = Math.hypot((x - x0) * 1.3, y - y0); if (x >= 4 && x <= X1 && y >= 4 && y <= Y1 && c < cost && free(x, y)) { cost = c; best = [x, y]; } } }
    if (!best) return grid(want, pw, ph, w, h, gap); used.push(best); }
  return used;
}

/* ---- recorded, calculated, imagined ---- */
export function peel(c, s, now, e, info, cham) {
  const [g, w, h] = fit(c), wide = w > 760, k = Math.min(w * (wide ? 0.86 : 0.98), h) / 15.6, cx = w / 2, cy = h / 2, X = x => cx + x * k, Y = y => cy - y * k, a = ease(s), b = ease(s - 1), v0 = e.vtx[0];
  const arc = (r, col, lw, al) => { g.globalAlpha = al; g.strokeStyle = col; g.lineWidth = lw * k; g.beginPath(); g.arc(cx, cy, r * k, 0, 7); g.stroke(); g.globalAlpha = 1; };
  arc(5.8, '#d8232f', 2.5, 0.10 + 0.3 * a - 0.1 * b); arc(3.35, '#c8d0dc', 0.7, 0.06 + 0.2 * a); arc(2.27, '#d09a45', 0.95, 0.06 + 0.26 * a); arc(1.4, '#58d692', 0.23, 0.08 + 0.4 * a);
  const ends = [], mus = e.mu.filter(m => m.pt > 3), all = [...mus.map(m => [m, 'mu', COL.mu, m.q > 0 ? 'μ⁺' : 'μ⁻']), ...e.el.filter(l => l.pt > 5).map(l => [l, 'em', COL.e, l.q > 0 ? 'e⁺' : 'e⁻'])];
  /* real chamber positions of the middle wheel; they light up when a curve arrives */
  const tips = all.map(([l, stop]) => { const p = pathOf(l, v0, stop), n = Math.ceil(p.pts.length * a); return p.pts.slice(0, n); });
  for (const q of cham) { const mx = q.reduce((t, p) => t + p[0], 0) / q.length, my = q.reduce((t, p) => t + p[1], 0) / q.length, on = tips.some(p => p.some(u => Math.hypot(u[0] - mx, u[1] - my) < 0.75 && Math.hypot(u[0], u[1]) > 3.9)); g.beginPath(); q.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[1]))); g.closePath(); g.fillStyle = on ? '#ffe45ccc' : `rgba(251,244,234,${0.07 + 0.12 * a})`; g.fill(); }
  /* recorded: only a direction and a few numbers */
  for (const j of e.cones || e.jets) if (j[0] > 30) { g.fillStyle = `rgba(255,176,114,${0.3 - 0.12 * b})`; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, 2.7 * k, -j[2] - 0.22, -j[2] + 0.22); g.fill(); }
  g.lineCap = 'round'; for (const [l, stop, col] of all) { const f = l.phi; g.globalAlpha = 1 - a * 0.85; g.strokeStyle = col; g.lineWidth = 3; g.setLineDash([2, 9]); g.beginPath(); g.moveTo(X(v0[0]), Y(v0[1])); g.lineTo(cx + Math.cos(f) * 1.25 * k * 1.6, cy - Math.sin(f) * 1.25 * k * 1.6); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
  if (a > 0.01) for (const [l, stop, col] of all) { const p = pathOf(l, v0, stop); g.strokeStyle = col; g.globalAlpha = 0.25; g.lineWidth = 11; curve(g, p, a, X, Y); g.globalAlpha = 1; g.lineWidth = 3.4; const t = curve(g, p, a, X, Y); if (a < 1) { g.fillStyle = '#fff'; g.beginPath(); g.arc(X(t[0]), Y(t[1]), 6, 0, 7); g.fill(); } }
  /* the number plates */
  const plates = all.slice(0, 4), pw = Math.min(164, Math.max(148, (w - 16) / 2)), ph = 78, r = wide ? 8.3 : 6.4; g.textBaseline = 'alphabetic';
  const spots = spread(plates.map(([l]) => [cx + Math.cos(l.phi) * r * k * (wide ? 1.15 : 1) - pw / 2, cy - Math.sin(l.phi) * Math.min(r * k, h / 2 - 44) - ph / 2]), pw, ph, w, h);
  /* a thin line ties each plate to its own track, for when several particles go the same way */
  plates.forEach(([l, , col], i) => { const e0 = tips[i][tips[i].length - 1] || [0, 0], q = 1 - a, x0 = X(e0[0]) * a + (cx + Math.cos(l.phi) * 2 * k) * q, y0 = Y(e0[1]) * a + (cy - Math.sin(l.phi) * 2 * k) * q; g.globalAlpha = 0.4 * (1 - 0.6 * b); g.strokeStyle = col; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x0, y0); g.lineTo(spots[i][0] + pw / 2, spots[i][1] + ph / 2); g.stroke(); });
  plates.forEach(([l, stop, col, n], pi) => {
    const [x, y] = spots[pi], rows = [`pT ${l.pt.toFixed(1)} GeV`, `η ${l.eta.toFixed(2)}   φ ${l.phi.toFixed(2)}`.replace(/-/g, '−')];
    g.globalAlpha = 1 - 0.45 * b; g.fillStyle = '#12080ae6'; g.beginPath(); g.roundRect(x, y, pw, ph, 12); g.fill(); g.strokeStyle = col; g.lineWidth = 1.5; g.stroke(); g.fillStyle = col; g.textAlign = 'left'; g.font = `800 28px ${HEAD}`; g.fillText(n, x + 12, y + 28); g.fillStyle = '#fbf4ea'; g.font = '600 15px Barlow, sans-serif'; g.fillText(rows[0], x + 46, y + 26); g.font = '15px Barlow, sans-serif'; g.fillStyle = '#d8cec4'; g.fillText(rows[1], x + 12, y + 47); g.fillText(l.iso === undefined ? '' : `isolation ${l.iso.toFixed(2)}`, x + 12, y + 67); g.globalAlpha = 1; });
  /* imagined: the lens over the collision */
  if (b > 0.01) { const R = b * Math.min(3.9 * k, w * 0.3), q = info; g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fillStyle = '#070a26'; g.fill(); g.strokeStyle = '#fbf4ea'; g.lineWidth = 2.5; g.stroke(); g.clip(); const u = (now * 0.13) % 1, gap = (Math.cos(u * 6.283) * 0.5 + 0.5) * R * 0.5 + R * 0.16, off = (q?.b ?? 0.5) * R * 0.22, col = ['#ff4d5e', '#4be37a', '#4f8dff'];
    const coil = (x0, y0, x1, y1, n, m, st) => { g.strokeStyle = st; g.beginPath(); const L = Math.hypot(x1 - x0, y1 - y0) || 1, dx = (x1 - x0) / L, dy = (y1 - y0) / L; for (let i = 0; i <= n * 14; i++) { const t = i / n / 14, f = i / 14 * 6.283 - now * 4, en = Math.min(1, t * 8, (1 - t) * 8), A = Math.cos(f) * m * en, B = Math.sin(f) * m * en; g[i ? 'lineTo' : 'moveTo'](x0 + dx * (t * L + B) - dy * A, y0 + dy * (t * L + B) + dx * A); } g.stroke(); };
    const P = [-1, 1].map(sd => { const x = cx + sd * gap, y = cy + sd * off, gr = g.createRadialGradient(x, y, 2, x, y, R * 0.44); gr.addColorStop(0, sd < 0 ? '#ff8b8666' : '#7fb6ff66'); gr.addColorStop(0.85, sd < 0 ? '#ff8b8630' : '#7fb6ff30'); gr.addColorStop(1, '#0000'); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, R * 0.3, R * 0.44, 0, 0, 7); g.fill(); g.strokeStyle = sd < 0 ? '#ffaaa5' : '#a9cdff'; g.lineWidth = 1.5; g.stroke(); for (let i = 0; i < 16; i++) { g.fillStyle = i % 3 ? '#ffb84a' : col[i % 9 / 3 | 0]; g.globalAlpha = 0.4 + 0.5 * Math.abs(Math.sin(now * 2 + i)); g.beginPath(); g.arc(x + Math.sin(i * 5.3 + now * 0.7) * R * 0.21, y + Math.cos(i * 3.1 + now * 0.5) * R * 0.33, R * 0.012 + 1, 0, 7); g.fill(); } g.globalAlpha = 1; return [0, 1, 2].map(i => [x + Math.cos(now * 0.9 + i * 2.1 + sd) * R * 0.14, y + Math.sin(now * 0.9 + i * 2.1 + sd) * R * 0.23]); });
    g.lineWidth = Math.max(1.4, R * 0.013); P.forEach(q3 => { for (let i = 0; i < 3; i++) coil(...q3[i], ...q3[(i + 1) % 3], 7, R * 0.024, col[i]); }); if (gap < R * 0.42) { coil(...P[0][0], ...P[1][1], 11, R * 0.03, '#ffb84a'); coil(...P[0][2], ...P[1][0], 11, R * 0.03, '#ffb84a'); const f = 1 - gap / (R * 0.42), gr = g.createRadialGradient(cx, cy, 0, cx, cy, R * 0.34); gr.addColorStop(0, `rgba(255,236,190,${f * 1.4})`); gr.addColorStop(0.3, `rgba(255,199,77,${f})`); gr.addColorStop(1, '#ffc74d00'); g.fillStyle = gr; g.fillRect(cx - R, cy - R, 2 * R, 2 * R); }
    P.forEach(q3 => q3.forEach((p, i) => { g.fillStyle = col[i]; g.beginPath(); g.arc(...p, R * 0.052, 0, 7); g.fill(); g.fillStyle = '#ffffff90'; g.beginPath(); g.arc(p[0] - R * 0.016, p[1] - R * 0.018, R * 0.014, 0, 7); g.fill(); })); g.restore(); }
}

/* ---- the funnel ---- */
export function funnelLayout(c, items, names) {            // items: [{ i, failAt }], failAt -1 = passes
  const w = c.clientWidth, h = c.clientHeight, wide = w > 760, x0 = wide ? 210 : 8, x1 = w - (wide ? 120 : 8), rows = names.length + 1, rh = h / rows, top = wide ? 10 : 30, cx = (x0 + x1) / 2, L = [];
  let left = items.slice(); for (let r = 0; r < rows; r++) { const out = r ? left.filter(q => q.failAt === r - 1) : [], stay = r ? left.filter(q => q.failAt !== r - 1) : left; const n = left.length, per = Math.floor((x1 - x0) / (wide ? 9.2 : 7.6)), sp = (x1 - x0) / per, lines = Math.ceil(items.length / per), half = Math.ceil(out.length / 2), order = [...out.slice(0, half), ...stay, ...out.slice(half)]; const cols = Math.ceil(n / lines); order.forEach((q, j) => { const col = Math.floor(j / lines), ln = j % lines; (q.pos ||= [])[r] = [cx + (col - (cols - 1) / 2) * sp, r * rh + top + 8 + ln * (wide ? 11 : 9.5)]; }); L.push({ r, y: r * rh, n: stay.length, out: out.length, rh, top }); left = stay; }
  return { L, x0, x1, wide, lines: 1, w, h };
}
export function funnel(c, lay, items, names, t, hot) {
  const [g, w] = fit(c); g.textBaseline = 'middle'; const { L, wide } = lay;
  for (const q of L) { const a = Math.max(0.0, Math.min(1, t - q.r + 0.6)); g.globalAlpha = a; const y = wide ? q.y + 26 : q.y + 13; g.textAlign = 'left'; g.fillStyle = '#fbf4ea'; g.font = `700 ${wide ? 27 : 22}px ${HEAD}`; g.fillText(q.r ? names[q.r - 1] : 'Exported events', wide ? 0 : 8, y); if (q.r) { g.font = '15px Barlow, sans-serif'; g.fillStyle = q.out ? '#ff9b8b' : '#c9bfb6'; const s = q.out ? `${q.out} removed` : 'none removed'; if (wide) g.fillText(s, 0, y + 25); else { g.textAlign = 'center'; g.fillText(s, w * 0.6, y); } } g.textAlign = 'right'; g.fillStyle = '#ffe45c'; g.font = `800 ${wide ? 46 : 28}px ${HEAD}`; g.fillText(q.n, w - (wide ? 0 : 8), y + (wide ? 4 : 0)); }
  g.globalAlpha = 1; for (const q of items) { const last = q.failAt < 0 ? L.length - 1 : q.failAt + 1, f = Math.min(last, t - q.d); for (let r = 0; r < Math.min(f, last); r++) { g.fillStyle = '#ffe45c96'; g.beginPath(); g.arc(...q.pos[r], 2.7, 0, 7); g.fill(); }
    if (f < 0) continue; const r = Math.floor(f), u = ease(f - r), A = q.pos[r], B = q.pos[Math.min(last, r + 1)], x = A[0] + (B[0] - A[0]) * u, y = A[1] + (B[1] - A[1]) * u, dead = q.failAt >= 0 && f >= last - 0.3; g.fillStyle = dead ? '#ff4b3e' : '#ffe45c'; g.beginPath(); g.arc(x, y, (wide ? 3.9 : 3.2) * (q === hot ? 1.8 : 1), 0, 7); g.fill(); if (q === hot) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); } }
}

/* ---- the peak: every survivor is a ball, two GeV per column ---- */
export function peakLayout(c, evs, lo, hi) {
  const w = c.clientWidth, h = c.clientHeight, L = 14, n = 30, bw = (w - 2 * L) / n, count = Array(n).fill(0), top = []; for (const q of evs) { q.bin = Math.max(0, Math.min(n - 1, Math.floor((q.m - lo) / (hi - lo) * n))); q.lv = count[q.bin]++; } const mx = Math.max(1, ...count), d = Math.min(bw * 0.96, (h - 74) / mx, 52); for (const q of evs) { q.x = L + (q.bin + 0.5) * bw; q.y = h - 48 - d / 2 - q.lv * d; q.r = d / 2; } return { w, h, L, lo, hi, d, X: m => L + (m - lo) / (hi - lo) * (w - 2 * L) };
}
export function peak(c, lay, evs, t, hot, cur) {
  const [g, w, h] = fit(c), { X, lo, hi } = lay; g.strokeStyle = '#ffffff55'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(lay.L, h - 46); g.lineTo(w - lay.L, h - 46); g.stroke(); g.textAlign = 'center'; g.fillStyle = '#d5e6da'; g.font = '16px Barlow, sans-serif'; for (let m = 70; m <= 120; m += 10) { g.fillText(m, X(m), h - 24); } g.fillText('mass of the muon pair (GeV)', w / 2, h - 5);
  g.setLineDash([5, 6]); g.strokeStyle = '#ffffff9c'; g.beginPath(); g.moveTo(X(91.19), 30); g.lineTo(X(91.19), h - 46); g.stroke(); g.setLineDash([]); g.font = `700 24px ${HEAD}`; g.fillStyle = '#fbf4ea'; g.textAlign = w > 760 ? 'left' : 'center'; g.fillText('Z mass, 91.19', X(91.19) + (w > 760 ? 12 : 0), 22);
  for (const q of evs) { const f = (t - q.d) / 0.8; if (f <= 0) continue; const drop = f >= 1 ? 1 : f * f, y = -40 + (q.y + 40) * drop, r = q.r - 1.2, on = q === hot || q.e === cur; g.save(); g.beginPath(); g.arc(q.x, y, r, 0, 7); g.fillStyle = on ? '#fff' : '#ffe45c'; g.fill(); if (r > 11) { g.save(); g.beginPath(); g.arc(q.x, y, r - 2, 0, 7); g.clip(); g.drawImage(still(q.e), q.x - r, y - r * 0.92, 2 * r, 2 * r); g.restore(); } g.restore(); }
}
