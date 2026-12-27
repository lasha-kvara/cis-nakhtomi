// Air course, points and the shared record table.
import * as THREE from 'three';
import { COMMON, LIGHT } from './glsl.js';
import { S, pick } from './shared.js';
import { rng, clamp, sstep } from './lib.js';
import { MASS, density } from './physics.js';
import { isWing, midX, EXIT_S } from './data.js';

const V = THREE.Vector3;
export class Course {
  constructor(near, far) {
    this.near = near; this.far = far; this.list = []; this.geo = new THREE.TorusGeometry(1, .03, 14, 72); this.in = new THREE.TorusGeometry(.93, .008, 8, 72);
    this.pool = Array.from({ length: 22 }, () => {
      const u = { ...pick('uKeyDir', 'uKeyLow', 'uKeyHigh', 'tAmb', 'uOver', 'uFlash', 'uTime', 'uNight'), uC: { value: new THREE.Color() }, uHit: { value: 0 }, uNext: { value: 0 } };
      const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, toneMapped: false, vertexShader: 'out vec3 vN,vP,vO;void main(){vO=position;vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}',
        fragmentShader: `in vec3 vN,vP,vO;out vec4 o;uniform vec3 uC;uniform float uHit,uNext,uTime,uNight;${COMMON}${LIGHT}
        void main(){vec3 N=normalize(vN),V=normalize(cameraPosition-vP);float a=atan(vO.y,vO.x);float band=step(.5,fract(a*12./6.28318));vec3 al=mix(uC,vec3(.92),band*.85);
         vec3 kc=keyCol(vP.y),H=normalize(V+uKeyDir);vec3 c=al*(kc*(max(dot(N,uKeyDir),0.)*.8+.2)/PI+ambUp());c+=kc*pow(max(dot(N,H),0.),90.)*.35;c+=ambHz()*pow(1.-max(dot(N,V),0.),4.)*.5;
         float run=smoothstep(.75,1.,fract(a/6.28318*2.-uTime*.7));float base=lum(kc)*.12+lum(ambUp())+.02*uNight;c+=uC*base*(1.1*run*uNext+.35*uNext+uNight*3.);c=mix(c,vec3(1.,.95,.8)*base*4.,uHit);o=vec4(c,0.);}` });
      const g = new THREE.Group(); g.add(new THREE.Mesh(this.geo, m), new THREE.Mesh(this.in, m)); g.children.forEach((x) => { x.frustumCulled = false; }); g.visible = false; g.u = u; return g;
    });
  }
  clear() { this.list = []; this.i = 0; this.pool.forEach((g) => { g.visible = false; g.removeFromParent(); }); }
  add(pos, n, R, kind) { const g = this.pool[this.list.length]; if (!g) return; g.position.copy(pos); g.quaternion.setFromUnitVectors(new V(0, 0, 1), n); g.scale.setScalar(R); g.u.uHit.value = 0; g.u.uC.value.set(kind === 'gold' ? 0xf2a900 : kind === 'can' ? 0x18a0d8 : 0xff4a1c); g.visible = true; this.near.add(g); this.list.push({ g, pos: pos.clone(), n: n.clone(), R, kind, st: 0, t: 0, side: null }); }
  // hoops along the neutral fall line, each shifted by what a tracking body can cover
  freefall(wind, p0, v0, surf, seed, from = 420, step = 340) {
    this.clear(); const r = rng(seed), p = p0.clone(), v = v0.clone(), off = new V(), dt = .05, turb = wind.turb; wind.turb = 0; let next = p.y - from, a = r() * 6.283, i = 0;
    for (let k = 0; k < 6000; k++) {
      const agl = p.y - surf(p.x, p.z); if (agl < 1350) break; const w = wind.at(agl, 0, p), q = v.clone().sub(w), s = q.length(); q.multiplyScalar(-.5 * density(p.y) * s * .62 / MASS); q.y -= 9.80665; v.addScaledVector(q, dt); p.addScaledVector(v, dt);
      if (p.y < next) { if (i) { a += (r() - .5) * 2.6; const m = 22 + r() * 30; off.x += Math.cos(a) * m; off.z += Math.sin(a) * m; } const gold = i % 3 === 2; this.add(p.clone().add(off), v.clone().normalize(), gold ? 7 : 10, gold ? 'gold' : 'ff'); next -= step; i++; }
    }
    wind.turb = turb;
  }
  // hoops down the valley of a wingsuit map: through every bend, sinking quickly to treetop height and staying there
  wing(w, surf, y0, seed) {
    this.clear(); const r = rng(seed + 5), P = [], clear = (x, z, R) => { let h = -1e9; for (let i = 0; i < 13; i++) { const a = i * .5236, q = i ? R : 0; h = Math.max(h, surf(x + Math.cos(a) * q, z + Math.sin(a) * q)); } return h; }; let wob = r() * 6.28, y = y0 - 480, px = 0, ps = EXIT_S - 640;
    for (let s = ps; s > 740; s -= 205) {
      wob += 1.1 + r(); const m = midX(w, -s), off = Math.sin(wob) * (w.hw > 150 ? 22 : 9); let x = m + off, g = clear(x, -s, 20); const g0 = clear(m, -s, 20); if (g > g0 + 14) { x = m; g = g0; }
      const L = P.length ? Math.hypot(x - px, ps - s) : 0, t = sstep(3400, 4600, s), want = g + 40 + 235 * t; y = Math.max(g + 31, Math.min(y - .16 * L, Math.max(want, y - .58 * L))); px = x; ps = s; P.push(new V(x, y, -s));
    }
    P.forEach((p, i) => { const b = P[Math.min(i + 1, P.length - 1)], a = P[Math.max(0, i - 1)], n = new V((midX(w, p.z + 6) - midX(w, p.z - 6)) / 12, 0, 1).normalize(), gold = i % 4 === 3; n.y = (b.y - a.y) / Math.max(1, Math.hypot(b.x - a.x, b.z - a.z)); this.add(p, n.normalize(), gold ? 10 : 15, gold ? 'gold' : 'ff'); this.list.at(-1).low = 80; });
  }
  // hoops along a flyable approach from the opening point to the target
  canopy(wind, p0, heading, surf, seed) {
    this.clear(); const r = rng(seed + 77), p = p0.clone(), dt = .25, turb = wind.turb; wind.turb = 0; let h = heading, t = 0, last = -4, sgn = r() < .5 ? 1 : -1; const hx = 10.4, sink = 4.6;
    for (let k = 0; k < 3000; k++) {
      const agl = p.y - surf(p.x, p.z); if (agl < 75) break; const w = wind.at(agl, 0, p).clone(), left = agl / sink, aim = new V(-w.x * left * .55, 0, -w.z * left * .55), dx = aim.x - p.x, dz = aim.z - p.z, d = Math.hypot(dx, dz);
      const spare = agl / sink * hx - d; let tr; if (spare > 260 && d < 420) tr = sgn * .2; else { let e = Math.atan2(dx, dz) - h; e = Math.atan2(Math.sin(e), Math.cos(e)); tr = clamp(e * .5, -.24, .24) + Math.sin(t * .23 + seed) * .06; }
      h += tr * dt; const v = new V(Math.sin(h) * hx + w.x, -sink, Math.cos(h) * hx + w.z); p.addScaledVector(v, dt); t += dt; if (t - last > 13 && t > 7) { last = t; const n = this.list.length; if (n < 14) this.add(p.clone(), v.normalize(), 11, n % 4 === 3 ? 'gold' : 'can'); }
    }
    wind.turb = turb;
  }
  // returns 'hit'/'miss' events for the next hoop
  update(dt, t, pos, cam) {
    const out = []; this.list.forEach((o, i) => {
      if (o.st === 0) { const d = pos.clone().sub(o.pos), k = d.dot(o.n), rad = Math.sqrt(Math.max(0, d.lengthSq() - k * k)); if (o.side !== null && o.side < 0 && k >= 0) { if (rad < o.R + .8) { o.st = 1; out.push({ hit: o, i }); } else { o.st = 2; out.push({ miss: o, i }); } } else if (k > 30 || pos.y < o.pos.y - (o.low || 45)) { o.st = 2; out.push({ miss: o, i }); } o.side = k; }
      if (o.st) o.t += dt; const nx = this.next() === o; o.g.u.uNext.value = nx ? 1 : 0; if (o.st === 1) { o.g.u.uHit.value = 1; o.g.scale.setScalar(o.R * (1 + o.t * .8)); } if (o.t > .55 && o.g.visible) o.g.visible = false;
      const sc = o.pos.distanceTo(cam) < 330 ? this.near : this.far; if (o.g.parent !== sc) sc.add(o.g);
    }); return out;
  }
  next() { return this.list.find((o) => o.st === 0); }
}

// ---- points ----
export const TRICK = [120, 80, 50, 25, 10];
export class Score {
  constructor() { this.reset(); }
  reset() { Object.assign(this, { p: { gates: 0, tricks: 0, team: 0, speed: 0, open: 0, prox: 0, life: 0 }, streak: 0, run: 0, gates: 0, golds: 0, kinds: {}, teamT: 0, combo: false, v: 0 }); }
  get air() { return Object.values(this.p).reduce((a, b) => a + b, 0); }
  gate(o) { const x = (o.kind === 'gold' ? 250 : 100) + Math.min(this.streak, 6) * 25; this.streak++; this.run = Math.max(this.run, this.streak); this.gates++; if (o.kind === 'gold') this.golds++; this.p.gates += x; return x; }
  trick(k) { const n = this.kinds[k] = (this.kinds[k] || 0) + 1; let x = TRICK[Math.min(n, TRICK.length) - 1]; const cap = 700 - this.p.tricks; x = Math.max(0, Math.min(x, cap)); this.p.tricks += x; let combo = 0; if (!this.combo && Object.keys(this.kinds).length === 4) { this.combo = true; combo = 200; this.p.tricks += combo; } return [x, combo]; }
  team(dt, n) { this.teamT += dt; const b = this.p.team; this.p.team = Math.min(900, b + dt * 14 * (n - 1)); return Math.floor(this.p.team / 100) > Math.floor(b / 100); }
  dive(v) { const l = v > 80 ? 2 : v > 68 ? 1 : 0; if (l <= this.v) return 0; const x = (l === 2 ? 350 : 150) - this.p.speed; this.v = l; this.p.speed += x; return x; }
  // flying close to rock or ground: the nearer and the faster, the more
  near(dt, d, v) { this.rate = d < 60 && v > 25 ? (8 + 52 * (1 - d / 60) ** 1.4) * clamp(v / 50, .4, 1.5) : 0; const b = this.p.prox; this.p.prox = Math.min(3000, b + this.rate * dt); return Math.floor(this.p.prox / 250) > Math.floor(b / 250); }
  fast(v) { const l = v > 97 ? 2 : v > 83 ? 1 : 0; if (l <= this.v) return 0; const x = (l === 2 ? 350 : 150) - this.p.speed; this.v = l; this.p.speed += x; return x; }
  openedWing(h) { const x = h > 420 ? 0 : h > 280 ? 100 : h >= 130 ? 250 : 0; this.p.open = x; return x; }
  opened(agl) { const x = agl > 1150 ? 0 : agl > 950 ? 100 : agl >= 740 ? 250 : 0; this.p.open = x; return x; }
}

// ---- records: kept in this browser and exchanged with everybody you jump with ----
export const who = (n) => n.normalize('NFKC').toLocaleLowerCase('ka').replace(/\s+/g, ' ').trim(); // two spellings of one name are one player
const KEY = 'skydive-board', okS = (x, n) => typeof x === 'string' && x.length <= n, okN = (x, a, b) => typeof x === 'number' && isFinite(x) && x >= a && x <= b;
// [id, name, score, place, weather, altitude, seconds, metres, hoops, players, date]
export const valid = (e) => Array.isArray(e) && e.length === 11 && okS(e[0], 14) && /^[a-z0-9]+$/.test(e[0]) && okS(e[1], 16) && okN(e[2], 0, 30000) && okN(e[3], 0, 10) && okS(e[4], 10) && okN(e[5], 0, 10000) && okN(e[6], 0, 9999) && okN(e[7], 0, 1e6) && okN(e[8], 0, 60) && okN(e[9], 1, 5) && okN(e[10], 0, 1e14);
export class Board {
  constructor(clean) { this.clean = clean; this.l = []; try { this.l = (JSON.parse(localStorage.getItem(KEY)) || []).filter(valid); } catch { /* private mode */ } }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.l)); } catch { /* ignore */ } }
  trim() { // the best sixty by every measure stay
    const keep = new Set(); for (const w of [false, true]) for (const by of ['score', 'time', 'acc']) { this.rank(by, -1, w).slice(0, 60).forEach((e) => keep.add(e)); for (let p = 0; p < 10; p++) if (isWing(p) === w) this.rank(by, p, w).slice(0, 25).forEach((e) => keep.add(e)); } this.l = this.l.filter((e) => keep.has(e)); }
  add(e) { this.l.push(e); this.trim(); this.save(); }
  merge(list) { if (!Array.isArray(list)) return false; let n = 0; const has = new Set(this.l.map((e) => e[0])); for (const e of list.slice(0, 40)) if (valid(e) && !has.has(e[0])) { const c = [...e]; c[1] = this.clean(c[1]); this.l.push(c); has.add(c[0]); n++; } if (n) { this.trim(); this.save(); } return n > 0; }
  // one row per player: only the best jump by the chosen measure
  rank(by = 'score', place = -1, wing = false) { const L = this.l.filter((e) => isWing(e[3]) === wing && (place < 0 || e[3] === place) && (by === 'score' ? e[2] > 0 : e[2] > 0 && (by === 'time' ? e[7] <= 60 : true))); const k = { score: (e) => -e[2], time: (e) => e[6] / (e[5] / 1000), acc: (e) => e[7] }[by]; const seen = new Set(); return L.sort((a, b) => k(a) - k(b) || a[10] - b[10]).filter((e) => { const n = who(e[1]); return !seen.has(n) && seen.add(n); }); }
  top() { const s = new Set(); for (const w of [false, true]) for (const by of ['score', 'time', 'acc']) this.rank(by, -1, w).slice(0, by === 'score' ? 10 : 3).forEach((e) => s.add(e)); return [...s]; }
}
