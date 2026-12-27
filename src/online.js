// The record table shared by everybody: a Firebase Realtime Database spoken to over plain REST.
// What may be written is decided by database.rules.json; nothing here is trusted by the server.
import { _ } from './i18n.js';
import { who } from './score.js';
import { PLACES } from './data.js';
import { decode, MAXD } from './ghost.js';
const DB = 'https://cis-nakhtomi-default-rtdb.europe-west1.firebasedatabase.app', SEC = 'skydive-key', SENT = 'skydive-sent', TOP = 25;
const DRY = DB.startsWith('https') && /^(localhost|127\.0\.0\.1)$/.test(location.hostname); // a copy run for testing never writes to the real table
const KEYS = { s: (e) => -e[2], t: (e) => (e[7] <= 60 ? e[6] / (e[5] / 1000) : null), a: (e) => e[7] }; // smaller is better
const slug = (n) => encodeURIComponent(who(n).replace(/\./g, ',')), ANON = who('მოთამაშე');
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

export class Online {
  constructor(book, changed) {
    this.book = book; this.changed = changed; this.at = -9e9; this.ghosts = {}; this.sent = new Set(load(SENT, []));
    this.key = load(SEC, ''); if (!/^[a-f0-9]{24}$/.test(this.key)) { this.key = [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, '0')).join(''); keep(SEC, this.key); }
  }
  req(path, o = {}) { return fetch(DB + path, { ...o, signal: AbortSignal.timeout(6000) }); }
  async put(path, v) { return DRY ? { ok: false, status: 0 } : this.req(path, { method: 'PUT', body: JSON.stringify(v) }); }
  // a name belongs to the browser that took it first; without a connection every name is fine
  async claim(name) { if (!DB) return true; try { const r = await this.put(`/n/${slug(name)}.json`, this.key); return r.status !== 401 && r.status !== 403; } catch { return true; } }
  // the recorded best flight of a map (its index) or of a day ('d20814'): {k, n, d}
  async ghost(p) { if (!DB) return; try { const r = await this.req(typeof p === 'number' ? `/g/${p}.json` : `/d/${p.slice(1)}/g.json`), g = r.ok && await r.json(); if (g && typeof g.k === 'number' && g.k < 0 && g.k >= -30000 && decode(g.d)) this.ghosts[p] = { k: g.k, n: this.book.clean(g.n) || _('მოთამაშე'), d: g.d }; } catch { /* offline */ } }
  async sendGhost(e, d, p = e[3]) {
    const k = -e[2]; if (!DB || d.length > MAXD || who(e[1]) === ANON) return; await this.ghost(p); if (this.ghosts[p] && this.ghosts[p].k <= k) return; const y = typeof p === 'number' ? null : +p.slice(1), day = y === null ? {} : { y };
    try { const u = who(e[1]).replace(/\./g, ','); await this.put(y === null ? `/b/${p}/s/${slug(e[1])}.json` : `/d/${y}/b/${slug(e[1])}.json`, { k, ...day, e }); const r = await this.put(y === null ? `/g/${p}.json` : `/d/${y}/g.json`, { k, n: e[1], u, ...day, d }); if (r.ok) this.ghosts[p] = { k, n: e[1], d }; } catch { /* the local copy stays */ }
  }
  // the table of one day; own is this browser's best of that day, sent first when the server lacks it
  async day(d, own) {
    if (!DB) return null; const get = async () => { const r = await this.req(`/d/${d}/b.json?orderBy=%22k%22&limitToFirst=${TOP}`); return r.ok ? Object.values(await r.json() || {}).map((x) => x?.e).filter(Array.isArray) : null; };
    try { const L = await get(); if (!L || !own || who(own[1]) === ANON || L.some((e) => e[0] === own[0]) || this.daySent === own[0]) return L; const r = await this.put(`/d/${d}/b/${slug(own[1])}.json`, { k: -own[2], y: d, e: own }); if (r.ok || r.status === 401) this.daySent = own[0]; return r.ok ? await get() : L; } catch { return null; }
  }
  // sends what the server has not seen yet, then reads the best of every map
  async sync(force) {
    if (this.busy) { this.more ||= force; return; } if (!DB || !force && performance.now() - this.at < 20000) return; this.busy = true; this.at = performance.now();
    try {
      const jobs = []; for (const w of [false, true]) for (let p = 0; p < PLACES.length; p++) for (const [m, by] of [['s', 'score'], ['t', 'time'], ['a', 'acc']]) for (const e of this.book.rank(by, p, w)) { const id = m + e[0], k = KEYS[m](e); if (k !== null && !this.sent.has(id) && who(e[1]) !== ANON) jobs.push([id, `/b/${p}/${m}/${slug(e[1])}.json`, { k, e }]); }
      await Promise.all(jobs.slice(0, 90).map(async ([id, path, v]) => { try { const r = await this.put(path, v); if (r.ok || r.status === 401 || r.status === 403) this.sent.add(id); } catch { /* next time */ } })); // a refusal means a better result is already there
      if (jobs.length) keep(SENT, [...this.sent].slice(-3000));
      let n = 0; await Promise.all(Array.from({ length: PLACES.length * 3 }, async (_, i) => { try { const m = 'sta'[i % 3], r = await this.req(`/b/${i / 3 | 0}/${m}.json?orderBy=%22k%22&limitToFirst=${TOP}`); if (!r.ok) return; const L = Object.values(await r.json() || {}).map((x) => x?.e).filter(Array.isArray); for (const e of L) for (const q of 'sta') if (q === m) this.sent.add(q + e[0]); if (this.book.merge(L)) n++; } catch { /* offline */ } }));
      if (n) { keep(SENT, [...this.sent].slice(-3000)); this.changed(); }
    } finally { this.busy = false; if (this.more) { this.more = false; this.sync(true); } }
  }
}
