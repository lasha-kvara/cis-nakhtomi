// The record table shared by everybody: a Firebase Realtime Database spoken to over plain REST.
// What may be written is decided by database.rules.json; nothing here is trusted by the server.
import { who } from './score.js';
const DB = 'https://cis-nakhtomi-default-rtdb.europe-west1.firebasedatabase.app', SEC = 'skydive-key', SENT = 'skydive-sent', TOP = 25;
const KEYS = { s: (e) => -e[2], t: (e) => (e[7] <= 60 ? e[6] / (e[5] / 1000) : null), a: (e) => e[7] }; // smaller is better
const slug = (n) => encodeURIComponent(who(n).replace(/\./g, ',')), ANON = who('მოთამაშე');
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

export class Online {
  constructor(book, changed) {
    this.book = book; this.changed = changed; this.at = -9e9; this.sent = new Set(load(SENT, []));
    this.key = load(SEC, ''); if (!/^[a-f0-9]{24}$/.test(this.key)) { this.key = [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, '0')).join(''); keep(SEC, this.key); }
  }
  req(path, o = {}) { return fetch(DB + path, { ...o, signal: AbortSignal.timeout(6000) }); }
  put(path, v) { return this.req(path, { method: 'PUT', body: JSON.stringify(v) }); }
  // a name belongs to the browser that took it first; without a connection every name is fine
  async claim(name) { if (!DB) return true; try { const r = await this.put(`/n/${slug(name)}.json`, this.key); return r.status !== 401 && r.status !== 403; } catch { return true; } }
  // sends what the server has not seen yet, then reads the best of every map
  async sync(force) {
    if (this.busy) { this.more ||= force; return; } if (!DB || !force && performance.now() - this.at < 20000) return; this.busy = true; this.at = performance.now();
    try {
      const jobs = []; for (const w of [false, true]) for (let p = 0; p < 10; p++) for (const [m, by] of [['s', 'score'], ['t', 'time'], ['a', 'acc']]) for (const e of this.book.rank(by, p, w)) { const id = m + e[0], k = KEYS[m](e); if (k !== null && !this.sent.has(id) && who(e[1]) !== ANON) jobs.push([id, `/b/${p}/${m}/${slug(e[1])}.json`, { k, e }]); }
      await Promise.all(jobs.slice(0, 90).map(async ([id, path, v]) => { try { const r = await this.put(path, v); if (r.ok || r.status === 401 || r.status === 403) this.sent.add(id); } catch { /* next time */ } })); // a refusal means a better result is already there
      if (jobs.length) keep(SENT, [...this.sent].slice(-3000));
      let n = 0; await Promise.all(Array.from({ length: 30 }, async (_, i) => { try { const m = 'sta'[i % 3], r = await this.req(`/b/${i / 3 | 0}/${m}.json?orderBy=%22k%22&limitToFirst=${TOP}`); if (!r.ok) return; const L = Object.values(await r.json() || {}).map((x) => x?.e).filter(Array.isArray); for (const e of L) for (const q of 'sta') if (q === m) this.sent.add(q + e[0]); if (this.book.merge(L)) n++; } catch { /* offline */ } }));
      if (n) { keep(SENT, [...this.sent].slice(-3000)); this.changed(); }
    } finally { this.busy = false; if (this.more) { this.more = false; this.sync(true); } }
  }
}
