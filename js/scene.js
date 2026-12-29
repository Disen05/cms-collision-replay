/* The 3D view: detector, tracks, energy deposits, camera. Everything that moves is driven by one number, the time in ns. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createQuantum } from './quantum.js';
import { C, propagate, muonPath } from './physics.js';
import { species, paced, siliconHits, at, shower } from './particles.js';

import { COL } from './colors.js';
const D2 = Math.PI / 180;

export function createScene(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' }); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); host.prepend(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#08080b');
  const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 200), ctl = new OrbitControls(camera, renderer.domElement);
  ctl.enableDamping = true; ctl.dampingFactor = 0.08; ctl.minDistance = 0.15; ctl.maxDistance = 60;
  const hemi = new THREE.HemisphereLight('#dfe8ff', '#2a2530', 0.7); scene.add(hemi); const sun = new THREE.DirectionalLight('#ffffff', 1.8); sun.position.set(6, 12, 9); scene.add(sun);

  { const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); }
  const Q = createQuantum(renderer.domElement, host); let inside = false, saved = null;
  /* bloom: bright things spill light, as they do in a camera */
  const comp = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })), pass = new RenderPass(scene, camera), bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.55, 0.62); comp.addPass(pass); comp.addPass(bloom); comp.addPass(new OutputPass());
  let rich = true; const draw = () => { const s = inside ? Q.scene : scene, c = inside ? Q.camera : camera; if (!rich) return renderer.render(s, c); pass.scene = s; pass.camera = c; bloom.strength = inside ? 0.38 : 0.4; bloom.threshold = inside ? 0.6 : 0.7; comp.render(); };
  /* ---- cutaway. The detector is solid, and the half that faces you is taken away, wherever you stand.
     Seen along the beam it becomes a slice through the middle. Back faces are painted flat, so a cut wall looks solid ---- */
  const cut = { uHalf: { value: 1.5 }, uMid: { value: 0.6 }, uZ: { value: new THREE.Vector2(1, 99) }, uCap: { value: 1 } };
  const gone = p => { let a = Math.abs((((Math.atan2(p.y, p.x) - cut.uMid.value + Math.PI) % 6.2831853) + 6.2831853) % 6.2831853 - Math.PI); return a < cut.uHalf.value || p.z * cut.uZ.value.x > cut.uZ.value.y; };
  const cuttable = (m, grid, cap) => { m.customProgramCacheKey = () => 'cut' + (grid || '') + !!cap; m.onBeforeCompile = s => { Object.assign(s.uniforms, cut);
      s.vertexShader = 'varying vec3 vWP;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;');
      s.fragmentShader = 'varying vec3 vWP;uniform float uHalf,uMid,uCap;uniform vec2 uZ;\n' + s.fragmentShader.replace('void main() {', 'void main() {\nfloat da=abs(mod(atan(vWP.y,vWP.x)-uMid+3.14159265,6.2831853)-3.14159265);if(da<uHalf||vWP.z*uZ.x>uZ.y)discard;'); if (cap) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `if(uCap<.5){float q=min(uHalf>.02?(da-uHalf)*length(vWP.xy):9.,uZ.y-vWP.z*uZ.x),w=max(fwidth(q),1e-5),l=1.-smoothstep(1.,2.8,q/w);l*=1.-smoothstep(.04,.2,q);outgoingLight=mix(outgoingLight,min(diffuse*2.2+vec3(.12),vec3(.8)),l);diffuseColor.a=max(diffuseColor.a,l*min(1.,opacity*30.));}
#include <opaque_fragment>`); if (cap) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'if(uCap>.5&&!gl_FrontFacing)outgoingLight=diffuse*.62+vec3(.01);\n#include <opaque_fragment>'); if (grid) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `{float r=length(vWP.xy),e=asinh(vWP.z/max(r,.001)),f=atan(vWP.y,vWP.x);vec2 g=abs(vWP.z)>${grid[2]}?vWP.xy/${grid[3]}:vec2(f*${grid[0]}/6.2831853,e/${grid[1]});vec2 w=fwidth(g),k=abs(fract(g-.5)-.5)/max(w,vec2(1e-4));float l=(1.-min(min(k.x,k.y),1.))*(1.-smoothstep(.25,.7,max(w.x,w.y)));float t=fract(sin(dot(floor(g),vec2(12.99,78.23)))*43758.5);outgoingLight=outgoingLight*(.82+.3*t)*(1.-.55*l)+diffuseColor.rgb*l*.0;diffuseColor.a=min(1.,diffuseColor.a*(1.+l*2.2));}\n#include <opaque_fragment>`); }; return m; };
  const GLASS = { hcal: 4.5, solenoid: 3.6, ecal: 3.2 };                    // how much each layer is lifted in glass mode, now that half of it is cut away
  const layers = {}, mats = [], LOP = { tracker: 0.13, ecal: 0.3, hcal: 0.2, solenoid: 0.3, yoke: 0.2, chambers: 0.035, pipe: 0.5 };
  const layer = (key, color, op, metal = 0.35, rough = 0.5, grid) => { const g = new THREE.Group(); scene.add(g); layers[key] = g;
    const m = cuttable(new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false }), grid, true); m.userData.key = key; m.forceSinglePass = true; m.userData.op = op; mats.push(m);
    const l = cuttable(new THREE.LineBasicMaterial({ color, transparent: true, opacity: LOP[key], depthWrite: false })); l.userData.op = LOP[key]; l.userData.line = 1; mats.push(l);
    return { g, m, l }; };
  function ring(L, r0, r1, z0, z1, n = 96, edgeAng = 25) {               // hollow prism with n sides
    const off = n === 12 ? 15 * D2 : 0, k = n === 12 ? 1 / Math.cos(15 * D2) : 1, V = [], N = [], at = (r, i, z) => { const a = i / n * 2 * Math.PI + off; return [r * k * Math.cos(a), r * k * Math.sin(a), z]; }, dirAt = i => { const a = i / n * 2 * Math.PI + off; return [Math.cos(a), Math.sin(a), 0]; };
    const quad = (a, b, c, d, na, nb, nc, nd) => { V.push(...a, ...b, ...c, ...a, ...c, ...d); N.push(...na, ...nb, ...nc, ...na, ...nc, ...nd); };          // counter-clockwise seen from outside
    for (let i = 0; i < n; i++) { const f = n === 12, m0 = dirAt(f ? i + 0.5 : i), m1 = dirAt(f ? i + 0.5 : i + 1), q0 = m0.map(x => -x), q1 = m1.map(x => -x), up = [0, 0, 1], dn = [0, 0, -1];
      quad(at(r1, i, z0), at(r1, i + 1, z0), at(r1, i + 1, z1), at(r1, i, z1), m0, m1, m1, m0); quad(at(r0, i + 1, z0), at(r0, i, z0), at(r0, i, z1), at(r0, i + 1, z1), q1, q0, q0, q1);
      quad(at(r0, i, z1), at(r1, i, z1), at(r1, i + 1, z1), at(r0, i + 1, z1), up, up, up, up); quad(at(r0, i + 1, z0), at(r1, i + 1, z0), at(r1, i, z0), at(r0, i, z0), dn, dn, dn, dn); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
        const me = new THREE.Mesh(g, L.m); me.userData.part = L.part; if (L.thin) me.userData.thin = 1; L.g.add(me, new THREE.LineSegments(new THREE.EdgesGeometry(g, edgeAng), L.l));
  }
  /* CMS's own silicon modules, all 19,876 of them, from its iSpy geometry */
  let modC = null; const modLit = cuttable(new THREE.MeshStandardMaterial({ color: '#6f8bb8', metalness: 0.6, roughness: 0.3, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false })); modLit.userData.op = 0.1; modLit.userData.key = 'tracker'; mats.push(modLit);
  const both = (f) => { f(1); f(-1); }, disc = (L, r0, r1, a, b, n) => both(s => ring(L, r0, r1, s > 0 ? a : -b, s > 0 ? b : -a, n));
  const trk = layer('tracker', '#c9d6e6', 0.02); trk.thin = 1; for (const r of [0.044, 0.073, 0.102]) ring(trk, r, r + 0.004, -0.27, 0.27, 48); for (const [r, z] of [[0.25, 0.7], [0.5, 0.7], [0.61, 1.09], [0.87, 1.09], [1.08, 1.09]]) ring(trk, r, r + 0.01, -z, z); for (const z of [1.3, 1.8, 2.3, 2.75]) disc(trk, 0.25, 1.1, z, z + 0.01);
  const ec = layer('ecal', '#3fae78', 0.06, 0.05, 0.3, ['360.', '.0175', '3.0', '.0286']); ec.part = 'barrel'; ring(ec, 1.29, 1.52, -2.9, 2.9); ec.part = 'endcap'; disc(ec, 0.33, 1.5, 3.17, 3.4);
  const hc = layer('hcal', '#a87a33', 0.035, 0.5, 0.45, ['72.', '.087', '4.32', '.17']); hc.part = 'barrel'; ring(hc, 1.8, 2.75, -4.3, 4.3); hc.part = 'endcap'; disc(hc, 0.4, 2.7, 4.35, 5.5); hc.part = 'forward'; disc(hc, 0.13, 1.3, 11.15, 12.8);
  const so = layer('solenoid', '#737c8a', 0.045, 0.8, 0.36); ring(so, 2.95, 3.75, -6.25, 6.25);
  const yk = layer('yoke', '#8f1620', 0.055, 0.1, 0.7); yk.part = 'barrel'; for (const c of [-5.36, -2.68, 0, 2.68, 5.36]) for (const [a, b] of [[4.5, 4.86], [5.3, 5.92], [6.4, 7.0]]) ring(yk, a, b, c - 1.24, c + 1.24, 12);
  yk.part = 'endcap'; disc(yk, 1.0, 7.0, 7.25, 7.85, 12); disc(yk, 1.25, 7.0, 8.55, 9.1, 12); disc(yk, 1.4, 7.0, 9.62, 9.9, 12);
  const mc = layer('chambers', '#5a616d', 0.006, 0.4, 0.55); const pipe = layer('pipe', '#9aa7b5', 0.5); ring(pipe, 0.028, 0.03, -10.7, 10.7, 24);
  const EDGE = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7], TRI = [0, 1, 2, 2, 3, 0, 4, 6, 5, 6, 4, 7, 4, 5, 1, 1, 0, 4, 7, 2, 6, 2, 7, 3, 0, 3, 7, 7, 4, 0, 1, 5, 6, 6, 2, 1];
  let chambers = [];
  const boxGeo = (list, idx) => { const p = new Float32Array(list.length * idx.length * 3); let o = 0; for (const c of list) for (const i of idx) { p[o++] = c[i * 3]; p[o++] = c[i * 3 + 1]; p[o++] = c[i * 3 + 2]; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); return g; };
  /* make every triangle of a box face away from its middle */
  const outward = (g, list) => { const p = g.attributes.position.array, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), m = new THREE.Vector3(); for (let t = 0; t < p.length / 9; t++) { const o = t * 9, q = list[Math.floor(t / 12)]; m.set(0, 0, 0); for (let i = 0; i < 8; i++) m.add(a.set(q[i * 3], q[i * 3 + 1], q[i * 3 + 2])); m.multiplyScalar(1 / 8); a.fromArray(p, o); b.fromArray(p, o + 3); c.fromArray(p, o + 6); const n = b.clone().sub(a).cross(c.clone().sub(a)); if (n.dot(a.clone().add(b).add(c).multiplyScalar(1 / 3).sub(m)) < 0) { b.toArray(p, o + 6); c.toArray(p, o + 3); } } };
  function setChambers(raw) {                                              // positions from CMS's own iSpy geometry, in cm
    const list = raw.map(a => a.slice(1).map(v => v / 100)); const g = boxGeo(list, TRI); outward(g, list); g.computeVertexNormals();
    { const me = new THREE.Mesh(g, mc.m); me.userData.each = 'chamber'; mc.g.add(me); } mc.g.add(new THREE.LineSegments(boxGeo(list, EDGE), mc.l));
    chambers = list.map((c, i) => { const P = i => new THREE.Vector3(c[i * 3], c[i * 3 + 1], c[i * 3 + 2]), m = new THREE.Vector3(); for (let i = 0; i < 8; i++) m.addScaledVector(P(i), 1 / 8);
      const ax = [[1, 0], [3, 0], [4, 0]].map(([a, b]) => P(a).sub(P(b))); return { c, m, csc: raw[i][0] === 1, ax: ax.map(v => { const l = v.length(); return { u: v.divideScalar(l), h: l / 2 + 0.04 }; }) }; });
  }
  function setModules(j) { const raw = atob(j.b64), n = raw.length, by = new Uint8Array(n); for (let i = 0; i < n; i++) by[i] = raw.charCodeAt(i); const q = new Int16Array(by.buffer), M = q.length / 12, P = new Float32Array(q.length), X = new Uint32Array(M * 6); for (let i = 0; i < q.length; i++) P[i] = q[i] * j.unit; modC = new Float32Array(M * 3); for (let m = 0; m < M; m++) { X.set([0, 1, 2, 2, 3, 0].map(k => m * 4 + k), m * 6); for (let k = 0; k < 3; k++) modC[m * 3 + k] = (P[m * 12 + k] + P[m * 12 + 3 + k] + P[m * 12 + 6 + k] + P[m * 12 + 9 + k]) / 4; } setModules.P = P;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(X, 1)); g.computeVertexNormals(); const me = new THREE.Mesh(g, modLit); me.userData.each = 'module'; trk.g.add(me); }
  /* the silicon module nearest to each crossing lights up */
  function litModules(group, hits) { if (!modC) return; const V = [], T = [], K = [], c = new THREE.Color(), seen = new Set(); for (const h of hits) { if (h.w) continue; let b = 0.0064, m = -1; const [x, y, z] = h.p; for (let i = 0; i < modC.length; i += 3) { const dx = modC[i] - x; if (dx > 0.08 || dx < -0.08) continue; const dy = modC[i + 1] - y, dz = modC[i + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < b) { b = d; m = i / 3; } } if (m < 0 || seen.has(m)) continue; seen.add(m); c.set(h.c); for (const k of [0, 1, 2, 2, 3, 0]) { V.push(setModules.P[m * 12 + k * 3], setModules.P[m * 12 + k * 3 + 1], setModules.P[m * 12 + k * 3 + 2]); T.push(h.p[3]); K.push(c.r, c.g, c.b); } }
    if (!T.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 1)); g.setAttribute('aC', new THREE.Float32BufferAttribute(K, 3)); const o = new THREE.Mesh(g, timed({ alpha: 0.4 })); o.frustumCulled = false; o.renderOrder = TOP; group.add(o); }
  const crossed = path => { const hit = new Map(), v = new THREE.Vector3(); path.pts.forEach((p, i) => { if (Math.hypot(p[0], p[1]) < 3.9 && Math.abs(p[2]) < 5.6) return; v.set(...p); chambers.forEach((b, k) => { if (hit.has(k) || v.distanceToSquared(b.m) > 9) return; const d = v.clone().sub(b.m); if (b.ax.every(a => Math.abs(d.dot(a.u)) < a.h)) hit.set(k, path.t[i]); }); }); return [...hit].map(([k, t]) => ({ c: chambers[k].c, k, t })); };

  /* ---- things that appear when the time reaches them ---- */
  const uT = { value: -20 };
  const timed = (extra = {}) => new THREE.ShaderMaterial({ uniforms: { uT, uA: { value: extra.alpha ?? 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, defines: extra.tube ? { TUBE: 1 } : {},
    vertexShader: `attribute float aT;attribute vec3 aC;varying float vT,vD;varying vec3 vC;uniform float uT;
      #ifdef TUBE
      attribute vec3 aO;
      #endif
      void main(){vT=aT;vC=aC;vD=1.;vec3 p=position;
      #ifdef TUBE
      float z=-(modelViewMatrix*vec4(p,1.)).z;p+=aO*min(1.,.0045*max(z,.02)/length(aO));      // never thicker than a few pixels, however close you look
      #endif
      #ifdef USE_INSTANCING
      float g=smoothstep(0.,1.2,uT-aT);p*=g;vec4 m=modelViewMatrix*instanceMatrix*vec4(p,1.);vD=mix(.035,1.,smoothstep(1.2,5.,-m.z));gl_Position=projectionMatrix*m;
      #else
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      #endif
      }`,
    fragmentShader: `varying float vT,vD;varying vec3 vC;uniform float uT,uA;void main(){float d=uT-vT;if(d<0.)discard;float h=exp(-d*1.6);gl_FragColor=vec4(mix(vC,vec3(1.),h*.8),vD*min(1.,uA+h*.4));\n#include <colorspace_fragment>\n}` });
  /* TOP: event objects are drawn after the glass detector, so it never washes them out */
  const ev = new THREE.Group(); scene.add(ev); const TOP = 20; const G = {}, KEYS = ['muons', 'electrons', 'hadrons', 'pileup', 'ecal', 'hcal', 'hits', 'jets', 'met', 'vertices', 'silicon', 'showers', 'heads', 'mark'], on = {}; KEYS.forEach(k => { G[k] = new THREE.Group(); ev.add(G[k]); on[k] = true; });
  let shown = { em: [], hd: [], lit: [], jets: [] }, fades = [], lead = null, parts = [], heads = null, tags = [], sel = null;
  const wipe = () => { for (const k of KEYS) { G[k].traverse(o => { o.geometry?.dispose(); if (o.material && o.material.dispose) o.material.dispose(); }); G[k].clear(); } fades = []; lead = null; parts = []; heads = null; sel = null; tags.forEach(t => t.el.remove()); tags = []; };
  function lines(group, paths, alpha) {
    let n = 0; for (const p of paths) n += (p.pts.length - 1) * 2; if (!n) return; const P = new Float32Array(n * 3), T = new Float32Array(n), K = new Float32Array(n * 3), c = new THREE.Color(); let o = 0;
    for (const p of paths) { c.set(p.color); for (let i = 0; i + 1 < p.pts.length; i++) for (const j of [i, i + 1]) { P.set(p.pts[j], o * 3); T[o] = p.t[j]; K.set([c.r, c.g, c.b], o * 3); o++; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aT', new THREE.BufferAttribute(T, 1)); g.setAttribute('aC', new THREE.BufferAttribute(K, 3));
    const l = new THREE.LineSegments(g, timed({ alpha })); l.frustumCulled = false; l.renderOrder = TOP; group.add(l);
  }
  function tube(group, path, color, r) {
    const n = path.pts.length, S = 7, P = [], O = [], T = [], K = [], I = [], c = new THREE.Color(color), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), up = new THREE.Vector3(0.3, 0.9, 0.2);
    for (let i = 0; i < n; i++) { a.set(...path.pts[Math.max(0, i - 1)]); b.set(...path.pts[Math.min(n - 1, i + 1)]); d.subVectors(b, a).normalize(); u.crossVectors(d, up).normalize(); w.crossVectors(d, u);
      const p = path.pts[i], R = r * Math.min(1, 0.12 + Math.hypot(...p) / 2.5); for (let s = 0; s < S; s++) { const f = s / S * 2 * Math.PI, x = Math.cos(f) * R, y = Math.sin(f) * R; P.push(...p); O.push(u.x * x + w.x * y, u.y * x + w.y * y, u.z * x + w.z * y); T.push(path.t[i]); K.push(c.r, c.g, c.b); if (i + 1 < n) { const q = i * S + s, e = i * S + (s + 1) % S; I.push(q, e, q + S, e, e + S, q + S); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 1)); g.setAttribute('aC', new THREE.Float32BufferAttribute(K, 3)); g.setAttribute('aO', new THREE.Float32BufferAttribute(O, 3)); g.setIndex(I);
    const m = new THREE.Mesh(g, timed({ tube: 1 })); if (r > 0.03) m.material.depthTest = false; m.frustumCulled = false; m.renderOrder = TOP + 3; group.add(m);
  }
  function towers(group, hits, color, size, long = 1) {                               // one box per deposit, pointing away from the collision, length grows with energy
    if (!hits.length) return; const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0, 0.5); const n = hits.length, T = new Float32Array(n), K = new Float32Array(n * 3), M = new THREE.InstancedMesh(g, timed({ alpha: 0.85 }), n), o = new THREE.Object3D(), c = new THREE.Color(color);
    hits.forEach(([e, x, y, z, when], i) => { const d = Math.hypot(x, y, z), L = long * Math.min(1.5, 0.07 * Math.sqrt(e) + 0.02); o.position.set(x, y, z); o.lookAt(x * 2, y * 2, z * 2); o.scale.set(size, size, L); o.updateMatrix(); M.setMatrixAt(i, o.matrix); T[i] = when ?? d / C; K.set([c.r, c.g, c.b], i * 3); });
    g.setAttribute('aT', new THREE.InstancedBufferAttribute(T, 1)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(K, 3)); M.frustumCulled = false; M.renderOrder = TOP + 1; group.add(M);
  }
  function litBoxes(group, list, color) {
    if (!list.length) return; const mk = (idx, a) => { const g = boxGeo(list.map(x => x.c), idx), n = list.length * idx.length, T = new Float32Array(n), K = new Float32Array(n * 3), c = new THREE.Color(color); for (let i = 0; i < n; i++) { T[i] = list[Math.floor(i / idx.length)].t; K.set([c.r, c.g, c.b], i * 3); } g.setAttribute('aT', new THREE.BufferAttribute(T, 1)); g.setAttribute('aC', new THREE.BufferAttribute(K, 3)); return [g, timed({ alpha: a })]; };
    const f = new THREE.Mesh(...mk(TRI, 0.1)), l = new THREE.LineSegments(...mk(EDGE, 0.8)); f.frustumCulled = l.frustumCulled = false; f.renderOrder = l.renderOrder = TOP - 1; f.material.depthTest = l.material.depthTest = false; group.add(f, l);
  }
  const fade = (mesh, t0, a) => { mesh.material.transparent = true; mesh.material.depthWrite = false; mesh.material.opacity = 0; mesh.renderOrder = TOP; fades.push({ m: mesh.material, t0, a }); return mesh; };
  const dir = (eta, phi) => { const c = 1 / Math.cosh(eta); return new THREE.Vector3(Math.cos(phi) * c, Math.sin(phi) * c, Math.tanh(eta)); };

  /* dots that appear at a given time: silicon hits and recorded muon points */
  const dotMat = (moving) => new THREE.ShaderMaterial({ uniforms: { uT, uH: { value: 800 } }, transparent: true, depthWrite: false, blending: moving ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: `attribute float aT,aS;attribute vec3 aC;varying vec3 vC;varying float vA;uniform float uT,uH;void main(){vC=aC;vA=uT>=aT?1.:0.;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=vA*clamp(aS*uH/-m.z,${moving ? '3.,34.' : '1.2,11.'});}`,
    fragmentShader: `varying vec3 vC;varying float vA;void main(){if(vA<.5)discard;float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;${moving ? 'float g=exp(-r*r*5.);float k=smoothstep(.34,.2,r);gl_FragColor=vec4(mix(vC,vec3(1.),k),g+k);' : 'gl_FragColor=vec4(vC,.95);'}\n#include <colorspace_fragment>\n}` });
  function dots(group, list) { if (!list.length) return; const g = new THREE.BufferGeometry(), c = new THREE.Color(), K = [], T = [], Z = []; for (const d of list) { c.set(d.c); K.push(c.r, c.g, c.b); T.push(d.p[3]); Z.push(d.s); } g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(d => d.p.slice(0, 3)), 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(K, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 1)); g.setAttribute('aS', new THREE.Float32BufferAttribute(Z, 1)); const m = new THREE.Points(g, dotMat(false)); m.frustumCulled = false; m.renderOrder = TOP + 4; group.add(m); }
  function makeHeads() { const n = parts.length; if (!n) return; const g = new THREE.BufferGeometry(), c = new THREE.Color(), K = [], Z = []; for (const p of parts) { c.set(p.color); K.push(c.r, c.g, c.b); Z.push(p.group === 'pileup' ? 0.03 : 0.05 + 0.035 * Math.log10(1 + p.pt)); } g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(K, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(Z, 1)); g.setAttribute('aT', new THREE.Float32BufferAttribute(new Float32Array(n).fill(1e9), 1)); heads = new THREE.Points(g, dotMat(true)); heads.material.depthTest = false; heads.frustumCulled = false; heads.renderOrder = TOP + 6; G.heads.add(heads); }
  function moveHeads(t) { if (!heads) return; const P = heads.geometry.attributes.position, A = heads.geometry.attributes.aT; parts.forEach((p, i) => { const x = on[p.group] ? at(p.path, t) : null; if (x) { P.setXYZ(i, ...x); A.setX(i, -1e9); } else A.setX(i, 1e9); }); P.needsUpdate = A.needsUpdate = true; }

  let strayed = false;                                                   // after a close-up, the next event starts from the overview again
  function setEvent(e) {
    wipe(); if (strayed) { strayed = false; view(e.demo ? 6 : 1); } const v0 = e.vtx[e.pv] || [0, 0, 0], had = [], pu = [], em = [], hd = [], ph = [];
    const deposit = (p, en) => { const a = p.pts[p.pts.length - 1]; return [en, ...a, p.t[p.t.length - 1]]; };
    {
      let nth = 0; for (const k of e.tracks) { const p = paced(propagate(k.pos, k.pt, k.eta, k.phi, k.q, 'had', 0.09), species(++nth), k), mine = k.v === 0; p.color = mine ? COL.had : COL.pu; if (k.pt * Math.cosh(k.eta) > 1.5 && k.pt > 0.9) hd.push(deposit(p, k.pt * Math.cosh(k.eta))); (mine ? had : pu).push(p); }
      for (const k of e.neutrals) { const p = paced(propagate(e.vtx[k.v], k.pt, k.eta, k.phi, 0, k.em ? 'em' : 'had', 0.3), k.em ? 'ph' : 'neu', k); (k.em ? em : hd).push(deposit(p, k.pt * Math.cosh(k.eta))); if (k.em && k.pt > 1) { p.color = COL.ph; ph.push(p); } }
    }
    lines(G.hadrons, had, 0.95); lines(G.pileup, pu, 0.38); lines(G.electrons, ph, 0.3);
    /* ---- one record per particle: used by the moving heads, the showers, the silicon hits and the inspector ---- */
    const from = v => v === e.pv ? 'the main collision' : v < 0 ? 'no matched collision' : `another collision, ${(Math.abs(e.vtx[v][2] - v0[2]) * 100).toFixed(1)} cm along the beam`, si = [], sh = [], nameless = [];
    const note = (group, sp, path, l, o = {}) => { const h = l.q && l.pt > 0.7 && (group !== 'pileup') ? siliconHits(path) : [], P = { group, sp, path, pt: l.pt, eta: l.eta, phi: l.phi, q: l.q, color: path.color || o.color, from: from(o.v ?? e.pv), hits: h.length, ...o }; parts.push(P); h.forEach(p => si.push({ p, c: P.color, s: 0.011 })); return P; };
    const sprout = (P, path, had) => { const n = path.pts.length, a = path.pts[n - 2], b = path.pts[n - 1], d = b.map((x, i) => x - a[i]), L = Math.hypot(...d) || 1; P.shower = b; for (const s of shower(b, d.map(x => x / L), P.pt * Math.cosh(P.eta), path.t[n - 1], had, parts.length)) { s.color = s.em ? (had ? '#8ff0c0' : '#baffd2') : '#9db8ff'; sh.push(s); } };
    {
      e.tracks.forEach((k, i) => { const mine = k.v === 0, path = mine ? had[nameless.m = (nameless.m ?? -1) + 1] : pu[nameless.p = (nameless.p ?? -1) + 1], P = note(mine ? 'hadrons' : 'pileup', species(i + 1), path, k, { v: k.v }); if (mine && k.pt > 1.5) sprout(P, path, true); });
      e.neutrals.forEach(k => { if (k.pt < 1) return; const path = paced(propagate(e.vtx[k.v], k.pt, k.eta, k.phi, 0, k.em ? 'em' : 'had', 0.3), k.em ? 'ph' : 'neu', k); path.color = k.em ? COL.ph : COL.hcal; const P = note(k.em ? 'electrons' : 'hadrons', k.em ? 'ph' : 'neu', path, { ...k, q: 0 }, { v: k.v }); sprout(P, path, !k.em); });
    }
    for (const p of had) if (p.pts.length > 2 && parts.some(q => q.path === p && q.pt > 1)) tube(G.hadrons, p, COL.had, 0.012);
    const lit = [];
    e.mu.forEach((m, i) => { const p = paced(muonPath(m, m.pos || v0), 'mu', m); tube(G.muons, p, COL.mu, 0.045); { const P = note('muons', 'mu', p, m, { color: COL.mu, v: m.v, rec: m.pts?.length || 0, lep: true }); (m.pts || []).forEach(x => { let k = 0, best = 9; p.pts.forEach((y, j) => { const d = Math.hypot(y[0] - x[0], y[1] - x[1], y[2] - x[2]); if (d < best) { best = d; k = j; } }); si.push({ p: [...x, p.t[k]], c: '#ffffff', s: 0.05, w: 1 }); }); m.part = P; } lit.push(...crossed(p).map(x => ({ ...x, by: m }))); if (!lead && i === 0) lead = p; });
    e.el.forEach(l => { if (l.pt < 5) return; const p = paced(propagate(l.pos || v0, l.pt, l.eta, l.phi, l.q, 'em'), 'e', l); tube(G.electrons, p, COL.e, 0.04); { const P = note('electrons', 'e', p, l, { color: COL.e, v: l.v, lep: true }); sprout(P, p, false); l.part = P; } em.push(deposit(p, l.pt * Math.cosh(l.eta))); if (!lead) lead = p; });
    /* the particle guide. A particle without charge leaves no track, so its way is dashed */
    for (const d of e.demo || []) {
      const p = paced(propagate(v0, d.pt, d.eta, d.phi, d.q, d.stop, 0.09), d.sp, d), group = d.sp === 'mu' || d.sp === 'nu' ? 'muons' : d.stop === 'em' ? 'electrons' : 'hadrons'; p.color = d.color;
      if (d.q) tube(G[group], p, d.color, 0.05); else for (let i = 0; i + 3 < p.pts.length; i += 5) tube(G[group], { pts: p.pts.slice(i, i + 4), t: p.t.slice(i, i + 4) }, d.color, 0.036);
      const P = note(group, d.sp, p, d, { color: d.color, demo: d, tag: host.clientWidth < 620 ? d.sym : `${d.name} ${d.sym}` }); if (d.stop !== 'mu') { sprout(P, p, d.stop === 'had'); (d.stop === 'em' ? em : hd).push(deposit(p, d.pt)); }
      if (d.sp === 'mu') { lit.push(...crossed(p).map(x => ({ ...x, by: d }))); } if (!lead) lead = p;
    }
    if (!lead && had.length) lead = had[0];
    dots(G.silicon, si); litModules(G.silicon, si); lines(G.showers, sh, 0.8); makeHeads();
    parts.filter(p => p.demo || p.lep && p.pt > 7).slice(0, e.demo ? 8 : 5).forEach(p => { const t = document.createElement('span'); t.className = 'lab p'; t.style.color = p.color; t.textContent = p.tag || `${p.sp === 'mu' ? 'μ' : 'e'}${p.q > 0 ? '⁺' : '⁻'} ${p.pt.toFixed(0)} GeV`; host.append(t); tags.push({ el: t, p }); });
    shown = { em, hd, lit, jets: [], met: e.met, ev: e }; towers(G.ecal, em, COL.ecal, e.demo ? 0.24 : 0.035); towers(G.hcal, hd, COL.hcal, e.demo ? 0.32 : 0.1, e.demo ? 3 : 1); litBoxes(G.hits, lit, COL.mu);
    for (const j of e.cones || e.jets) { if (j[0] < 30) continue; const L = Math.abs(j[1]) > 2 ? 3.0 : 1.7, R = Math.min(0.42 * L / Math.cosh(j[1]) * 1.3, 0.75), g = new THREE.ConeGeometry(R, L, 28, 1, true); g.translate(0, -L / 2, 0); g.rotateX(-Math.PI / 2); const m = fade(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: COL.jet, side: THREE.DoubleSide })), 4.5, 0.13); m.position.set(...v0); m.lookAt(dir(j[1], j[2]).add(m.position)); m.userData.jet = j; G.jets.add(m); }
    if (e.met[0] > 5) { const L = Math.min(4, 0.4 + e.met[0] / 22), d = dir(0, e.met[1]), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d); const s = fade(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, L, 10), new THREE.MeshBasicMaterial({ color: COL.met, depthTest: false })), 9, 0.9), h = fade(new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 14), new THREE.MeshBasicMaterial({ color: COL.met, depthTest: false })), 9, 0.9); s.quaternion.copy(q); h.quaternion.copy(q); s.position.copy(d).multiplyScalar(L / 2); h.position.copy(d).multiplyScalar(L); G.met.add(s, h); }
    const vg = new THREE.BufferGeometry(), vc = []; e.vtx.forEach((v, i) => { const c = new THREE.Color(i === e.pv ? '#ffffff' : COL.pu); vc.push(c.r, c.g, c.b); }); vg.setAttribute('position', new THREE.Float32BufferAttribute(e.vtx.flat(), 3)); vg.setAttribute('color', new THREE.Float32BufferAttribute(vc, 3));
    const vp = new THREE.Points(vg, new THREE.PointsMaterial({ size: 7, sizeAttenuation: false, vertexColors: true })); fades.push({ m: vp.material, t0: 0, a: 1 }); vp.material.transparent = true; G.vertices.add(vp);
    setTime(uT.value);
  }

  /* ---- the two bunches. Drawn much fatter than real ones, which are thinner than a hair ---- */
  const bunch = s => { const n = 2600, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const g = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.283 * Math.random()); p[i * 3] = g() * 0.035; p[i * 3 + 1] = g() * 0.035; p[i * 3 + 2] = g() * 0.16; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.Points(g, new THREE.PointsMaterial({ color: s > 0 ? '#ff8f8f' : '#8fc7ff', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.9 })); scene.add(m); return m; };
  const B1 = bunch(1), B2 = bunch(-1);
  const flash = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); scene.add(flash);
  function setTime(t) {
    uT.value = t; moveHeads(t); B1.position.z = C * t; B2.position.z = -C * t; B1.visible = B2.visible = Math.abs(t) < 36; B1.material.opacity = B2.material.opacity = t < 0 ? 0.9 : Math.max(0, 0.9 - t / 9);
    const f = t < 0 ? 0 : Math.exp(-t / 0.7); flash.visible = f > 0.02; flash.scale.setScalar(0.05 + Math.min(0.5, t * 0.35)); flash.material.opacity = 0.8 * f;
    for (const a of fades) a.m.opacity = a.a * Math.max(0, Math.min(1, (t - a.t0) / 1.5 + (a.t0 === 0 && t >= 0 ? 1 : 0)));
  }

  const look = { mode: 'cut', op: 1 };
  /* ---- camera ---- */
  const VIEW = { 1: [[21, 11, 23], [0, -2.4, 0]], 2: [[0.01, 0, 31], [0, -2.4, 0]], 3: [[36, 2.7, 0.01], [0, -2.6, 0]], 4: [[1.5, 0.8, 1.7], [0, -0.1, 0]], 6: [[0.01, 0, 27], [0, -1.1, 0]] };
  let fly = null, ride = false, near = null;                             // near: set while looking closely at one part
  function view(n, now) { near = null; ride = n === 5; if (ride) return; const [p, a] = VIEW[n], k = n === 4 ? 1 : Math.max(1, 1.42 / camera.aspect) , to = new THREE.Vector3(...p).multiplyScalar(k), at = new THREE.Vector3(...a); if (n === 6) { if (camera.aspect > 1.2) { to.x += 3.1; at.x += 3.1; } else at.y = to.y = -4.2; } if (now) { camera.position.copy(to); ctl.target.copy(at); fly = null; } else fly = { p0: camera.position.clone(), a0: ctl.target.clone(), to, at, u: 0 }; }
  renderer.domElement.addEventListener('pointerdown', () => { fly = null; ride = false; });
  const labels = [['Tracker', 'tracker', 0.8, 0.9], ['ECAL', 'ecal', 1.42, -1.6], ['HCAL', 'hcal', 2.3, 2.4], ['Solenoid', 'solenoid', 3.35, -3.6], ['Iron yoke', 'yoke', 5.6, 4.0], ['Muon chambers', 'chambers', 7.2, -1.2]].map(([t, k, r, z]) => { const el = document.createElement('span'); el.className = 'lab'; el.textContent = t; host.append(el); return { el, k, r, z, p: new THREE.Vector3() }; });
  let showLab = true; const pv = new THREE.Vector3();
  let slow = 0, seen = 0, onSlow = null;
  function render(dt, raw) {
    if (rich && onSlow && raw) { seen++; if (raw > 0.055) slow++; if (seen >= 90) { if (slow > 60) { rich = false; onSlow(); } seen = slow = 0; } }
    if (inside) { Q.ctl.update(); return draw(); }
    if (fly) { fly.u = Math.min(1, fly.u + dt / 0.9); const e = fly.u * fly.u * (3 - 2 * fly.u); camera.position.lerpVectors(fly.p0, fly.to, e); ctl.target.lerpVectors(fly.a0, fly.at, e); if (fly.u >= 1) { const f = fly.end; fly = null; f?.(); } }
    if (ride && lead) { const t = Math.max(0.2, uT.value); let i = lead.t.findIndex(x => x > t); if (i < 1) i = lead.t.length - 1; const k = Math.min(1, (t - lead.t[i - 1]) / Math.max(1e-6, lead.t[i] - lead.t[i - 1])), a = new THREE.Vector3(...lead.pts[i - 1]), b = new THREE.Vector3(...lead.pts[i]), h = a.clone().lerp(b, k), d = b.sub(a).normalize(), back = 0.8 + h.length() * 0.5, up = new THREE.Vector3(0, 1, 0).addScaledVector(d, -d.y).normalize(); camera.position.lerp(h.clone().addScaledVector(d, -back).addScaledVector(up, back * 0.35), 1 - Math.exp(-dt * 5)); ctl.target.lerp(h, 1 - Math.exp(-dt * 8)); }
    if (G.hits.children[0]) G.hits.children[0].visible = !ride;          // no filled chambers in the way while riding
    if (!saved) ctl.update(); aim(); draw();
    const w = host.clientWidth, h = host.clientHeight, far = camera.position.length() > 6 && !ride && w > 620;
    const la = cut.uMid.value + Math.max(cut.uHalf.value, 0) + 0.02, slice = cut.uZ.value.y < 9; for (const l of labels) { const a = slice ? 2.2 : la; l.p.set(l.r * Math.cos(a), l.r * Math.sin(a), slice ? cut.uZ.value.x * 1.2 : l.z); pv.copy(l.p).project(camera); const vis = showLab && far && layers[l.k].visible && pv.z < 1; l.el.style.display = vis ? '' : 'none'; if (vis) l.el.style.transform = `translate(${((pv.x + 1) / 2 * w).toFixed(1)}px,${((1 - pv.y) / 2 * h).toFixed(1)}px)`; }
    for (const g of tags) { const T = g.p.path.t, x = uT.value > 0.8 && on[g.p.group] && showLab ? at(g.p.path, Math.min(uT.value, T[T.length - 1])) : null; if (x) pv.set(...x).project(camera); const v = x && pv.z < 1 && Math.abs(pv.x) < 0.95 && Math.abs(pv.y) < 0.95; g.el.style.display = v ? '' : 'none'; if (!v) continue; const X = (pv.x + 1) / 2 * w, Y = (1 - pv.y) / 2 * h; if (!g.p.demo) { g.el.style.transform = `translate(${(X + 11).toFixed(1)}px,${(Y - 22).toFixed(1)}px)`; continue; } pv.set(...g.p.path.pts[0]).project(camera); const dx = X - (pv.x + 1) / 2 * w, dy = Y - (1 - pv.y) / 2 * h, q = Math.hypot(dx, dy) || 1; g.w ||= g.el.offsetWidth; g.el.style.transform = `translate(${Math.max(4, Math.min(w - g.w - 6, X + dx / q * (g.w / 2 + 12) - g.w / 2)).toFixed(1)}px,${(Y + dy / q * 26 - 12).toFixed(1)}px)`; }
    const H = renderer.domElement.height / (2 * Math.tan(camera.fov * D2 / 2)); for (const g of [G.silicon, G.heads]) for (const o of g.children) if (o.material.uniforms.uH) o.material.uniforms.uH.value = H;
  }
  /* ---- choosing a particle ---- */
  function pick(x, y) { let best = 13, hit = null; const w = host.clientWidth, h = host.clientHeight; for (const p of parts) { if (!on[p.group]) continue; const bonus = p.lep ? 4 : p.group === 'pileup' ? -4 : 0; let px, py, ok = false; for (let i = 0; i < p.path.pts.length; i++) { if (p.path.t[i] > uT.value) break; pv.set(...p.path.pts[i]).project(camera); if (pv.z > 1) { ok = false; continue; } const X = (pv.x + 1) / 2 * w, Y = (1 - pv.y) / 2 * h; if (ok) { const dx = X - px, dy = Y - py, u = Math.max(0, Math.min(1, ((x - px) * dx + (y - py) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(px + u * dx - x, py + u * dy - y) - bonus; if (d < best) { best = d; hit = p; } } px = X; py = Y; ok = true; } } return hit; }
  const ray = new THREE.Raycaster(), m2 = new THREE.Vector2();
  const px = (v, x, y) => { pv.set(...v).project(camera); return pv.z > 1 ? 1e9 : Math.hypot((pv.x + 1) / 2 * host.clientWidth - x, (1 - pv.y) / 2 * host.clientHeight - y); };
  const chamberInfo = i => { const c = chambers[i], r = Math.hypot(c.m.x, c.m.y), z = Math.abs(c.m.z); return { csc: c.csc, station: c.csc ? (z < 7.5 ? 1 : z < 8.8 ? 2 : z < 9.8 ? 3 : 4) : (r < 4.6 ? 1 : r < 5.5 ? 2 : r < 6.5 ? 3 : 4), r, z: c.m.z }; };
  /* every click has an answer: a particle first, then what the event left behind, then the detector itself */
  function pickAny(x, y) {
    const p = pick(x, y); if (p) return { type: 'particle', p };
    const t = uT.value, e = shown.ev; m2.set(x / host.clientWidth * 2 - 1, 1 - y / host.clientHeight * 2); ray.setFromCamera(m2, camera);
    if (t >= 0 && e && on.vertices) { let b = 11, k = -1; e.vtx.forEach((v, i) => { const d = px(v, x, y); if (d < b) { b = d; k = i; } }); if (k >= 0) return { type: 'vertex', main: k === e.pv, z: e.vtx[k][2], npv: e.npv || e.vtx.length }; }
    if (t < 9) for (const [B, s] of [[B1, 1], [B2, -1]]) if ([-0.2, 0, 0.2].some(d => px([0, 0, B.position.z + d], x, y) < 16)) return { type: 'bunch', s, at: B.position.clone() };
    const show = k => on[k] && G[k].children.length, hit = g => ray.intersectObjects(g.children, false)[0];
    if (show('met') && t > 9) { const h = hit(G.met); if (h) return { type: 'met', met: shown.met, at: h.point }; }
    for (const [k, list] of [['ecal', shown.em], ['hcal', shown.hd]]) if (show(k)) { const h = ray.intersectObject(G[k].children[0])[0]; if (h) { const q = list[h.instanceId]; if (Math.hypot(q[1], q[2], q[3]) / C < t) return { type: 'tower', which: k, e: q[0], at: h.point }; } }
    if (show('hits') && !ride) { const h = ray.intersectObject(G.hits.children[0])[0], q = h && shown.lit[Math.floor(h.faceIndex / 12)]; if (q && q.t < t) return { type: 'chamber', i: q.k, ...chamberInfo(q.k), t: q.t, by: q.by, at: h.point }; }
    if (show('jets') && t > 5) { const h = hit(G.jets); if (h) return { type: 'jet', jet: h.object.userData.jet, at: h.point }; }
    let best = null; if (look.mode !== 'none') for (const k in layers) { if (!layers[k].visible) continue; for (const o of layers[k].children) { if (!o.isMesh || !o.visible) continue; for (const h of ray.intersectObject(o, false)) { if (best && h.distance > best.h.distance) break; if (gone(h.point)) continue; best = { k, h, o }; break; } } }
    if (!best) return null; const { k, h, o } = best, each = o.userData.each;
    if (each === 'chamber') { const i = Math.floor(h.faceIndex / 12), l = shown.lit.find(q => q.k === i && q.t < t); return { type: 'chamber', i, ...chamberInfo(i), t: l?.t, by: l?.by, at: h.point }; }
    if (each === 'module') { const i = Math.floor(h.faceIndex / 2); return { type: 'module', i, r: Math.hypot(modC[i * 3], modC[i * 3 + 1]), z: modC[i * 3 + 2], at: h.point }; }
    return { type: 'part', k, part: o.userData.part, at: h.point };
  }
  function outline(pts, idx) { const p = new Float32Array(idx.length * 3); idx.forEach((i, k) => p.set(pts.slice(i * 3, i * 3 + 3), k * 3)); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#fff', depthTest: false, transparent: true })); l.renderOrder = TOP + 8; l.frustumCulled = false; G.mark.add(l); }
  /* light up whatever was chosen */
  function select(o) {
    sel = o; G.mark.traverse(x => { x.geometry?.dispose(); x.material?.dispose?.(); }); G.mark.clear(); for (const m of mats) if (m.emissive) m.emissiveIntensity = 0; if (!o) return;
    if (o.type === 'particle') { tube(G.mark, o.p.path, '#ffffff', o.p.lep ? 0.06 : 0.031); G.mark.children[0].renderOrder = TOP + 5; }
    else if (o.type === 'chamber') outline(chambers[o.i].c, EDGE); else if (o.type === 'module') outline(Array.from(setModules.P.slice(o.i * 12, o.i * 12 + 12)), [0, 1, 1, 2, 2, 3, 3, 0]);
    else if (o.type === 'part') for (const m of mats) if (m.userData.key === o.k && m.emissive) { m.emissive.copy(m.color); m.emissiveIntensity = 0.45; }
  }
  /* Look closer: move in along the line you are already looking along, so what you clicked stays in sight.
     off = where the free space between the panels is, in pixels from the middle of the view */
  function closer(off = [0, 0]) {
    if (!sel) return; ride = false; strayed = true; let p, R;
    if (sel.type === 'particle') { const P = sel.p, q = P.path.pts, end = P.shower, i = end ? q.length - 1 : Math.max(1, q.findIndex(v => Math.hypot(v[0], v[1]) > 0.55 || Math.abs(v[2]) > 1.6)), had = P.sp !== 'e' && P.sp !== 'ph'; p = new THREE.Vector3(...(end || q[i])); if (end) p.addScaledVector(new THREE.Vector3(...q[i]).sub(new THREE.Vector3(...q[i - 1])).normalize(), had ? 0.4 : 0.1); R = !end ? 4.2 : had ? 5.2 : 2.9; }
    else { p = sel.type === 'chamber' ? chambers[sel.i].m.clone() : sel.at ? sel.at.clone() : new THREE.Vector3(0, 0, sel.z || 0); R = { module: 2.4, vertex: 1.1, chamber: 9, tower: 3.6, bunch: 3 }[sel.type] || 7; }
    const d = camera.position.clone().sub(ctl.target).normalize(), L = Math.min(R, camera.position.distanceTo(p) * 0.7), to = p.clone().addScaledVector(d, L), px = 2 * L * Math.tan(camera.fov * Math.PI / 360) / host.clientHeight, x = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), y = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    for (const v of [p, to]) v.addScaledVector(x, -off[0] * px).addScaledVector(y, off[1] * px);
    if (!near) { const dir = camera.position.clone().sub(ctl.target); near = { home: [camera.position.clone(), ctl.target.clone()], turn: cut.uMid.value - Math.atan2(dir.y, dir.x) }; } near.R = L; fly = { p0: camera.position.clone(), a0: ctl.target.clone(), to, at: p, u: 0 };
  }
  function back() { if (!near) return; fly = { p0: camera.position.clone(), a0: ctl.target.clone(), to: near.home[0], at: near.home[1], u: 0, end: () => { near = null; } }; }
  function resize() { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); comp.setPixelRatio(renderer.getPixelRatio()); comp.setSize(w, h); Q.resize(); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  function style() {
    const glass = look.mode === 'glass', none = look.mode === 'none'; cut.uCap.value = glass ? 0 : 1; sun.intensity = 1.8 * look.op; hemi.intensity = 0.7 * look.op;
    for (const m of mats) { const line = m.userData.line, w = !glass && !line; m.visible = !none && (glass || !line); m.opacity = glass ? Math.min(1, m.userData.op * look.op * (line ? 1.3 : GLASS[m.userData.key] || 1.7)) : 1; if (!line) m.envMapIntensity = 0.55 * look.op; if (m.depthWrite !== w) { m.depthWrite = w; m.needsUpdate = true; } }
    for (const o of trk.g.children) if (o.userData.thin) o.visible = glass;
  }
  /* turn the opening towards the camera; close it and slice the middle when looking down the beam */
  function aim() {
    /* close up, the opening follows the direction you look in. Following the camera itself would cut away the part you came to see */
    if (near && !fly && camera.position.distanceTo(ctl.target) > near.R * 2.6 + 1) near = null;
    const p = near ? camera.position.clone().sub(ctl.target) : camera.position, q = Math.min(1, Math.max(0, (Math.abs(p.z) / Math.max(0.01, p.length()) - 0.9) / 0.07)), e = q * q * (3 - 2 * q);
    if (e < 0.98) { const d = Math.atan2(p.y, p.x) + (near ? near.turn : 0) - cut.uMid.value; cut.uMid.value += Math.atan2(Math.sin(d), Math.cos(d)) * 0.25; }
    cut.uHalf.value = (1 - e) * 1.54; cut.uZ.value.set(Math.sign(p.z) || 1, 1.1 + (1 - e) * 24);
  }
  resize(); view(1, true); style();
  /* ---- the dive: k from 0 (detector) to 1 (proton size) ---- */
  function dive(k) {
    if (!saved) { saved = [camera.position.clone(), ctl.target.clone()]; fly = null; near = null; ride = false; ctl.enabled = false; for (const l of [...labels, ...tags]) l.el.style.display = 'none'; select(null); }
    inside = k >= 0.5; if (inside) { Q.approach((k - 0.5) * 2); Q.active(k >= 1); } else { Q.active(false); const v = new THREE.Vector3(...(dive.at || [0, 0, 0])), e = k * 2, d = saved[0].clone().sub(saved[1]).normalize(), r = saved[0].distanceTo(v), R = r * Math.pow(0.03 / r, e); camera.position.copy(saved[0].clone().sub(v).normalize().lerp(d, e).normalize().multiplyScalar(R).add(v)); ctl.target.copy(saved[1].clone().lerp(v, Math.min(1, e * 2.2))); camera.lookAt(ctl.target); aim(); }
    if (k <= 0) { camera.position.copy(saved[0]); ctl.target.copy(saved[1]); saved = null; ctl.enabled = true; inside = false; }
  }
  return { Q, dive, diving: () => !!saved, setModules, rich: v => { if (v !== undefined) { rich = v; seen = slow = 0; } return rich; }, whenSlow: f => { onSlow = f; }, diveAt: v => { dive.at = v; }, pickAny, select, closer, back, close: () => !!near && !fly?.end, settle: () => { if (fly) fly.u = 0.9999; }, parts: () => parts, setEvent, setTime, setChambers, view, render, resize, isRiding: () => ride, chamberCount: () => chambers.length,
    layer: (k, v) => { layers[k].visible = v; }, show: (k, v) => { on[k] = v; G[k].visible = v; moveHeads(uT.value); }, labels: v => { showLab = v; }, mode: m => { look.mode = m; style(); }, opacity: v => { look.op = v; style(); },
    canvas: () => { draw(); return renderer.domElement; } };
}
