// The challenge of the day: one map, weather, hour and set of hoops for everybody, worked out from the date alone.
import { _ } from './i18n.js';
import { PLACES, WEATHER, isWing } from './data.js';
import { rng } from './lib.js';
import { valid, who } from './score.js';

const DAY = 864e5, OFF = 144e5, KEY = 'skydive-day'; // a day starts at midnight in Tbilisi (UTC+4) on every machine
export const today = () => Math.floor((Date.now() + OFF) / DAY), left = () => DAY - (Date.now() + OFF) % DAY;
export const dayDate = (d) => new Date(d * DAY); // read it with the UTC getters

// in every round each map comes up once, never twice in a row; the eleventh map joins on day D1, earlier days keep the round of ten
const D1 = 20820, deck = (b, n) => { const r = rng(b * 6151 + 11), a = Array.from({ length: n }, (_, i) => i); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export function conditions(d) {
  const old = d < D1, n = old ? 10 : PLACES.length, k = old ? d : d - D1, b = Math.floor(k / n) + (old ? 0 : 1e4), D = deck(b, n), L = b === 1e4 ? deck(D1 / 10 - 1, 10) : deck(b - 1, n); if (D[0] === L.at(-1)) [D[0], D[1]] = [D[1], D[0]]; const place = D[k % n], wing = isWing(place), r = rng(d * 7919 + 3), of = (a) => a[Math.floor(r() * a.length)];
  // no fog and no thunderstorm: the target has to be visible and reachable against the wind
  const weather = of(['clear', 'clear', 'cumulus', 'cumulus', 'cumulus', 'overcast', 'windy', 'rain', ...(PLACES[place].st === 0 ? ['snow'] : [])]), time = of([6.4, 9.5, 12.5, 15.5, 17.6, ...(weather === 'clear' && !wing ? [23] : [])]);
  return { place, weather, time, alt: 3000 + 500 * Math.floor(r() * 7), wind: Math.min(7, WEATHER[weather].wind), start: r() < .6 ? 'cliff' : 'heli' };
}
export const daySeed = (d) => 1 + d * 31 % 999983;

// the table of one day: what the server has, together with this browser's own best
export class DayBoard {
  constructor(net, clean) { this.net = net; this.clean = clean; this.d = 0; this.L = []; try { this.own = JSON.parse(localStorage.getItem(KEY)); } catch { /* private mode */ } if (!this.own || !valid(this.own.e)) this.own = null; }
  fits(e) { if (!valid(e)) return false; const c = conditions(this.d); return e[2] > 0 && e[3] === c.place && e[4] === c.weather && (isWing(c.place) || e[5] === c.alt); }
  mine() { return this.own?.d === this.d && this.fits(this.own.e) ? this.own.e : null; }
  open(d) { if (this.d !== d) { this.d = d; this.L = []; } }
  add(d, e) { this.open(d); const o = this.mine(); if (o && o[2] >= e[2]) return; this.own = { d, e }; try { localStorage.setItem(KEY, JSON.stringify(this.own)); } catch { /* private mode */ } }
  async load(d) { this.open(d); const o = this.mine(); const L = await this.net.day(d, o); if (L && this.d === d) this.L = L.filter((e) => this.fits(e)).map((e) => { const c = [...e]; c[1] = this.clean(c[1]) || _('მოთამაშე'); return c; }); }
  rank() { const o = this.mine(), seen = new Set(); return [...this.L, ...(o ? [o] : [])].sort((a, b) => b[2] - a[2] || a[10] - b[10]).filter((e) => { const n = who(e[1]); return !seen.has(n) && seen.add(n); }); }
}
