// Skydiver: body, gloves, helmet and rig are meshed from signed-distance shapes at start-up, then skinned.
import * as THREE from 'three';
import { mat, merge, M4, BUMP } from './mat.js';
import { clamp, damp, lerp, sstep } from './lib.js';

const smin = (a, b, k) => { const h = clamp(.5 + .5 * (b - a) / k, 0, 1); return lerp(b, a, h) - k * h * (1 - h); };
const cone = (x, y, z, a, b, r0, r1, sx = 1, sz = 1) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2]; const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1); return Math.hypot((px - bx * t) * sx, py - by * t, (pz - bz * t) * sz) - (r0 + (r1 - r0) * t); };
const ell = (x, y, z, c, r) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k0 = Math.hypot(a, b, d), k1 = Math.hypot(a / r[0], b / r[1], d / r[2]); return k1 < 1e-6 ? -r[0] : k0 * (k0 - 1) / k1; };
const box = (x, y, z, c, h, r) => { const a = Math.abs(x - c[0]) - h[0] + r, b = Math.abs(y - c[1]) - h[1] + r, d = Math.abs(z - c[2]) - h[2] + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(Math.max(a, b, d), 0) - r; };

const MESH = new Map(); function mesh(f, lo, hi, s) { const k = f.name + lo[0]; if (!MESH.has(k)) MESH.set(k, mesh0(f, lo, hi, s)); return MESH.get(k); }
function mesh0(f, lo, hi, s) { // surface nets with block skipping
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / s) + 2), V = new Float32Array(n[0] * n[1] * n[2]).fill(1), B = 6, at = (x, y, z) => (z * n[1] + y) * n[0] + x;
  for (let z = 0; z < n[2]; z += B) for (let y = 0; y < n[1]; y += B) for (let x = 0; x < n[0]; x += B) { const d = f(lo[0] + (x + B / 2) * s, lo[1] + (y + B / 2) * s, lo[2] + (z + B / 2) * s); const far = Math.abs(d) > s * B * 1.35; for (let k = z; k < Math.min(z + B, n[2]); k++) for (let j = y; j < Math.min(y + B, n[1]); j++) for (let i = x; i < Math.min(x + B, n[0]); i++) V[at(i, j, k)] = far ? d : f(lo[0] + i * s, lo[1] + j * s, lo[2] + k * s); }
  const id = new Int32Array(V.length).fill(-1), P = [], I = [];
  for (let z = 0; z < n[2] - 1; z++) for (let y = 0; y < n[1] - 1; y++) for (let x = 0; x < n[0] - 1; x++) {
    let m = 0, a = 0, b = 0, c = 0, k = 0; const v = []; for (let i = 0; i < 8; i++) { const q = V[at(x + (i & 1), y + ((i >> 1) & 1), z + (i >> 2))]; v.push(q); if (q < 0) m |= 1 << i; } if (m === 0 || m === 255) continue;
    for (let i = 0; i < 8; i++) for (const e of [1, 2, 4]) if (!(i & e)) { const p = v[i], q = v[i | e]; if ((p < 0) !== (q < 0)) { const t = p / (p - q); a += (i & 1) + (e === 1 ? t : 0); b += ((i >> 1) & 1) + (e === 2 ? t : 0); c += (i >> 2) + (e === 4 ? t : 0); k++; } }
    id[at(x, y, z)] = P.length / 3; P.push(lo[0] + (x + a / k) * s, lo[1] + (y + b / k) * s, lo[2] + (z + c / k) * s);
  }
  const quad = (a, b, c, d, fl) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; fl ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c); };
  for (let z = 1; z < n[2] - 1; z++) for (let y = 1; y < n[1] - 1; y++) for (let x = 1; x < n[0] - 1; x++) { const o = V[at(x, y, z)] < 0; if (o !== V[at(x + 1, y, z)] < 0) quad(id[at(x, y - 1, z - 1)], id[at(x, y, z - 1)], id[at(x, y, z)], id[at(x, y - 1, z)], o); if (o !== V[at(x, y + 1, z)] < 0) quad(id[at(x - 1, y, z - 1)], id[at(x - 1, y, z)], id[at(x, y, z)], id[at(x, y, z - 1)], o); if (o !== V[at(x, y, z + 1)] < 0) quad(id[at(x - 1, y - 1, z)], id[at(x, y - 1, z)], id[at(x, y, z)], id[at(x - 1, y, z)], o); }
  const N = new Float32Array(P.length), e = s * .7; for (let i = 0; i < P.length; i += 3) { const [x, y, z] = [P[i], P[i + 1], P[i + 2]]; const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(a, b, c) || 1; N[i] = a / l; N[i + 1] = b / l; N[i + 2] = c / l; const d = f(x, y, z); P[i] -= N[i] * d * .8; P[i + 1] -= N[i + 1] * d * .8; P[i + 2] -= N[i + 2] * d * .8; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(I); return g;
}

const J = { hips: [0, .96, 0], spine: [0, 1.08, 0], chest: [0, 1.26, 0], neck: [0, 1.48, 0], head: [0, 1.57, .01], uaL: [.185, 1.425, -.01], faL: [.47, 1.425, -.01], haL: [.725, 1.425, -.01], thL: [.098, .93, 0], shL: [.112, .5, .004], ftL: [.12, .09, -.02] };
const ORDER = ['hips', 'spine', 'chest', 'neck', 'head', 'uaL', 'faL', 'haL', 'uaR', 'faR', 'haR', 'thL', 'shL', 'ftL', 'thR', 'shR', 'ftR'];
const PAR = { spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', uaL: 'chest', faL: 'uaL', haL: 'faL', uaR: 'chest', faR: 'uaR', haR: 'faR', thL: 'hips', shL: 'thL', ftL: 'shL', thR: 'hips', shR: 'thR', ftR: 'shR' };
for (const k of ['ua', 'fa', 'ha', 'th', 'sh', 'ft']) { const p = J[k + 'L']; J[k + 'R'] = [-p[0], p[1], p[2]]; }

function body(X, y, z) {
  const x = Math.abs(X); let d = ell(x, y, z, [0, 1.29, .012], [.186, .235, .128]);
  d = smin(d, ell(x, y, z, [0, 1.04, .008], [.158, .2, .118]), .07); d = smin(d, ell(x, y, z, [0, .94, -.012], [.172, .115, .128]), .05);
  d = smin(d, ell(x, y, z, [.075, .925, -.055], [.085, .095, .085]), .04); d = smin(d, cone(x, y, z, [0, 1.42, -.005], [0, 1.55, .008], .078, .066), .05);
  d = smin(d, ell(x, y, z, [.135, 1.415, -.01], [.105, .072, .082]), .05);
  d = smin(d, cone(x, y, z, [.185, 1.425, -.01], [.47, 1.425, -.01], .073, .056), .04); d = smin(d, cone(x, y, z, [.47, 1.425, -.01], [.715, 1.425, -.01], .058, .041), .022);
  let l = cone(x, y, z, [.098, .92, 0], [.112, .5, .006], .104, .073); l = smin(l, cone(x, y, z, [.112, .5, .002], [.12, .12, -.018], .074, .052), .022); l = smin(l, ell(x, y, z, [.115, .36, -.03], [.062, .13, .062]), .03);
  d = smin(d, l, .032);
  d = smin(d, box(x, y, z, [.112, .52, .066], [.05, .072, .018], .018), .014); // knee pads
  // baggy cloth folds near the joints
  const f = Math.sin(y * 95 + Math.sin(x * 40 + z * 33) * 1.7) * (Math.exp(-(((y - .5) / .1) ** 2)) + .8 * Math.exp(-(((y - .19) / .07) ** 2)) + .5 * Math.exp(-(((y - 1.08) / .07) ** 2))) * (x < .3 ? 1 : 0) + Math.sin(x * 105 + Math.sin(z * 40 + y * 31) * 1.6) * (Math.exp(-(((x - .47) / .07) ** 2)) + .7 * Math.exp(-(((x - .66) / .05) ** 2)) + .45 * Math.exp(-(((x - .23) / .05) ** 2)));
  d += f * .0042 * (d < .05 ? 1 : 0);
  // boots
  let b = cone(x, y, z, [.12, .19, -.02], [.12, .07, -.018], .057, .053); b = smin(b, box(x, y, z, [.124, .055, .062], [.048, .05, .125], .042), .035); b = Math.max(b, .008 - y); b = Math.min(b, box(x, y, z, [.124, .016, .058], [.052, .018, .136], .014)); d = Math.min(d, b);
  return d;
}
const straps = (X, y, z) => { // harness webbing painted and raised on the suit
  const x = Math.abs(X); let s = 9; if (y > .93 && y < 1.5 && x < .24) { s = Math.abs(x - (.105 + .035 * sstep(1.2, .95, y) + .02 * sstep(1.3, 1.45, y))) - .022; if (z > .02) s = Math.min(s, Math.max(Math.abs(y - 1.27) - .017, x - .12)); }
  if (y < 1.02 && y > .74 && x > .012) s = Math.min(s, Math.abs(y - (.83 + (x - .1) * .95 + z * .1)) - .024); return s; };
const bodyS = (x, y, z) => { const d = body(x, y, z); return d - .0065 * sstep(.004, -.004, straps(x, y, z)); };
function hand(X, y, z) { const x = Math.abs(X), o = [.79, 1.425, -.01]; let d = box(x, y, z, [.785, 1.423, -.006], [.05, .02, .043], .02); d = smin(d, cone(x, y, z, [.69, 1.425, -.01], [.75, 1.425, -.01], .046, .036), .02); for (let i = 0; i < 4; i++) { const zz = .03 - i * .0235, l = [.066, .076, .07, .054][i]; d = smin(d, cone(x, y, z, [.825, 1.425, zz], [.825 + l * .55, 1.42, zz * 1.12], .0135, .0125), .008); d = smin(d, cone(x, y, z, [.825 + l * .55, 1.42, zz * 1.12], [.825 + l, 1.402, zz * 1.15], .0125, .0105), .005); } d = smin(d, cone(x, y, z, [.755, 1.418, .035], [.8, 1.405, .072], .016, .0125), .014); return d; }
function helmet(X, y, z) { const x = Math.abs(X); let d = ell(x, y, z, [0, 1.672, .004], [.124, .15, .152]); d = smin(d, ell(x, y, z, [0, 1.592, .05], [.1, .085, .112]), .05); d = smin(d, box(x, y, z, [0, 1.565, .13], [.045, .03, .028], .026), .045);
  d = Math.max(d, -(y - 1.525 - Math.max(0, -z) * .18)); const v = visor(x, y, z); if (z > 0) { d += .006 * sstep(.012, 0, Math.abs(v)) - .004 * sstep(0, -.012, v); } d -= .004 * sstep(.02, .012, Math.hypot(y - 1.675, z - .02)) * sstep(.09, .11, x); d -= .006 * sstep(.02, .0, Math.abs(x - .028)) * sstep(1.7, 1.75, y) * sstep(.09, -.05, z); return d; }
const visor = (x, y, z) => box(x, y, 0, [0, 1.662, 0], [.108, .05 + .012 * sstep(.09, 0, Math.abs(x)), 1], .045);
function rig(X, y, z) { const x = Math.abs(X), w = .142 - .035 * sstep(1.3, 1.02, y); let d = box(x, y, z, [0, 1.225, -.175 - .012 * sstep(1.4, 1.1, y)], [w, .262, .062 + .012 * sstep(1.0, 1.15, y)], .042); d = smin(d, box(x, y, z, [.095, 1.47, -.095], [.035, .035, .07], .025), .03); d += .0055 * sstep(.007, 0, Math.abs(y - 1.27)) + .004 * sstep(.005, 0, Math.abs(Math.abs(y - 1.27) - .13 - x * .25)) + .004 * sstep(.005, 0, Math.abs(x - .085)) * (Math.abs(y - 1.27) > .02 ? 1 : 0); return d; }

const POSES = { // [rx,ry,rz] for the left side; the right side mirrors unless given
  stand: { uaL: [0, 0, -1.32], faL: [0, -.3, 0], thL: [0, 0, .03], shL: [.03, 0, 0] },
  door: { hips: [.1, 0, 0], spine: [.18, 0, 0], chest: [.1, 0, 0], neck: [-.1, 0, 0], head: [-.12, 0, 0], uaL: [0, -.95, -.05], faL: [0, -.25, .25], uaR: [0, .95, .05], faR: [0, .25, -.25], thL: [-.72, .05, .1], shL: [.95, 0, 0], ftL: [-.25, 0, 0], thR: [-.42, 0, -.1], shR: [.85, 0, 0], ftR: [-.42, 0, 0] },
  box: { spine: [-.12, 0, 0], chest: [-.18, 0, 0], neck: [-.28, 0, 0], head: [-.3, 0, 0], uaL: [0, .34, .12], faL: [0, -.12, 1.32], haL: [0, .1, 0], thL: [.2, 0, .36], shL: [.88, 0, 0], ftL: [.55, 0, 0] },
  slow: { spine: [-.2, 0, 0], chest: [-.24, 0, 0], neck: [-.28, 0, 0], head: [-.25, 0, 0], uaL: [0, .2, .42], faL: [0, 0, .5], thL: [.3, 0, .44], shL: [.5, 0, 0], ftL: [.5, 0, 0] },
  track: { spine: [.1, 0, 0], chest: [.08, 0, 0], neck: [-.35, 0, 0], head: [-.3, 0, 0], uaL: [0, .3, -.92], faL: [0, -.08, .08], thL: [.05, 0, .13], shL: [.06, 0, 0], ftL: [.9, 0, 0] },
  dive: { neck: [-.18, 0, 0], head: [-.2, 0, 0], uaL: [0, .12, -1.36], faL: [0, -.06, .02], thL: [.02, 0, .035], shL: [.05, 0, 0], ftL: [1, 0, 0] },
  pull: { spine: [-.12, 0, 0], chest: [-.16, 0, 0], neck: [-.2, 0, 0], head: [-.2, 0, 0], uaL: [0, .1, .75], faL: [0, 0, .75], uaR: [0, -.75, 1.05], faR: [0, .85, .1], thL: [.2, 0, .32], shL: [.8, 0, 0], ftL: [.5, 0, 0] },
  wing: { spine: [-.03, 0, 0], chest: [-.05, 0, 0], neck: [-.32, 0, 0], head: [-.34, 0, 0], uaL: [0, .1, -.5], faL: [0, 0, .06], haL: [0, 0, -.1], thL: [.05, 0, .3], shL: [.05, 0, 0], ftL: [.95, 0, 0] },
  wingDive: { neck: [-.25, 0, 0], head: [-.28, 0, 0], uaL: [0, .1, -1.05], faL: [0, 0, .04], thL: [.03, 0, .12], shL: [.04, 0, 0], ftL: [1, 0, 0] },
  wingFlare: { spine: [.05, 0, 0], chest: [.05, 0, 0], neck: [-.36, 0, 0], head: [-.36, 0, 0], uaL: [0, .22, -.3], faL: [0, -.12, .08], thL: [.12, 0, .36], shL: [.12, 0, 0], ftL: [.8, 0, 0] },
  opening: { chest: [.06, 0, 0], neck: [-.35, 0, 0], head: [-.35, 0, 0], uaL: [0, -.3, .95], faL: [0, -.1, .55], thL: [-.45, 0, .16], shL: [.35, 0, 0], ftL: [.5, 0, 0] },
  toggles: { neck: [-.05, 0, 0], uaL: [0, -.42, .98], faL: [0, -.15, .5], thL: [-.28, 0, .07], shL: [.42, 0, 0], ftL: [.35, 0, 0] },
  brakes: { neck: [.1, 0, 0], uaL: [0, -.2, -1.05], faL: [0, -.42, 0], thL: [-.42, 0, .06], shL: [.4, 0, 0], ftL: [.1, 0, 0] },
  cheer: { neck: [-.15, 0, 0], head: [-.1, 0, 0], uaL: [0, -.1, 1.02], faL: [0, 0, .3], thL: [0, 0, .1] },
  crouch: { spine: [.4, 0, 0], chest: [.2, 0, 0], neck: [-.3, 0, 0], uaL: [0, -.5, -.7], faL: [0, -.8, 0], thL: [-1.25, 0, .12], shL: [1.7, 0, 0], ftL: [-.45, 0, 0] },
  lie: { neck: [.1, .5, 0], uaL: [0, 0, -.3], faL: [0, .2, .5], uaR: [0, 0, 1], faR: [0, 0, -.6], thL: [-.1, 0, .25], shL: [.5, 0, 0], thR: [.1, 0, -.1] },
};

export class Character {
  constructor() {
    this.group = new THREE.Group(); const inner = new THREE.Group(); inner.position.y = -.96; this.group.add(inner);
    const B = this.b = {}, bones = ORDER.map((n) => { const o = new THREE.Bone(); o.name = n; B[n] = o; const p = J[n], q = PAR[n] ? J[PAR[n]] : [0, 0, 0]; o.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); o.rotation.order = 'YXZ'; if (PAR[n]) B[PAR[n]].add(o); return o; });
    this.cur = Object.fromEntries(ORDER.map((n) => [n, [0, 0, 0]]));
    const col = this.col = { uA: { value: new THREE.Color(.55, .03, .02) }, uB: { value: new THREE.Color(.03, .035, .045) }, uC: { value: new THREE.Color(.8, .8, .78) }, uH: { value: new THREE.Color(.8, .8, .78) }, uFlap: { value: 0 }, uDrop: { value: 0 }, uSk: { value: 0 } };
    const N3 = `float h3(vec3 p){return hash33(p).x;}float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
     uniform vec3 uA,uB,uC,uH;uniform float uDrop,uSk;
     vec3 trimC(){return uSk>1.5?vec3(.78,.46,.08):uC;}
     float strapS(vec3 p){float x=abs(p.x),s=9.;if(p.y>.93&&p.y<1.5&&x<.24){s=abs(x-(.105+.035*smoothstep(1.2,.95,p.y)+.02*smoothstep(1.3,1.45,p.y)))-.022;if(p.z>.02)s=min(s,max(abs(p.y-1.27)-.017,x-.12));}if(p.y<1.02&&p.y>.74&&x>.012)s=min(s,abs(p.y-(.83+(x-.1)*.95+p.z*.1))-.024);return s;}`;
    const suitMat = mat({ roughness: .78, sheen: .5, sheenRoughness: .5, sheenColor: 0x888888, specularIntensity: .45 }, {
      id: 1, uniforms: col, vHead: 'uniform float uFlap;',
      vert: '{float fl=smoothstep(.2,.42,abs(position.x))+smoothstep(.86,.6,position.y);float w=sin(uTime*47.+position.x*31.+position.y*43.)*sin(uTime*33.-position.y*57.+position.z*29.);transformed+=objectNormal*w*fl*uFlap*.0065*step(.14,position.y)*step(abs(position.x),.71);}',
      head: `${N3} float bumpH(vec3 p){float j=exp(-pow((p.y-.5)/.13,2.))+exp(-pow((p.y-.2)/.1,2.))+exp(-pow((abs(p.x)-.47)/.1,2.))+exp(-pow((abs(p.x)-.66)/.08,2.))+.35;vec3 q=abs(p.x)>.24?p.zyx:p;float w=n3(q*vec3(17.,46.,17.)+3.)*.65+n3(q*vec3(41.,90.,41.))*.3;float s=strapS(p);w*=.0075*j;float wv=sin(p.x*1900.)*sin((p.y+p.z)*1900.)*.00012;
        float seam=smoothstep(.004,.0,abs(abs(p.x)-.012*step(p.y,.0)-.0))*step(.95,p.y)*step(p.y,1.45)*step(0.,p.z);w-=seam*.002;return s<0.?.0016*sin((p.x+p.y*1.7)*900.)*.12:w+wv;}`,
      color: `{vec3 p=vOb;float x=abs(p.x);float w=.0016;vec3 c=uA;
        if(uSk>.5&&uSk<1.5){float z=p.y-(p.y>.98?1.13:p.y>.4?.72:.3)-.05*abs(fract(p.x*7.+.25)*2.-1.);if(x<.24){c=mix(uC,c,smoothstep(-w,w,abs(z)-.022));c=mix(uB,c,smoothstep(-w,w,abs(z-.036)-.008));}else{float q=x-.36-.04*abs(fract(p.z*9.)*2.-1.);c=mix(uC,c,smoothstep(-w,w,abs(q)-.018));}}
        if(uSk>1.5){vec2 q=abs(fract(vec2(p.x+p.y,p.x-p.y)*8.)-.5);c=mix(trimC(),c,smoothstep(.485,.475,max(q.x,q.y)));}
        c=mix(c,uB,smoothstep(-w,w,p.y<.98?-1.:-1.));
        float side=p.y<1.0?(abs(p.z+.004)-.034-.02*smoothstep(.3,.9,p.y)):9.;if(p.y<.99&&p.x*sign(p.x)>.1)c=mix(uB,c,smoothstep(-w,w,side));if(p.y<.99&&x>.1)c=mix(trimC(),c,smoothstep(-w,w,abs(side)-.004));
        float yk=p.y-(1.335+x*.16-.05*step(p.z,0.));if(x<.3&&p.y>1.){c=mix(c,uB,smoothstep(-w,w,yk));c=mix(trimC(),c,smoothstep(-w,w,abs(yk)-.0065));}
        if(x>=.185&&p.y>1.2){float k=x-.27;c=mix(uB,uA,smoothstep(-w,w,k));c=mix(trimC(),c,smoothstep(-w,w,abs(k)-.0065));k=abs(p.y-1.425)-.016;if(x>.277)c=mix(uB,c,smoothstep(-w,w,max(k,-p.z)));if(x>.655)c=uB;}
        if(length((vec2(x,p.y)-vec2(.112,.525))*vec2(1.25,1.))<.078&&p.z>.02)c=uB*.8;
        if(p.y<.165)c=uB;
        float bt=smoothstep(.125,.118,p.y-.02*step(0.,p.z)*0.);if(p.y<.145){c=mix(c,vec3(.035),bt);if(p.y<.02)c=vec3(.12);}
        float s=strapS(p);c=mix(c,vec3(.018),smoothstep(.0015,-.0015,s));if(s<-.012&&abs(p.y-1.12)<.018&&p.z>0.)c=vec3(.55,.56,.58);if(s<-.004&&abs(p.y-1.27)<.02&&x<.02&&p.z>0.)c=vec3(.5);
        c*=.93+.12*n3(p*60.);diffuseColor.rgb=c;}`,
      rough: 'roughnessFactor=vOb.y<.145?.45:strapS(vOb)<0.?.62:.8;roughnessFactor*=1.-.45*uWet;', normal: BUMP(1.0, 14),
    });
    const skin = (g) => { const p = g.attributes.position, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), ix = (k) => ORDER.indexOf(k); for (let i = 0; i < n; i++) { const x = p.getX(i), y = p.getY(i), a = Math.abs(x), S = x >= 0 ? 'L' : 'R', w = {}; const add = (k, v) => { if (v > .002) w[k] = (w[k] || 0) + v; };
      const arm = y > 1.2 ? sstep(.125, .245, a) : 0, el = sstep(.42, .52, a), wr = sstep(.7, .745, a); add('ua' + S, arm * (1 - el)); add('fa' + S, arm * el * (1 - wr)); add('ha' + S, arm * wr); const r = 1 - arm, leg = y < 1.03 ? sstep(1.02, .84, y) : 0, kn = sstep(.565, .435, y), an = sstep(.15, .08, y), lr = sstep(-.03, .03, x); for (const [q, v] of [['L', lr], ['R', 1 - lr]]) { add('th' + q, r * leg * v * (1 - kn)); add('sh' + q, r * leg * v * kn * (1 - an)); add('ft' + q, r * leg * v * kn * an); } const t = r * (1 - leg), s1 = sstep(1, 1.13, y), s2 = sstep(1.13, 1.3, y), s3 = sstep(1.45, 1.51, y), s4 = sstep(1.53, 1.58, y); add('hips', t * (1 - s1)); add('spine', t * s1 * (1 - s2)); add('chest', t * s2 * (1 - s3)); add('neck', t * s3 * (1 - s4)); add('head', t * s4);
      const l = Object.entries(w).sort((q, v) => v[1] - q[1]).slice(0, 4), sm = l.reduce((q, v) => q + v[1], 0); l.forEach(([k, v], j) => { si[i * 4 + j] = ix(k); sw[i * 4 + j] = v / sm; }); }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g; };
    const sk = new THREE.Skeleton(bones); inner.add(B.hips);
    const mk = (g, m) => { const o = new THREE.SkinnedMesh(skin(g), m); inner.add(o); inner.updateMatrixWorld(true); o.bind(sk, new THREE.Matrix4()); o.frustumCulled = false; o.layers.enable(1); return o; };
    inner.position.set(0, 0, 0); this.group.updateMatrixWorld(true); sk.calculateInverses();
    this.suit = mk(mesh(bodyS, [-.75, -.03, -.24], [.75, 1.6, .24], .0098), suitMat);
    const gloveMat = mat({ roughness: .6 }, { id: 1, uniforms: col, head: `${N3} float bumpH(vec3 p){return n3(p*vec3(120.,120.,60.))*.0016+.0011*step(.5,fract(p.x*95.))*step(abs(p.x),.8);}`, color: '{float x=abs(vOb.x);vec3 c=vec3(.022);if(x>.755&&x<.8&&vOb.y>1.43)c=uA*.9;if(x<.735)c=mix(vec3(.05),c,step(.012,abs(x-.718)));diffuseColor.rgb=c;}', normal: BUMP(1, 7) });
    this.gl = [mk(mesh(hand, [.685, 1.34, -.1], [.93, 1.49, .11], .0052), gloveMat), mk(mesh(hand, [-.93, 1.34, -.1], [-.685, 1.49, .11], .0052), gloveMat)];
    const at = (g, m, bone) => { const o = new THREE.Mesh(g, m); const p = J[bone]; o.position.set(-p[0], -p[1], -p[2]); B[bone].add(o); o.frustumCulled = false; o.layers.enable(1); return o; };
    this.helmet = at(mesh(helmet, [-.17, 1.47, -.19], [.17, 1.86, .21], .0062), mat({ roughness: .3, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.15 }, { id: 1, uniforms: col,
      head: `${N3} float vis(vec3 p){float x=abs(p.x);vec2 q=abs(vec2(x,p.y-1.662))-vec2(.108,.05+.012*smoothstep(.09,0.,x))+.045;return p.z>0.?length(max(q,0.))+min(max(q.x,q.y),0.)-.045:1.;}`,
      color: `{float v=vis(vOb),w=.0012;vec3 c=uH;float x=abs(vOb.x);float st=abs(x-.034)-.012;if(vOb.y>1.7||vOb.z<0.)c=mix(uA,c,smoothstep(-w,w,st));float ch=vOb.y-(1.6-.35*(vOb.z-.02));if(vOb.z>-.06)c=mix(uB,c,smoothstep(-w,w,ch));c=mix(uA,c,smoothstep(-w,w,abs(ch)-.004)*1.);if(vOb.y<1.537)c=vec3(.02);
        c=mix(vec3(.015),c,smoothstep(.006,.008,v));c=mix(vec3(.42,.26,.09),c,smoothstep(-w,w,v));if(length(vec2(vOb.y-1.675,vOb.z-.02))<.016&&x>.09)c=vec3(.08);if(vOb.z>.12&&vOb.y<1.585&&vOb.y>1.55&&x<.035&&fract(vOb.y*90.)<.5)c=vec3(.01);diffuseColor.rgb=c;}`,
      rough: 'if(vis(vOb)<0.){roughnessFactor=.035;}', emis: 'if(vis(vOb)<0.)metalnessFactor=.92;' }), 'head');
    this.rig = at(mesh(rig, [-.2, .92, -.3], [.2, 1.55, 0], .0082), mat({ roughness: .7, sheen: .3 }, { id: 1, uniforms: col, head: `${N3} float bumpH(vec3 p){return sin(p.x*1300.)*sin(p.y*1300.)*.00018+n3(p*vec3(24.,30.,24.))*.004;}`, color: '{float x=abs(vOb.x);vec3 c=uB*.8+.004;if(x<.082)c=uA;float d=abs(vOb.y-1.27);if(d<.006)c=vec3(.01);float e=abs(abs(vOb.y-1.27)-.13-x*.25);if(x<.082&&e<.0045)c=uC;if(abs(x-.085)<.0035)c=vec3(.012);if(length(vec2(x,vOb.y-1.2))<.02&&vOb.z<-.2)c=vec3(.3);if(uDrop>.5&&vOb.y<1.255&&vOb.z<-.19&&x<.1)c=vec3(.008);diffuseColor.rgb=c;}', normal: BUMP(1, 9) }), 'chest');
    // handles, altimeter
    const G = [], C = (r, g, b) => new THREE.Color().setRGB(r, g, b); G.push({ g: new THREE.CapsuleGeometry(.014, .06, 4, 10), m: M4(-.128, 1.165, .125, 0, 0, .1), c: C(.75, .03, .02) }, { g: new THREE.TorusGeometry(.024, .006, 8, 18), m: M4(.128, 1.165, .128, 0, .3), c: C(.6, .6, .62) });
    at(merge(G), mat({ vertexColors: true, roughness: .4, metalness: .2 }, { id: 1 }), 'chest');
    const wr = []; wr.push({ g: new THREE.CylinderGeometry(.034, .037, .02, 28), m: M4(.69, 1.476, -.01), c: C(.02, .02, .022) }, { g: new THREE.TorusGeometry(.049, .009, 8, 24), m: M4(.69, 1.427, -.01, 0, Math.PI / 2), c: C(.02, .02, .02) }); at(merge(wr), mat({ vertexColors: true, roughness: .5 }, { id: 1 }), 'faL');
    this.alt = { value: 0 }; const face = new THREE.CircleGeometry(.031, 28); face.rotateX(-Math.PI / 2); face.translate(.69, 1.4872, -.01);
    at(face, mat({ roughness: .12 }, { id: 1, uniforms: { uAlt: this.alt }, head: 'uniform float uAlt;', color: '{vec2 p=(vOb.xz-vec2(.69,-.01))/.031;float r=length(p),a=fract(atan(p.y,p.x)/6.2832+.25);vec3 c=vec3(.85);if(r>.55&&r<.95){if(a<.28)c=a<.19?vec3(.8,.05,.03):vec3(.85,.7,.05);if(abs(fract(a*12.)-.5)>.45)c=vec3(.02);}float t=uAlt*6.2832-1.5708;vec2 d=vec2(cos(t),sin(t));float k=dot(p,d);if(k>0.&&k<.8&&abs(p.x*d.y-p.y*d.x)<.06)c=vec3(.02);diffuseColor.rgb=c;}', emis: 'totalEmissiveRadiance+=diffuseColor.rgb*uNight*.35;' }), 'faL');
    this.wingsuit(sk, inner, col);
    inner.position.y = -.96;
    this.w = { stand: 1 }; this.runT = 0;
  }
  // weights: {pose: weight}; k: response speed
  pose(weights, dt, k = 7, extra) {
    for (const n of ORDER) {
      const T = [0, 0, 0]; let s = 0; const base = n.slice(0, -1), right = n.endsWith('R') && n.length === 3;
      for (const p in weights) { const w = weights[p]; if (w <= 0) continue; s += w; let a = POSES[p][n]; if (!a && right && POSES[p][base + 'L']) { const l = POSES[p][base + 'L']; a = [l[0], -l[1], -l[2]]; } if (a) for (let i = 0; i < 3; i++) T[i] += a[i] * w; }
      const c = this.cur[n], e = extra?.[n]; for (let i = 0; i < 3; i++) { c[i] = damp(c[i], T[i] / (s || 1) + (e ? e[i] : 0), k, dt); }
      this.b[n].rotation.set(c[0], c[1], c[2]);
    }
  }
  // ram-air wings between the arms, the body and the legs; off for ordinary jumps
  wingsuit(sk, inner, col) {
    const ix = (k) => ORDER.indexOf(k), make = (NU, NV, at) => { const P = [], U = [], SI = [], SW = [], I = []; for (const f of [1, -1]) { const o = P.length / 3; for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const u = i / NU, v = j / NV, a = at(u, v), th = Math.sin(Math.PI * Math.min(1, u * 1.02)) ** .6 * Math.sin(Math.PI * Math.min(1, .06 + v * .94)) ** .7 * a.th; P.push(a.p[0], a.p[1], a.p[2] + f * th * (f > 0 ? .75 : 1.25)); U.push(u, v); const w = Object.entries(a.w).filter((q) => q[1] > .001).sort((q, r) => r[1] - q[1]).slice(0, 4), s = w.reduce((q, r) => q + r[1], 0); for (let k = 0; k < 4; k++) { SI.push(w[k] ? ix(w[k][0]) : 0); SW.push(w[k] ? w[k][1] / s : 0); } } for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = o + j * (NU + 1) + i, b = a + NU + 1; f > 0 ? I.push(a, a + 1, b, a + 1, b + 1, b) : I.push(a, b, a + 1, a + 1, b, b + 1); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4)); g.setIndex(I); g.computeVertexNormals(); return g; };
    const arm = (S) => { const k = S === 'L' ? 1 : -1; return make(20, 16, (u, v) => { const x = .15 + .55 * u, yb = lerp(.6, 1.36, u ** 1.25) + .1 * Math.sin(Math.PI * u), y = lerp(1.435, yb, v), el = sstep(.42, .52, x), b = (1 - u) ** 1.3 * sstep(0, .25, v) + (u < .04 ? .6 : 0), a = Math.max(0, 1 - b), w = {}; const s = 1 - v * .55 * (1 - u); w['ua' + S] = a * (1 - el) * s; w['fa' + S] = a * el * s; const bd = b + a * (1 - s), h = sstep(1.28, 1.05, y), l = sstep(.98, .78, y); w.chest = bd * (1 - h); w.hips = bd * h * (1 - l); w['th' + S] = bd * h * l; return { p: [k * x, y, -.012 - .02 * v], w, th: .05 }; }); };
    const leg = make(22, 16, (u, v) => { const y = lerp(.86, .1, v), hw = lerp(.1, .11, v), x = lerp(-hw, hw, u), l = sstep(0, 1, u), kn = sstep(.56, .44, y), w = { thL: l * (1 - kn), shL: l * kn, thR: (1 - l) * (1 - kn), shR: (1 - l) * kn }, h = sstep(.8, .88, y); for (const n in w) w[n] *= 1 - h * .6; w.hips = h * .6; return { p: [x, y - .05 * Math.sin(Math.PI * u) * v, -.01], w, th: .055 }; });
    const m = (part) => mat({ roughness: .62, sheen: .4, sheenRoughness: .5, sheenColor: 0x777777, side: THREE.DoubleSide }, { id: 1, uniforms: col, vHead: 'attribute vec2 aW;varying vec2 vW2;uniform float uFlap;', vert: `vW2=aW;{float e=${part ? 'smoothstep(.55,1.,aW.y)*sin(3.1416*aW.x)' : 'smoothstep(.5,1.,aW.y)*sin(3.1416*min(aW.x*.9+.1,1.))'};transformed+=objectNormal*uFlap*(.0035*sin(uTime*61.+aW.x*31.+aW.y*17.)+.011*e*sin(uTime*47.-aW.y*23.+aW.x*13.));}`,
      head: `varying vec2 vW2;uniform vec3 uA,uB,uC;uniform float uSk;float bumpH(vec3 p){float c=fract(vW2.${part ? 'x*7.' : 'y*6.'});return .012*pow(sin(3.1416*c),.5)+.0016*sin(p.x*260.+sin(p.y*90.))*sin(p.y*210.);}`,
      color: `{vec2 w=vW2;vec3 c=uA,T=uSk>1.5?vec3(.78,.46,.08):uC;if(uSk>.5&&uSk<1.5){float z=w.y-.3-.12*abs(fract(w.x*3.)*2.-1.),f=fwidth(z)+1e-4;c=mix(uC,c,smoothstep(-f,f,abs(z)-.05));c=mix(uB,c,smoothstep(-f,f,abs(z-.085)-.018));}if(uSk>1.5){vec2 q=abs(fract(vec2(w.x+w.y,w.x-w.y)*3.)-.5);float f=fwidth(w.x+w.y)*3.+1e-4;c=mix(T,c,smoothstep(.478+f*.5,.478-f*.5,max(q.x,q.y)));}float e=${part ? 'abs(w.x-.5)*2.' : 'w.x'};float k=${part ? 'w.y-.62-.16*e' : 'w.y-.66+.34*w.x'};float a=fwidth(k)+1e-4;c=mix(c,uB,smoothstep(-a,a,k));c=mix(T,c,smoothstep(-a,a,abs(k)-.022));${part ? '' : 'c=mix(uB,c,smoothstep(.05,.056,w.y));'}float r=abs(fract(${part ? 'w.x*7.' : 'w.y*6.'}+.5)-.5);c*=mix(.72,1.,smoothstep(.015,.05,r));if(!gl_FrontFacing)c*=.8;diffuseColor.rgb=c;}`, normal: BUMP(1, 9) });
    this.wings = [[arm('L'), 0], [arm('R'), 0], [leg, 1]].map(([g, p]) => { const o = new THREE.SkinnedMesh(g, m(p)); inner.add(o); o.bind(sk, new THREE.Matrix4()); o.frustumCulled = false; o.layers.enable(1); o.visible = false; return o; });
  }
  suitUp(on, arms = true) { this.wings[0].visible = this.wings[1].visible = on && arms; this.wings[2].visible = on; }
  shoulder(S) { return this.b['ua' + S].getWorldPosition(new THREE.Vector3()); }
  // two-bone IK: palm of side S to a world point, blended in and out; call after pose()
  reach(S, p, w, dt) {
    const G = this.grip ||= { L: { k: 0, p: null }, R: { k: 0, p: null } }, g = G[S]; g.k = damp(g.k, w, 9, dt); if (p) g.p = this.group.worldToLocal(p.clone()); if (g.k < .01 || !g.p) return;
    const u = this.b['ua' + S], f = this.b['fa' + S], h = this.b['ha' + S], V = THREE.Vector3; u.parent.updateWorldMatrix(true, false); const t = u.parent.worldToLocal(this.group.localToWorld(g.p.clone())).sub(u.position), a = f.position.length(), b = h.position.length() + .085, L = Math.min(Math.max(t.length(), .12), (a + b) * .995), d = t.normalize();
    const cA = Math.min(1, Math.max(-1, (a * a + L * L - b * b) / (2 * a * L))), pole = new V(S === 'L' ? .7 : -.7, -.7, .1); pole.addScaledVector(d, -pole.dot(d)).normalize(); const ud = d.clone().multiplyScalar(cA).addScaledVector(pole, Math.sqrt(1 - cA * cA)), fd = d.clone().multiplyScalar(L).addScaledVector(ud, -a).normalize();
    const qu = new THREE.Quaternion().setFromUnitVectors(f.position.clone().normalize(), ud), qf = new THREE.Quaternion().setFromUnitVectors(h.position.clone().normalize(), fd.applyQuaternion(qu.clone().invert())); u.quaternion.slerp(qu, g.k); f.quaternion.slerp(qf, g.k); h.quaternion.slerp(new THREE.Quaternion(), g.k);
  }
  hands(target) { // toggle positions in the frame of `target`
    this.group.updateMatrixWorld(true); target.updateMatrixWorld(true); const inv = target.matrixWorld.clone().invert(); return ['haL', 'haR'].map((n) => { const v = new THREE.Vector3(n === 'haL' ? .07 : -.07, .03, 0).applyMatrix4(this.b[n].matrixWorld).applyMatrix4(inv); return [v.x, v.y, v.z]; });
  }
}
