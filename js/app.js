/* Page logic: choosing events, the clock, the zoom, the cards, and the drawings below. */
import * as P from './physics.js';
import { COL } from './colors.js';
import { Vector3 as Vec } from 'three';
import { describeAny, thingName, ORIGIN } from './particles.js';
import { yearOf } from './rootfile.js';
import { fit, trail, ruler, drawPlay, backdrop, peel, funnelLayout, funnel, peakLayout, peak } from './story.js';
let story = null, missName = null, explain = null;
const $ = id => document.getElementById(id), el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s !== undefined) e.textContent = s; return e; };
const press = (box, b) => box.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)), fmt = (x, n = 1) => x.toFixed(n).replace('-', '−'), big = x => x >= 1000 ? Math.round(x).toLocaleString('en') : x >= 10 ? x.toFixed(0) : x.toFixed(1);
const get = async (u, kind = 'json') => { const r = await fetch(u); if (!r.ok) throw Error(u + ' ' + r.status); return r[kind](); };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const T0 = -20, T1 = 36;
const F = { root: null, at: 0, home: null, busy: false };                   // the opened .root file, if any
let S = null, ready = false, src = 'nano', nano = [], runs = [], cur = null, res = null, simN = 0, T = T0, playing = false, speed = 1, dived = false, cham = [];

/* ---------- turn each kind of event into the same shape ---------- */
function fromSim(e) { return Object.assign(e, { cones: P.cones(e), title: P.PROC[e.proc].name, sub: `Simulated ${P.PROC[e.proc].name}, event ${e.n + 1}` }); }
function fromNano(e, i) {
  const mu = e.mu.map(m => ({ pt: +m[0], eta: +m[1], phi: +m[2], q: m[3] > 0 ? 1 : -1, id: !!m[4], iso: +m[5] })).sort((a, b) => b.pt - a.pt);
  const ev = { kind: 'nano', n: i, mc: !!e.mc, idx: e.idx, run: +e.run, event: /^\d+$/.test(e.event) ? String(e.event) : '0', sqrts: 13000, mu, el: e.el.map(m => ({ pt: +m[0], eta: +m[1], phi: +m[2], q: m[3] > 0 ? 1 : -1 })), jets: e.jet.map(j => j.map(Number)), met: e.met.map(Number), vtx: [e.pv.map(Number)], pv: 0, npv: +e.npv, tracks: [], neutrals: (e.pho || []).map(k => ({ em: true, pho: true, pt: +k[0], eta: +k[1], phi: +k[2], v: 0 })), trigOk: e.hlt.length > 0 };
  if (F.root && e.idx !== undefined) { const t = F.root.trig; ev.trigNeed = t.join(' or ') || 'not in this file'; if (!t.length) { ev.trigOk = true; ev.trigShow = 'not in file'; } }
  ev.sub = ev.mc ? `Simulated CMS event from an MC file, number ${ev.event}` : `Real CMS data${yearOf(ev.run) ? ', ' + yearOf(ev.run) : ''}. Run ${ev.run}, event ${ev.event}`; ev.cones = P.cones(ev); return ev;
}

/* ---------- show an event ---------- */
function show(e) {
  cur = e; res = P.evaluate(e); leave(); S?.setEvent(e); inspect(null);
  const L = (k, l) => ({ k, l }), legs = res.legs ? res.legs.map(l => L('mu', l)) : e.mu.length > 1 ? e.mu.slice(0, 2).map(l => L('mu', l)) : e.el.length > 1 ? e.el.slice(0, 2).map(l => L('e', l)) : null;
  const v = legs && P.add(...legs.map(({ k, l }) => P.p4(l.pt, l.eta, l.phi, k === 'mu' ? P.MMU : P.ME))), M = v && P.mass(v), y = v && P.rap(v), clean = legs && legs[0].l.q !== legs[1].l.q && legs.every(x => (x.l.iso ?? 0) < 0.15 && (x.k === 'e' || x.l.id)) && M > 12;
  e.legs = legs; e.M = M; const t = e.truth, xs = t ? P.fractions(t.M, t.y, e.sqrts) : clean ? P.fractions(M, y, e.sqrts) : null; e.lens = lensInfo(e, legs, clean, xs); S?.Q.setup(e.lens); S?.diveAt(e.vtx[e.pv] || [0, 0, 0]); $('miss').value = e.lens.b;
  $('mval').replaceChildren(M ? fmt(M, M < 100 ? 2 : 1) : '–', M ? el('small', '', 'GeV') : ''); $('mlabel').textContent = !legs ? `No lepton pair. ${holds(e)}` : `Mass of ${legs[0].k === 'mu' ? 'the two muons' : 'the two electrons'}${clean && Math.abs(M - P.MZ) < 5 ? ', close to a Z' : ''}`; $('sub').textContent = e.sub;
  $('cuts').replaceChildren(...res.steps.map(s => { const li = el('li', s.state); li.title = s.need; li.append(el('i', '', { pass: '✓', fail: '✕', skip: '·' }[s.state]), el('b', '', s.name), el('span', '', s.state === 'skip' ? '' : s.name === 'Trigger' ? (e.trigShow || (e.trigOk ? 'fired' : 'silent')) : s.val.replace(' left', ''))); li.children[1].style.fontWeight = 500; return li; }));
  $('verdict').className = 'verdict' + (res.pass ? '' : ' no'); $('verdict').textContent = res.pass ? 'Kept. This one counts.' : B.plain ? 'Not a Z → μμ event' : `Removed by ${res.steps[res.failAt].name === 'Isolation' ? 'isolation' : 'the ' + res.steps[res.failAt].name + ' cut'}`;
  if (e.kind === 'nano') { R.view = res.pass ? 'kept' : 'gone'; press($('rv'), $('rv').querySelector(`[data-r=${R.view}]`)); $('ruler').setAttribute('aria-valuenow', B.order.indexOf(e.n) + 1); $('ruler').setAttribute('aria-valuetext', label(e.n)); drawRuler(); } below.dirty = true;
}
/* what the zoom needs to know about this event */
function lensInfo(e, legs, clean, xs) {
  const V = (eta, phi) => { const c = 1 / Math.cosh(eta), v = { x: Math.cos(phi) * c, y: Math.sin(phi) * c, z: Math.tanh(eta) }; return new Vec(v.x, v.y, v.z); }, nm = { mu: 'μ', e: 'e' }, sup = q => q > 0 ? '⁺' : '⁻', word = { q: 'a quark', 'q̄': 'an antiquark', g: 'a gluon', u: 'an up quark', d: 'a down quark', 'ū': 'an anti-up quark', 'd̄': 'an anti-down quark', b: 'a bottom quark' }, bare = s => (word[s] || s).replace(/^an? /, '');
  const id = Math.abs((e.event || e.n * 7919 + (e.seed || 0)) | 0), r1 = Math.abs(Math.sin(id * 12.9898) * 43758.5453) % 1, b = 0.15 + 0.95 * Math.sqrt(r1), all = legs && (clean || e.truth) ? legs : null;
  const L = all ? all.map(({ k, l }) => ({ d: V(l.eta, l.phi), n: `${nm[k]}${sup(l.q)} ${l.pt.toFixed(0)} GeV`, c: k === 'mu' ? COL.mu : COL.e, k, q: l.q, l, mid: 0 })) : [], J = e.cones.filter(j => j[0] > 30).slice(0, 3).map(j => ({ d: V(j[1], j[2]), b: !!j[3] })), base = { seed: id, b, x: xs, legs: L, jets: J };
  const none = { ...base, kind: 'scatter', init: ['q', 'g'], name: ['a quark', 'a gluon'].map(x => x.slice(2)), x: null, legs: [], mids: [], make: ['Partons fly out sideways', 'Which partons really met in this event is unknown. This is the most common kind of hard hit.'], out: ['A quark can’t travel alone', 'Each one drags a colour field behind it and turns into a jet of hadrons.'] }; while (none.jets.length < 2) none.jets = [...none.jets, { d: none.jets[0] ? none.jets[0].d.clone().negate() : V(0.3, r1 * 6), b: false }];
  const t = e.truth; if (!t && !clean) return none; const init = t ? t.init : ['q', 'q̄'], name = init.map(bare), the = init.map(x => word[x] || x).join(' and ').replace(/^./, c => c.toUpperCase()), Mv = t ? t.M : e.M, two = t && / /.test(t.mid);
  if (two) { const [n1, n2] = t.mid.split(' '), ax = L.length ? L[0].d.clone().add(new Vec(0, 0.4, 0)).normalize() : V(0.4, 1), col = { t: '#ff8a5c', 't̄': '#ff8a5c', W: '#c79bff', Z: '#ffd77a' }, ll = all ? L : [...e.mu.map(l => ({ k: 'mu', l })), ...e.el.map(l => ({ k: 'e', l }))].map(({ k, l }) => ({ d: V(l.eta, l.phi), n: `${nm[k]}${sup(l.q)} ${l.pt.toFixed(0)} GeV`, c: k === 'mu' ? COL.mu : COL.e }));
    ll.forEach((l, i) => { l.mid = n1 === 'Z' ? (i < 2 ? 0 : 1) : i % 2; }); if (n1 !== 'Z' || (n2 === 'W' && ll.length > 2)) ll.push(...(n1 === 'Z' ? [1] : [0, 1]).map(m => ({ d: V(0.4 * (m ? -1 : 1), e.met[1] + (m ? 0.5 : -0.5)), n: 'neutrino', c: '#cfd6e6', nu: 1, mid: m }))); let bi = 0; const top = n1 === 't';
    return { ...base, kind: 'two', init, name, the, legs: ll, jets: J.map((j, i) => ({ ...j, mid: j.b ? bi++ % 2 : undefined })), mids: [{ n: top && n2 !== 'W' ? 'top' : n1 === 't' ? 'top' : n1, c: col[n1], big: top ? 1.25 : 1, d: ax }, { n: n2 === 't̄' ? 'antitop' : n2, c: col[n2], big: n2 === 't̄' ? 1.25 : 1, d: ax.clone().negate() }],
      make: top ? [n2 === 'W' ? 'A top quark and a W appear' : 'A top quark and its antiquark appear', `The energy, ${big(Mv)} GeV, turns into mass. A top quark weighs as much as a gold atom and lives about 5 × 10⁻²⁵ s.`] : [`Two bosons appear: ${n1} and ${n2}`, `The energy of the hit, ${big(Mv)} GeV, turns into their mass.`], out: top ? ['They decay almost at once', `${n2 === 'W' ? 'The top quark gives' : 'Each top quark gives'} a b quark and a W. Each W gives a lepton and a neutrino, which leaves unseen.`] : ['They decay almost at once', n1 === 'Z' ? 'The Z gives a lepton pair. The other boson gives leptons, neutrinos or quarks.' : 'Each W gives a charged lepton and a neutrino. The neutrinos leave unseen.'] }; }
  const mu = legs ? legs[0].k === 'mu' : true; return { ...base, kind: 'one', init, name, the, mids: [{ n: Math.abs(Mv - P.MZ) < 15 ? 'Z boson' : 'virtual photon or Z', c: '#ffc74d', big: 1.2, d: V(0, 0) }], make: [Math.abs(Mv - P.MZ) < 15 ? 'A Z boson exists' : 'A virtual photon or Z exists', `The quark and antiquark are gone. Their energy is now ${fmt(Mv)} GeV of mass in one particle. A Z lives about 3 × 10⁻²⁵ s, too short for any detector to see.`], out: [`It turns into two ${mu ? 'muons' : 'electrons'}`, `They fly off along the directions ${e.kind === 'sim' ? 'the generator gave them' : 'CMS measured'}. They don’t feel the strong force, so they leave the mess untouched.`] };
}

/* what an event holds, in words */
const many = (n, w) => n ? `${n} ${w}${n > 1 ? 's' : ''}` : '', holds = e => { const l = [many(e.mu.length, 'muon'), many(e.el.length, 'electron'), many(e.neutrals.filter(k => k.pho).length, 'photon'), many(e.cones.filter(j => j[0] > 30).length, 'jet')].filter(Boolean); return l.length ? l.join(', ').replace(/^./, c => c.toUpperCase()) : 'Nothing energetic in it'; };
/* ---------- one card for everything you can click ---------- */
const chip = (k, long) => { const mc = cur?.kind === 'sim' || cur?.mc, o = ORIGIN[mc && k === 'measured' ? 'simulated' : k], s = el('span', long ? 'org' : 'org sm'), b = el('b', '', o[0]); s.style.setProperty('--c', o[2]); s.append(b); if (long) s.append(' ' + o[1]); else s.title = o[1]; return s; };
function card(d, zoom) {
  $('ct').textContent = d.title; $('ct').style.color = d.color; $('cd').textContent = d.does; $('cd').hidden = !d.does; $('cdl').replaceChildren(...d.rows.flatMap(([a, b, k]) => { const v = el('dd', '', b); if (k && k !== d.src) v.append(' ', chip(k)); return [el('dt', '', a), v]; })); $('co').replaceChildren(d.src ? chip(d.src, true) : ''); $('cn').textContent = d.note || ''; $('cn').hidden = !d.note; $('cz').hidden = !!zoom; $('cz').textContent = d.go || 'Look closer'; $('card').hidden = false; $('card').scrollTop = 0;
}
function inspect(o) { S?.select(o); S?.Q.select(null); $('card').hidden = true; if (o) card(describeAny(o)); }
function inspectQ(w) { S.Q.select(w); card(explain(w, cur.lens, cur.sqrts), true); }
{ let x0 = 0, y0 = 0, hov = 0; const st = $('stage'), xy = e => { const r = st.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, on3d = e => e.target.tagName === 'CANVAS' && e.target.parentNode === st;
  st.addEventListener('pointerdown', e => { [x0, y0] = xy(e); $('tip').hidden = true; });
  st.addEventListener('pointerup', e => { if (!on3d(e) || !S) return; const [x, y] = xy(e); if (Math.hypot(x - x0, y - y0) > 6) return; if (Z.on) { if (Z.phase === 'in') { setPlay(false); inspectQ(S.Q.pick(x, y)); } } else { const o = S.pickAny(x, y); inspect(o); if (o) setPlay(false); } });
  st.addEventListener('pointermove', e => { wake(); if (e.pointerType !== 'mouse' || e.buttons || !S) return; if (!on3d(e)) { $('tip').hidden = true; return; } const n = performance.now(); if (n - hov < 90) return; hov = n; const [x, y] = xy(e); let name = ''; if (!Z.on) { const o = S.pickAny(x, y); name = o ? thingName(o) : ''; } else if (Z.phase === 'in') { const w = S.Q.pick(x, y); name = w.t === 'vacuum' ? '' : explain(w, cur.lens, cur.sqrts).title || ''; }
    st.style.cursor = name ? 'pointer' : 'grab'; $('tip').hidden = !name; $('tip').textContent = name; $('tip').style.transform = `translate(${Math.min(x + 14, st.clientWidth - 170)}px,${Math.max(4, y - 34)}px)`; });
  st.addEventListener('pointerleave', () => { $('tip').hidden = true; }); }
let woke = performance.now(); const wake = () => { woke = performance.now(); $('stage').classList.remove('quiet'); };
$('stage').addEventListener('focusin', wake); $('stage').addEventListener('pointerdown', wake);

function openSim(n) { simN = n; show(fromSim(P.genEvent($('proc').value, +$('seed').value || 0, n, { detail: true, pu: +$('pu').value }))); start(); }
function openNano(i) { if (src !== 'nano') setSrc('nano', false); show(nano[i]); start(); }
const visit = i => { openNano(i); $('stage').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); };
function next(d = 1) { if (src === 'sim') openSim(cur?.kind === 'sim' ? Math.max(0, simN + d) : 0); else if (nano.length) openNano(cur?.kind === 'nano' ? B.order[(B.order.indexOf(cur.n) + d + nano.length) % nano.length] : B.order[0]); }

/* ---------- the clock ---------- */
function start() { leave(); if (calm) { setT(T1); setPlay(false); } else { setT(T0); setPlay(true); } }
/* ---------- the zoom: out of the detector, 10^16 times smaller, and back.
   It opens by itself on the first run only. After that the button opens it. ---------- */
const Z = { on: false, phase: '', t: 0, u: 0 }, SCALE = [[1, 'm'], [1e-2, 'cm'], [1e-3, 'mm'], [1e-6, 'µm'], [1e-9, 'nm'], [1e-12, 'pm'], [1e-15, 'fm']];
function enter() { if (!S || Z.on || !cur) return; dived = true; inspect(null); $('opts').hidden = true; if (T !== 0) setT(0); Object.assign(Z, { on: true, phase: calm ? 'in' : 'dive', t: 0, u: 0 }); $('stage').classList.add('zoomed'); $('tl').min = 0; $('tl').max = 1; $('tl').step = 0.001; $('skip').hidden = $('mb').hidden = false; missText(); if (calm) S.dive(1); zoomTo(0); setPlay(true); }
function leave() { if (!Z.on) return; Z.on = false; inspect(null); S.dive(0); $('fade').style.opacity = 0; $('zoomn').textContent = ''; $('stage').classList.remove('zoomed'); $('tl').min = T0; $('tl').max = T1; $('tl').step = 0.05; $('skip').hidden = $('mb').hidden = true; setT(Math.max(0, Math.min(T, T1))); }
function zoomTo(u) { Z.u = u; $('tl').value = u; S.Q.set(u, performance.now() / 1000); if (Z.phase !== 'in') return; const [a, b] = story(u, cur.lens, S.Q.miss()); if ($('cap').textContent !== b) { $('cap').textContent = b; $('clock').textContent = a; } }
function missText() { const b = S.Q.miss(); $('missV').textContent = `${b.toFixed(1)} fm`; $('missN').textContent = missName(b).replace(/^./, c => c.toUpperCase()) + (b > 1.62 ? '. What if they had only brushed past?' : '. CMS can’t measure this, so it’s picked at random.'); }
function zoomStep(dt) {
  const s = performance.now() / 1000;
  if (Z.phase === 'in') { zoomTo(playing ? Math.min(1, Z.u + dt * speed * (Z.u > 0.3 && Z.u < 0.52 ? 0.036 : 0.058)) : Z.u); if (Z.u >= 1 && playing) { Z.phase = 'out'; Z.t = 0; inspect(null); } return; }
  if (playing) Z.t += dt * speed / (Z.phase === 'dive' ? 3.6 : 1.7); const k = Math.min(1, Z.t), e = k * k * (3 - 2 * k), d = Z.phase === 'dive' ? e : 1 - e; S.Q.set(Z.phase === 'dive' ? 0 : 1, s); S.dive(Math.max(0.0001, d)); $('fade').style.opacity = Math.max(0, 1 - Math.abs(d - 0.5) / 0.1).toFixed(2);
  const L = Math.pow(10, 1.1 - 16.1 * d), q = SCALE.find(x => L >= x[0] * 0.999) || SCALE[6]; $('zoomn').textContent = k < 1 ? `${Math.max(1, Math.round(L / q[0]))} ${q[1]}` : ''; $('clock').textContent = Z.phase === 'dive' ? 'Zooming in' : 'Zooming out'; $('cap').textContent = Z.phase === 'dive' ? 'From the size of CMS down to the size of one proton' : 'Back to the detector, where the particles are only just leaving';
  if (k >= 1) { if (Z.phase === 'dive') { Z.phase = 'in'; S.dive(1); } else { const p = playing; leave(); setT(0.01); setPlay(p); } }
}
function playName() { const n = playing ? 'Pause' : T >= T1 && !Z.on ? 'Replay' : 'Play', b = $('play'); if (b.dataset.s !== n) { b.dataset.s = b.title = n; b.setAttribute('aria-label', n); } }
function setPlay(v) { playing = v; playName(); if (!v) wake(); }
/* 0 is the moment of the collision, so say before and after in words and skip the minus sign */
function clockText(t) { const n = fmt(Math.abs(t)) + ' ns', w = t < -0.049 ? 'to collision' : t < 0.25 ? '' : 'after collision'; $('clock').replaceChildren(w ? n + ' ' : 'Collision', w ? el('small', '', w) : ''); $('tl').setAttribute('aria-valuetext', w ? `${n} ${w}` : 'Collision'); }
function setT(t) {
  T = t; $('tl').value = t; clockText(t); playName(); S?.setTime(t); const d = t * P.C, n = cur?.kind === 'nano' ? cur.npv : cur?.vtx.length || 0, mu = cur?.mu.some(m => m.pt > 3);
  $('cap').textContent = t < 0 ? `Two bunches of protons approach, ${fmt(-2 * d)} m apart` : t < 0.6 ? `They cross. ${n} collision${n === 1 ? '' : 's'} in the same instant` : t < 4.3 ? `${fmt(d)} m out: the tracker measures how each path bends` : t < 6.2 ? `${fmt(d)} m out: electrons and photons stop in the crystals` : t < 10 ? `${fmt(d)} m out: hadrons stop in the brass` : t < 13 ? `${fmt(d)} m out: ${mu ? 'only muons get through the magnet' : 'nothing else gets this far'}` : t < 34 ? (mu ? `${fmt(d)} m of flight: muons bend back in the iron and light up the chambers` : 'No high-momentum muon to follow. The rest was absorbed') : 'Everything has stopped or left CMS';
}
let last = performance.now(), stageSeen = true;
function frame(now) {
  const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now; requestAnimationFrame(frame); if (F.busy) return; below(now / 1000, dt); if (!stageSeen || !ready) return;
  if (Z.on) zoomStep(dt); else if (playing) {
    const a = T; let b = T + dt * speed * (T < 0 ? 7 : T < 4.5 ? 1.7 : 4.2);
    if (a < 0 && b >= 0 && S && !dived) { setT(0); enter(); } else { if (b >= T1) b = T1; setT(b); if (b >= T1) setPlay(false); }
  }
  if (playing && !calm && now - woke > 2600 && $('card').hidden && $('opts').hidden) $('stage').classList.add('quiet'); drawPlay($('playc'), { t: T, t0: T0, t1: T1, u: Z.on ? (Z.phase === 'in' ? Z.u : Z.phase === 'out' ? 1 : 0) : -1, state: $('play').dataset.s, now: calm ? 0 : now / 1000, hot: B.over }); S?.render(dt, document.hidden ? 0 : raw);
}

/* ---------- below the 3D view ---------- */
const LO = P.CUT.mZ - P.CUT.window, HI = P.CUT.mZ + P.CUT.window, NAMES = ['Trigger', 'Tight ID', 'Isolation', 'pT and η', 'Opposite charge', 'Mass window', 'Jet veto'], seen = {}, B = { ps: 0, plain: false, auto: true, goal: null, ft: -1, pt: -1, lay: null, play: null, evs: [], items: [], hotF: null, hotP: null, order: [] };
const PT = ['For each particle, the file holds only its momentum, direction, charge and a few quality numbers. There are no curves in it, and no picture.', 'Those few numbers are enough to redraw each path. The magnetic field bends a muon by a known amount, so its curve, its hits and the mass of the pair all follow from them.', 'Nobody saw this part. Quarks and gluons never reach a detector, so the picture comes from the theory. Only the outgoing directions and the mass tie it to this event.'];
function below(now, dt) {
  if (seen.peel && cur) { if (B.goal !== null) { const d = B.goal - B.ps; B.ps += Math.sign(d) * Math.min(Math.abs(d), dt * 0.9); if (Math.abs(d) < 0.005) B.goal = null; } else if (B.auto && !calm) { B.hold = (B.hold || 0) + dt; if (B.hold > 2.6) { B.hold = 0; if (B.ps < 1.99) B.goal = Math.round(B.ps) + 1; else B.auto = false; } }
    $('ps').value = B.ps; const k = Math.round(B.ps); if (B.k !== k) { B.k = k; $('pt').textContent = PT[k]; press($('stops'), $('stops').children[k]); } if (B.goal !== null || B.ps > 1 || below.dirty || B.last !== B.ps) peel($('peel'), B.ps, now, cur, cur.lens, cham); B.last = B.ps; }
  if (seen.fun && B.items.length && B.ft < 11) { B.ft = calm ? 11 : B.ft + dt * 1.25; drawFun(); }
  if (seen.pk && B.evs.length && B.pt < 6.5) { B.pt = calm ? 7 : B.pt + dt; drawPk(); }
  if (below.dirty) { below.dirty = false; if (seen.pk) drawPk(); }
}
function drawFun() { if (!$('fun').clientWidth || !B.items.length) return; if (!B.lay || B.lay.w !== $('fun').clientWidth) B.lay = funnelLayout($('fun'), B.items, NAMES); funnel($('fun'), B.lay, B.items, NAMES, B.ft, B.hotF); }
function drawPk() { if (!$('pk').clientWidth) return; if (!B.play || B.play.w !== $('pk').clientWidth || B.play.h !== $('pk').clientHeight) B.play = peakLayout($('pk'), B.evs, LO, HI); peak($('pk'), B.play, B.evs, B.pt, B.hotP, cur); }
const label = i => { const e = nano[i], r = runs[i]; return r.pass ? `Event ${e.event}: ${fmt(r.m, 2)} GeV, muons of ${fmt(e.mu[0].pt, 0)} and ${fmt(e.mu[1].pt, 0)} GeV` : `Event ${e.event}: removed by ${NAMES[r.failAt]}${r.steps[r.failAt].val ? ', ' + r.steps[r.failAt].val : ''}`; };
function hover(c, list, where, key, out, draw) { const find = e => { let b = 18, h = null; for (const q of list()) { const p = where(q), d = p ? Math.hypot(p[0] - e.offsetX, p[1] - e.offsetY) - (p[2] || 0) : 1e9; if (d < b) { b = d; h = q; } } return h; }; c.onpointermove = e => { const h = find(e); if (h !== B[key]) { B[key] = h; $(out).textContent = h ? label(h.i) : ''; draw(); } }; c.onpointerleave = () => { B[key] = null; $(out).textContent = ''; draw(); }; c.onclick = e => { const h = find(e); if (h) visit(h.i); }; }
hover($('fun'), () => B.items, q => q.pos?.[q.failAt < 0 ? 7 : q.failAt + 1], 'hotF', 'fsay', drawFun); hover($('pk'), () => B.evs, q => q.x && [q.x, q.y, q.r], 'hotP', 'psay', drawPk);
$('ps').oninput = () => { B.auto = false; B.goal = null; B.ps = +$('ps').value; }; $('stops').onclick = e => { const b = e.target.closest('button'); if (b) { B.auto = false; B.goal = +b.dataset.p; if (calm) { B.ps = B.goal; B.goal = null; } } }; $('again').onclick = () => { B.pt = -0.2; };
const io = new IntersectionObserver(l => l.forEach(x => { if (x.target.id === 'stage') stageSeen = x.isIntersecting; else seen[x.target.id] = x.isIntersecting; below.dirty = true; }), { threshold: 0.12 }); for (const i of ['stage', 'peel', 'fun', 'pk']) io.observe($(i));
/* the page changes colour on the way in: iron, brass, crystal, quark */
const bands = [...document.querySelectorAll('[data-tint]')]; function tint() { const m = innerHeight * 0.55, b = bands.filter(s => s.getBoundingClientRect().top < m).pop() || bands[0]; document.body.style.backgroundColor = b.dataset.tint; $('bg').style.transform = calm ? '' : `rotate(${(scrollY * 0.004).toFixed(2)}deg)`; } addEventListener('scroll', tint, { passive: true }); tint();

/* ---------- the simulation, tucked away ---------- */
const NB = 60, W = 2 * P.CUT.window / NB, keys = Object.keys(P.PROC), stats = {}, bin = m => Math.floor((m - LO) / W); keys.forEach(k => stats[k] = { n: 0, h: new Float64Array(NB), left: new Float64Array(7) }); let logY = true, hv = -1;
function simulate(N) { for (const k of keys) { const s = stats[k]; for (let i = 0; i < (k === 'DY' ? 8 * N : N); i++) { const r = P.evaluate(P.genEvent(k, 777001 + (+$('seed').value || 0), s.n++)); for (let j = 0; j < 7; j++) if (r.failAt < 0 || r.failAt > j) s.left[j]++; if (r.pass) { const b = bin(r.m); if (b >= 0 && b < NB) s.h[b]++; } } } cutflow(); drawHist(); }
const wt = k => P.PROC[k].sig * 1000 / stats[k].n;                         // each simulated event counts as this many in 1 fb⁻¹
function cutflow() {
  const tb = $('cf'), names = ['Trigger', 'Tight ID', 'Isolation', 'pT and η', 'Opposite charge', 'Mass window', 'Jet veto'], head = el('tr'); ['Events left after', ...names].forEach(n => head.append(el('th', '', n))); tb.replaceChildren(head); const tot = new Float64Array(7), sig = stats.DY.left.map(x => x * wt('DY'));
  for (const k of keys) { const r = el('tr'), a = el('td', '', P.PROC[k].name); a.style.color = P.PROC[k].color; r.append(a); for (let j = 0; j < 7; j++) { const v = stats[k].left[j] * wt(k); tot[j] += v; r.append(el('td', '', big(v))); } tb.append(r); }
  const r = el('tr'); r.append(el('th', '', 'Share that is Z/γ* → μμ')); for (let j = 0; j < 7; j++) r.append(el('td', '', (100 * sig[j] / tot[j]).toFixed(2) + '%')); tb.append(r);
  $('cfnote').textContent = `Scaled to 1 fb⁻¹ of 13 TeV data, from ${stats.DY.n.toLocaleString('en')} toy Z/γ* events and ${stats.TT.n.toLocaleString('en')} of each background. Taus, W + jets and QCD are not simulated, so the real background is larger than this.`;
}
function drawHist() {
  const c = $('hist'); if (!c.clientWidth || !stats.DY.n) return; const [g, w, h] = fit(c), L = 58, R = 10, Tp = 12, Bt = 42, X = m => L + (m - LO) / (NB * W) * (w - L - R), sums = Array.from({ length: NB }, (_, i) => keys.reduce((a, k) => a + stats[k].h[i] * wt(k), 0)), top = Math.max(1, ...sums), lo = logY ? 0.5 : 0, hi = logY ? top * 3 : top * 1.12, Y = v => h - Bt - (logY ? Math.log(Math.max(v, lo) / lo) / Math.log(hi / lo) : v / hi) * (h - Bt - Tp);
  g.font = '14px Barlow, sans-serif'; g.strokeStyle = '#ffffff24'; g.fillStyle = '#d5e6da'; g.textAlign = 'right'; const tick = []; if (logY) for (let e = 0; 10 ** e < hi; e++) tick.push(10 ** e); else { const s = 10 ** Math.floor(Math.log10(hi)), k = hi / s < 2.5 ? s / 2 : hi / s < 5 ? s : 2 * s; for (let v = 0; v < hi; v += k) tick.push(v); }
  for (const v of tick) { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(w - R, Y(v)); g.stroke(); g.fillText(v >= 1000 ? (v / 1000).toLocaleString('en') + 'k' : v, L - 6, Y(v) + 4); } g.textAlign = 'center'; for (let m = 70; m <= 120; m += 10) g.fillText(m, X(m), h - 22); g.fillText('mass of the muon pair (GeV)', L + (w - L - R) / 2, h - 4); g.save(); g.translate(12, (h - Bt) / 2); g.rotate(-Math.PI / 2); g.fillText('events per GeV', 0, 0); g.restore();
  const base = new Float64Array(NB); for (const k of ['ZZ', 'WZ', 'TW', 'WW', 'TT', 'DY']) { g.fillStyle = P.PROC[k].color; for (let i = 0; i < NB; i++) { const v = stats[k].h[i] * wt(k); if (v <= 0) continue; const y0 = Y(base[i]), y1 = Y(base[i] + v); base[i] += v; g.fillRect(X(LO + i * W), y1, (w - L - R) / NB + 0.4, Math.max(0, y0 - y1)); } }
  if (hv >= 0) { g.fillStyle = '#ffffff30'; g.fillRect(X(LO + hv * W), Tp, (w - L - R) / NB, h - Bt - Tp); $('hread').textContent = `${(LO + hv * W).toFixed(1)} to ${(LO + hv * W + W).toFixed(1)} GeV: ` + keys.map(k => `${P.PROC[k].name} ${big(stats[k].h[hv] * wt(k))}`).join(', '); }
}
$('hkey').replaceChildren(...keys.map(k => { const s = el('span'), i = el('i'); i.style.background = P.PROC[k].color; s.append(i, P.PROC[k].name); return s; }));
$('simd').ontoggle = () => { if ($('simd').open) { if (!stats.DY.n) simulate(4000); else drawHist(); } }; $('more').onclick = () => simulate(4000); $('log').onclick = () => { logY = !logY; $('log').setAttribute('aria-pressed', logY); drawHist(); }; $('hist').onpointermove = e => { const i = Math.floor((e.offsetX - 58) / ($('hist').clientWidth - 68) * NB); hv = i >= 0 && i < NB ? i : -1; drawHist(); }; $('hist').onpointerleave = () => { hv = -1; $('hread').textContent = ''; drawHist(); };

/* ---------- saving files ---------- */
let saver = null; window.claude?.use?.('downloads').then(d => { saver = d; }).catch(() => {});
async function save(name, data, msg, type = 'text/plain') { try { if (saver) await saver.save({ filename: name, data }); else { const a = el('a'), u = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); } msg.textContent = 'Saved ' + name; } catch (e) { msg.textContent = 'Not saved.'; } }

/* ---------- controls ---------- */
for (const [k, v] of [['MIX', 'All of them, in their real proportions'], ...keys.map(k => [k, P.PROC[k].name])]) $('proc').append(new Option(v, k)); $('proc').value = 'DY';
const box = (host, items, fn) => host.append(...items.map(([k, n, c]) => { const l = el('label'), i = el('input'); i.type = 'checkbox'; i.checked = true; i.id = k; i.onchange = () => fn(k, i.checked); l.append(i); if (c) { const s = el('i'); s.style.background = c; l.append(s); } l.append(n); return l; }));
box($('show'), [['muons', 'Muons', COL.mu], ['electrons', 'Electrons', COL.e], ['hits', 'Lit chambers', COL.mu], ['silicon', 'Silicon hits', '#ffffff'], ['jets', 'Jets', COL.jet], ['met', 'Missing pT', COL.met], ['ecal', 'ECAL energy', COL.ecal], ['hcal', 'HCAL energy', COL.hcal], ['showers', 'Showers', '#baffd2'], ['heads', 'Glow', '#ffffff'], ['hadrons', 'Other tracks', COL.had], ['pileup', 'Pileup tracks', COL.pu]], (k, v) => S?.show(k, v));
box($('lay'), [['d-tracker', 'Tracker'], ['d-ecal', 'ECAL'], ['d-hcal', 'HCAL'], ['d-solenoid', 'Solenoid'], ['d-yoke', 'Iron yoke'], ['d-chambers', 'Muon chambers'], ['d-pipe', 'Beam pipe'], ['d-labels', 'Labels']], (k, v) => k === 'd-labels' ? S?.labels(v) : S?.layer(k.slice(2), v));
function setSrc(s, open = true) { src = s; press($('src'), $('src').querySelector(`[data-s=${s}]`)); $('film').hidden = s !== 'nano'; $('shoot').hidden = s !== 'sim'; if (open) { if (s === 'sim') openSim(simN); else if (nano.length) openNano(0); } }
$('src').onclick = e => e.target.dataset.s && setSrc(e.target.dataset.s); $('fire').onclick = () => openSim(simN + 1); $('proc').onchange = $('seed').onchange = () => openSim(0); $('pu').oninput = () => { $('puV').textContent = $('pu').value; }; $('pu').onchange = () => openSim(simN);
$('play').onclick = () => { if (!playing && T >= T1 && !Z.on) { inspect(null); start(); } else { if (!playing) inspect(null); setPlay(!playing); } }; $('tl').oninput = () => { setPlay(false); if (Z.on) { if (Z.phase === 'in') zoomTo(+$('tl').value); } else setT(+$('tl').value); }; $('play').onpointerenter = () => { B.over = true; }; $('play').onpointerleave = () => { B.over = false; }; $('next').onclick = () => next(1); $('prev').onclick = () => next(-1); $('skip').onclick = () => { leave(); setT(0.01); setPlay(true); };
$('speed').onclick = () => { speed = { 1: 2, 2: 0.25, 0.25: 0.5, 0.5: 1 }[speed]; $('speed').textContent = speed + '×'; }; $('miss').oninput = () => { S.Q.miss(+$('miss').value); missText(); zoomTo(Z.u); };
$('views').onclick = e => { const v = +e.target.dataset.v; if (v === 9) return enter(); if (v) { S?.view(v); if (v === 5) { if (T > 25 || T < 0) setT(0); inspect(null); setPlay(true); } } };
$('mode').onclick = e => { if (e.target.dataset.m) { press($('mode'), e.target); S?.mode(e.target.dataset.m); } }; $('op').oninput = () => { $('opV').textContent = $('op').value + '%'; S?.opacity($('op').value / 100); };
$('cutb').onclick = () => $('cutbox').classList.toggle('open'); const opts = v => { $('opts').hidden = !v; $('optb').setAttribute('aria-expanded', v); }; $('optb').onclick = () => opts($('opts').hidden); $('ox').onclick = () => opts(false); $('cx').onclick = () => inspect(null); $('cz').onclick = () => { setPlay(false); if (T < T1 && $('cz').textContent.includes('shower')) setT(T1); S?.closer(); };
/* ---------- the mass ruler: point at a dot to preview it, click to open it. No need to hit the dot exactly, the nearest one is taken ---------- */
const R = { hot: null, dots: [], view: 'kept' }, slim = matchMedia('(max-width:900px)'), touchy = matchMedia('(pointer:coarse)').matches;
function drawRuler() { const c = $('ruler'); if (!c.clientWidth || !nano.length) return; const now = cur?.kind === 'nano' ? cur.n : -1; R.dots = B.plain ? ruler(c, [], B.items.map(q => ({ i: q.i, failAt: q.group })), GROUP, LO, HI, 'gone', R.hot, now, '#ffcf8a') : ruler(c, B.evs, B.items, NAMES, LO, HI, slim.matches ? R.view : '', R.hot, now); }
function peekAt(i) {
  if (i === R.hot) return; R.hot = i; drawRuler(); const p = $('peek'), q = R.dots.find(d => d.i === i); p.hidden = !q; if (!q) return; const e = nano[i], r = runs[i], c = $('pkc'), k = Math.min(2, devicePixelRatio || 1); c.width = 182 * k; c.height = 118 * k; const g = c.getContext('2d'); g.scale(k, k); trail(g, e, 182, 118, 1.25, r.pass || B.plain);
  $('pkm').className = 'num' + (r.pass || B.plain ? '' : ' no'); $('pkm').textContent = B.plain ? GROUP[group(e)] : r.pass ? `${fmt(r.m)} GeV` : NAMES[r.failAt]; const act = cur?.kind === 'nano' && cur.n === i ? 'Showing now' : touchy ? 'Let go to open' : 'Click to open'; $('pkt').textContent = (B.plain ? holds(e) + '. ' : r.pass ? '' : 'Removed by this cut. ') + act;
  const w = $('film').clientWidth, top = $('ruler').offsetTop, x = Math.max(0, Math.min(w - 186, q.x - 93)); p.style.setProperty('--s', `${Math.max(8, Math.min(172, q.x - x - 3))}px`); p.style.transform = `translate(${x}px,${top + q.y - p.offsetHeight - 18}px)`;
}
{ const c = $('ruler'), near = e => { let b = e.pointerType === 'mouse' ? 34 : 70, h = null; for (const d of R.dots) { const u = Math.hypot(d.x - e.offsetX, (d.y - e.offsetY) * 0.8); if (u < b) { b = u; h = d.i; } } return h; }; let down = false;
  c.onpointermove = e => peekAt(near(e)); c.onpointerdown = e => { down = true; peekAt(near(e)); }; c.onpointerup = e => { const i = near(e); if (down && i !== null && !e.button) { openNano(i); if (e.pointerType !== 'mouse') peekAt(null); else { R.hot = null; peekAt(i); } } down = false; }; c.onpointerleave = c.onpointercancel = () => { down = false; peekAt(null); };
  c.onkeydown = e => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); next(d); } };
  $('rv').onclick = e => { if (e.target.dataset.r) { R.view = e.target.dataset.r; press($('rv'), e.target); drawRuler(); } }; }
$('xj').onclick = () => { const { lens: a, legs: b, ...rest } = cur, bare = l => l.map(({ part, path2, ...x }) => x); save(`cms-event-${cur.event || 'sim-' + (cur.n + 1)}.json`, JSON.stringify({ format: 'cms-replay/1', illustrative: cur.kind === 'sim', event: { ...rest, mu: bare(rest.mu), el: bare(rest.el) }, selection: { pass: res.pass, steps: res.steps, mass: res.m } }, null, 1), $('xmsg')); };
$('xp').onclick = async () => S && save('cms-event.png', await S.capture(), $('xmsg')); $('xh').onclick = () => save('z-masses.csv', ['event,mass_GeV', ...B.evs.map(q => `${q.e.event},${q.m.toFixed(3)}`)].join('\n'), $('psay'));
$('getpy').onclick = async () => save('export_events.py', await get('tools/export_events.txt', 'text'), $('pymsg')); $('copypy').onclick = async () => { try { await navigator.clipboard.writeText(await get('tools/export_events.txt', 'text')); $('pymsg').textContent = 'Copied. Paste it into export_events.py'; } catch { $('pymsg').textContent = 'Copy was blocked. Use Save instead.'; } };

/* ---------- the real events ---------- */
const GROUP = ['2+ muons', '1 muon', 'Electrons', 'Photons', 'Jets', 'Nothing big'], group = e => e.mu.length > 1 ? 0 : e.mu.length ? 1 : e.el.length ? 2 : e.neutrals.length ? 3 : e.cones.some(j => j[0] > 30) ? 4 : 5;
function setNano(j) {
  if (!Array.isArray(j.events) || !j.events.length) throw Error('it has no events');
  const all = j.events.map(fromNano).map(e => ({ e, r: P.evaluate(e) })), rank = x => x.r.pass ? -1 : x.r.failAt; all.sort((a, b) => rank(a) - rank(b)); nano = all.map((x, i) => Object.assign(x.e, { n: i })); runs = all.map(x => x.r);
  B.items = runs.map((r, i) => ({ i, failAt: r.failAt, d: ((i * 0.618) % 1) * 1.6 })); B.evs = runs.map((r, i) => ({ i, m: r.m, e: nano[i] })).filter((q, i) => runs[i].pass).map((q, i) => ({ ...q, d: ((i * 0.618) % 1) * 4.6 })); B.lay = B.play = null; B.ft = B.pt = -1;
  const n = B.evs.length, near = B.evs.filter(q => Math.abs(q.m - P.MZ) < 5).length; $('fh').textContent = `${nano.length} collisions, seven cuts`; $('ph').textContent = n ? `${n} survivors make a Z` : 'No survivors this time'; $('plead').textContent = n ? `Every ball is a real collision that passed all the cuts, dropped at the mass of its two muons. ${near} of the ${n} land within 5 GeV of the Z. That is enough to see the peak, but far too few to measure it.` : 'None of these events pass every cut.';
  B.plain = !n; B.items.forEach(q => { q.group = group(nano[q.i]); });
  B.order = B.plain ? nano.map((e, i) => i).sort((a, b) => (nano[a].idx ?? a) - (nano[b].idx ?? b)) : [...B.evs].sort((a, b) => a.m - b.m).map(q => q.i).concat(B.items.filter(q => q.failAt >= 0).map(q => q.i)); $('ruler').setAttribute('aria-valuemax', nano.length); $('rv').children[0].textContent = `${n} kept`; $('rv').children[1].textContent = `${nano.length - n} removed`; $('rv').hidden = B.plain; $('rsay').textContent = slim.matches ? 'Slide along the dots, let go to open one' : B.plain ? 'No Z → μμ here, so they are grouped by what they hold.' : `${n} kept, each at its mass. ${nano.length - n} removed, by cut. Click a dot to open it.`; R.hot = null; drawRuler(); paintBg();
}
const paintBg = () => backdrop($('bg'), B.evs.slice(0, 60).map(q => q.e), cham);
async function loadNano(f) { try { setNano(JSON.parse(await f.text())); $('pymsg').textContent = `Opened. ${B.evs.length} of ${nano.length} pass every cut.`; visit(0); } catch (e) { $('pymsg').textContent = 'Could not read that file: ' + e.message; } }
/* ---------- your own .root file: opened from the disk, read here, never uploaded ---------- */
const N = 200, say = (t, bad) => { $('note').hidden = !t; $('note').className = 'hud box' + (bad ? ' bad' : ''); $('notet').textContent = t || ''; }, nice = x => x.toLocaleString('en');
const FITS = { all: () => true, mu2: e => e.mu.length > 1, z: e => P.evaluate(fromNano(e, 0)).pass };
const best = () => { let b = 0, s = -1; nano.forEach((e, i) => { const r = runs[i], v = r.pass ? 1e6 - Math.abs(r.m - P.MZ) : (e.mu.length > 1 ? 1e4 : 0) + 100 * Math.min(9, e.mu.length + e.el.length + e.neutrals.length) + Math.min(99, e.jets[0]?.[0] || 0); if (v > s) { s = v; b = i; } }); return b; };
async function busy(fn) { if (F.busy) return; F.busy = true; $('film').classList.add('busy'); setPlay(false); wake(); try { await fn(); } catch (e) { console.warn(e); say(e.message || 'Something went wrong while reading that file.', true); } F.busy = false; $('film').classList.remove('busy'); }
async function batch(from, open) {
  const r = F.root, k = $('rf').value, got = await r.next(from, N, FITS[k], (at, n) => say(`Reading ${r.name}. Looked at ${nice(at)} of ${nice(r.n)} collisions, found ${n}.`));
  F.at = got.at; if (!got.events.length) { say(got.at >= r.n ? 'No more collisions like that in this file.' : `None in the ${nice(got.at - from)} collisions just checked. Press Next ${N} to keep looking.`, true); tools(); return false; }
  setSrc('nano', false); setNano({ events: got.events }); tools(); const a = got.events[0].idx + 1, z = got.events[got.events.length - 1].idx + 1; $('fname').textContent = `${r.name}: ${k === 'all' ? `collisions ${nice(a)} to ${nice(z)} of ${nice(r.n)}` : `${got.events.length} that fit, from ${nice(a)} to ${nice(z)} of ${nice(r.n)}`}`;
  const i = open === undefined ? best() : nano.findIndex(e => e.idx === open); say(r.missing.length ? `This file has no ${r.missing.join(' or ')}, so that cut lets everything through.` : ''); visit(Math.max(0, i)); return true;
}
function tools() { const on = !!F.root; $('rf').hidden = $('rmore').hidden = $('rhome').hidden = $('fname').hidden = !on; $('rmore').disabled = on && F.at >= F.root.n; }
const loadRoot = f => busy(async () => { say(`Opening ${f.name}`); const { openRoot } = await import('./rootfile.js'), was = F.root; try { F.root = await openRoot(f); $('rf').value = 'all'; if (!await batch(0)) F.root = was; } catch (e) { F.root = was; throw e; } });
const load = f => { if (!f) return; if (/\.json$/i.test(f.name)) { F.root = null; tools(); loadNano(f); } else loadRoot(f); };
$('rootfile').onchange = e => { load(e.target.files[0]); e.target.value = ''; }; $('nanofile').onchange = e => { load(e.target.files[0]); e.target.value = ''; }; $('notex').onclick = () => say('');
$('rf').onchange = () => busy(() => batch(0)); $('rmore').onclick = () => busy(() => batch(F.at)); $('rhome').onclick = () => { F.root = null; tools(); say(''); setNano(F.home); visit(best()); };
/* find one event by its number. It looks at what is on the page first, then through the whole file */
$('find').onsubmit = e => { e.preventDefault(); const q = ($('fq').value.match(/\d+/g) || []).map(x => x.replace(/^0+(?=\d)/, '')); if (!q.length) return say('Type an event number, or run:lumi:event.', true); const event = q[q.length - 1], run = q.length > 1 ? +q[0] : 0, ls = q.length > 2 ? +q[1] : 0, i = nano.findIndex(x => x.event === event && (!run || x.run === run)); $('fq').blur();
  if (i >= 0) { say(''); return visit(i); } if (!F.root) return say(`Event ${event} is not in this set. Open the .root file it belongs to and search again.`, true);
  busy(async () => { const r = F.root, k = await r.find({ event, run, ls }, at => say(`Searching ${r.name}: ${nice(at)} of ${nice(r.n)}`)); if (k < 0) return say(`Event ${event} is not in ${r.name}.`, true); $('rf').value = 'all'; await batch(k, k); }); };
let drag = 0; const files = e => e.dataTransfer?.types?.includes('Files'); addEventListener('dragenter', e => { if (files(e)) { drag++; $('drop').hidden = false; } }); addEventListener('dragleave', () => { if (drag && !--drag) $('drop').hidden = true; }); addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); drag = 0; $('drop').hidden = true; load(e.dataTransfer?.files[0]); });
addEventListener('keydown', e => { if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox' || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase(); if (k === ' ') { if (/BUTTON|SUMMARY/.test(e.target.tagName) || e.target.type === 'checkbox' || !stageSeen) return; e.preventDefault(); $('play').click(); } else if (k === 'escape') { inspect(null); opts(false); } else if (k === 'n') next(); else if (k === 'p') next(-1); else if (k >= '1' && k <= '5') { leave(); S?.view(+k); } else if (k === 'z') enter(); else if (k === 'l') $('d-labels').click(); });

/* ---------- begin ---------- */
const saved = window.claude?.hot?.data || {}; window.claude?.hot?.snapshot?.(() => ({ src, ev: cur?.kind === 'nano' ? cur.n : 0, seed: $('seed').value, proc: $('proc').value, pu: $('pu').value, simN, dived })); for (const k of ['seed', 'proc', 'pu']) if (saved[k] !== undefined) $(k).value = saved[k]; $('puV').textContent = $('pu').value; simN = saved.simN || 0; dived = !!saved.dived;
(async () => {
  try { const { createScene } = await import('./scene.js'); ({ story, missName, explain } = await import('./quantum.js')); S = createScene($('stage')); window.__S = S; S.whenSlow(() => { $('gfx').checked = false; $('gfxn').textContent = 'Switched to the light version because this device was struggling.'; }); $('gfx').onchange = () => { S.rich($('gfx').checked); $('gfxn').textContent = ''; }; } catch (e) { console.error(e); const p = el('p', '', 'The 3D view needs WebGL, which this browser has not switched on. Everything below still works.'); p.style.cssText = 'position:absolute;top:45%;left:10%;right:10%;margin:auto;text-align:center'; $('stage').append(p); }
  const [ch, mo, ev] = await Promise.allSettled([get('data/chambers.json'), get('data/modules.json'), get('data/nano2016G.json')]);
  if (ch.value) { S?.setChambers(ch.value); cham = ch.value.filter(a => { let z = 0; for (let i = 0; i < 8; i++) z += a[3 + i * 3] / 800; return a[0] === 0 && Math.abs(z) < 1; }).map(a => { const p = Array.from({ length: 8 }, (_, i) => [a[1 + i * 3] / 100, a[2 + i * 3] / 100]), mx = p.reduce((t, q) => t + q[0], 0) / 8, my = p.reduce((t, q) => t + q[1], 0) / 8, u = []; for (const q of p) if (!u.some(v => Math.hypot(v[0] - q[0], v[1] - q[1]) < 0.02)) u.push(q); return u.sort((m, n) => Math.atan2(m[1] - my, m[0] - mx) - Math.atan2(n[1] - my, n[0] - mx)); }); }
  if (mo.value) S?.setModules(mo.value); ready = true; last = performance.now();
  try { F.home = ev.value; setNano(ev.value); } catch (e) { $('sub').textContent = 'The real events could not be loaded.'; }
  if (saved.src === 'sim' || !nano.length) setSrc('sim'); else { let i = saved.ev; if (!(i < nano.length)) { i = B.evs.length ? B.evs.reduce((a, q) => Math.abs(q.m - P.MZ) + (Math.max(...q.e.mu.slice(0, 2).map(m => Math.abs(m.eta))) > 1 ? 9 : 0) < Math.abs(a.m - P.MZ) + (Math.max(...a.e.mu.slice(0, 2).map(m => Math.abs(m.eta))) > 1 ? 9 : 0) ? q : a).i : 0; } openNano(i); }
})();
requestAnimationFrame(frame);
const foot = document.querySelector('.foot'), fo = new ResizeObserver(() => $('stage').style.setProperty('--fh', `${foot.offsetHeight - 38}px`)); fo.observe(foot);
const ro = new ResizeObserver(() => { S?.resize(); B.lay = B.play = null; drawFun(); drawPk(); drawHist(); drawRuler(); below.dirty = true; if (nano.length) paintBg(); }); for (const i of ['stage', 'fun', 'pk', 'hist', 'peel', 'ruler']) ro.observe($(i)); document.fonts?.ready.then(() => { drawRuler(); drawFun(); drawPk(); below.dirty = true; });
window.__t = { setT: t => { leave(); setPlay(false); setT(t); }, zoom: u => { enter(); setPlay(false); Z.phase = 'in'; S.dive(1); $('fade').style.opacity = 0; $('zoomn').textContent = ''; zoomTo(u); }, cur: () => cur, res: () => res, B, dived: () => dived, z: () => Z.on };
