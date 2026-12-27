// The best recorded flight of a map, flown again beside the player as a translucent figure.
import * as THREE from 'three';
import { mat, MATID, GHOST } from './mat.js';
import { nearD } from './shared.js';
import { Character } from './character.js';
import { Canopy } from './canopy.js';
import { clamp, damp, lerp, sstep } from './lib.js';

const V = THREE.Vector3, UP = new V(0, 1, 0), MODES = ['free', 'wing', 'deploy', 'canopy'], TICK = .05, MAXN = 2400, KEY = 'skydive-ghost', SEG = 18; export const MAXD = 40000;
// a sample is: ticks since the last one, movement in decimetres, attitude, mode, two values of that mode
const b64 = (a) => { let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.slice(i, i + 8192)); return btoa(s); };
const vi = (o, n) => { let z = n < 0 ? -n * 2 - 1 : n * 2; while (z > 127) { o.push(z % 128 + 128); z = Math.floor(z / 128); } o.push(z); };

export class Recorder {
  reset() { this.o = [1]; this.n = 0; this.tk = 0; this.p = [0, 0, 0]; this.next = 0; }
  add(J, end) {
    if (!this.o || this.n >= MAXN || !end && J.t < this.next) return; const m = MODES.indexOf(J.mode); if (m < 0) return;
    const tk = Math.round(J.t / TICK); if (this.n && tk <= this.tk) return; vi(this.o, tk - this.tk); this.tk = tk; const P = J.pos.toArray(); for (let i = 0; i < 3; i++) { const q = Math.round(P[i] * 10); vi(this.o, q - this.p[i]); this.p[i] = q; }
    const q = J.q, s = q.w < 0 ? -127 : 127; for (const k of ['x', 'y', 'z']) this.o.push(Math.round(q[k] * s) + 128); const u = (x) => Math.round(clamp(x, 0, 1) * 255), w = (x) => u(x * .3 + .5);
    this.o.push(m, ...(m < 2 ? [w(J.pitch), w(m ? J.phi : J.roll)] : m === 2 ? [u(J.line), u(J.open)] : [u(J.bl), u(J.br)])); this.n++; this.next = J.t + (m === 3 ? .5 : .25);
  }
  text() { return this.o && this.n > 8 && this.n < MAXN ? b64(this.o) : ''; }
}

// comes from other players' pages, so every number is checked; null when anything is off
export function decode(d) {
  try {
    if (typeof d !== 'string' || d.length > MAXD) return null; const s = atob(d); let i = 0; const by = () => { if (i >= s.length) throw 0; return s.charCodeAt(i++); }, rv = () => { let z = 0, k = 1, c; do { c = by(); z += (c & 127) * k; k *= 128; if (k > 1e12) throw 0; } while (c > 127); return z % 2 ? -(z + 1) / 2 : z / 2; };
    if (by() !== 1) return null; const L = []; let tk = 0; const p = [0, 0, 0];
    while (i < s.length) { const dt = rv(); if (dt < (L.length ? 1 : 0) || dt > 1200 || L.length >= MAXN) return null; tk += dt; for (let k = 0; k < 3; k++) { p[k] += rv(); if (Math.abs(p[k]) > 5e5) return null; } const x = (by() - 128) / 127, y = (by() - 128) / 127, z = (by() - 128) / 127, m = by(); if (m > 3) return null; L.push({ t: tk * TICK, p: new V(p[0] / 10, p[1] / 10, p[2] / 10), q: new THREE.Quaternion(x, y, z, Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z))).normalize(), m, a: by() / 255, b: by() / 255 }); }
    return L.length > 8 ? L : null;
  } catch { return null; }
}

// flights of this browser, one per map: {place: {k, n, d}}
export const mine = { all() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }, get(p) { const g = this.all()[p]; return g && typeof g.k === 'number' && typeof g.n === 'string' ? g : null; }, put(p, g) { const a = this.all(); if (typeof p === 'string') for (const k in a) if (k[0] === 'd') delete a[k]; a[p] = g; /* of the daily flights only the newest day stays */ try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* private mode */ } } };

export class Ghost {
  constructor(near, far) { this.near = near; this.far = far; this.L = null; this.live = false; this.pos = new V(); }
  load(g) { this.L = null; this.hide(); if (!g) return false; if (this.src !== g.d) { this.src = g.d; this.dec = decode(g.d); } if (!this.dec) return false; this.L = this.dec; this.name = g.n; this.score = -g.k; this.i = 0; if (!this.hero) this.build(); return true; }
  build() { GHOST.on = true; MATID.v = 3; this.hero = new Character(); this.can = new Canopy(); MATID.v = 0; { const g = new THREE.BufferGeometry(), n = (SEG + 1) * 2, I = []; for (let j = 0; j < SEG; j++) I.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 2, j * 2 + 1, j * 2 + 3); g.setIndex(I); for (const k of ['position', 'normal']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 3), 3)); this.trail = new THREE.Mesh(g, mat({ color: 0x9fd8ff, side: THREE.DoubleSide })); this.trail.frustumCulled = false; } GHOST.on = false; for (const o of [this.hero.group, this.can.group]) o.traverse((m) => m.layers.disable(1)); this.hide(); } // casts no shadow
  hide() { this.live = false; if (this.hero) this.hero.group.visible = this.can.group.visible = this.trail.visible = false; }
  // everything is drawn once behind the black of the fade, so no shader is built in mid-air
  warm(at) { for (const o of [this.hero.group, this.can.group, this.trail]) { this.near.add(o); o.visible = true; o.position.copy(at); } this.hero.suitUp(true); GHOST.k.value = 1; }
  // where the flight was at a moment; i is the sample at or after which to look back
  at(time, i, out) {
    const L = this.L; while (i > 0 && L[i].t > time) i--; const a = L[i], b = L[i + 1], z = L[Math.max(0, i - 1)], c = L[Math.min(L.length - 1, i + 2)], w = b.t - a.t, k = clamp((time - a.t) / w, 0, 1);
    const va = b.p.clone().sub(z.p).multiplyScalar(w / Math.max(b.t - z.t, .01)), vb = c.p.clone().sub(a.p).multiplyScalar(w / Math.max(c.t - a.t, .01)), k2 = k * k, k3 = k2 * k; return out.copy(a.p).multiplyScalar(2 * k3 - 3 * k2 + 1).addScaledVector(va, k3 - 2 * k2 + k).addScaledVector(b.p, 3 * k2 - 2 * k3).addScaledVector(vb, k3 - k2);
  }
  // a short ribbon along the last moments of the path, turned to the camera, so the figure can be followed from afar
  ribbon(time, cam, show) {
    const T = this.trail; T.visible = show; if (!show) return; const P = T.geometry.attributes.position, N = T.geometry.attributes.normal, H = this.hero.group, o = this.pos, q = new V(), d = new V(), e = new V(), s = new V(), prev = o.clone(), far = sstep(8, 40, o.distanceTo(cam)); T.position.copy(o);
    for (let j = 0; j <= SEG; j++) { this.at(Math.max(0, time - j / SEG * .9), this.i, q); d.copy(j ? prev : o).sub(q); if (d.lengthSq() < 1e-6) d.set(0, 0, 1).applyQuaternion(H.quaternion); prev.copy(q); e.copy(cam).sub(q); const l = e.length(); e.normalize(); s.crossVectors(d, e).normalize().multiplyScalar(lerp(.05, .22, far) * (1 - j / SEG) * sstep(4, 14, l) * sstep(0, .12, j / SEG)); q.sub(o); P.setXYZ(j * 2, q.x + s.x, q.y + s.y, q.z + s.z); P.setXYZ(j * 2 + 1, q.x - s.x, q.y - s.y, q.z - s.z); N.setXYZ(j * 2, e.x, e.y, e.z); N.setXYZ(j * 2 + 1, e.x, e.y, e.z); }
    P.needsUpdate = N.needsUpdate = true; T.updateMatrixWorld(true);
  }
  update(dt, t, time, cam, me, wing) {
    const L = this.L; if (!L) return; const H = this.hero, G = H.group, C = this.can, first = !this.live; if (first) this.i = 0; while (this.i < L.length - 2 && L[this.i + 1].t <= time) this.i++;
    const i = this.i, a = L[i], b = L[i + 1], done = time >= b.t, k = clamp((time - a.t) / (b.t - a.t), 0, 1), m = done ? -1 : a.m, A = lerp(a.a, b.m === a.m ? b.a : a.a, k), B = lerp(a.b, b.m === a.m ? b.b : a.b, k);
    this.at(time, i, G.position);
    G.quaternion.copy(a.q).slerp(b.q, k); if (done) { const f = new V(0, 0, 1).applyQuaternion(G.quaternion); G.quaternion.setFromAxisAngle(UP, Math.atan2(f.x, f.z)); } this.pos.copy(G.position); this.live = true; G.visible = true;
    const un = (x) => (x - .5) / .3, S = (f) => Math.sin(t * f) * .015;
    if (m === 0) { const p = un(A), tr = sstep(.2, .7, p) * (1 - sstep(.9, 1.3, p)), dv = sstep(.95, 1.35, p), sl = sstep(-.02, -.17, p); H.pose({ box: Math.max(0, 1 - tr - dv - sl), track: tr, dive: dv, slow: sl }, dt, 6, { uaL: [S(14), 0, S(17)], uaR: [S(12), 0, S(15)] }); }
    else if (m === 1) { const p = un(A), dv = clamp(p, 0, 1), fl = clamp(-p, 0, 1), s = sstep(.15, 1.3, time); H.pose({ wing: s * Math.max(0, 1 - dv - fl), wingDive: s * dv, wingFlare: s * fl, stand: (1 - s) * .4, cheer: (1 - s) * .6 }, dt, 6, { uaL: [S(16), 0, S(21)], uaR: [S(13), 0, S(18)] }); }
    else if (m === 2) H.pose({ pull: 1 - sstep(0, .5, A), opening: sstep(0, .5, A) * (1 - sstep(.7, 1, B)), toggles: sstep(.7, 1, B) }, dt, 9);
    else if (m === 3) { const l = Math.min(A, B); H.pose({ toggles: 1 - l, brakes: l }, dt, 9, { uaL: [0, 0, -1.75 * (A - l)], uaR: [0, 0, 1.75 * (B - l)] }); } else H.pose({ stand: 1 }, dt, 6);
    const cn = m > 1; H.suitUp(wing, !cn); H.col.uFlap.value = m === 0 || m === 1 ? .5 : .05; H.col.uDrop.value = cn ? 1 : 0; C.group.visible = cn; if (cn) { const s = C.s; Object.assign(s, m === 2 ? { line: A, open: B, bl: 0, br: 0 } : { line: 1, open: 1, bl: damp(s.bl, A, 9, dt), br: damp(s.br, B, 9, dt) }); C.group.position.copy(G.position); C.group.quaternion.copy(G.quaternion); }
    const sc = G.position.distanceTo(cam) < nearD() ? this.near : this.far; for (const o of [G, C.group, this.trail]) if (o.parent !== sc) sc.add(o); G.updateMatrixWorld(true); if (cn) { C.group.updateMatrixWorld(true); C.update(t, H.hands(C.group)); }
    const d = G.position.distanceTo(me); GHOST.k.value = sstep(1.6, 7, Math.min(d, G.position.distanceTo(cam) + 1)); if (GHOST.k.value < .02) G.visible = C.group.visible = false; this.ribbon(time, cam, G.visible && !cn && time > .3); // both leave from one spot, so it stays out of the player's own body
  }
}
