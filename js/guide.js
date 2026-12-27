/* The particle guide: eight particles sent out from the centre so their traces can be compared. A demo, not a collision.
   see = what each layer notices: 2 a clear signal, 1 a little, 0 nothing. Order: tracker, ECAL, HCAL, muon chambers */
export const PT = 8;                                                       // the same sideways momentum for all of them, in GeV
const list = [
  { sp: 'mu', sym: 'μ⁻', name: 'Muon', q: -1, stop: 'mu', color: '#ffe45c', see: [2, 1, 1, 2], real: 'yes', how: 'A track all the way through, and hits in the outer chambers. Nothing else does that.' },
  { sp: 'e', sym: 'e⁻', name: 'Electron', q: -1, stop: 'em', color: '#56d4ff', see: [2, 2, 0, 0], real: 'yes', how: 'A track that ends in a big ECAL signal.' },
  { sp: 'ph', sym: 'γ', name: 'Photon', q: 0, stop: 'em', color: '#b9ffcf', see: [0, 2, 0, 0], real: 'file', how: 'A big ECAL signal with no track pointing at it.' },
  { sp: 'pi', sym: 'π⁺', name: 'Pion', q: 1, stop: 'had', color: '#ff9a62', see: [2, 1, 2, 0], real: 'jet', how: 'A track that ends in the HCAL. Kaons and protons look almost the same.' },
  { sp: 'K', sym: 'K⁻', name: 'Kaon', q: -1, stop: 'had', color: '#ff7d9c', see: [2, 1, 2, 0], real: 'jet', how: 'A track that ends in the HCAL. At this momentum CMS can’t tell it from a pion or a proton.' },
  { sp: 'p', sym: 'p', name: 'Proton', q: 1, stop: 'had', color: '#f3c089', see: [2, 1, 2, 0], real: 'jet', how: 'A track that ends in the HCAL, just like a pion or a kaon.' },
  { sp: 'neu', sym: 'n', name: 'Neutron', q: 0, stop: 'had', color: '#8fb0ff', see: [0, 1, 2, 0], real: 'jet', how: 'An HCAL signal with no track pointing at it.' },
  { sp: 'nu', sym: 'ν', name: 'Neutrino', q: 0, stop: 'mu', color: '#cfd6e6', see: [0, 0, 0, 0], real: 'never', how: 'Nothing at all. It is noticed only because the sideways momentum no longer adds up to zero.' }
];
/* what the real files hold for each of them */
export const REAL = {
  yes: ['In the real data', 'The real events list these one by one.', '#7be0b4'],
  file: ['Only in .root files', 'NanoAOD lists photons one by one. The 200 events built into this page were saved without them, so open a .root file to see some.', '#ffe45c'],
  jet: ['Only inside jets', 'NanoAOD doesn’t list these one by one. They are bundled into jets, so the real events show a cone in their place.', '#ffb072'],
  never: ['Never seen', 'No CMS file has it. The real events show only the missing momentum, which can also come from measurement errors.', '#ff8d9d']
};
export const LAYERS = [['Tracker', 0.3], ['ECAL', 4.4], ['HCAL', 6.4], ['Muon', 14]];   // and the time in ns when particles get there
export const GUIDE = list.map((p, i) => ({ ...p, i, pt: PT, eta: 0.012, phi: Math.PI / 8 + i * Math.PI / 4 - (i > 3 ? 2 * Math.PI : 0) }));
/* an event made of all of them, or of just one */
export function guideEvent(only) {
  const demo = only === null ? GUIDE : [GUIDE[only]], nu = demo.find(p => p.sp === 'nu');
  return { kind: 'demo', n: 0, event: '0', sqrts: 13000, mu: [], el: [], jets: [], cones: [], tracks: [], neutrals: [], met: nu ? [nu.pt, nu.phi] : [0, 0], vtx: [[0, 0, 0]], pv: 0, npv: 1, trigOk: true, demo };
}
