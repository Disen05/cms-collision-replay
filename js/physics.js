/* Physics only. No drawing in this file. Units: GeV, metres, nanoseconds, tesla.
   Same formulas are used for real and simulated events wherever that is possible. */

export const C = 0.299792;            // speed of light, m/ns
export const MMU = 0.10566, ME = 0.000511, MPI = 0.1396;
export const MZ = 91.19, GZ = 2.495, MW = 80.4, GW = 2.09, MT = 172.5, MB = 4.8;

/* The Z -> mumu selection. Change a number here and the whole page follows. */
export const CUT = { pt1: 26, pt2: 15, eta: 2.4, iso: 0.15, mZ: 91.19, window: 30, jetPt: 30, jetEta: 2.4, maxJets: 2 };

/* Cross section (pb) times the fraction that decays the way this generator makes them.
   e and mu only: taus are left out. BR(W -> e or mu) = 0.2172, BR(Z -> ee or mumu) = 0.0673. */
export const PROC = {
  DY: { name: 'Z/γ* → μμ', color: '#f2c14e', sig: 6077.22 / 3, note: 'DY 6077.22 pb for three flavours, m > 50 GeV; one flavour is a third' },
  TT: { name: 'tt̄ → 2ℓ2ν2b', color: '#e4572e', sig: 831.76 * 0.2172 ** 2, note: 'tt̄ 831.76 pb × both W to e or μ' },
  TW: { name: 'tW → 2ℓ2νb', color: '#a26bd6', sig: 71.7 * 0.2172 ** 2, note: 'tW 71.7 pb × both W to e or μ' },
  WW: { name: 'WW → 2ℓ2ν', color: '#4aa3df', sig: 118.7 * 0.2172 ** 2, note: 'WW 118.7 pb × both W to e or μ' },
  WZ: { name: 'WZ, Z → ℓℓ', color: '#3fb8a5', sig: 47.13 * 0.0673, note: 'WZ 47.13 pb × Z to ee or μμ' },
  ZZ: { name: 'ZZ, Z → ℓℓ', color: '#8bc34a', sig: 16.523 * 2 * 0.0673, note: 'ZZ 16.523 pb × at least one Z to ee or μμ' }
};

/* ---------- random numbers with a seed ---------- */
let rnd = Math.random;
export function seedRng(seed, n) {
  let a = (Math.imul(seed ^ 0x9e3779b9, 2654435761) + Math.imul(n + 1, 1597334677)) | 0;
  rnd = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  for (let i = 0; i < 4; i++) rnd();
}
const uni = (a, b) => a + (b - a) * rnd();
const expo = m => -m * Math.log(1 - rnd());
const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
const pick = ps => { let u = rnd(); for (let i = 0; i < ps.length; i++) { u -= ps[i]; if (u < 0) return i; } return ps.length - 1; };
const poisson = mu => { if (mu > 30) return Math.max(0, Math.round(mu + Math.sqrt(mu) * gauss())); const L = Math.exp(-mu); let k = 0, p = 1; do { k++; p *= rnd(); } while (p > L); return k - 1; };

/* ---------- four-vectors [E, px, py, pz] ---------- */
export const p4 = (pt, eta, phi, m) => { const x = pt * Math.cos(phi), y = pt * Math.sin(phi), z = pt * Math.sinh(eta); return [Math.sqrt(x * x + y * y + z * z + m * m), x, y, z]; };
export const add = (...v) => v.reduce((a, b) => a.map((x, i) => x + b[i]));
export const mass = p => Math.sqrt(Math.max(0, p[0] ** 2 - p[1] ** 2 - p[2] ** 2 - p[3] ** 2));
export const rap = p => 0.5 * Math.log((p[0] + p[3]) / (p[0] - p[3]));
const ptOf = p => Math.hypot(p[1], p[2]), phiOf = p => Math.atan2(p[2], p[1]), etaOf = p => Math.asinh(p[3] / Math.max(1e-9, ptOf(p)));
export const dphi = (a, b) => Math.abs(((a - b + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI);
export const dR = (a, b) => Math.hypot(a.eta - b.eta, dphi(a.phi, b.phi));
function boost(p, P) {                                  // p from the rest frame of P to the lab
  const M = mass(P), g = P[0] / M, b = [P[1] / P[0], P[2] / P[0], P[3] / P[0]], b2 = b[0] ** 2 + b[1] ** 2 + b[2] ** 2;
  if (b2 < 1e-14) return p.slice();
  const bp = b[0] * p[1] + b[1] * p[2] + b[2] * p[3], k = (g - 1) * bp / b2 + g * p[0];
  return [g * (p[0] + bp), p[1] + k * b[0], p[2] + k * b[1], p[3] + k * b[2]];
}
function twoBody(P, m1, m2, vector) {
  const M = mass(P), q = Math.sqrt(Math.max(0, (M * M - (m1 + m2) ** 2) * (M * M - (m1 - m2) ** 2))) / (2 * M);
  let c; do { c = uni(-1, 1); } while (vector && rnd() * 2 > 1 + c * c);        // 1 + cos² for Z/γ* → ℓℓ
  const s = Math.sqrt(1 - c * c), f = uni(0, 2 * Math.PI), v = [q * s * Math.cos(f), q * s * Math.sin(f), q * c];
  return [boost([Math.hypot(q, m1), ...v], P), boost([Math.hypot(q, m2), -v[0], -v[1], -v[2]], P)];
}
const bw = (m, g, lo, hi) => { for (;;) { const x = m + 0.5 * g * Math.tan(Math.PI * (rnd() - 0.5)); if (x > lo && x < hi) return x; } };
function system(M, ySig, ptMean) {
  let y; do { y = ySig * gauss(); } while (M / 13000 * Math.exp(Math.abs(y)) > 0.8);
  const pt = -ptMean / 2 * Math.log((1 - rnd()) * (1 - rnd())), f = uni(-Math.PI, Math.PI), mT = Math.hypot(M, pt);
  return [mT * Math.cosh(y), pt * Math.cos(f), pt * Math.sin(f), mT * Math.sinh(y)];
}

/* ---------- toy generator ---------- */
function hard(proc) {
  const lep = [], nu = [], q = [], out = { lep, nu, q };
  const L = (p, ch, fl) => lep.push({ p, q: ch, fl }), fl = () => rnd() < 0.5 ? 'mu' : 'e', ml = f => f === 'mu' ? MMU : ME;
  const W = (P, ch) => { const f = fl(), d = twoBody(P, ml(f), 0); L(d[0], ch, f); nu.push(d[1]); };
  const Z = P => { const f = fl(), d = twoBody(P, ml(f), ml(f), true), s = rnd() < 0.5 ? 1 : -1; L(d[0], s, f); L(d[1], -s, f); };
  const had = P => twoBody(P, 0.3, 0.3).forEach(p => q.push({ p, b: false }));
  const Wm = () => bw(MW, GW, 60, 100), Zm = () => bw(MZ, GZ, 60, 120);
  let M, S;
  if (proc === 'DY') {
    if (rnd() < 0.93) M = bw(MZ, GZ, 50, 300); else { const a = 50, b = 300; M = a / Math.sqrt(1 - rnd() * (1 - a * a / (b * b))); }
    S = system(M, 1.9, 11); const s = rnd() < 0.5 ? 1 : -1, d = twoBody(S, MMU, MMU, true); L(d[0], s, 'mu'); L(d[1], -s, 'mu');
    out.init = pick([0.62, 0.38]) ? ['d', 'd̄'] : ['u', 'ū']; out.mid = 'Z/γ*';
  } else if (proc === 'TT') {
    M = 2 * MT * (1.01 + expo(0.22)); S = system(M, 0.95, 30); const [a, b] = twoBody(S, MT, MT);
    for (const [t, ch] of [[a, 1], [b, -1]]) { const d = twoBody(t, Wm(), MB); W(d[0], ch); q.push({ p: d[1], b: true }); }
    out.init = ['g', 'g']; out.mid = 't t̄';
  } else if (proc === 'TW') {
    M = (MT + MW + 20) * (1 + expo(0.25)); S = system(M, 1.0, 25); const s = rnd() < 0.5 ? 1 : -1, [t, w] = twoBody(S, MT, Wm()), d = twoBody(t, Wm(), MB);
    W(d[0], s); q.push({ p: d[1], b: true }); W(w, -s); out.init = ['g', 'b']; out.mid = 't W';
  } else {
    const m1 = proc === 'WW' ? Wm() : Zm(), m2 = proc === 'ZZ' ? Zm() : Wm(); M = (m1 + m2) * (1.01 + expo(0.25)); S = system(M, 1.3, 20);
    const [a, b] = twoBody(S, m1, m2), s = rnd() < 0.5 ? 1 : -1; out.init = proc === 'WZ' ? ['u', 'd̄'] : ['u', 'ū'];
    if (proc === 'WW') { W(a, 1); W(b, -1); out.mid = 'W W'; }
    else if (proc === 'WZ') { Z(a); if (rnd() < 0.24) W(b, s); else had(b); out.mid = 'W Z'; }
    else { Z(a); const k = pick([0.07, 0.21, 0.72]); if (k === 0) Z(b); else if (k === 1) nu.push(b); else had(b); out.mid = 'Z Z'; }
  }
  out.M = M; out.S = S; out.y = rap(S); return out;
}
/* Toy detector response. Efficiencies and resolutions here are invented but of a realistic size. */
export function genEvent(proc, seed, n, opt = {}) {
  seedRng(seed, n);
  if (proc === 'MIX') { const k = Object.keys(PROC), tot = k.reduce((a, x) => a + PROC[x].sig, 0); proc = k[pick(k.map(x => PROC[x].sig / tot))]; }
  const h = hard(proc), mu = [], el = [], jets = [], v0 = [0, 0, 0.045 * gauss()];
  for (const l of h.lep) {
    const pt = ptOf(l.p), eta = etaOf(l.p), phi = phiOf(l.p);
    if (l.fl === 'mu') {
      if (Math.abs(eta) > 2.4 || pt < 3 || rnd() > 0.98) continue;
      const m = { pt: pt * (1 + (0.012 + 0.012 * (eta / 2.4) ** 2) * gauss()), eta, phi, q: l.q, id: rnd() < 0.96, iso: rnd() < 0.03 ? uni(0.15, 0.6) : expo(0.03) };
      m.trg = rnd() < (m.iso < 0.2 ? 0.92 : 0.03) / (1 + Math.exp(-(m.pt - 24) / 0.45)); mu.push(m);
    } else if (Math.abs(eta) < 2.5 && pt > 7) el.push({ pt: pt * (1 + 0.02 * gauss()), eta, phi, q: l.q });
  }
  const J = (pt, eta, phi, b) => { if (pt > 15 && Math.abs(eta) < 4.7) jets.push([Math.max(5, pt * (1 + 0.12 * gauss())), eta, phi, b ? 1 : 0]); };
  for (const q of h.q) J(ptOf(q.p), etaOf(q.p), phiOf(q.p), q.b);
  const nIsr = pick(proc === 'DY' ? [0.70, 0.21, 0.07, 0.02] : [0.55, 0.28, 0.12, 0.05]);
  for (let i = 0; i < nIsr; i++) J(20 + expo(28), uni(-3.5, 3.5), uni(-Math.PI, Math.PI), false);
  let mx = 7 * gauss(), my = 7 * gauss(); for (const v of h.nu) { mx += v[1]; my += v[2]; }
  mu.sort((a, b) => b.pt - a.pt); el.sort((a, b) => b.pt - a.pt); jets.sort((a, b) => b[0] - a[0]);
  const ev = { kind: 'sim', proc, n, seed, sqrts: 13000, mu, el, jets, met: [Math.hypot(mx, my), Math.atan2(my, mx)], vtx: [v0], pv: 0, tracks: [], neutrals: [],
    trigOk: mu.some(m => m.trg), trigText: 'HLT_IsoMu24 (toy turn-on curve)', truth: { M: h.M, y: h.y, init: h.init, mid: h.mid } };
  if (opt.detail) detail(ev, opt.pu ?? 23);
  return ev;
}
function detail(ev, pu) {
  const T = (v, pt, eta, phi, q) => ev.tracks.push({ pos: ev.vtx[v], pt, eta, phi, q, v });
  for (const [pt, eta, phi] of ev.jets) {                       // break each jet into particles that share its pT
    const n = Math.round(5 + 2.2 * Math.log(pt)), w = Array.from({ length: n }, () => expo(1)), s = w.reduce((a, b) => a + b, 0);
    for (const x of w) { const p = pt * x / s, sp = Math.min(0.25, 0.5 / Math.sqrt(p + 0.5) * 0.35), e = eta + sp * gauss(), f = phi + sp * gauss(), k = pick([0.62, 0.25, 0.13]);
      if (k === 0) { if (p > 0.4 && Math.abs(e) < 2.5) T(0, p, e, f, rnd() < 0.5 ? 1 : -1); } else ev.neutrals.push({ em: k === 1, pt: p, eta: e, phi: f, v: 0 }); }
  }
  const soft = (v, n) => { for (let i = 0; i < n; i++) T(v, 0.4 + expo(0.55), uni(-2.5, 2.5), uni(-Math.PI, Math.PI), rnd() < 0.5 ? 1 : -1); };
  soft(0, poisson(22));
  for (let i = 1, N = poisson(pu); i <= N; i++) { ev.vtx.push([0, 0, 0.045 * gauss()]); soft(i, 2 + poisson(9)); }
}

/* ---------- motion through the magnet ---------- */
/* 3.8 T inside the coil. In the iron yoke the field returns the other way; 1.7 T is a round average. */
export const field = (r, z) => r < 3.0 && Math.abs(z) < 6.2 ? 3.8 : r > 4 && r < 7.2 && Math.abs(z) < 6.6 ? -1.7 : 0;
/* stop: 'em' at the ECAL face, 'had' at the HCAL face, 'mu' leaves CMS, or a number = path length in the transverse plane */
export function propagate(pos, pt, eta, phi, q, stop, step = 0.06) {
  let [x, y, z] = pos, f = phi, s = 0; const cot = Math.sinh(eta), k = Math.sqrt(1 + cot * cot), pts = [[x, y, z]], t = [0], num = typeof stop === 'number';
  const ds = Math.min(num ? Math.max(0.01, stop / 24) : step, step / Math.max(1, k / 2.5));
  for (let i = 0; i < 700; i++) {
    const h = num ? Math.min(ds, stop - s) : ds, r0 = Math.hypot(x, y), w = q ? -q * C * field(r0, z) / pt : 0, fm = f + w * h / 2;
    x += Math.cos(fm) * h; y += Math.sin(fm) * h; z += cot * h; f += w * h; s += h;
    pts.push([x, y, z]); t.push(s * k / C);
    const r = Math.hypot(x, y), a = Math.abs(z);
    if (num) { if (s >= stop - 1e-6) break; }
    else if (stop === 'em' ? r > 1.3 || a > 3.17 : stop === 'had' ? r > 1.85 || a > 4.0 : r > 7.5 || a > 10.7) break;
    if (s * k > 30) break;
  }
  return { pts, t };
}
/* A muon: NanoAOD gives its momentum, direction and charge, and the curve follows from them. */
export const muonPath = (m, pos) => propagate(pos, m.pt, m.eta, m.phi, m.q, 'mu');

/* NanoAOD also lists a lone muon, electron or photon as a jet. A jet that gets most of its pT from them is not drawn as a cone.
   Only the picture uses this. The jet veto below still counts with its own rule. */
export const cones = e => e.jets.filter(j => [...e.mu, ...e.el, ...e.neutrals.filter(k => k.em && k.pho)].reduce((s, l) => s + (dR(l, { eta: j[1], phi: j[2] }) < 0.4 ? l.pt : 0), 0) < 0.6 * j[0]);

/* ---------- the selection, one cut at a time ---------- */
export function evaluate(ev) {
  const S = [], c = CUT, fmt = x => x.toFixed(1); let pool = ev.mu.slice(), ok = true, res = { steps: S, pass: false, failAt: -1, m: null };
  const step = (name, need, pass, val) => { if (!ok) { S.push({ name, need, state: 'skip', val: '' }); return; } S.push({ name, need, state: pass ? 'pass' : 'fail', val }); if (!pass) { ok = false; res.failAt = S.length - 1; } };
  const cnt = p => p.length === 0 ? 'no muon left' : p.length === 1 ? 'only 1 muon left' : p.length + ' muons left';
  step('Trigger', ev.trigNeed || 'HLT_IsoMu24 or HLT_IsoTkMu24', ev.trigOk, ev.trigOk ? (ev.trigShow || 'fired') : 'no muon trigger fired');
  const n0 = pool.length; pool = pool.filter(m => m.id);
  step(ev.idName || 'Tight ID', 'at least 2 muons', pool.length > 1, n0 === 0 ? 'no muon in this event' : cnt(pool));
  const bad = pool.filter(m => m.iso >= c.iso); pool = pool.filter(m => m.iso < c.iso);
  step(ev.isoName || 'Isolation', 'below ' + c.iso, pool.length > 1, bad.length && pool.length < 2 ? 'fails with ' + bad[0].iso.toFixed(2) + ', ' + cnt(pool) : cnt(pool));
  pool = pool.filter(m => m.pt > c.pt2 && Math.abs(m.eta) < c.eta); const k = pool.length > 1 && pool[0].pt > c.pt1;
  step('Muon pT and η', `pT > ${c.pt1} and ${c.pt2} GeV, |⁠η⁠| below ${c.eta}`, k, pool.length > 1 ? `${fmt(pool[0].pt)} and ${fmt(pool[1].pt)} GeV` : cnt(pool));
  const [a, b] = pool, two = !!b, Z = two && add(p4(a.pt, a.eta, a.phi, MMU), p4(b.pt, b.eta, b.phi, MMU)), m = two ? mass(Z) : 0;
  step('Opposite charge', 'one μ⁺ and one μ⁻', two && a.q * b.q < 0, two ? (a.q * b.q < 0 ? 'μ⁺ μ⁻' : a.q > 0 ? 'μ⁺ μ⁺' : 'μ⁻ μ⁻') : '');
  if (ok) { res.m = m; res.y = rap(Z); }
  step('Z mass window', `${(c.mZ - c.window).toFixed(2)} to ${(c.mZ + c.window).toFixed(2)} GeV`, Math.abs(m - c.mZ) < c.window, fmt(m) + ' GeV');
  const nj = ev.jets.filter(j => j[0] > c.jetPt && Math.abs(j[1]) < c.jetEta && (!two || (dR(a, { eta: j[1], phi: j[2] }) > 0.4 && dR(b, { eta: j[1], phi: j[2] }) > 0.4))).length;
  step('Jet veto', `N jet ≤ ${c.maxJets}`, nj <= c.maxJets, ev.noJets ? 'jets not stored' : nj + (nj === 1 ? ' jet' : ' jets'));
  res.pass = ok; res.legs = ok || res.m ? [a, b] : null; res.nj = nj; return res;
}
/* Momentum fractions of the two colliding quarks or gluons, at lowest order: x = (M/√s) e^(±y) */
export const fractions = (M, y, s) => [M / s * Math.exp(y), M / s * Math.exp(-y)];
