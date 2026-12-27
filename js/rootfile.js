/* Reads a CMS NanoAOD .root file in the browser, straight from the user's disk. Nothing is sent anywhere.
   JSROOT does the reading. This file picks the columns and turns each entry into the same shape as data/nano2016G.json. */
const MU = ['pt', 'eta', 'phi', 'charge', 'tightId', 'pfRelIso04_all'], EL = ['pt', 'eta', 'phi', 'charge'], JET = ['pt', 'eta', 'phi', 'jetId'], PHO = ['pt', 'eta', 'phi', 'cutBased', 'electronVeto'];
const MET = ['MET', 'PFMET', 'PuppiMET'], TRIG = [['HLT_IsoMu24', 'HLT_IsoTkMu24'], ['HLT_IsoMu27'], ['HLT_IsoMu20', 'HLT_IsoTkMu20']];
const YEARS = [[272007, 284044, 2016], [246908, 260627, 2015], [294927, 306462, 2017], [314472, 325175, 2018], [355100, 362760, 2022], [366442, 372415, 2023], [378981, 386951, 2024]];
export const yearOf = run => YEARS.find(([a, b]) => run >= a && run <= b)?.[2];
const rest = () => new Promise(r => setTimeout(r));                          // let the page breathe between batches

export async function openRoot(file, only) {
  const { openFile, TSelector, treeProcess } = await import('../lib/jsroot-read.js');
  let f, t; try { f = await openFile(file); } catch { f = null; } if (!f?.fKeys) throw Error('This does not look like a ROOT file, or it is damaged.');
  try { t = await f.readObject('Events'); } catch { t = null; }
  /* files written by RDataFrame Snapshot store RVec<T>. On disk that is the same as vector<T>, which JSROOT knows */
  for (const b of t?.fBranches?.arr || []) if (/RVec</.test(b.fClassName || '')) b.fClassName = b.fClassName.replace(/(ROOT::VecOps::|ROOT::)?RVec</, 'vector<').replace(/, *ROOT::Detail.*/, '>').replace('Int_t', 'int').replace('Float_t', 'float').replace('Bool_t', 'bool');
  if (!t?.fBranches) throw Error('This ROOT file has no "Events" tree, so it is not NanoAOD.');
  const have = new Set(t.fBranches.arr.map(b => b.fName)), n = Number(t.fEntries), pick = (p, l) => l.map(x => `${p}_${x}`).filter(b => have.has(b));
  if (![...'Muon Electron Jet Photon'.split(' ')].some(k => have.has(k + '_pt'))) throw Error([...have].some(b => /^(pat|reco|edm)/.test(b)) ? 'This looks like MiniAOD or AOD. Only NanoAOD can be opened here.' : 'This file has no NanoAOD columns such as Muon_pt.');
  if (!n) throw Error('This file has no events in it.');
  const met = MET.find(m => have.has(m + '_pt')), trig = (TRIG.find(l => l.some(b => have.has(b))) || []).filter(b => have.has(b)), mc = have.has('nGenPart') || have.has('GenPart_pt') || have.has('genWeight');
  const cols = [...['run', 'luminosityBlock', 'event', 'PV_x', 'PV_y', 'PV_z', 'PV_npvs'].filter(b => have.has(b)), ...pick('Muon', MU), ...pick('Electron', EL), ...pick('Jet', JET), ...pick('Photon', PHO), ...(met ? [met + '_pt', met + '_phi'] : []), ...trig];
  const run = (branches, first, count, each) => { const s = new TSelector(); branches.forEach(b => s.addBranch(b)); let i = first, over = false; s.Process = function () { if (over) return; if (each(this.tgtobj, i++) === false) { over = true; this.Abort(); } }; return treeProcess(t, s, { firstentry: first, numentries: Math.min(count, n - first) }); };
  const num = (o, k, d = 0) => o[k] === undefined ? d : Number(o[k]), at = (o, k, i, d) => o[k] === undefined ? d : Number(o[k][i]);
  const shape = (o, idx) => {
    const list = (p, min, fn) => { const a = o[p + '_pt'], out = []; if (a) for (let i = 0; i < a.length; i++) if (a[i] > min) { const r = fn(i); if (r) out.push(r); } return out; }, dir = (p, i) => [at(o, p + '_pt', i, 0), at(o, p + '_eta', i, 0), at(o, p + '_phi', i, 0)];
    return { idx, run: num(o, 'run'), ls: num(o, 'luminosityBlock'), event: String(o.event ?? idx), npv: num(o, 'PV_npvs', 1), pv: ['x', 'y', 'z'].map(k => num(o, 'PV_' + k) / 100), hlt: trig.filter(b => o[b]), met: met ? [num(o, met + '_pt'), num(o, met + '_phi')] : [0, 0], mc,
      mu: list('Muon', 3, i => [...dir('Muon', i), at(o, 'Muon_charge', i, 1), at(o, 'Muon_tightId', i, 1) ? 1 : 0, at(o, 'Muon_pfRelIso04_all', i, 0)]), el: list('Electron', 7, i => [...dir('Electron', i), at(o, 'Electron_charge', i, 1)]),
      jet: list('Jet', 20, i => at(o, 'Jet_jetId', i, 2) & 2 ? dir('Jet', i) : null), pho: list('Photon', 10, i => at(o, 'Photon_cutBased', i, 1) >= 1 && at(o, 'Photon_electronVeto', i, 1) ? dir('Photon', i) : null) };
  };
  return {
    name: file.name, n, mc, trig, missing: ['Muon_tightId', 'Muon_pfRelIso04_all'].filter(b => have.has('Muon_pt') && !have.has(b)),
    /* the next events that fit, starting at entry "from". Gives up after a few seconds so the page never hangs */
    async next(from, want, fits, tell) { const out = [], t0 = performance.now(); let at = from, size = want === 200 && fits.length === 0 ? 400 : 5000, stop = false; while (at < n && !stop) { const a = at; let end = Math.min(n, a + size); await run(cols, a, size, (o, i) => { const e = shape(o, i); if (fits(e)) out.push(e); if (out.length >= want) { end = i + 1; return false; } }); at = end; stop = out.length >= want || performance.now() - t0 > 9000; size = Math.min(size * 2, 40000); tell?.(at, out.length); await rest(); } return { events: out, at }; },
    /* look for one event number through the whole file. Gives the entry, or -1 */
    async find({ event, run: r, ls }, tell) { const c = ['event', ...(r ? ['run'] : []), ...(ls ? ['luminosityBlock'] : [])]; if (!c.every(b => have.has(b))) return -1; let hit = -1; for (let a = 0; a < n && hit < 0; a += 250000) { await run(c, a, 250000, (o, i) => { if (String(o.event) === event && (!r || Number(o.run) === r) && (!ls || Number(o.luminosityBlock) === ls)) { hit = i; return false; } }); tell?.(Math.min(n, a + 250000)); await rest(); } return hit; }
  };
}
