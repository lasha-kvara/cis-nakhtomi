export const WEATHER = {
  clear:  { n: 'მოწმენდილი', cov: .16, base: 1900, top: 2700, dens: .8, er: .42, anv: 0, mie: .34, fog: 0, fh: 100, rain: 0, snow: 0, gs: 0, wet: 0, storm: 0, wind: 2.5, turb: .15, over: 0 },
  cumulus:{ n: 'ღრუბლიანი', cov: .47, base: 1400, top: 2500, dens: 1, er: .36, anv: 0, mie: .45, fog: 0, fh: 100, rain: 0, snow: 0, gs: 0, wet: 0, storm: 0, wind: 4, turb: .35, over: .04 },
  overcast:{ n: 'მოღრუბლული', cov: .84, base: 1300, top: 2500, dens: .8, er: .3, anv: .5, mie: 1.7, fog: 0, fh: 100, rain: 0, snow: 0, gs: 0, wet: .1, storm: 0, wind: 5.5, turb: .4, over: .78 },
  fog:    { n: 'ნისლი', cov: .8, base: 170, top: 470, dens: .75, er: .3, anv: .9, mie: 1.5, fog: .0062, fh: 95, rain: 0, snow: 0, gs: 0, wet: .25, storm: 0, wind: 1, turb: .05, over: .45 },
  rain:   { n: 'წვიმა', cov: .9, base: 900, top: 3400, dens: 1, er: .3, anv: .6, mie: 4, fog: .00016, fh: 700, rain: .75, snow: 0, gs: 0, wet: 1, storm: 0, wind: 7, turb: .6, over: .9 },
  storm:  { n: 'ჭექა-ქუხილი', cov: .86, base: 800, top: 5600, dens: 1.25, er: .34, anv: .55, mie: 4.5, fog: .00018, fh: 700, rain: 1, snow: 0, gs: 0, wet: 1, storm: 1, wind: 10, turb: 1, over: .95 },
  snow:   { n: 'თოვლი', cov: .84, base: 900, top: 2600, dens: .8, er: .3, anv: .5, mie: 3, fog: .0003, fh: 500, rain: 0, snow: .85, gs: 1, wet: 0, storm: 0, wind: 3.5, turb: .3, over: .8 },
  windy:  { n: 'ქარიანი', cov: .5, base: 1700, top: 2900, dens: .9, er: .5, anv: 0, mie: .5, fog: 0, fh: 100, rain: 0, snow: 0, gs: 0, wet: 0, storm: 0, wind: 9.5, turb: .9, over: .06 },
};
// st: ground style (0 temperate, 1 tropical, 2 red rock, 3 sand), sn: how much lower the snow line sits (m), top: highest ground.
// w: wingsuit map. The valley follows x = a·sin(z/la+pa) + b·sin(z/lb+pb) from the exit (z = -5300) down to the target at the origin.
export const PLACES = [
  { n: 'კავკასიონი', d: 'თოვლიანი მწვერვალები, ტბა და სვანური კოშკები', st: 0, sn: 0, top: 4600 },
  { n: 'კუნძულები', d: 'ლაგუნები, რიფები და ვულკანი ოკეანეში', st: 1, sn: 0, top: 1700 },
  { n: 'კანიონი', d: 'წითელი კლდეები და მდინარის ხეობა', st: 2, sn: 0, top: 3400 },
  { n: 'უდაბნო', d: 'ქვიშის დიუნები, კლდის კუნძულები და ოაზისი', st: 3, sn: 0, top: 1300 },
  { n: 'არქტიკა', d: 'ყინულოვანი ზღვა, აისბერგები და თეთრი მთები', st: 0, sn: 2600, top: 2900 },
  { n: 'ვულკანი', d: 'მარტოსული კონუსი კრატერით, ტბები და ტყე', st: 0, sn: -350, top: 4300 },
  { n: 'ალპური ხეობა', d: 'მაღალი კლდეები, თოვლი და მწვანე მდელო ბოლოში', st: 0, sn: -100, top: 5400, w: { a: 215, la: 225, pa: .4, b: 150, lb: 980, pb: 1.9, hw: 135, steep: 230, slope: .36, lip: 190, lz: 640, H: 720, pil: 0, step: 0, sea: 0, mt: 900 } },
  { n: 'ქვის სვეტები', d: 'ნისლიანი ტროპიკული ტყე და ასობით კლდის სვეტი', st: 1, sn: 0, top: 4000, w: { a: 170, la: 250, pa: 2.2, b: 180, lb: 1100, pb: .2, hw: 270, steep: 150, slope: .36, lip: 170, lz: 330, H: 560, pil: 1, step: 0, sea: 0, mt: 420 } },
  { n: 'წითელი ხეობა', d: 'ყველაზე ვიწრო და დაკლაკნილი, ყველაზე რთული', st: 2, sn: 0, top: 4300, w: { a: 230, la: 195, pa: 1.1, b: 130, lb: 830, pb: 3.4, hw: 82, steep: 170, slope: .36, lip: 190, lz: 820, H: 470, pil: 0, step: 1, sea: 0, mt: 260 } },
  { n: 'ფიორდი', d: 'კლდიდან პირდაპირ ზღვის პირას', st: 0, sn: 850, top: 4400, w: { a: 230, la: 285, pa: 3.1, b: 190, lb: 1250, pb: .9, hw: 175, steep: 210, slope: .36, lip: 200, lz: 11, H: 640, pil: 0, step: 0, sea: 1, mt: 800 } },
  { n: 'დოლომიტები', d: 'სწორი და ციცაბო კულუარი, კლდის კოშკი და ტყე სოფლამდე', st: 0, sn: -900, top: 4700, w: { a: 48, la: 330, pa: .5, b: 75, lb: 900, pb: 1.2, hw: 56, steep: 92, slope: .5, lip: 175, lz: 640, H: 330, pil: 0, step: 0, sea: 0, mt: 620, dol: 1 } },
];
export const EXIT_S = 5300; // where the exit cliff stands along the valley
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const midX = (w, z) => ss(-450, -1300, z) * ss(-5330, -4600, z) * (w.a * Math.sin(z / w.la + w.pa + .9 * Math.sin(z / (w.la * 3.7))) + w.b * Math.sin(z / w.lb + w.pb)); // same curve as cx() in terrain.js
export const isWing = (i) => !!PLACES[i]?.w;
export const TIMES = [['გარიჟრაჟი', 5.55], ['დღე', 14.2], ['მზის ჩასვლა', 18.35], ['ღამე', 23.6]];
export const SW = ['#d3261c', '#f06a1a', '#f3c11c', '#7fb52a', '#0f8a4b', '#0fa3a3', '#1f6fe0', '#16254f', '#6c35b8', '#e0418f', '#f2f1ec', '#8b9094', '#15181b'];
export const PATS = ['ზოლები', 'ტალღა', 'ჭადრაკი', 'ხუთჯვრიანი', 'მზე', 'ვარსკვლავები'];
export const SKINS = ['კლასიკური', 'ელვა', 'ოქრო'];
export const MODES = [['auto', 'ავტო'], ['1', 'სრული'], ['.67', 'ხარისხი'], ['.5', 'ბალანსი'], ['.4', 'სიჩქარე']];
// graphics: every preset is only a set of the individual switches below
export const GFX = {
  low: { rt: 0, refl: 0, shq: 0, clq: 0, veg: 0, bloom: 0 }, med: { rt: 0, refl: 1, shq: 1, clq: 0, veg: 1, bloom: 1 }, high: { rt: 1, refl: 1, shq: 1, clq: 1, veg: 1, bloom: 1 }, ultra: { rt: 2, refl: 1, shq: 2, clq: 2, veg: 2, bloom: 1 },
};
export const GFXUI = [
  ['q', 'გრაფიკის ხარისხი', [['low', 'დაბალი'], ['med', 'საშუალო'], ['high', 'მაღალი'], ['ultra', 'ულტრა']]],
  ['mode', 'აპსკეილინგი', null, 'კადრი დაბალი გარჩევადობით იხატება და წინა კადრების მონაცემებით სრულამდე აღდგება. პრინციპი DLSS-ს ჰგავს, მაგრამ თამაშის საკუთარი ალგორითმია და ნებისმიერ ვიდეობარათზე მუშაობს.'],
  ['rt', 'სხივებით განათება', [[0, 'გამორთული'], [1, 'ჩართული'], [2, 'ულტრა']], 'სხივები ითვლის ზედაპირებიდან არეკლილ სინათლესა და რბილ ჩრდილებს, შუმს კი დროისა და სივრცის ფილტრი აცილებს.'],
  ['refl', 'სხივებით ანარეკლი', [[0, 'გამორთული'], [1, 'ჩართული']]],
  ['shq', 'ჩრდილები', [[0, 'დაბალი'], [1, 'მაღალი'], [2, 'ულტრა']]], ['clq', 'ღრუბლები', [[0, 'დაბალი'], [1, 'მაღალი'], [2, 'ულტრა']]], ['veg', 'ტყე და ბალახი', [[0, 'ახლოს'], [1, 'შორს'], [2, 'ულტრა']]],
  ['mblur', 'მოძრაობის ბუნდოვანება', [[0, 'გამორთული'], [1, 'ჩართული']], 'ვინგსუტით ფრენისას ახლო კლდეები და მიწა სიჩქარის მიხედვით იბუნდება.'], ['bloom', 'ნათება და ლინზა', [[0, 'გამორთული'], [1, 'ჩართული']]], ['grain', 'ფირის მარცვალი', [[0, 'გამორთული'], [1, 'ჩართული']]], ['fps', 'კადრების მრიცხველი', [[0, 'დამალული'], [1, 'ჩანს']]],
];
export const SCENES = [
  { suit: '#d3261c', suit2: '#15181b', trim: '#f2f1ec', helmet: '#f2f1ec', c1: '#d3261c', c2: '#f2f1ec', c3: '#16254f' },
];
