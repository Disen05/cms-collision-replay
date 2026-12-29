/* What each particle is, how it showers, and where it crosses the silicon. No drawing in this file. */
import { C } from './physics.js';
import { REAL } from './guide.js';

/* mass in GeV, ctau = average flight distance at rest in metres (PDG values, rounded) */
export const KIND = {
  mu: { name: 'Muon', m: 0.10566, ctau: 658.6, does: 'A heavy cousin of the electron. It loses little energy in matter, so it crosses the whole detector and is tagged by the outer chambers.' },
  e: { name: 'Electron', m: 0.000511, does: 'It bends in the tracker, then stops in the ECAL as a shower of electrons and photons.' },
  ph: { name: 'Photon', m: 0, does: 'No charge, so no track and no bend. It shows up only as a shower in the ECAL.' },
  pi: { name: 'Charged pion', m: 0.13957, ctau: 7.80, does: 'A quark and an antiquark bound together. The most common particle in a jet. It usually stops in the HCAL.' },
  K: { name: 'Charged kaon', m: 0.49368, ctau: 3.71, does: 'Like a pion, but one of its quarks is a strange quark. It usually stops in the HCAL.' },
  p: { name: 'Proton', m: 0.93827, does: 'Three quarks, made fresh in the collision. It usually stops in the HCAL.' },
  had: { name: 'Charged hadron', m: 0.13957, ctau: 7.80, does: 'This file doesn’t say which hadron it was. Most are pions, so the pion mass is used here.' },
  nu: { name: 'Neutrino', m: 0, does: 'It has no charge and almost never hits anything, so it leaves CMS without a trace. The missing sideways momentum is the only hint.' },
  neu: { name: 'Neutral hadron', m: 0.93957, does: 'A neutron or a neutral kaon. It leaves no track and shows up only in the HCAL. The neutron mass is used here.' }
};
/* propagate() times a path at the speed of light. A particle with mass is slower: v/c = p/E, so every time is stretched by E/p */
export const paced = (path, sp, l) => { const s = Math.hypot(1, KIND[sp].m / (l.pt * Math.cosh(l.eta))); if (s > 1) path.t = path.t.map(t => t * s); return path; };
/* how far behind a flash of light it is after the light has gone 9 m, about the way out of CMS */
export const behind = (sp, l) => 9 * (1 - 1 / Math.hypot(1, KIND[sp].m / (l.pt * Math.cosh(l.eta))));
export const species = i => { const u = (i * 0.6180339887) % 1; return u < 0.8 ? 'pi' : u < 0.93 ? 'K' : 'p'; };   // roughly the mix in LHC collisions

const RB = [[0.044, 0.27], [0.073, 0.27], [0.102, 0.27], [0.255, 0.7], [0.339, 0.7], [0.418, 0.7], [0.498, 0.7], [0.608, 1.09], [0.692, 1.09], [0.78, 1.09], [0.868, 1.09], [0.965, 1.09], [1.08, 1.09]];
const ZE = [[0.345, 0.06, 0.15], [0.465, 0.06, 0.15], [0.8, 0.22, 0.5], [0.9, 0.22, 0.5], [1.0, 0.22, 0.5], [1.3, 0.22, 1.1], [1.44, 0.22, 1.1], [1.58, 0.22, 1.1], [1.72, 0.22, 1.1], [1.88, 0.3, 1.1], [2.05, 0.3, 1.1], [2.25, 0.4, 1.1], [2.45, 0.4, 1.1], [2.7, 0.5, 1.1]];
/* points where a path crosses a silicon layer, with the time */
export function siliconHits(path) {
  const out = [];
  for (let i = 1; i < path.pts.length; i++) {
    const a = path.pts[i - 1], b = path.pts[i], ra = Math.hypot(a[0], a[1]), rb = Math.hypot(b[0], b[1]); if (Math.min(ra, rb) > 1.1) break;
    const put = u => out.push([a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1]), a[2] + u * (b[2] - a[2]), path.t[i - 1] + u * (path.t[i] - path.t[i - 1])]);
    for (const [r, z] of RB) if ((ra - r) * (rb - r) < 0) { const u = (r - ra) / (rb - ra); if (Math.abs(a[2] + u * (b[2] - a[2])) < z) put(u); }
    for (const [z, r0, r1] of ZE) for (const s of [z, -z]) if ((a[2] - s) * (b[2] - s) < 0) { const u = (s - a[2]) / (b[2] - a[2]), r = ra + u * (rb - ra); if (r > r0 && r < r1) put(u); }
  }
  return out;
}
export function at(path, t) {                                   // position at time t, or null when the particle isn't there
  const T = path.t, n = T.length; if (t < T[0] || t > T[n - 1]) return null; let a = 0, b = n - 1; while (b - a > 1) { const m = a + b >> 1; if (T[m] > t) b = m; else a = m; }
  const u = (t - T[a]) / Math.max(1e-9, T[b] - T[a]), p = path.pts[a], q = path.pts[b]; return [p[0] + u * (q[0] - p[0]), p[1] + u * (q[1] - p[1]), p[2] + u * (q[2] - p[2])];
}
/* Toy showers at true scale. ECAL crystal: radiation length 0.89 cm, 23 cm deep. HCAL brass: interaction length 16.4 cm.
   Each step splits the energy at random. The real thing has thousands of particles and needs Geant4. */
export function shower(pos, dir, E, t0, had, seed) {
  let s = (seed * 7919 + 13) | 0; const R = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const X = had ? 0.164 : 0.0089, deep = had ? 1.0 : 0.23, stop = Math.max(had ? 0.5 : 0.08, E / (had ? 30 : 90)), segs = [], Q = [{ p: pos, d: dir, e: E, t: t0, em: !had, g: 0 }], cap = had ? 90 : 150;
  const turn = (d, a) => { const f = R() * 6.283, v = [d[0] + a * Math.cos(f) * 1, d[1] + a * Math.sin(f), d[2] + a * (R() - 0.5) * 2], n = Math.hypot(...v); return v.map(x => x / n); };
  while (Q.length && segs.length < cap) {
    const q = Q.shift(), x0 = q.em ? (had ? 0.018 : X) : X, L = Math.min(x0 * (0.35 - Math.log(1 - R()) * 0.8), deep), b = q.p.map((x, i) => x + q.d[i] * L), t1 = q.t + L / C, depth = b.reduce((a, x, i) => a + (x - pos[i]) * dir[i], 0);
    segs.push({ pts: [q.p, b], t: [q.t, t1], em: q.em }); if (q.e < stop || depth > deep || q.g > 11) continue;
    if (q.em) { const f = 0.25 + 0.5 * R(), a = Math.min(0.9, 0.05 + 0.05 / Math.sqrt(q.e) + q.g * 0.035); Q.push({ p: b, d: turn(q.d, a), e: q.e * f, t: t1, em: true, g: q.g + 1 }, { p: b, d: turn(q.d, a), e: q.e * (1 - f), t: t1, em: true, g: q.g + 1 }); }
    else { const n = 3 + Math.floor(R() * 4), w = Array.from({ length: n }, () => 0.15 + R()), W = w.reduce((a, c) => a + c, 0); w.forEach(k => Q.push({ p: b, d: turn(q.d, 0.28 + 0.12 * q.g), e: q.e * k / W * 0.85, t: t1, em: R() < 0.33, g: q.g + 1 })); }
  }
  return segs;
}
/* where a thing on the screen comes from. Every card shows one of these, and single rows can have their own */
export const ORIGIN = { measured: ['Measured', 'From the CMS file.', '#7be0b4'], calculated: ['Calculated', 'Worked out from the measured numbers.', '#ffe45c'], estimated: ['Estimated', 'From a simplified formula, so it is rough.', '#ffb072'], assumed: ['Assumed', 'Not in the file, so the usual case is used.', '#ffb072'], random: ['Random', 'Picked at random. Nobody measured this.', '#ff8d9d'], drawing: ['Drawing', 'Made from theory to help you picture it. Not data.', '#c5b8ff'], place: ['Real position', 'CMS’s own position for this part.', '#7be0b4'], shape: ['Simplified', 'The real part has a more complex shape.', '#c9bfb6'], demo: ['Demo', 'Made for this guide. Not from a collision.', '#8fc7ff'], simulated: ['Simulated', 'Made by a computer. This never happened.', '#8fc7ff'] };
/* rows for the inspector card */
export function describe(P) {
  const k = KIND[P.sp], p = P.pt * Math.cosh(P.eta), E = Math.hypot(p, k.m), g = k.m ? E / k.m : 0, n = (x, d) => x.toFixed(d).replace('-', '−'), len = m => m >= 1000 ? n(m / 1000, m < 1e4 ? 1 : 0) + ' km' : m >= 1 ? n(m, m < 10 ? 1 : 0) + ' m' : n(m * 100, 1) + ' cm';
  const rows = [['Momentum', `${n(p, 1)} GeV, of which pT is ${n(P.pt, 1)}`, 'measured'], ['Direction', `η ${n(P.eta, 2)}, φ ${n(P.phi, 2)}`, 'measured']];
  if (P.q) { const sag = 0.3 * 3.8 * 1.1 ** 2 / (8 * P.pt) * 1000; rows.push(['Bend', `circle of radius ${len(P.pt / (C * 3.8))}` + (P.pt > 0.8 ? `, ${sag < 10 ? n(sag, 1) : n(sag, 0)} mm off straight in the tracker` : ', so tight that it curls up'), 'calculated']); }
  if (k.m) { const d = 1 / (2 * g * g); rows.push(['Speed', g > 10 ? `${(100 * (1 - d)).toFixed(Math.min(10, Math.max(2, Math.ceil(-Math.log10(d)))))}% of light speed` : `${n(100 * p / E, 1)}% of light speed`, 'calculated']); } else rows.push(['Speed', 'light speed']);
  if (k.m) { const b = behind(P.sp, P); rows.push(['Behind light', `${b < 1e-6 ? 'less than 0.001 mm' : b < 0.01 ? n(b * 1000, b < 1e-3 ? 3 : 1) + ' mm' : len(b)} after 9 m`, 'calculated']); }
  if (k.ctau) rows.push(['Average decay', `after ${len(p / k.m * k.ctau)} of flight`]);
  if (P.demo) rows.push(['In real data', REAL[P.demo.real][0] + '. ' + REAL[P.demo.real][1]], ['CMS sees', P.demo.how]); else rows.push(['Came from', P.from, 'assumed']); if (P.hits) rows.push(['Silicon layers', `${P.hits} crossed`, 'calculated']); if (P.rec) rows.push(['Muon chamber points', `${P.rec} recorded by CMS`]);
  return { title: (P.demo ? P.demo.name : k.name) + (P.q ? (P.q > 0 ? ' +' : ' −') : ''), does: k.does, rows };
}
/* cards for everything that isn't a particle: what it is, and what is known about this very one */
const REG = [[768, 'pixel barrel'], [336, 'pixel endcap'], [336, 'pixel endcap'], [3492, 'inner barrel'], [6288, 'outer barrel'], [552, 'inner disk'], [552, 'inner disk'], [3776, 'endcap'], [3776, 'endcap']];
const num = (x, d = 1) => x.toFixed(d).replace('-', '−'), place = v => { const r = Math.hypot(v.x, v.y); return [['Here', `${num(r, r < 1 ? 2 : 1)} m from the beam, ${num(Math.abs(v.z), 1)} m along it`], ['Direction', `η ${num(Math.asinh(v.z / Math.max(r, 1e-3)), 2)}, φ ${num(Math.atan2(v.y, v.x), 2)}`]]; };
export const NAME = { tracker: 'Silicon tracker', ecal: 'ECAL crystals', hcal: 'HCAL', solenoid: 'Solenoid magnet', yoke: 'Iron yoke', chambers: 'Muon chamber', pipe: 'Beam pipe' };
export function thingName(o) {
  if (o.type === 'particle') return (o.p.demo ? o.p.demo.name : KIND[o.p.sp].name) + (o.p.q ? (o.p.q > 0 ? ' +' : ' −') : ''); if (o.type === 'part') return o.k === 'hcal' && o.part === 'forward' ? 'Forward calorimeter' : NAME[o.k];
  return { module: 'Silicon module', chamber: 'Muon chamber', vertex: 'Collision point', bunch: 'Proton bunch', met: 'Missing momentum', jet: 'Jet', tower: 'Energy deposit' }[o.type];
}
export function describeAny(o) {
  if (o.type === 'particle') return { ...describe(o.p), src: 'measured', color: o.p.color, note: o.p.shower ? 'Its shower is random: a toy drawing at true scale. The real one has far more particles.' : '', go: o.p.shower ? 'Look at its shower' : 'Look closer' };
  const src = { module: 'place', chamber: o.t !== undefined ? 'calculated' : 'place', vertex: 'measured', bunch: 'drawing', met: 'measured', jet: 'measured', tower: 'calculated', part: 'shape' }[o.type], D = (does, rows, color = '#f1eee7', note = '') => ({ src, title: thingName(o), does, rows, color, note, go: 'Look closer' }), at = o.at ? place(o.at) : [];
  switch (o.type) {
    case 'module': { let i = o.i, k = 0; while (i >= REG[k][0]) i -= REG[k++][0]; const px = k < 3; return D(`A thin sheet of silicon ${px ? 'divided into tiny pixels' : 'covered in fine strips'}. A charged particle passing through leaves a small electric signal, and that marks one point on its track.`, [['Region', REG[k][1]], ['Distance', `${num(o.r * 100, 0)} cm from the beam`], ['Fineness', px ? 'pixels of 0.10 × 0.15 mm' : 'strips 0.08 to 0.2 mm apart'], ['One of', '19,876 drawn here, at CMS’s own positions']], '#b8cdf0'); }
    case 'chamber': return D(o.csc ? 'A cathode strip chamber: thin gas gaps with wires and strips, used at the two ends where many particles arrive.' : 'A drift tube chamber: gas tubes with a wire inside. The time the charge takes to reach the wire tells where the muon passed.', [['Station', `${o.station} of 4, counting outwards`], ...at.slice(0, 1), ['This event', o.t !== undefined ? `reached by the ${num(o.by?.pt || 0, 0)} GeV muon at ${num(o.t)} ns` : 'no muon came through'], ['One of', o.csc ? '612 in the two ends' : '250 around the middle']], o.t !== undefined ? '#ffe45c' : '#d9dbe0', o.t !== undefined ? 'Which chambers a muon reaches is calculated from its curve.' : '');
    case 'vertex': return D('Where two protons met. The tracks all point back to it.', [['Position', `${num(o.z * 100, 1)} cm along the beam from the centre`], ['Same crossing', `${o.npv} collisions in this one instant`]], '#ffffff');
    case 'bunch': return D('A thin needle of protons moving at almost the speed of light. Most of them pass straight through the other bunch without touching anything.', [['Protons', 'about 100 billion'], ['Length', 'several centimetres'], ['Width', 'thinner than a hair. Drawn much fatter'], ['Moving', o.s > 0 ? 'to the positive side' : 'to the negative side']], o.s > 0 ? '#ff9f9f' : '#9fceff');
    case 'met': return D('Sideways momentum has to add up to zero. This arrow is what is missing from the sum. A neutrino would leave it, and so do small measurement errors.', [['Size', `${num(o.met[0])} GeV`], ['Direction', `φ ${num(o.met[1], 2)}`]], '#e58bff');
    case 'jet': return D('A narrow spray of particles from one quark or gluon. The cone shows its direction, and its single particles aren’t stored in NanoAOD.', [['pT', `${num(o.jet[0], 0)} GeV`], ['Direction', `η ${num(o.jet[1], 2)}, φ ${num(o.jet[2], 2)}`]], '#ffb072', 'The energy and direction are measured. The shape of the cone is a drawing.');
    case 'tower': return D(o.which === 'ecal' ? 'Energy left by an electron or a photon in the crystals. The box gets longer with energy.' : 'Energy left by hadrons in the brass and scintillator. The box gets longer with energy.', [['Energy', `${num(o.e)} GeV`], ...at], o.which === 'ecal' ? '#62e08c' : '#7da4ff');
  }
  const P = {
    tracker: ['The innermost layers. They measure how charged particles bend.', []],
    ecal: ['Crystals of lead tungstate, clear as glass and denser than steel. Electrons and photons stop here, and the crystals flash with light in proportion to the energy.', [['Crystals', '75,848 in total'], ['Each one', o.part === 'barrel' ? '2.2 cm wide at the front, 23 cm long' : '2.9 cm wide at the front, 22 cm long']], '#62e08c'],
    hcal: o.part === 'forward' ? ['Steel with quartz fibres, close to the beam where the radiation is worst.', [['Covers', '|η| from about 3 to 5']], '#e0ad5c'] : ['Layers of brass and plastic that glows when particles pass. Pions, protons and neutrons stop here. Some of the brass came from old Russian navy shells.', [], '#e0ad5c'],
    solenoid: ['A superconducting coil. Its field bends every charged particle, and the bend gives the momentum. This is the S in CMS.', [['Field', '3.8 T, tens of thousands of times Earth’s'], ['Size', '6 m wide inside, 12.5 m long'], ['Temperature', '4.5 K, about −269 °C']], '#c8d0dc'],
    yoke: ['Steel that carries the magnetic field back around. The field points the other way here, so muons bend back. It also stops nearly everything that isn’t a muon.', [['Part', o.part === 'endcap' ? 'end disc' : 'barrel, one of five wheels'], ['Weight', 'most of the 14,000 tonnes of CMS']], '#ff6a72'],
    pipe: ['The proton beams travel inside this tube, in a vacuum. Around the collision point it is made of beryllium, a metal so light that particles hardly notice it.', [], '#c3ccd6']
  }[o.k];
  return D(P[0], [...P[1], ...at], P[2], '');
}
