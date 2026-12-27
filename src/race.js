// A race down the valley: everybody leaves together and flies the same hoops, the last one is the finish.
// Each player times only their own flight. Gaps compare the moments two players were at the same place,
// so the delay of the connection does not change them.
import { _, dot } from './i18n.js';
export const PEN = 2; // seconds for a missed hoop
export const PLACE = ['პირველი', 'მეორე', 'მესამე', 'მეოთხე', 'მეხუთე'];
export const clock = (s, n = 1) => { const k = 10 ** n, v = Math.round(s * k); return Math.floor(v / k / 60) + ':' + String(((v % (60 * k)) / k).toFixed(n)).padStart(3 + n, '0').replace('.', dot()); };

const racer = (n, c) => ({ n, c, tr: [], z: -1e9, T: 0, pen: 0, fin: 0, seen: -1, at: performance.now(), pl: 0 });
export class Race {
  constructor(run, last, name, color) { this.run = run; this.last = last; this.end = last.pos.z; this.me = Object.assign(racer(name, color), { me: 1 }); this.L = new Map([['me', this.me]]); this.pl = -1; this.plT = 0; }
  static put(r, z, T) { r.T = T; if (z > r.z) { r.z = z; r.tr.push([z, T]); } }
  // when a player was at this point of the valley
  static when(r, z) { const L = r.tr; let a = 0, b = L.length - 1; if (b < 0) return r.T; if (z <= L[0][0]) return L[0][1]; if (z >= L[b][0]) return L[b][1]; while (b - a > 1) { const m = a + b >> 1; if (L[m][0] <= z) a = m; else b = m; } return L[a][1] + (L[b][1] - L[a][1]) * (z - L[a][0]) / (L[b][0] - L[a][0]); }
  miss(n = 1) { if (!this.me.fin) this.me.pen += PEN * n; }
  // own flight; true at the moment of the finish
  step(pos, T) {
    const m = this.me, o = this.last; if (m.fin) return false; const z0 = m.z; let t = T; if (pos.z >= this.end && z0 > -1e8) t = m.T + (T - m.T) * (this.end - z0) / Math.max(1e-6, pos.z - z0); Race.put(m, Math.min(pos.z, this.end), t); if (pos.z < this.end) return false;
    if (o.st === 0) { if (Math.hypot(pos.x - o.pos.x, pos.y - o.pos.y) > o.R + .8) this.miss(); o.st = 1; } m.fin = t; return true;
  }
  quit() { if (!this.me.fin) this.me.fin = -1; }
  get packet() { const m = this.me, r = (x) => Math.round(x * 1000) / 1000; return [this.run, r(m.T), m.pen, r(m.fin)]; }
  pull(mates) {
    const now = performance.now(); for (const m of mates) {
      const c = m.st?.rc; if (!c || c[0] !== this.run) continue; let e = this.L.get(m.id); if (!e) this.L.set(m.id, e = racer('', '#fff')); if (m.info) { e.n = m.info.name; e.c = m.info.g[0]; } if (e.seen === m.st.t) continue;
      e.seen = m.st.t; e.at = now; Race.put(e, Math.min(m.st.p.z, this.end), c[1]); e.pen = Math.max(0, c[2]); e.fin = c[3];
    }
    for (const e of this.L.values()) e.out = e.fin < 0 || !e.me && !e.fin && now - e.at > 9000; // gave up, crashed or left the room
  }
  gap(x) { const a = this.me; if (x === a) return 0; if (a.fin > 0 && x.fin > 0) return x.fin + x.pen - a.fin - a.pen; const z = Math.min(a.z, x.z); return Race.when(x, z) + x.pen - Race.when(a, z) - a.pen; }
  order() {
    const L = [...this.L.values()]; for (const x of L) x.d = this.gap(x); L.sort((a, b) => !!a.out - !!b.out || (a.out ? b.z - a.z : a.d - b.d)); return L;
  }
  get settled() { return [...this.L.values()].every((x) => x.fin || x.out); }
}
// what the table shows next to a name
export const mark = (x, i, L, n = 1) => (x.out ? _('ვერ მივიდა') : x.fin > 0 ? clock(x.fin + x.pen, n) : i ? '+' + Math.max(0, x.d - L[0].d).toFixed(1).replace('.', dot()) : _('ლიდერი'));
