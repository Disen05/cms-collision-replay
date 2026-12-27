/* Inside the collision, at the size of a proton. Units here: femtometres (1 fm = 10^-15 m).
   Everything in this scene is an illustration. From the event itself come: the incoming partons (simulated events only),
   the momentum fractions x, the mass, and the directions of leptons and jets.
   The scene is a pure function of u (0 to 1), so it can be paused and scrubbed. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export const RP = 0.84;                                           // proton charge radius, fm
const HIT = 0.36, FLAT = 0.36, RGB = ['#ff4d5e', '#4be37a', '#4f8dff'], GLUON = '#ffb84a';
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), ramp = (u, a, b) => { const x = clamp((u - a) / (b - a)); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export const missName = b => b < 0.35 ? 'nearly head-on' : b < 1.0 ? 'off-centre' : b < 1.6 ? 'edge to edge' : 'a near miss';

export function createQuantum(dom, host) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#05060c');
  const camera = new THREE.PerspectiveCamera(40, 1, 0.02, 3000), ctl = new OrbitControls(camera, dom); ctl.enableDamping = true; ctl.enabled = false; ctl.minDistance = 1.2; ctl.maxDistance = 26; ctl.enablePan = false;
  const uN = { value: 0 }; let hidden = [];

  /* ---- balls: quarks, hadrons. One instanced mesh, refilled every frame ---- */
  const NB = 520, bg = new THREE.SphereGeometry(1, 22, 16), bc = new Float32Array(NB * 4); bg.setAttribute('aC', new THREE.InstancedBufferAttribute(bc, 4).setUsage(THREE.DynamicDrawUsage));
  const balls = new THREE.InstancedMesh(bg, new THREE.ShaderMaterial({ transparent: true, depthWrite: true,
    vertexShader: 'attribute vec4 aC;varying vec4 vC;varying vec3 vN,vV;void main(){vC=aC;vec4 m=modelViewMatrix*instanceMatrix*vec4(position,1.);vN=normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*normal);vV=normalize(-m.xyz);gl_Position=projectionMatrix*m;}',
    fragmentShader: 'varying vec4 vC;varying vec3 vN,vV;void main(){float f=clamp(dot(normalize(vN),normalize(vV)),0.,1.),l=clamp(dot(normalize(vN),normalize(vec3(.4,.8,.6))),0.,1.),s=pow(clamp(dot(reflect(-normalize(vec3(.4,.8,.6)),normalize(vN)),normalize(vV)),0.,1.),40.);vec3 c=vC.rgb*(.3+.75*l+.7*pow(1.-f,2.2))+s*.6;gl_FragColor=vec4(c,vC.a);\nif(!(gl_FragColor.a>=0.&&gl_FragColor.r<1e4))discard;\n#include <colorspace_fragment>\n}' }), NB);
  balls.frustumCulled = false; scene.add(balls); let nb = 0; const O = new THREE.Object3D(), K = new THREE.Color();
  let who = null, items = []; const as = w => { who = w; };
  const ball = (p, r, color, a = 1) => { if (nb >= NB || a < 0.02 || r <= 0) return; if (who && a > 0.12) items.push({ who, p: p.clone(), r }); O.position.copy(p); O.scale.setScalar(r); O.updateMatrix(); balls.setMatrixAt(nb, O.matrix); K.set(color); bc.set([K.r, K.g, K.b, a], nb * 4); nb++; };

  /* ---- springs: gluons, W/Z waves, strings, straight tracks. The vertex shader bends one tube into any of them ---- */
  const L = 150, S = 6, tp = [], ti = []; for (let i = 0; i <= L; i++) for (let j = 0; j < S; j++) { tp.push(i / L, j / S, 0); if (i < L) { const q = i * S + j, e = i * S + (j + 1) % S; ti.push(q, e, q + S, e, e + S, q + S); } }
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); tg.setIndex(ti);
  const springMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { A: { value: V(0, 0, 0) }, B: { value: V(0, 0, 0) }, W: { value: V(0, 0, 0) }, C: { value: new THREE.Color() }, D: { value: new THREE.Color() }, amp: { value: 0 }, n: { value: 8 }, r: { value: 0.012 }, al: { value: 1 }, head: { value: 1 }, tail: { value: 0 }, wave: { value: 0 }, gaps: { value: 0 }, gw: { value: 0 }, uN },
    vertexShader: `uniform vec3 A,B,W;uniform float amp,n,r,wave,uN;varying float s;
      vec3 P(float s){vec3 d=B-A;float l=max(length(d),1e-4);vec3 t=d/l,u=normalize(cross(t,abs(t.x)<.9?vec3(1.,0.,0.):vec3(0.,1.,0.))),v=cross(t,u);float e=smoothstep(0.,.08,s)*smoothstep(1.,.92,s),a=s*n*6.2831853-uN*3.;
        vec3 q=A+d*s+W*4.*s*(1.-s);if(wave>.5)return q+u*sin(a)*amp*e;return q+(u*cos(a)+v*sin(a))*amp*e+t*sin(a)*amp*.75*e;}
      void main(){s=position.x;vec3 p=P(s),t=normalize(P(min(1.,s+.002))-P(max(0.,s-.002))),u=normalize(cross(t,abs(t.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.))),v=cross(t,u);float a=position.y*6.2831853;gl_Position=projectionMatrix*modelViewMatrix*vec4(p+(u*cos(a)+v*sin(a))*r,1.);}`,
    fragmentShader: 'uniform vec3 C,D;uniform float al,head,tail,gaps,gw,uN;varying float s;void main(){if(s>head||s<tail)discard;float a=al;if(gaps>0.){float g=abs(fract(s*gaps)-.5)*2.;a*=smoothstep(gw,gw*.7+.0001,g);if(a<.01)discard;}vec3 c=mix(C,D,s);float h=exp(-(head-s)*22.)*step(head,.999);gl_FragColor=vec4(c*(.72+.2*sin(s*40.-uN*9.))+h*.9,a);\nif(!(gl_FragColor.a>=0.&&gl_FragColor.r<1e4))discard;\n#include <colorspace_fragment>\n}' });
  const pool = Array.from({ length: 74 }, () => { const m = new THREE.Mesh(tg, springMat()); m.frustumCulled = false; m.visible = false; m.renderOrder = 4; scene.add(m); return m; }); let np = 0;
  const spring = (a, b, o) => { if (np >= pool.length || (o.al ?? 1) < 0.02) return; if (who && (o.al ?? 1) > 0.12) items.push({ who, a: a.clone(), b: b.clone(), bow: o.bow, w: o.amp || 0, head: o.head ?? 1 }); const m = pool[np++], u = m.material.uniforms; m.visible = true; u.A.value.copy(a); u.B.value.copy(b); u.W.value.copy(o.bow || V(0, 0, 0)); u.C.value.set(o.c); u.D.value.set(o.d || o.c); u.amp.value = o.amp ?? 0; u.n.value = o.n ?? 8; u.r.value = o.r ?? 0.012; u.al.value = o.al ?? 1; u.head.value = o.head ?? 1; u.tail.value = o.tail ?? 0; u.wave.value = o.wave ? 1 : 0; u.gaps.value = o.gaps || 0; u.gw.value = o.gw || 0; };

  /* ---- glowing skins: the protons, the short-lived boson ---- */
  const NOISE = 'float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}';
  const skin = (color, core) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { C: { value: new THREE.Color(color) }, al: { value: 1 }, core: { value: core }, uN },
    vertexShader: 'varying vec3 vP,vN,vV;void main(){vP=position;vec4 m=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-m.xyz);gl_Position=projectionMatrix*m;}',
    fragmentShader: NOISE + 'uniform vec3 C;uniform float al,core,uN;varying vec3 vP,vN,vV;void main(){float f=clamp(abs(dot(normalize(vN),normalize(vV))),0.,1.),n=ns(vP*3.2+uN*.5)*.6+ns(vP*7.5-uN*.8)*.4;float rim=pow(1.-f,2.4),fil=pow(clamp(1.-abs(n*2.-1.),0.,1.),7.);float a=mix(rim*.6+fil*.17+.02,pow(f,1.5)*(.35+.65*n),core);gl_FragColor=vec4(C*(1.+core*n),a*al);\nif(!(gl_FragColor.a>=0.&&gl_FragColor.r<1e4))discard;\n#include <colorspace_fragment>\n}' })); m.renderOrder = 3; m.visible = false; scene.add(m); return m; };
  const shell = [skin('#ff8b86', 0), skin('#7fb6ff', 0)], blob = [0, 1, 2].map(() => skin('#ffc74d', 1));
  const wave = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float k;varying vec2 q;void main(){float r=length(q),a=atan(q.y,q.x+1e-5),w=exp(-pow((r-k)*16.,2.))*(1.-k),g=exp(-r*r*(8.+90.*k))*(1.-k)*.55,y=pow(abs(sin(a*7.)*sin(a*3.+1.)),18.)*exp(-r*3.)*(1.-k);gl_FragColor=vec4(vec3(1.,.9,.72)*(w*.7+g+y*.6),clamp(w+g+y,0.,1.)*step(r,1.));}' })); wave.renderOrder = 8; scene.add(wave);

  /* ---- the vacuum: it is never still, so it gets faint flickers ---- */
  { const n = 2200, p = [], q = [], R = rng(5); for (let i = 0; i < n; i++) { p.push((R() - 0.5) * 26, (R() - 0.5) * 18, (R() - 0.5) * 34); q.push(R() * 6.28, R()); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(q, 2));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uN }, vertexShader: 'attribute vec2 q;varying float a;varying vec3 c;uniform float uN;void main(){a=pow(max(0.,sin(uN*(.5+q.y)+q.x)),6.);c=mix(vec3(.45,.55,1.),vec3(1.,.5,.6),q.y);vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp(46./-m.z,1.,9.);}', fragmentShader: 'varying float a;varying vec3 c;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c,a*.5*exp(-r*r*4.));}' })); m.frustumCulled = false; scene.add(m); }

  /* ---- words that follow things ---- */
  const tags = Array.from({ length: 16 }, () => { const e = document.createElement('span'); e.className = 'lab q'; e.style.display = 'none'; host.append(e); return e; }); let nt = 0; const pv = V(0, 0, 0);
  const tag = (p, s, c = '#f1eee7', a = 1) => { if (nt >= tags.length || a < 0.15) return; pv.copy(p).project(camera); const w = host.clientWidth, h = host.clientHeight; if (pv.z > 1 || Math.abs(pv.x) > 0.96 || pv.y > 0.93 || pv.y < -0.6) return; const e = tags[nt++]; if (e.textContent !== s) e.textContent = s; e.style.color = c; e.style.opacity = a; e.style.display = ''; e.style.transform = `translate(${((pv.x + 1) / 2 * w + 9).toFixed(1)}px,${((1 - pv.y) / 2 * h - 20).toFixed(1)}px)`; };

  /* ---- choosing things ---- */
  const mark = document.createElement('i'); mark.className = 'mark'; mark.style.display = 'none'; host.append(mark); let chosen = null; const sp = V(0, 0, 0);
  const scr = p => { sp.copy(p).project(camera); return sp.z > 1 ? null : [(sp.x + 1) / 2 * host.clientWidth, (1 - sp.y) / 2 * host.clientHeight]; }, size = (p, r) => r / Math.max(0.05, camera.position.distanceTo(p)) * host.clientHeight / 2 / Math.tan(camera.fov * Math.PI / 360);
  const along = (o, s) => { const p = o.a.clone().lerp(o.b, s); if (o.bow) p.addScaledVector(o.bow, 4 * s * (1 - s)); return p; };
  function pick(x, y) {
    let best = 9, hit = null; for (const o of items) { if (o.p) { const q = scr(o.p); if (!q) continue; const d = Math.hypot(q[0] - x, q[1] - y) - size(o.p, o.r), e = d < 0 ? d * 0.02 - 1 + camera.position.distanceTo(o.p) * 0.01 - 0.3 / (o.r + 0.05) * 0.1 : d; if (e < best) { best = e; hit = o.who; } }
      else { let l = null; for (let i = 0; i <= 14; i++) { const p = along(o, i / 14 * o.head), q = scr(p); if (q && l) { const dx = q[0] - l[0], dy = q[1] - l[1], t = clamp(((x - l[0]) * dx + (y - l[1]) * dy) / (dx * dx + dy * dy || 1)), d = Math.hypot(l[0] + t * dx - x, l[1] + t * dy - y) - Math.min(14, size(p, o.w)); if (Math.max(0.5, d) < best) { best = Math.max(0.5, d); hit = o.who; } } l = q; } } }
    if (hit) return hit; const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(x / host.clientWidth * 2 - 1, 1 - y / host.clientHeight * 2), camera); for (const n of [0, 1]) if (shell[n].visible && rc.intersectObject(shell[n]).length) return { t: 'proton', id: 'p' + n, n }; return { t: 'vacuum', id: 'vac' };
  }
  function ring() { const o = chosen && items.find(q => q.who.id === chosen.id), P = o ? (o.p || along(o, 0.5 * o.head)) : chosen?.t === 'proton' ? shell[chosen.n].position : null, q = P && scr(P); mark.style.display = q ? '' : 'none'; if (!q) return; const r = Math.max(12, size(P, o ? o.r || 0.1 : RP) * 1.25 + 5); mark.style.width = mark.style.height = 2 * r + 'px'; mark.style.transform = `translate(${(q[0] - r).toFixed(1)}px,${(q[1] - r).toFixed(1)}px)`; }

  /* ---- build one collision ---- */
  let I = null, seaA, seaB, soft, strings, hadr, sprays, b = 0.6;
  function setup(info) { I = info; b = info.b; build(); }
  function build() {
    const R = rng(I.seed | 0), inP = () => { let x, y, z; do { x = R() * 2 - 1; y = R() * 2 - 1; z = R() * 2 - 1; } while (x * x + y * y + z * z > 1); return V(x * RP * 0.86, y * RP * 0.86, z * RP * 0.86); };
    const mk = () => ({ val: [0, 1, 2].map(i => ({ p: inP().multiplyScalar(0.72), f: R() * 6, c: RGB[i] })), sea: Array.from({ length: 26 }, () => ({ p: inP(), f: R() * 6.28, w: 0.5 + R() * 1.4, k: Math.floor(R() * 3), q: R() < 0.45 })), glu: Array.from({ length: 7 }, () => [Math.floor(R() * 26), Math.floor(R() * 26), R() * 6]) });
    seaA = mk(); seaB = mk(); const over = Math.exp(-b * b / 0.9);                                        // how much the two protons overlap
    soft = Array.from({ length: glancing() ? 2 : Math.round(1 + 6 * over) }, (_, i) => ({ i: Math.floor(R() * 26), j: Math.floor(R() * 26), t: R() * 0.07, w: V((R() - 0.5) * 0.7, (R() - 0.5) * 0.7, 0) }));
    strings = glancing() ? [] : Array.from({ length: 3 + Math.round(3 * over) }, (_, i) => ({ i: i % 3, j: (i + 1) % 3, bow: V((R() - 0.5) * 1.6, (R() - 0.5) * 1.6, 0), br: 0.62 + R() * 0.1, n: 5 + Math.floor(R() * 5) }));
    hadr = strings.flatMap((s, k) => Array.from({ length: s.n }, (_, m) => ({ k, s: (m + 0.5) / s.n, d: V(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(3.4), c: Math.floor(R() * 3), f: R() * 6 })));
    sprays = I.jets.map(j => ({ d: j.d, bq: j.b, m: j.mid, h: Array.from({ length: 13 }, () => ({ o: V(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(1.0), v: 0.45 + R() * 0.6, c: Math.floor(R() * 3), f: R() * 6 })) }));
  }
  const glancing = () => b > 1.62;

  /* ---- draw the moment u ---- */
  function set(u, now) {
    nb = np = nt = 0; items = []; who = null; uN.value = now; const T = u - HIT, gl = glancing(), zc = T * (T < 0 ? 7 : 10.5), y0 = b / 2, after = ramp(u, HIT + 0.03, HIT + 0.3), split = 1 + after * 1.1;
    const shake = (q, a) => V(Math.sin(now * 2.1 * (q.w || 1) + q.f), Math.cos(now * 1.7 * (q.w || 1) + q.f * 2), Math.sin(now * 2.6 + q.f * 3)).multiplyScalar(a);
    const place = (sd, q, a = 0.06) => { const w = q.p.clone().add(shake(q, a)); w.z *= FLAT; if (!gl) { w.x *= split; w.y *= split; w.z *= 1 + after * 3.4; } w.y += sd * (y0 + (gl ? after * 0.5 : 0)); w.z += sd * zc; return w; };
    const whole = gl ? 1 : 1 - ramp(u, HIT + 0.0, HIT + 0.16), far = 1 - ramp(u, 0.86, 1) * 0.8;
    [[seaA, 1], [seaB, -1]].forEach(([P, sd], n) => {
      const sh = shell[n]; sh.visible = whole > 0.01; sh.position.set(0, sd * (y0 + (gl ? after * 0.5 : 0)), sd * zc); sh.scale.set(RP * 1.12, RP * 1.12, RP * 1.12 * FLAT * (gl ? 1 : 1 + after)); sh.material.uniforms.al.value = whole;
      const pos = P.sea.map(q => place(sd, q)), val = P.val.map(q => place(sd, q, 0.05)); P.pos = pos; P.vp = val; const dim = (gl ? 1 : 1 - ramp(u, 0.55, 0.72)) * far;
      P.sea.forEach((q, i) => { as({ t: q.q ? 'pair' : 'seaglue', id: 's' + n + i, n }); const pulse = 0.55 + 0.45 * Math.sin(now * q.w * 2 + q.f); if (q.q) { const d = shake(q, 0.045); ball(pos[i].clone().add(d), 0.028 * pulse + 0.01, RGB[q.k], dim * pulse); ball(pos[i].clone().sub(d), 0.028 * pulse + 0.01, ['#7df3ff', '#ff7ae8', '#ffe45c'][q.k], dim * pulse); } else ball(pos[i], 0.02 + 0.012 * pulse, GLUON, dim * (0.4 + 0.5 * pulse)); });
      const cyc = Math.floor(now * 1.3) + n;                                                                    // quarks swap colour each time a gluon passes between them
      val.forEach((p, i) => { as({ t: 'quark', id: 'v' + n + i, n, down: i === 2 }); ball(p, 0.088, RGB[(i + cyc) % 3], dim); }); for (let i = 0; i < 3; i++) as({ t: 'glue', id: 'g' + n + i, n }), spring(val[i], val[(i + 1) % 3], { c: RGB[(i + cyc) % 3], d: RGB[(i + 1 + cyc) % 3], amp: 0.045, n: 9, r: 0.0095, al: 0.8 * dim, bow: shake({ f: i * 2 + n }, 0.1) });
      for (const [i, j, f] of P.glu) { as({ t: 'glue', id: 'h' + n + i + '-' + j, n }); const a = 0.5 + 0.5 * Math.sin(now * 1.6 + f); spring(pos[i], pos[j], { c: GLUON, amp: 0.026, n: 9, r: 0.0055, al: a * 0.5 * dim * (1 - after) }); }
    });
    as(null);
    if (u < HIT - 0.06) { tag(V(0, y0 + RP, -(-zc)), 'proton', '#ffaaa5'); tag(V(0, -y0 - RP * 0.8, -zc), 'proton', '#a9cdff'); if (u > 0.08) { tag(seaA.vp[0], 'quark', '#dfe3ea', 0.9); if (seaA.pos[seaA.glu[0][0]]) tag(seaB.pos[seaB.glu[0][0]], 'gluons', GLUON, 0.9); } }

    /* soft gluon swaps while the protons overlap */
    for (const s of soft) { as({ t: 'swap', id: 'x' + s.i + '-' + s.j, gl }); const a = ramp(u, HIT - 0.07 + s.t, HIT - 0.03 + s.t) * (1 - ramp(u, HIT + 0.08 + s.t, HIT + 0.17 + s.t)); if (a > 0.02) { spring(seaA.pos[s.i], seaB.pos[s.j], { c: GLUON, d: '#ff8f3a', amp: 0.055, n: gl ? 13 : 11, r: 0.011, al: a, bow: s.w }); if (s === soft[0] && a > 0.5) tag(seaA.pos[s.i].clone().lerp(seaB.pos[s.j], 0.5).add(V(0, gl ? 0 : 0.75, 0)), gl ? 'two gluons swapped' : 'gluon exchange', GLUON, a); } }

    /* the hard hit */
    wave.visible = false; blob.forEach(m => { m.visible = false; });
    if (!gl) {
      const col = s => s === 'g' ? GLUON : '#ffffff', h1 = V(0, 0, zc), h2 = V(0, 0, -zc), inA = 1 - ramp(u, HIT - 0.004, HIT + 0.004), show = ramp(u, 0.12, 0.22);
      [[h1, 0, V(0, 0, -1)], [h2, 1, V(0, 0, 1)]].forEach(([p, n, back]) => { if (inA < 0.02) return; as({ t: 'hard', id: 'k' + n, n }); ball(p, 0.075 + 0.02 * Math.sin(now * 6), col(I.init[n]), inA); if (I.init[n] === 'g') spring(p.clone().addScaledVector(back, 0.55), p, { c: GLUON, amp: 0.06, n: 5, r: 0.013, al: inA * show }); else spring(p.clone().addScaledVector(back, 0.5), p, { c: '#ffffff', r: 0.012, al: inA * show * 0.8, tail: 0 }); tag(p.clone().add(V(0, n ? -0.32 : 0.3, 0)), I.name[n] + (I.x ? ` · ${(100 * I.x[n]).toPrecision(2)}%${host.clientWidth > 600 ? ' of the momentum' : ''}` : ''), n ? '#a9cdff' : '#ffaaa5', inA * show); });
      const k = (u - HIT) / 0.13; if (k > 0 && k < 1) { wave.visible = true; wave.material.uniforms.k.value = k; wave.quaternion.copy(camera.quaternion); wave.scale.setScalar(2.6); }
      const M = I.mids, live = ramp(u, HIT, HIT + 0.02), D1 = 0.50, die = ramp(u, D1, D1 + 0.045), at = M.map((m, i) => m.d.clone().multiplyScalar(M.length > 1 ? 0.75 * clamp((u - HIT) / (D1 - HIT)) : 0));
      const legs = I.legs, out = clamp((u - D1) / 0.42);
      if (I.kind === 'scatter') {                                                                             // two partons swap one hard gluon and bounce apart
        const a = clamp((u - HIT) / 0.5), d = I.jets.slice(0, 2).map(j => j.d), p0 = V(0, 0.22, 0), p1 = V(0, -0.22, 0); if (u >= HIT) { as({ t: 'hardglue', id: 'hg' }); spring(p0, p1, { c: GLUON, d: '#fff', amp: 0.08, n: 6, r: 0.02, al: 1 - ramp(u, HIT + 0.08, HIT + 0.16) }); if (u < HIT + 0.13) tag(V(0, 0, 0), 'one hard gluon', GLUON); d.forEach((x, i) => { as({ t: 'jet', id: 'j' + i, b: false }); const s = i ? p1 : p0; spring(s, s.clone().addScaledVector(x, 1.25), { c: '#fff', d: GLUON, r: 0.018, head: clamp(a * 3), al: 1 - ramp(u, 0.6, 0.75) }); }); }
      } else if (u >= HIT) M.forEach((m, i) => { const s = blob[i], al = live * (1 - die); if (al > 0.01) { s.visible = true; s.position.copy(at[i]); s.scale.setScalar((0.17 + 0.02 * Math.sin(now * 9 + i)) * (m.big || 1) * (1 + die * 1.6)); s.material.uniforms.C.value.set(m.c); s.material.uniforms.al.value = al; tag(at[i], m.n, m.c, al); items.push({ who: { t: 'mid', id: 'm' + i, m }, p: at[i].clone(), r: 0.2 }); } });
      if (I.kind !== 'scatter' && u > D1) {
        const t2 = out;
        if (t2 > 0) legs.forEach(l => { as({ t: 'leg', id: 'l' + legs.indexOf(l), l }); const s = at[l.mid] || at[0], e = s.clone().addScaledVector(l.d, 6.5); spring(s, e, { c: l.c, d: l.c, r: l.nu ? 0.006 : 0.013, head: Math.min(0.998, t2), al: (l.nu ? 0.5 : 1) * far }); if (!l.nu) ball(s.clone().addScaledVector(l.d, 6.5 * t2), 0.06, l.c); tag(s.clone().addScaledVector(l.d, Math.min(2.3, 6.5 * t2)), l.n, l.c, ramp(t2, 0.04, 0.12)); });
      }
      /* jets: a lone quark or gluon can't stay free, so it turns into a spray of hadrons */
      sprays.forEach((j, i) => { const s = at[j.m] || V(0, i ? -0.22 : 0.22, 0), t = clamp((u - (j.m === undefined ? HIT : D1)) / 0.45); if (t <= 0) return; as({ t: 'jet', id: 'j' + i, b: j.bq }); if (I.kind !== 'scatter') spring(s, s.clone().addScaledVector(j.d, 1.3), { c: j.bq ? '#fff' : GLUON, amp: j.bq ? 0 : 0.05, n: 9, r: 0.014, head: clamp(t * 3.2), al: 1 - ramp(t, 0.45, 0.8) }); for (const h of j.h) { as({ t: 'hadron', id: 'jh' + i + '-' + j.h.indexOf(h), jet: true }); const r = 6.4 * t * h.v; if (r < 0.75) continue; hadron(s.clone().addScaledVector(j.d, r).addScaledVector(h.o, r * 0.3), h, ramp(r, 0.75, 1.3) * far, now); } if (t > 0.26 && t < 0.62) tag(s.clone().addScaledVector(j.d, 2.0), j.bq ? 'b quark jet' : 'jet', '#ffcf9a'); });
      /* colour strings between what is left of the two protons. They stretch, snap, and every break makes a new quark pair */
      strings.forEach((s, k) => { const a = ramp(u, HIT + 0.05, HIT + 0.12) * (1 - ramp(u, s.br + 0.05, s.br + 0.12)), A = seaA.vp[s.i], B = seaB.vp[s.j], w = ramp(u, s.br - 0.02, s.br + 0.05); s.A = A; s.B = B; as({ t: 'string', id: 'c' + k, broken: w > 0 }); if (a > 0.02) spring(A, B, { c: '#ff9d6b', d: '#8fb7ff', amp: 0.02, n: 22, r: 0.02 * (1 - 0.4 * after), al: a * 0.55, bow: s.bow, gaps: w > 0 ? s.n : 0, gw: 1 - w * 0.65 }); if (!k && a > 0.6 && w <= 0) tag(A.clone().lerp(B, 0.62).add(s.bow), 'colour string', '#ffb08a', a); });
      for (const h of hadr) { as({ t: 'hadron', id: 'n' + hadr.indexOf(h) }); const s = strings[h.k], a = ramp(u, s.br, s.br + 0.07); if (a <= 0) continue; const t = u - s.br, p = s.A.clone().lerp(s.B, h.s).addScaledVector(s.bow, 4 * h.s * (1 - h.s)).addScaledVector(h.d, t * 1.6); hadron(p, h, a * far, now); if (h === hadr[2] && a > 0.6 && u < 0.86) tag(p, 'new hadrons', '#ffd0b0', a); }
    } else if (u > HIT + 0.16) { tag(V(0, y0 + after * 0.5 + RP, zc), 'proton survives', '#ffaaa5'); tag(V(0, -y0 - after * 0.5 - RP * 0.8, -zc), 'proton survives', '#a9cdff'); }

    as(null); ring(); balls.count = nb; balls.instanceMatrix.needsUpdate = true; bg.attributes.aC.needsUpdate = true; for (let i = np; i < pool.length; i++) pool[i].visible = false; for (let i = nt; i < tags.length; i++) tags[i].style.display = 'none';
  }
  function hadron(p, h, a, now) { const d = V(Math.cos(now * 5 + h.f), Math.sin(now * 5 + h.f), 0.3).multiplyScalar(0.036), r = 0.092 * Math.min(1, a * 1.5); ball(p.clone().add(d), 0.032, RGB[h.c], a); ball(p.clone().sub(d), 0.032, ['#7df3ff', '#ff7ae8', '#ffe45c'][h.c], a); ball(p, r, '#ffb48a', a * 0.28); }

  const home = V(5.7, 1.5, 2.1), dist = home.length(); let far = 1;
  return {
    scene, camera, ctl, setup, set, pick, select: w => { chosen = w; ring(); }, items: () => items, info: () => I, miss: x => { if (x !== undefined && x !== b) { b = x; build(); } return b; }, glancing,
    /* k: 0 = far away (400 fm), 1 = arrived */
    approach: k => { const r = dist * Math.pow(75, 1 - k) * Math.max(1, 1.15 / camera.aspect); camera.position.copy(home).normalize().multiplyScalar(r); ctl.target.set(0, 0, 0); camera.lookAt(0, 0, 0); },
    active: v => { ctl.enabled = v; if (!v) { tags.forEach(t => { t.style.display = 'none'; }); mark.style.display = 'none'; chosen = null; } }, resize: () => { camera.aspect = host.clientWidth / Math.max(1, host.clientHeight); camera.updateProjectionMatrix(); }
  };
}

/* ---- the words under the picture ---- */
export function story(u, I, b) {
  const g = b > 1.62, A = I.init[0] === 'g' && I.init[1] === 'g';
  if (u < 0.2) return ['Two bags of quarks and gluons', 'A proton is three main quarks in a churning sea of gluons and short-lived quark pairs. The gluons carry about half of its momentum.'];
  if (u < HIT - 0.03) return [g ? 'They only brush past each other' : `They meet ${missName(b)}`, g ? `The centres miss by ${b.toFixed(1)} fm, and a proton is about 0.8 fm in radius.` : `The centres miss by ${b.toFixed(1)} fm. Only the parts that overlap can hit each other. Most pieces fly straight through.`];
  if (g) return u < 0.6 ? ['Two gluons are swapped', 'Their colours cancel, so neither proton breaks. It only gets a small sideways push.'] : ['Both protons survive', 'Roughly a quarter of all proton collisions at the LHC end like this. No Z can be made, and the protons leave down the beam pipe unseen.'];
  if (u < HIT + 0.045) return I.kind === 'scatter' ? ['One hard hit', 'Two partons swap a gluon hard enough to be thrown out sideways. Around them, softer gluons are swapped too.'] : [A ? 'Two gluons fuse' : 'One pair hits hard', `${A ? 'Two gluons' : I.the} meet head-on at a single point, while the protons around them swap softer gluons.`];
  if (u < 0.5) return I.make;
  if (u < 0.62) return I.out;
  if (u < 0.78) return ['The broken protons pull on strings', 'Colour can’t be pulled apart. The field between the remnants stretches like elastic, then snaps. Each break makes a new quark and antiquark.'];
  return ['Everything becomes particles', 'The new quarks pair up into pions, kaons and protons. These are the soft tracks you will see fill the tracker.'];
}

/* the card for anything you click in here */
export function explain(w, I, s) {
  const E = s / 2000, g = s / 2 / 0.938, side = w.n ? 'the proton from the right' : 'the proton from the left', n0 = x => x.toPrecision(2), T = {
    proton: ['Proton', 'A crowd of quarks and gluons held together by the strong force. The three main quarks make up only about 1% of its mass. The rest is the energy of the motion and the gluons.', [['Energy', `${E} TeV`], ['Size', 'about 0.84 fm in radius at rest'], ['Flattened', `about ${Math.round(g / 100) * 100} times along its path. Drawn only 3 times`]]],
    quark: [w.down ? 'Down quark' : 'Up quark', 'One of the three main quarks. It changes colour every time it swaps a gluon.', [['Charge', w.down ? '−1/3' : '+2/3'], ['Mass', w.down ? 'about 4.7 MeV' : 'about 2.2 MeV'], ['Size', 'none ever measured. Drawn as a ball so you can see it'], ['Belongs to', side]]],
    pair: ['Sea quark pair', 'A gluon turned into a quark and an antiquark for a moment. They soon turn back. The antiquark that makes a Z comes from this sea.', [['Lasts', 'far less than 10⁻²³ s'], ['Belongs to', side]]],
    seaglue: ['Sea gluon', 'One of the many soft gluons inside a proton. Together, gluons carry about half of its momentum.', [['Mass', 'none'], ['Belongs to', side]]],
    glue: ['Gluon', 'The carrier of the strong force. It holds the quarks together, and it carries colour itself, so gluons also pull on each other.', [['Mass', 'none'], ['Charge', 'none, but it carries colour'], ['Belongs to', side]]],
    swap: [w.gl ? 'Two gluons swapped' : 'Soft gluon exchange', w.gl ? 'The colours of the two gluons cancel, so both protons stay whole.' : 'A gentle exchange between two bystanders. It links the colours of the two protons, and that is what breaks them.', [['How many', 'random here, more when the protons overlap more']]],
    hard: [I.name[w.n]?.replace(/^./, c => c.toUpperCase()), 'This is the one from its proton that hits head-on. Everything else in the proton is a bystander.', [['From', side], ...(I.x ? [['Momentum', `${n0(100 * I.x[w.n])}% of its proton, about ${n0(I.x[w.n] * s / 2)} GeV`, 'estimated'], ['Worked out from', 'the mass and direction of the pair'], ['Which kind', 'up, down or another. The data can’t tell']] : [['Momentum', 'unknown for this event']])]],
    hardglue: ['One hard gluon', 'It carries enough momentum to throw both partons out sideways.', []],
    mid: [w.m?.n?.replace(/^./, c => c.toUpperCase()), I.make?.[1] || '', []],
    leg: [w.l?.n, w.l?.nu ? 'A neutrino has no charge and almost never hits anything. CMS sees it only as missing momentum.' : 'It leaves the collision untouched, because it doesn’t feel the strong force. This is what CMS sees in the outer detector.', w.l?.l ? [['pT', `${w.l.l.pt.toFixed(1)} GeV`], ['Direction', `η ${w.l.l.eta.toFixed(2)}, φ ${w.l.l.phi.toFixed(2)}`.replace(/-/g, '−')]] : []],
    jet: [w.b ? 'Bottom quark' : 'Quark or gluon turning into a jet', 'It can’t travel alone. Its colour field keeps making new quark pairs, and a narrow spray of hadrons comes out.', [['Direction', 'from the jet in this event, when there is one']]],
    string: ['Colour string', 'The strong field between two pulled-apart colours. It doesn’t get weaker with distance, so it stores more and more energy until it snaps.', [['Pull', 'about 1 GeV per fm, the weight of roughly 16 tonnes'], ['Now', w.broken ? 'breaking' : 'stretching']]],
    hadron: [w.jet ? 'Hadron in a jet' : 'New hadron', 'A quark and an antiquark that found each other after a string snapped. Most are pions.', [['Seen by CMS as', 'a track or an energy deposit']]],
    vacuum: ['Empty space', 'Even here it isn’t quite empty. Quantum fields flicker all the time, and that is what the faint dots stand for.', []]
  }, [title, does, rows] = T[w.t] || T.vacuum, src = { hard: I.x ? 'estimated' : 'random', mid: 'calculated', leg: w.l?.nu ? 'drawing' : 'measured', quark: 'random', pair: 'random', seaglue: 'random', swap: 'random', string: 'random', hadron: 'random', jet: I.jets.length ? 'estimated' : 'random' }[w.t] || 'drawing'; return { title, does, rows, src, color: w.l?.c || w.m?.c || { proton: w.n ? '#a9cdff' : '#ffaaa5', glue: GLUON, seaglue: GLUON, swap: GLUON, hardglue: GLUON }[w.t] || '#f1eee7' };
}
