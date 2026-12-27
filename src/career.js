// Four licences, each earned by four tasks, one licence after another. Any flight counts for every open task of the
// current licence, whatever the player set out to do. Kept in this browser.
const DAY = { weather: 'clear', time: 14.2 }, NIGHT = { weather: 'clear', time: 23.6 };
// w: 0 parachute maps, 1 wingsuit valleys, absent for both; set: conditions the button prepares; p: progress shown in the air
export const flips = (s) => (s.kinds.KeyR || 0) + (s.kinds.KeyF || 0);
export const LIC = [
  { k: 'A', n: 'დამწყები', gift: 'პარაშუტის ნახატი „მზე“', T: [
    { id: 'a1', w: 0, t: 'პარაშუტით ფეხზე დაფრინდი', set: { ...DAY, alt: 4000, wind: 2 }, ok: (r) => r.g < 3 },
    { id: 'a2', w: 0, t: 'დაფრინდი სამიზნიდან 100 მეტრში', set: { ...DAY, alt: 4000, wind: 2 }, ok: (r) => r.g < 3 && r.d <= 100 },
    { id: 'a3', t: 'გაიარე 5 რგოლი ერთ ფრენაში', w0: 1, set: DAY, p: (s) => [s.gates, 5], ok: (r) => r.g !== 4 && r.gates >= 5 },
    { id: 'a4', w: 0, t: 'ერთ ხტომაში 2 სალტო გააკეთე', set: { ...DAY, alt: 4000, wind: 2 }, p: (s) => [flips(s), 2], ok: (r) => r.g !== 4 && r.flips >= 2 }] },
  { k: 'B', n: 'დამოუკიდებელი', gift: 'კომბინეზონის ნახატი „ელვა“', T: [
    { id: 'b1', w: 1, t: 'ვინგსუტით ხეობა გაიარე და ფეხზე დაფრინდი', set: DAY, ok: (r) => r.g < 3 && r.d <= 900 },
    { id: 'b2', t: 'დაფრინდი სამიზნიდან 25 მეტრში', w0: 0, set: { ...DAY, alt: 4000, wind: 2 }, ok: (r) => r.g < 3 && r.d <= 25 },
    { id: 'b3', w: 0, t: 'პარაშუტი 740–950 მეტრზე გახსენი და ფეხზე დაფრინდი', set: { ...DAY, alt: 4000, wind: 2 }, ok: (r) => r.g < 3 && r.open },
    { id: 'b4', t: 'გაიარე 6 რგოლი ზედიზედ', w0: 1, set: DAY, p: (s) => [s.run, 6], ok: (r) => r.g !== 4 && r.run >= 6 }] },
  { k: 'C', n: 'გამოცდილი', gift: 'პარაშუტის ნახატი „ვარსკვლავები“', T: [
    { id: 'c1', w: 0, t: 'ღამით დაფრინდი სამიზნიდან 50 მეტრში', set: { ...NIGHT, alt: 4000, wind: 2 }, ok: (r) => r.night && r.g < 3 && r.d <= 50 },
    { id: 'c2', w: 1, t: 'ვინგსუტით 320 კმ/სთ განავითარე და ფეხზე დაფრინდი', set: DAY, p: (s, v) => [Math.round(v * 3.6), 320], ok: (r) => r.g < 3 && r.v * 3.6 >= 320 },
    { id: 'c3', w: 0, t: 'წვიმაში დაფრინდი სამიზნიდან 100 მეტრში', set: { weather: 'rain', time: 14.2, alt: 4000, wind: 4 }, ok: (r) => ['rain', 'storm'].includes(r.wx) && r.g < 3 && r.d <= 100 },
    { id: 'c4', w: 1, t: 'გაიარე 12 რგოლი ერთ ხეობაში', set: DAY, p: (s) => [s.gates, 12], ok: (r) => r.g !== 4 && r.gates >= 12 }] },
  { k: 'D', n: 'ოსტატი', gift: 'კომბინეზონის ნახატი „ოქრო“', T: [
    { id: 'd1', w: 1, t: 'წითელ ხეობაში 4 000 ქულა დააგროვე', set: { ...DAY, place: 8 }, ok: (r) => r.place === 8 && r.g < 3 && r.sc >= 4000 },
    { id: 'd2', t: 'რბილად დაფრინდი სამიზნიდან 10 მეტრში', w0: 0, set: { ...DAY, alt: 4000, wind: 2 }, ok: (r) => r.g < 2 && r.d <= 10 },
    { id: 'd3', w: 1, t: 'ღამით ხეობაში გაიარე 10 რგოლი და ფეხზე დაფრინდი', set: NIGHT, p: (s) => [s.gates, 10], ok: (r) => r.night && r.g < 3 && r.gates >= 10 },
    { id: 'd4', w: 1, t: 'ხეობაში 7 000 ქულა დააგროვე', set: DAY, ok: (r) => r.g < 3 && r.sc >= 7000 }] },
];
// which licence (its number, from 1) opens which look
export const LOCK = { pat: { 4: 1, 5: 3 }, skin: { 1: 2, 2: 4 } };
const KEY = 'skydive-career', ALL = LIC.flatMap((l) => l.T);
export class Career {
  constructor() { let d = []; try { d = JSON.parse(localStorage.getItem(KEY)); } catch { /* private mode */ } this.done = new Set((Array.isArray(d) ? d : []).filter((x) => ALL.some((q) => q.id === x))); this.pick = ''; }
  count(i) { return LIC[i].T.filter((q) => this.done.has(q.id)).length; }
  get level() { let n = 0; while (n < LIC.length && this.count(n) === LIC[n].T.length) n++; return n; }
  has(key, v) { return (LOCK[key]?.[v] || 0) <= this.level; }
  task(id) { return ALL.find((q) => q.id === id); }
  // the task to remind of: the chosen one, or the next of the current licence that this kind of map allows
  goal(wing) { const fit = (q) => q && !this.done.has(q.id) && (q.w === undefined || !!q.w === wing), a = this.task(this.pick); return LIC[this.level]?.T.includes(a) && fit(a) ? a : LIC[this.level]?.T.find(fit) || null; }
  check(r) {
    const l0 = this.level, now = (LIC[l0]?.T || []).filter((q) => !this.done.has(q.id) && (q.w === undefined || !!q.w === r.wing) && q.ok(r)); if (!now.length) return { now, lic: [] };
    now.forEach((q) => this.done.add(q.id)); if (this.done.has(this.pick)) this.pick = ''; try { localStorage.setItem(KEY, JSON.stringify([...this.done])); } catch { /* ignore */ } return { now, lic: LIC.slice(l0, this.level) };
  }
}
