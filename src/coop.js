// Shared jumps for up to five players. Every player simulates only themselves and shares absolute state;
// the others are drawn from that state, extrapolated by the measured latency. Players who hold hands form
// a ring: one of them flies it, the rest keep their slot, and arm IK closes the last centimetres.
import { _ } from './i18n.js';
import { nearD } from './shared.js';
import * as THREE from 'three';
import { MATID } from './mat.js';
import { Character } from './character.js';
import { Canopy } from './canopy.js';
import { P2P, MAXP, codeFromUrl, newCode } from './p2p.js';
import { WEATHER, PLACES, isWing } from './data.js';
import { clamp, damp } from './lib.js';

const V = THREE.Vector3, UP = new V(0, 1, 0), ENV = ['place', 'weather', 'time', 'alt', 'wind', 'start', 'race'], GEAR = ['suit', 'suit2', 'trim', 'helmet', 'c1', 'c2', 'c3'];
const r2 = (x) => Math.round(x * 100) / 100, r4 = (x) => Math.round(x * 1e4) / 1e4, dir = (h) => new V(Math.sin(h), 0, Math.cos(h)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// everything below comes from other people's pages, so nothing is trusted
const num = (x, lo, hi, d = 0) => (typeof x === 'number' && isFinite(x) ? clamp(x, lo, hi) : d), arr = (a, n, lim) => (Array.isArray(a) && a.length === n && a.every((x) => typeof x === 'number' && isFinite(x) && Math.abs(x) <= lim) ? a : null);
export const cleanName = (s) => (typeof s === 'string' ? s.replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 16) : '');
// where each player stands in the plane, relative to the door
export const SEATS = [[-.06, .34], [-.3, -.38], [-.95, .36], [-1.05, -.37], [-1.65, 0]];
export const EDGE = [[-.12, 0], [-.12, .92], [-.12, -.92], [-.12, 1.75], [-.12, -1.75]]; // side by side on the exit platform
export const ringR = (n) => 1.02 + (n > 2 ? .36 / Math.tan(Math.PI / n) : 0);

class Mate {
  constructor(co, id, slot) { this.co = co; this.id = id; this.slot = slot; this.info = null; this.st = null; this.off = null; this.rtt = null; this.runSeen = null; this.live = false; this.order = 9; this.sc = -1; }
  age() { const s = this.st; return clamp((performance.now() - (s.t + this.off - (this.rtt || 0) / 2)) / 1000, 0, .8); }
  get fresh() { return !!this.st && performance.now() - this.st.at < 1600; }
  read(s, me) {
    const now = performance.now(), t = num(s.t, 0, 1e12, -1); if (t < 0 || (this.st && t <= this.st.t)) return;
    const p = arr(s.p, 3, 5e5), v = arr(s.v, 3, 900), q = arr(s.q, 4, 1.01), b = arr(s.b, 51, 20); if (!p || !v || !q || !b) return;
    const c = arr(s.c, 7, 10), cp = arr(s.cp, 3, 5e5), cq = arr(s.cq, 4, 1.01), hd = typeof s.hd === 'string' ? s.hd.slice(0, 64) : '';
    // clock offset from the fastest packet, one-way delay from the echoed stamp
    const off = now - t; this.off = this.off === null ? off : Math.min(this.off + .15, off);
    const e = s.e && typeof s.e === 'object' && Object.hasOwn(s.e, me) ? arr(s.e[me], 2, 1e12) : null; if (e && e[0] > 0) { const r = now - e[0] - e[1]; if (r >= 0 && r < 3000) this.rtt = this.rtt === null ? r : r < this.rtt ? r : this.rtt + (r - this.rtt) * .04; }
    this.st = { t, at: now, ph: ['menu', 'plane', 'fly', 'land', 'done'].includes(s.ph) ? s.ph : 'menu', p: new V(...p), v: new V(...v), q: new THREE.Quaternion(...q).normalize(), b, c, cp: cp && new V(...cp), cq: cq && new THREE.Quaternion(...cq).normalize(), rt: num(s.rt, 0, 600), fl: num(s.fl, 0, 2), sc: num(s.sc, -1, 1e6, -1), a: num(s.a, 0, 1e6), w: !!s.w, hd, h: num(s.h, -1e4, 1e4), fm: !!s.fm, inp: arr(s.in, 2, 1) || [0, 0], rc: arr(s.rc, 4, 1e9) };
    if (this.st.sc !== this.sc) { this.sc = this.st.sc; this.co.h.changed(); }
  }
  build() { MATID.v = 3 + this.slot; this.hero = new Character(); this.can = new Canopy(); MATID.v = 0; this.group = [this.hero.group, this.can.group]; this.hide(); this.paint(); }
  paint() { if (!this.hero || !this.info) return; const { g, pat, sk } = this.info, H = this.hero.col, C = this.can.col; H.uA.value.set(g[0]); H.uB.value.set(g[1]); H.uC.value.set(g[2]); H.uH.value.set(g[3]); C.uA.value.set(g[4]); C.uB.value.set(g[5]); C.uC.value.set(g[6]); C.uPat.value = pat; H.uSk.value = sk; }
  hide() { if (this.hero) this.hero.group.visible = this.can.group.visible = false; this.live = false; }
}

export class Coop {
  // h: {set, applyEnv(env), start(), state(), sceneNear, sceneFar, changed(), records(list), top()}
  constructor(h) {
    this.h = h; this.p2p = !window.claude?.use && /^https?:$/.test(location.protocol); this.link = ''; this.status = this.p2p ? 'off' : window.claude?.use ? 'connecting' : 'none'; this.rev = 0; this.run = 0; this.acc = 0; this.mates = new Map(); this.pool = []; this.others = 0; this.gone = ''; this.me = ''; this.order = 0;
    this.hold = ''; this.exitSet = new Set(); this.exitT = 0; this.jumpAt = 0; this.relT = -9e9;
    try { this.name = cleanName(localStorage.getItem('skydive-name') || ''); } catch { this.name = ''; }
    if (this.status === 'connecting') this.connect();
  }
  async connect() {
    let room = null; try { room = await window.claude.use('room'); } catch { /* same as unavailable */ }
    if (!room) return this.setS('none'); this.room = room;
    const dead = () => { this.end(); this.setS('none'); };
    room.onConnection((on) => { if (on && this.status === 'connecting') this.setS('off'); }, dead);
    room.onPeers(({ peers }) => { const n = peers.filter((p) => !p.sameTab && p.kind === 'viewer').length; if (n !== this.others) { this.others = n; this.h.changed(); } }, dead);
  }
  setS(s) { if (this.status !== s) { this.status = s; this.h.changed(); } }
  get on() { return !!this.sess; }
  get paired() { return this.status === 'paired'; }
  get list() { return [...this.mates.values()]; }
  get live() { return this.list.some((m) => m.live); }
  setName(n) { n = cleanName(n); if (!/[\p{L}\p{N}]/u.test(n)) { this.h.changed(); return false; } this.name = n; try { localStorage.setItem('skydive-name', this.name); } catch { /* private mode */ } this.pushInfo(); this.h.changed(); return true; }
  async toggle() {
    if (this.busy) return; if (this.sess) { this.end(); return this.setS('off'); }
    if (!this.room && !this.p2p || this.status === 'none') return; this.busy = true; this.setS('joining');
    try {
      const s = this.p2p ? this.direct() : await this.room.join('jump'); this.sess = s; this.joined = Date.now(); this.rev = 0; this.run = 0; this.setS('waiting'); this.pushInfo(); this.pushTop();
      s.onPeers(({ peers }) => this.peers(peers), () => { this.end(); this.setS('off'); });
    } catch { this.setS('error'); } this.busy = false;
  }
  direct() {
    const code = codeFromUrl() || newCode(); history.replaceState(null, '', '#j-' + code); this.link = location.href;
    return new P2P(code, (n) => { if (this.sess && !this.paired) this.setS(n); });
  }
  auto() { if (this.p2p && codeFromUrl() && !this.sess) this.toggle(); }
  end() { if (this.link) { this.link = ''; history.replaceState(null, '', location.pathname + location.search); } const s = this.sess; this.sess = null; for (const id of [...this.mates.keys()]) this.drop(id); this.gone = ''; this.hold = ''; this.order = 0; s?.leave?.().catch(() => {}); }
  drop(id) { const m = this.mates.get(id); if (!m) return; this.mates.delete(id); this.exitSet.delete(id); m.hide(); if (m.info) this.gone = m.info.name; if (m.hero) this.pool[m.slot] = m; }
  pushInfo() {
    if (!this.sess) return; const s = this.h.set; const env = Object.fromEntries(ENV.map((k) => [k, s[k]]));
    this.sess.presence({ i: { t: this.joined, n: this.name, env, rev: this.rev, run: this.run, g: GEAR.map((k) => s[k]), pat: s.pat, sk: s.skin, j: this.jumpAt ? [this.run, r2(this.jumpAt)] : 0 } }).catch(() => {});
  }
  pushTop() { if (this.sess) this.sess.presence({ r: this.h.top() }).catch(() => {}); }
  envChanged() { if (!this.sess) return; this.rev++; this.pushInfo(); }
  peers(list) {
    if (!this.sess) return;
    const act = list.filter((p) => p.kind === 'viewer' && p.presence.i && typeof p.presence.i === 'object').map((p) => ({ p, t: num(p.presence.i.t, 0, 1e15, 1e15) })).sort((a, b) => a.t - b.t || (a.p.peer < b.p.peer ? -1 : 1));
    const me = act.findIndex((x) => x.p.sameTab); if (me < 0) return; this.me = act[me].p.peer; // the earliest arrivals play, in the same order on every page
    if (me >= MAXP) { for (const id of [...this.mates.keys()]) this.drop(id); return this.setS('full'); }
    this.order = me; const ids = new Set(); act.slice(0, MAXP).forEach(({ p }, k) => {
      if (k === me) return; ids.add(p.peer); let m = this.mates.get(p.peer);
      if (!m) { const used = new Set(this.list.map((x) => x.slot)); let s = 0; while (used.has(s)) s++; m = new Mate(this, p.peer, s); const old = this.pool[s]; if (old) Object.assign(m, { hero: old.hero, can: old.can, group: old.group }); this.mates.set(p.peer, m); this.gone = ''; }
      m.order = k; const ri = JSON.stringify(p.presence.i); if (ri !== m.rawI) { m.rawI = ri; this.readInfo(m, p.presence.i); }
      if (p.presence.s && p.presence.s !== m.rawS) { m.rawS = p.presence.s; m.read(p.presence.s, this.me); }
      if (p.presence.r) { const rr = JSON.stringify(p.presence.r); if (rr !== m.rawR) { m.rawR = rr; this.h.records(p.presence.r); } }
    });
    for (const id of [...this.mates.keys()]) if (!ids.has(id)) this.drop(id);
    if (this.mates.size) { if (this.cnt !== this.mates.size) { this.cnt = this.mates.size; this.h.changed(); } this.setS('paired'); } else { this.cnt = 0; if (!(this.p2p && ['full', 'error'].includes(this.status))) this.setS('waiting'); }
  }
  readInfo(m, i) {
    const g = Array.isArray(i.g) ? i.g : []; m.info = { name: cleanName(i.n) || _('მოთამაშე ') + (m.order + 1), g: GEAR.map((_, k) => (/^#[0-9a-f]{6}$/i.test(g[k]) ? g[k] : '#f06a1a')), pat: num(i.pat, 0, 5) | 0, sk: num(i.sk, 0, 2) | 0 }; m.paint();
    const rev = num(i.rev, 0, 1e9) | 0, e = i.env || {}; if (rev > this.rev || (rev === this.rev && m.order === 0)) {
      const env = { place: clamp(num(e.place, 0, PLACES.length - 1) | 0, 0, PLACES.length - 1), weather: typeof e.weather === 'string' && Object.hasOwn(WEATHER, e.weather) ? e.weather : 'cumulus', time: num(e.time, 0, 24, 14), alt: num(e.alt, 1000, 9000, 4000), wind: num(e.wind, 0, 14, 4), start: e.start === 'heli' ? 'heli' : 'cliff', race: e.race === 1 ? 1 : 0 }; if (!isWing(env.place)) env.race = 0;
      this.rev = rev; const s = this.h.set; if (ENV.some((k) => s[k] !== env[k])) { this.h.applyEnv(env); this.pushInfo(); }
    }
    const run = num(i.run, 0, 1e9) | 0, fresh = m.runSeen !== null && run > m.runSeen; m.runSeen = run; if (run > this.run) { this.run = run; this.jumpAt = 0; this.pushInfo(); if (fresh) this.h.start(); }
    const j = arr(i.j, 2, 1e9); if (j && j[0] === this.run && j[1] > 0 && (!this.jumpAt || j[1] < this.jumpAt)) { this.jumpAt = j[1]; this.pushInfo(); }
    this.h.changed();
  }
  busyAir() { return this.list.some((m) => ['plane', 'fly', 'land'].includes(m.st?.ph)); }
  // ---- boarding: everyone rides the same run-in, on the clock of the earliest player aboard ----
  aboard() { return this.list.filter((m) => m.st?.ph === 'plane' && m.fresh).sort((a, b) => a.order - b.order); }
  board() { if (!this.sess) return 0; const m = this.aboard().find((x) => x.st.rt < (isWing(this.h.set.place) ? 590 : 55)); if (m) { this.run = Math.max(this.run, m.runSeen || 0); return m.st.rt + m.age(); } return 0; }
  announce() { if (!this.sess || this.aboard().length) return; this.run = Math.max(this.run, ...this.list.map((m) => m.runSeen || 0)) + 1; this.jumpAt = 0; this.pushInfo(); }
  clock(rt) { const m = this.aboard()[0]; if (!m || m.order > this.order) return 0; const e = m.st.rt + m.age() - rt; return Math.abs(e) < 4 ? e : 0; }
  // one press starts a short count for the whole plane; returns false when alone, so the caller just jumps
  requestJump(rt) { if (!this.aboard().length) return false; if (!this.jumpAt) { this.jumpAt = rt + 3; this.pushInfo(); } return true; }
  // friends who have not reached the start yet, and friends still on their way down
  get missing() { return this.list.some((m) => m.fresh && ['menu', 'done'].includes(m.st.ph)); }
  get flying() { return this.list.some((m) => m.fresh && ['fly', 'land'].includes(m.st.ph)); }
  // players flying their wingsuits near this one
  wingmen(pos, r) { return this.list.filter((m) => m.live && m.fresh && m.st.ph === 'fly' && !m.st.c && m.hero.group.position.distanceTo(pos) < r).length; }
  exit() { // called at the moment of the exit
    const a = this.aboard(); this.jumpAt = 0; this.pushInfo(); if (!a.length) { this.hold = ''; return; } this.exitSet = new Set(a.map((m) => m.id)); this.exitT = performance.now(); this.hold = [{ id: this.me, order: this.order }, ...a].sort((x, y) => x.order - y.order)[0].id;
  }
  // ---- holding hands ----
  members(tok = this.hold) { // [{id, order, m}] with the flyer first; m is null for this player
    if (!tok) return []; const g = performance.now() - this.exitT < 1800, L = this.list.filter((m) => m.fresh && (m.st.hd === tok && m.st.fm || g && this.hold === tok && this.exitSet.has(m.id) && (m.st.ph === 'plane' || m.st.fm && !m.st.hd))).map((m) => ({ id: m.id, order: m.order, m }));
    if (this.hold === tok) L.push({ id: this.me, order: this.order, m: null }); return L.sort((a, b) => (b.id === tok) - (a.id === tok) || a.order - b.order);
  }
  release() { if (!this.hold) return false; this.hold = ''; this.relT = performance.now(); this.ring = null; this.exitSet.clear(); return true; }
  nearest(pos, max) { let b = null, bd = max; for (const m of this.list) if (m.live && m.st.fm && !(this.hold && m.st.hd === this.hold)) { const d = m.hero.group.position.distanceTo(pos); if (d < bd) { bd = d; b = m; } } return b && { m: b, d: bd }; }
  grab(m) { this.hold = m.st.hd || m.id; }
  // keeps the grip graph consistent while people come and go
  links(free) {
    if (!free) { this.hold = ''; return; } const now = performance.now(), T = this.hold; if (now - this.exitT < 1800 && T) return;
    if (!T) { if (now - this.relT > 1500) for (const m of this.list) if (m.fresh && m.st.fm && m.st.hd === this.me) { this.hold = this.me; this.linkT = now; } return; }
    const o = this.mates.get(T); // the player everybody in this ring points at
    if (T === this.me) { if (!this.list.some((m) => m.fresh && m.st.fm && m.st.hd === T)) { if (now - (this.linkT || 0) > 1200) this.hold = ''; } else this.linkT = now; return; }
    if (o && o.fresh && o.st.fm && o.st.hd === T) { this.linkT = now; this.ring = new Set(this.members(T).map((x) => x.id)); return; }
    if (o && o.fresh && o.st.fm && o.st.hd && o.st.hd !== this.me && !this.ring?.has(o.st.hd)) { this.hold = o.st.hd; return; }
    if (o && o.st?.hd === this.me && o.st.fm) { if (this.order < o.order) this.hold = this.me; return; } // both grabbed at once
    // the flyer let go: everybody left picks the same new one, whoever notices first
    if (now - (this.linkT || 0) > (o?.fresh ? 250 : 900)) { const g = this.ring || new Set(), rest = [{ id: this.me, order: this.order }, ...this.list.filter((m) => m.id !== T && g.has(m.id) && m.fresh && m.st.fm && (m.st.hd === T || g.has(m.st.hd)))].sort((a, b) => a.order - b.order); this.hold = rest.length > 1 ? rest[0].id : ''; this.linkT = now; }
  }
  slot() { // target of this player when somebody else flies the ring
    const L = this.members(), n = L.length, k = L.findIndex((x) => !x.m); if (n < 2 || k < 1 || !L[0].m?.live) return null; const f = L[0].m, R = ringR(n), h = f.st.h, mh = h + k * Math.PI * 2 / n;
    return { pos: f.hero.group.position.clone().addScaledVector(dir(h), R).addScaledVector(dir(mh), -R), vel: f.st.v, h: mh, n, k };
  }
  crew() { const L = this.members(); return { n: L.length, lead: L.length > 1 && !L[0].m, inp: L.filter((x) => x.m).map((x) => x.m.st.inp) }; }
  update(dt, t, L) { // L: {phase, plane, door, cam, hero}
    this.acc += dt; if (this.sess && this.acc > .045) {
      this.acc = 0; const s = this.h.state(), o = { t: Math.round(performance.now() * 10) / 10, ph: s.ph, p: s.p.toArray().map(r2), v: s.v.toArray().map(r2), q: s.q.toArray().map(r4), b: s.b.map(r2), rt: r2(s.rt), fl: r2(s.fl), sc: s.sc, a: s.a, w: s.w ? 1 : 0, hd: this.hold, h: r4(wrap(s.h)), fm: s.fm ? 1 : 0, in: s.in }; if (s.rc) o.rc = s.rc;
      if (s.c) { o.c = s.c.map(r2); if (s.cp) { o.cp = s.cp.toArray().map(r2); o.cq = s.cq.toArray().map(r4); } } o.e = {}; for (const m of this.list) if (m.st) o.e[m.id] = [m.st.t, Math.round((performance.now() - m.st.at) * 10) / 10];
      this.sess.presence({ s: o }).catch(() => {});
    }
    for (const m of this.list) this.draw(m, dt, t, L); this.arms(L, dt);
  }
  draw(m, dt, t, L) {
    const s = m.st, inP = s && (s.ph === 'plane' || s.ph === 'menu'); const vis = this.paired && !!s && !!m.info && (inP ? (s.ph === L.phase || (s.ph === 'plane' && L.phase !== 'menu')) && L.plane.visible : L.phase !== 'menu');
    if (!vis) { m.hide(); return; }
    if (!m.hero) m.build(); const H = m.hero, G = H.group, first = !m.live; m.live = true; G.visible = true;
    if (inP) { L.plane.updateMatrixWorld(true); const l = L.door.clone(), k = L.seats[m.order] || L.seats[4]; l.y = L.sy; l.x += k[0]; l.z += k[1]; G.position.copy(l.applyMatrix4(L.plane.matrixWorld)); G.quaternion.copy(L.plane.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2)); }
    else {
      const stale = performance.now() - s.at > 1500, tg = s.p.clone().addScaledVector(s.v, m.age()); if (!stale) G.position.addScaledVector(s.v, dt);
      if (first || G.position.distanceTo(tg) > 40) { G.position.copy(tg); G.quaternion.copy(s.q); } else { G.position.lerp(tg, 1 - Math.exp(-dt * (m.wasP ? 12 : 6))); G.quaternion.slerp(s.q, 1 - Math.exp(-dt * 14)); }
    }
    m.wasP = inP; let i = 0; for (const n in H.cur) { const c = H.cur[n]; for (let k = 0; k < 3; k++) c[k] = first ? s.b[i++] : damp(c[k], s.b[i++], 16, dt); H.b[n].rotation.set(c[0], c[1], c[2]); }
    H.col.uFlap.value = s.fl; const C = m.can, c = !inP && s.c; C.group.visible = !!c; H.col.uDrop.value = c ? 1 : 0; H.suitUp(L.wing, !c);
    if (c) {
      const z = C.s, k = first || !m.hadC ? 1 : 1 - Math.exp(-dt * 14); m.hadC = true; ['line', 'open', 'bl', 'br', 'fr'].forEach((n, j) => { z[n] += (clamp(c[j], 0, 1) - z[n]) * k; }); z.dead += (clamp(c[6], 0, 1) - z.dead) * k;
      if (s.cp && s.cq) { C.group.position.copy(s.cp); C.group.quaternion.copy(s.cq); } else { C.group.position.copy(G.position); C.group.quaternion.copy(G.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(UP, c[5])); }
    } else m.hadC = false;
    // beyond arm's length a player lives in the world pass, so hills and trees can hide them
    const sc = inP ? L.plane.parent : G.position.distanceTo(L.cam) < nearD() ? this.h.sceneNear : this.h.sceneFar; for (const g of m.group) if (g.parent !== sc) sc.add(g);
    G.updateMatrixWorld(true); if (c) { C.group.updateMatrixWorld(true); C.s.hp = C.group.worldToLocal(G.position.clone()).toArray(); C.update(t, H.hands(C.group)); }
  }
  // both arms of every grip reach for the same point between the two shoulders
  arms(L, dt) {
    const P = [], hero = (x) => (x.m ? x.m.hero : L.hero), done = new Set(); hero({}).group.updateMatrixWorld(true);
    if (L.wing) { /* wings need free arms */ } else if (L.phase === 'plane' || L.phase === 'menu') { const by = {}; by[this.order] = L.hero; for (const m of this.list) if (m.live && m.wasP) by[m.order] = m.hero; for (const [a, b] of [[0, 1], [2, 3]]) if (by[a] && by[b]) P.push([by[a], 'L', by[b], 'R']); }
    else for (const tok of new Set([this.hold, ...this.list.map((m) => m.st?.hd)])) { if (!tok || done.has(tok)) continue; done.add(tok); const M = this.members(tok).filter((x) => !x.m || x.m.live), n = M.length; if (n > 1) for (let i = 0; i < n; i++) P.push([hero(M[i]), 'R', hero(M[(i + 1) % n]), 'L']); }
    const want = new Map(); for (const [a, sa, b, sb] of P) { const p = a.shoulder(sa), q = b.shoulder(sb), d = p.distanceTo(q); if (d > 2.6) continue; const g = p.add(q).multiplyScalar(.5), w = clamp((2.6 - d) / .9, 0, 1); want.set(a.group.uuid + sa, [g, w]); want.set(b.group.uuid + sb, [g, w]); }
    for (const H of [L.hero, ...this.list.filter((m) => m.live).map((m) => m.hero)]) for (const s of ['L', 'R']) { const w = want.get(H.group.uuid + s); H.reach(s, w?.[0], w?.[1] || 0, dt); }
  }
}
