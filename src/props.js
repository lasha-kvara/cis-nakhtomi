// Trees, buildings, airfield objects and grass around the landing area.
import * as THREE from 'three';
import { mat, merge, M4, BUMP } from './mat.js';
import { rng, clamp, sstep } from './lib.js';
import { S } from './shared.js';
import { PLACES } from './data.js';
import { COMMON, TERR, LIGHT, SHADOW, CLOUD } from './glsl.js';

function jag(g, k, seed) { const r = rng(seed), p = g.attributes.position, m = new Map(); for (let i = 0; i < p.count; i++) { const key = [p.getX(i), p.getY(i), p.getZ(i)].map((x) => x.toFixed(3)).join(); if (!m.has(key)) m.set(key, 1 + (r() - .5) * k); const s = m.get(key); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s); } g.computeVertexNormals(); return g; }
const ico = (r, d, k, s) => { const g = jag(new THREE.IcosahedronGeometry(r, d), k, s); const p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); n.setXYZ(i, n.getX(i) * .45 + v.x * .55, n.getY(i) * .45 + v.y * .55, n.getZ(i) * .45 + v.z * .55); } return g; };

function conifer(near, seed) {
  const L = [], r = rng(seed), H = 1, n = near ? 9 : 4, seg = near ? 13 : 7;
  L.push({ g: new THREE.CylinderGeometry(.008, .022, .5, near ? 7 : 4), m: M4(0, .22), c: 0x2c2016 });
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), y = .13 + t * .8, R = (.2 * (1 - t) + .018) * (near ? 1 : 1.05), h = (near ? .19 : .33) * (1 - t * .45);
    const g = new THREE.BufferGeometry(), p = [], ix = []; p.push(0, y + h * .62, 0);
    const a0 = r() * 6; for (let s = 0; s <= seg * 2; s++) { const a = a0 + (s % (seg * 2)) / (seg * 2) * Math.PI * 2, o = s % 2; const q = R * (o ? .6 : 1) * (near ? .85 + .3 * Math.abs(Math.sin(s % (seg * 2) * 12.9 + i * 4)) : 1); p.push(Math.cos(a) * q, y - (o ? 0 : h * .22), Math.sin(a) * q); }
    for (let s = 0; s < seg * 2; s++) ix.push(0, s + 2, s + 1); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
    const nn = g.attributes.normal; for (let k = 1; k < nn.count; k++) { const x = p[k * 3], z = p[k * 3 + 2], l = Math.hypot(x, z) || 1; nn.setXYZ(k, x / l * .75, .66, z / l * .75); }
    L.push({ g, col: (x, yy, z) => { const e = Math.min(1, Math.hypot(x, z) / R), b = .3 + .75 * e; return [.03 * b, (.06 + .012 * t) * b, .022 * b]; } });
  }
  return merge(L);
}
function broad(near, seed) {
  const L = [], r = rng(seed); L.push({ g: new THREE.CylinderGeometry(.018, .035, .5, near ? 7 : 4), m: M4(0, .22), c: 0x3a2c20 });
  const n = near ? 9 : 2; for (let i = 0; i < n; i++) { const a = i * 2.4, q = i ? (near ? .17 : .1) : 0, R = near ? .2 - .05 * r() : .3 - i * .06, y = near ? .4 + (i ? r() * .42 : .34) : .47 + i * .2;
    L.push({ g: ico(R, near ? 2 : 1, .3, seed + i), m: M4(Math.cos(a) * q, y, Math.sin(a) * q, 0, a, 0, 1, .95, 1), col: (x, yy) => { const b = .45 + .6 * sstep(-R, R, yy); return [.058 * b, .088 * b, .02 * b]; } }); }
  return merge(L);
}
function palm(near, seed) {
  const L = [], r = rng(seed), pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(.03, .3, 0), new THREE.Vector3(.09, .62, .02), new THREE.Vector3(.17, .88, .03)];
  L.push({ g: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), near ? 10 : 3, .018, near ? 7 : 4), c: 0x5d5040 });
  const n = near ? 15 : 9, sg = near ? 7 : 3; for (let i = 0; i < n; i++) {
    const a = i / n * 6.283 + r() * .3, up = .25 + r() * .55, p = [], ix = [], len = .32 + r() * .08;
    for (let s = 0; s <= sg; s++) { const t = s / sg, d = t * len, y = up * d - t * t * .3 * (1.3 - up * .4), w = .055 * Math.sin(Math.PI * (.12 + .86 * t)); p.push(d, y, 0, d + .02, y - w * .75, w, d + .02, y - w * .75, -w); }
    for (let s = 0; s < sg; s++) { const o = s * 3; ix.push(o, o + 1, o + 3, o + 1, o + 4, o + 3, o, o + 3, o + 2, o + 2, o + 3, o + 5); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
    const nn = g.attributes.normal; for (let k = 0; k < nn.count; k++) if (nn.getY(k) < 0) nn.setXYZ(k, -nn.getX(k), -nn.getY(k), -nn.getZ(k));
    L.push({ g, m: M4(.17, .88, .03, 0, a, 0), c: new THREE.Color().setRGB(.05, .1, .018) });
  } return merge(L);
}
function shrub(near, seed) { const L = []; for (let i = 0; i < (near ? 4 : 1); i++) L.push({ g: ico(.32, near ? 2 : 1, .55, seed + i), m: M4(Math.cos(i * 2.2) * .22 * (i > 0), .22, Math.sin(i * 2.2) * .22 * (i > 0), 0, 0, 0, 1, .8, 1), col: (x, y) => { const b = .5 + .7 * sstep(-.3, .3, y); return [.12 * b, .125 * b, .06 * b]; } }); return merge(L); }
function saguaro(near) { const L = [], c = new THREE.Color().setRGB(.06, .1, .035), s = near ? 12 : 5; const lim = (pts, r) => L.push({ g: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), near ? 14 : 4, r, s), c }); lim([[0, 0, 0], [0, .5, 0], [0, 1, 0]], .055); L.push({ g: new THREE.SphereGeometry(.055, s, 6), m: M4(0, 1), c }); lim([[0, .42, 0], [.17, .44, 0], [.2, .56, 0], [.2, .78, 0]], .038); lim([[0, .55, 0], [-.15, .57, .03], [-.18, .66, .03], [-.18, .86, .03]], .036); return merge(L); }

export class Props {
  constructor(scene) {
    this.scene = scene; this.root = new THREE.Group(); scene.add(this.root); this.chunks = [];
    this.tree = mat({ vertexColors: true, roughness: .95, side: THREE.DoubleSide, envMapIntensity: .75, specularIntensity: .3 }, {
      far: true, vert: `
      #ifdef USE_INSTANCING
      {vec3 ip=instanceMatrix[3].xyz;float dd=distance(ip,cameraPosition);transformed*=smoothstep(2700.*uVeg,2250.*uVeg,dd);float sw=position.y*position.y;transformed.xz+=sw*(.012*sin(uTime*1.7+ip.x*.13+ip.z*.2)+.006*sin(uTime*4.1+ip.z+position.x*9.))*(.4+length(uWind)*.12);}
      #endif`, vHead: 'uniform vec3 uWind;uniform float uVeg;',
      head: 'float ln(vec3 p){return n2(p.xy*31.+p.z*17.)*.6+n2(p.zy*67.+p.x*29.)*.4;}', color: 'float lf=step(vColor.r*1.05,vColor.g);float ld=length(cameraPosition-vWP);if(lf>.5&&ld<900.){vec3 gv=normalize(cross(dFdx(vWP),dFdy(vWP)));float ed=1.-abs(dot(normalize(vNormal),normalize(vViewPosition)));if(ln(vOb)<.22+.34*ed*(1.-smoothstep(500.,900.,ld)))discard;}diffuseColor.rgb*=.5+1.*ln(vOb*1.7+3.);float sf=uSnow*smoothstep(.05,.6,(inverseTransformDirection(normalize(vNormal),viewMatrix)).y);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.82,.9),sf*.9);diffuseColor.rgb*=1.-.35*uWet;',
    });
    const win = `vec3 q=vOb;float wm=0.,lit=0.;vec3 wn=abs(normalize(cross(dFdx(vOb),dFdy(vOb))));`;
    this.house = mat({ vertexColors: true, roughness: .85 }, {
      far: true, vHead: 'varying float vId;', vert: `
      #ifdef USE_INSTANCING
      vId=fract(instanceMatrix[3].x*.137+instanceMatrix[3].z*.071);transformed*=smoothstep(5200.,4600.,distance(instanceMatrix[3].xyz,cameraPosition));
      #else
      vId=.3;
      #endif`,
      head: 'varying float vId;float gW=0.;', color: `{vec3 wn=abs(normalize(cross(dFdx(vOb),dFdy(vOb))));if(wn.y<.3&&vColor.r>.45){float u=wn.x>.5?vOb.z:vOb.x;vec2 c=vec2(u/2.6+.5,(vOb.y-.1)/2.9);vec2 f=abs(fract(c)-vec2(.5,.52));if(vOb.y>.3&&vOb.y<5.6&&f.x<.19&&f.y<.24){gW=step(.45,hash12(floor(c)+floor(vId*97.)));diffuseColor.rgb=vec3(.025,.03,.035);}else if(f.x<.225&&f.y<.275)diffuseColor.rgb*=.55;}
       else if(vColor.r<.45){diffuseColor.rgb*=.75+.35*step(.18,fract(vOb.y*3.2))+.2*hash12(floor(vOb.xz*3.));}
       vec3 t=hash33(vec3(vId*91.,3.,7.));if(vColor.r>.45)diffuseColor.rgb*=.75+.35*t;else diffuseColor.rgb*=.6+.7*t.x;}`,
      emis: 'totalEmissiveRadiance+=vec3(1.,.6,.25)*gW*uNight*1.1;',
    });
    this.hangar = mat({ vertexColors: true, roughness: .5, metalness: .35 }, { far: true, head: 'float bumpH(vec3 p){return abs(fract(p.z*2.2)-.5)+abs(fract(p.x*2.2)-.5);}', color: 'diffuseColor.rgb*=.88+.18*n2(vOb.zy*.6);', normal: BUMP(.04, 160), emis: 'if(vColor.g>.88&&vColor.b<.75)totalEmissiveRadiance+=vec3(1.,.8,.5)*uNight*1.6;' });
    this.geo = { con: [conifer(1, 3), conifer(0, 3)], bro: [broad(1, 7), broad(0, 7)], pal: [palm(1, 5), palm(0, 5)], shr: [shrub(1, 2), shrub(0, 2)], sag: [saguaro(1), saguaro(0)] };
    const gable = (w, d, h, rh, wall, roof) => { const s = new THREE.Shape([[-w / 2 - .5, 0], [w / 2 + .5, 0], [0, rh]].map((p) => new THREE.Vector2(...p))); const rg = new THREE.ExtrudeGeometry(s, { depth: d + 1, bevelEnabled: false }); return [{ g: new THREE.BoxGeometry(w, h + 3, d), m: M4(0, h / 2 - 1.5), c: wall }, { g: rg, m: M4(0, h, -d / 2 - .5), c: roof }]; };
    const W = new THREE.Color().setRGB(.72, .67, .58), R = new THREE.Color().setRGB(.34, .1, .055), G = new THREE.Color().setRGB(.22, .21, .21);
    this.hg = [merge([...gable(8, 11, 5.6, 3.2, W, R), { g: new THREE.BoxGeometry(.9, 2.6, .9), m: M4(2, 7.8, 2), c: G }]), merge([...gable(7, 9, 3, 2.8, W, G), { g: new THREE.BoxGeometry(3, 2.6, 3), m: M4(4.6, 1.2, 1), c: W }]), merge([...gable(10, 7, 5.6, 2.6, W, R), ...gable(5, 6, 2.9, 2, W, R).map((x) => ({ ...x, m: M4(0, 0, 5).multiply(x.m) }))])];
    // Svan defensive tower
    const st = new THREE.Color().setRGB(.5, .46, .4), stD = new THREE.Color().setRGB(.3, .27, .23); const T = [{ g: new THREE.CylinderGeometry(3.1, 3.9, 21, 4, 1), m: M4(0, 9.5, 0, 0, Math.PI / 4), c: st }, { g: new THREE.CylinderGeometry(3.9, 3.7, 3, 4, 1), m: M4(0, 21, 0, 0, Math.PI / 4), c: st }];
    for (let k = 0; k < 4; k++) for (let i = -1; i <= 1; i++) { const m = M4(0, 0, 0, 0, k * Math.PI / 2).multiply(M4(i * 1.75, 20.7, 2.72)); T.push({ g: new THREE.BoxGeometry(.8, 1.7, .25), m, c: 0x0c0a08 }); }
    T.push({ g: new THREE.ConeGeometry(4.1, 2, 4), m: M4(0, 23.5, 0, 0, Math.PI / 4), c: stD }); this.tower = merge(T);
    this.grassInit(); this.airfield();
  }

  airfield() {
    const g = this.air = new THREE.Group(); this.scene.add(g); const c = (r, gg, b) => new THREE.Color().setRGB(r, gg, b);
    const hang = (w, d, h, col) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(-w / 2, h * .55); s.quadraticCurveTo(-w / 2, h, 0, h); s.quadraticCurveTo(w / 2, h, w / 2, h * .55); s.lineTo(w / 2, 0); const body = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 14 }); return [{ g: body, m: M4(0, 0, -d / 2), c: col }, { g: new THREE.BoxGeometry(w * .72, h * .7, .3), m: M4(0, h * .35, d / 2 + .1), c: c(.32, .34, .36) }, { g: new THREE.BoxGeometry(w * .5, .25, .5), m: M4(0, h * .76, d / 2 + .4), c: c(.95, .95, .6) }]; };
    const L = []; const put = (a, m) => a.forEach((x) => L.push({ ...x, m: m.clone().multiply(x.m) }));
    put(hang(30, 34, 11, c(.42, .47, .5)), M4(-424, 0, 20, 0, Math.PI / 2)); put(hang(30, 34, 11, c(.55, .5, .42)), M4(-424, 0, 62, 0, Math.PI / 2)); put(hang(22, 24, 8, c(.5, .16, .1)), M4(-420, 0, 104, 0, Math.PI / 2));
    L.push({ g: new THREE.BoxGeometry(7, 11, 7), m: M4(-418, 5.5, 150), c: c(.75, .74, .7) }, { g: new THREE.CylinderGeometry(5.2, 4, 3.2, 8), m: M4(-418, 12.6, 150), c: c(.06, .08, .1) }, { g: new THREE.CylinderGeometry(5.6, 5.6, .5, 8), m: M4(-418, 14.4, 150), c: c(.75, .74, .7) }, { g: new THREE.CylinderGeometry(.06, .06, 6, 6), m: M4(-418, 17, 150), c: c(.7, .1, .05) });
    L.push({ g: new THREE.CylinderGeometry(.09, .13, 7.5, 8), m: M4(48, 3.75, -22), c: c(.8, .8, .78) });
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; L.push({ g: new THREE.ConeGeometry(.35, 1, 10), m: M4(Math.cos(a) * 33, .5, Math.sin(a) * 33), c: c(.75, .16, .03) }); }
    // spectators' tents and vans
    const tent = (x, z, col) => { L.push({ g: new THREE.ConeGeometry(3.6, 1.7, 4), m: M4(x, 3.3, z, 0, Math.PI / 4), c: col }); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) L.push({ g: new THREE.CylinderGeometry(.04, .04, 2.6, 5), m: M4(x + a * 2.4, 1.3, z + b * 2.4), c: c(.7, .7, .7) }); };
    tent(62, 18, c(.75, .75, .73)); tent(63, 27, c(.68, .12, .06)); tent(62, 36, c(.75, .75, .73));
    const van = (x, z, r, col) => { const m = M4(x, 0, z, 0, r); L.push({ g: new THREE.BoxGeometry(2, 1.5, 4.8), m: m.clone().multiply(M4(0, 1.25)), c: col }, { g: new THREE.BoxGeometry(1.85, .62, 3), m: m.clone().multiply(M4(0, 2.05, -.4)), c: c(.04, .05, .06) }, { g: new THREE.BoxGeometry(1.9, .12, 3.1), m: m.clone().multiply(M4(0, 2.4, -.4)), c: col }); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) L.push({ g: new THREE.CylinderGeometry(.38, .38, .25, 12), m: m.clone().multiply(M4(a * .95, .4, b * 1.5, 0, 0, Math.PI / 2)), c: c(.03, .03, .03) }); };
    van(72, 14, .3, c(.7, .7, .7)); van(75, 24, .1, c(.1, .2, .32)); van(74, 40, -.2, c(.5, .08, .04)); van(-396, 40, 1.4, c(.65, .5, .08));
    const m = new THREE.Mesh(merge(L), this.hangar); m.layers.enable(1); m.frustumCulled = false; g.add(m);
    // windsock
    const sg = new THREE.CylinderGeometry(.22, .5, 3.4, 14, 10, true); sg.rotateZ(Math.PI / 2); sg.translate(1.7, 0, 0); const sc = new Float32Array(sg.attributes.position.count * 3); for (let i = 0; i < sc.length / 3; i++) { const w = Math.floor(sg.attributes.position.getX(i) / .69) % 2; sc.set(w ? [.8, .8, .78] : [.85, .17, .02], i * 3); } sg.setAttribute('color', new THREE.BufferAttribute(sc, 3));
    this.sock = new THREE.Mesh(sg, mat({ vertexColors: true, side: THREE.DoubleSide, roughness: .9 }, { far: true, vert: 'float sx=position.x/3.4;transformed.y+=sx*(sin(uTime*6.-sx*5.)*.16);transformed.z+=sx*sin(uTime*4.3-sx*4.)*.14;' })); this.sock.position.set(48, 7.4, -22); this.sock.layers.enable(1); g.add(this.sock);
  }

  populate(ter, place) {
    const D = PLACES[place], biome = D.st, wg = !!D.w; this.noAir = wg; this.noGrass = biome === 3 || D.sn > 1500;
    for (const c of this.chunks) { this.root.remove(c.near, c.far); c.near.dispose(); c.far.dispose(); } this.chunks = [];
    if (this.vil) this.vil.forEach((v) => { this.root.remove(v); v.dispose(); }); this.vil = [];
    this.air.position.y = S.uGround.value; this.obst = [];
    const r = rng(11 + place), CS = 420, map = new Map(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
    const add = (type, x, z, h, w, k0, k1 = 1) => { const y = ter.height(x, z) - .15; const k = type + Math.floor(x / CS) + ',' + Math.floor(z / CS); let c = map.get(k); if (!c) map.set(k, c = { type, m: [], c: [], x: 0, z: 0, y: 0 }); e.set((r() - .5) * .08, r() * 6.28, (r() - .5) * .08); q.setFromEuler(e); p.set(x, y, z); s.set(h * w, h, h * w); m.compose(p, q, s); c.m.push(...m.elements); const t = .7 + r() * .6; col.setRGB(t * (.9 + r() * .35), t, t * (.8 + r() * .3)); if (k0) { col.r *= k0; col.g *= k1; } c.c.push(col.r, col.g, col.b); c.x += x; c.z += z; c.y += y; if (type !== 'shr') this.obst.push(x, z, h, type === 'pal' ? .8 : h * .16); };
    const step = biome === 2 ? 15 : biome === 1 ? 9.6 : 8.8, R = biome === 1 ? 3000 : 3300, X0 = wg ? -1500 : -R, Z0 = wg ? -5750 : -R, Z1 = D.w?.dol ? 1800 : wg ? 1000 : R; let n = 0;
    for (let z = Z0; z < Z1; z += step) for (let x = X0; x < -X0; x += step) {
      const X = x + (r() - .5) * step * .95, Z = z + (r() - .5) * step * .95; const sp = ter.splat(X, Z); let d = sp[0]; const rr = r();
      if (sp[2] > .4 && sp[3] > 10 && rr < .055) d = 1; // garden trees
      if (d < .3 + rr * .45 || n > 230000) continue; const h = ter.height(X, Z); if (h < (biome === 3 ? .5 : 2)) continue; n++;
      if (D.w?.dol) { // spruce of mixed age, larch groves, broadleaf only in groups lower down
        const a = Math.sin(X * .0061 + 1.7 * Math.sin(Z * .0037)) + Math.sin(Z * .0083 + 1.3 * Math.sin(X * .0049 + 1)), age = .5 + .5 * Math.sin(X * .0137 + 2 * Math.sin(Z * .0091 + 4)) * Math.cos(Z * .0119), g = r();
        if (a < -1.05 && Z > -1500 && g < .6 || g < .012) add('bro', X, Z, 7 + r() * 9, .85 + r() * .35, .8 + r() * .5);
        else if (g < sstep(.5, 1.7, a) * .7) add('con', X, Z, 12 + r() * 12, 1 + r() * .3, 1.5 + r() * .5, 1.28);
        else add('con', X, Z, (8 + r() * 12) * (.62 + .85 * age), .7 + r() * .45, .72 + .5 * age, .72 + .4 * age);
      } else if (biome === 0) { const con = h + D.sn > 240 + r() * 500 || sp[2] < .3 && ((Math.sin(X * .004) + Math.sin(Z * .0051 + 2)) > .1); con ? add('con', X, Z, 11 + r() * 13, .8 + r() * .35) : add('bro', X, Z, 8 + r() * 8, 1 + r() * .3); }
      else if (biome === 1) (h < 45 && rr < .75) || r() < .16 ? add('pal', X, Z, 9 + r() * 8, .9 + r() * .3) : add('bro', X, Z, 8 + r() * 10, 1.1 + r() * .4);
      else if (biome === 3) r() < .5 ? add('pal', X, Z, 8 + r() * 8, .9 + r() * .3) : add('shr', X, Z, 1.2 + r() * 2, 1.2);
      else r() < .06 ? add('sag', X, Z, 4 + r() * 4, 1) : add('shr', X, Z, 1.5 + r() * 2.2, 1.2);
    }
    if (place === 1) for (let i = 0; i < 46; i++) { const a = r() * 6.28, R2 = 640 + r() * 260; add('pal', Math.cos(a) * R2 + 40, Math.sin(a) * R2, 10 + r() * 6, 1); }
    for (const c of map.values()) {
      const k = c.m.length / 16, im = new THREE.InstancedBufferAttribute(new Float32Array(c.m), 16), ic = new THREE.InstancedBufferAttribute(new Float32Array(c.c), 3);
      const mk = (g) => { const o = new THREE.InstancedMesh(g, this.tree, 1); o.instanceMatrix = im; o.instanceColor = ic; o.count = k; o.frustumCulled = true; o.boundingSphere = new THREE.Sphere(new THREE.Vector3(c.x / k, c.y / k + 8, c.z / k), 360); o.layers.enable(1); o.matrixAutoUpdate = false; this.root.add(o); return o; };
      this.chunks.push({ near: mk(this.geo[c.type][0]), far: mk(this.geo[c.type][1]), x: c.x / k, y: c.y / k, z: c.z / k });
    }
    // village
    const hs = [[], [], [], []]; const st = 24;
    for (let z = -3600; z < 3600; z += st) for (let x = -3600; x < 3600; x += st) {
      const X = x + (r() - .5) * 7, Z = z + (r() - .5) * 7, sp = ter.splat(X, Z); if (sp[2] < .45 || sp[3] < 11 || sp[3] > 40 || r() < .22) continue;
      const g = 6, gx = ter.splat(X + g, Z)[3] - ter.splat(X - g, Z)[3], gz = ter.splat(X, Z + g)[3] - ter.splat(X, Z - g)[3]; const a = Math.atan2(gx, gz), y = Math.min(ter.height(X, Z), ter.height(X + 4, Z), ter.height(X, Z + 4)); const t = biome === 0 && !D.w?.dol && r() < .045 ? 3 : Math.floor(r() * 3), sc = .85 + r() * .35;
      hs[t].push(M4(X, y, Z, 0, a, 0, sc)); this.obst.push(X, Z, t === 3 ? 24 : 9, 6);
    }
    hs.forEach((l, t) => { if (!l.length) return; const o = new THREE.InstancedMesh(t === 3 ? this.tower : this.hg[t], this.house, l.length); l.forEach((x, i) => o.setMatrixAt(i, x)); o.frustumCulled = false; o.layers.enable(1); this.root.add(o); this.vil.push(o); });
    this.counts = { trees: n, houses: hs.reduce((a, b) => a + b.length, 0) };
    // spatial hash for collisions
    this.grid = new Map(); for (let i = 0; i < this.obst.length; i += 4) { const k = Math.floor(this.obst[i] / 20) + ',' + Math.floor(this.obst[i + 1] / 20); (this.grid.get(k) || this.grid.set(k, []).get(k)).push(i); }
  }
  hit(x, y, z) { const a = Math.floor(x / 20), b = Math.floor(z / 20); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of this.grid.get((a + i) + ',' + (b + j)) || []) { const O = this.obst; if (y < O[o + 2] * .85 && (O[o] - x) ** 2 + (O[o + 1] - z) ** 2 < O[o + 3] ** 2) return true; } return false; }

  update(cam, wind) {
    const c = cam.position; let vis = 0;
    for (const k of this.chunks) { const d = Math.hypot(k.x - c.x, k.y - c.y, k.z - c.z); const kv = S.uVeg.value, on = d < 3050 * kv, nr = d < 520 * kv * kv; k.near.visible = on && nr; k.far.visible = on && !nr; vis += on; }
    const w = Math.hypot(wind.x, wind.z); this.sock.rotation.set(0, Math.atan2(-wind.z, wind.x), -1.25 * (1 - clamp(w / 7, .05, 1)));
    const agl = c.y - S.uGround.value; this.air.visible = !this.noAir && Math.hypot(c.x, agl, c.z) < 6500;
    this.grass.visible = this.gOn && !this.noGrass && agl < 45; if (this.grass.visible) this.gu.uC.value.set(c.x, c.y, c.z);
  }

  grassInit() {
    const n = 170000, g = new THREE.InstancedBufferGeometry(); const v = [], ix = []; for (let b = 0; b < 6; b++) { const q = v.length / 3; for (let i = 0; i <= 2; i++) { const t = i / 2; v.push(-(1 - t * .9), t, b, (1 - t * .9), t, b); } for (let i = 0; i < 2; i++) { const o = q + i * 2; ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); const a = new Float32Array(n * 4), r = rng(5); for (let i = 0; i < n; i++) { a[i * 4] = r(); a[i * 4 + 1] = r(); a[i * 4 + 2] = r(); a[i * 4 + 3] = r(); } g.setAttribute('aG', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    this.gu = { ...S, uC: { value: new THREE.Vector3() } };
    this.grass = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: this.gu, toneMapped: false,
      vertexShader: `in vec4 aG;out vec3 vP;out vec4 vC;uniform vec3 uC,uWind;uniform float uTime;${COMMON}${TERR}
      void main(){const float R=30.;float B=position.z;vec4 aH=fract(aG+B*vec4(.37,.61,.29,.83));vec2 b=(aG.xy-.5)*2.*R;vec2 p=mod(b-uC.xz+R,2.*R)-R;float d=length(p);p+=uC.xz;p+=(aH.xy-.5)*.42*step(.5,B);float gy=hAt(p);
       float L=length(p),k=smoothstep(R,R*.55,d)*smoothstep(27.5,29.,L)*smoothstep(.1,.5,gy)*step(17.,max(abs(p.x+250.),0.))*step(.0,1.);
       vec4 sp=textureLod(tSp,vec3(p/12288.+.5,0.),0.);k*=smoothstep(4.,8.,sp.a*60.);
       float h=(.07+.13*aH.z*aH.z)*(L<900.?1.:2.2)*k,w=.0045+.003*aH.w+d*.0007;float a=aH.w*6.283;vec2 s=vec2(cos(a),sin(a));vec2 vd=normalize(uC.xz-p);s=normalize(mix(s,vec2(-vd.y,vd.x),.6));
       float ws=length(uWind.xz);vec2 wd=uWind.xz/max(ws,.1);float bn=(.25+.35*aG.z)+.09*ws*(.6+.6*sin(uTime*2.6-dot(p,wd)*.45+aG.z*3.));float t=position.y;
       vec2 ld=normalize(vec2(cos(a*1.7),sin(a*1.7))*.5+wd*min(ws*.3,2.));
       vec3 q=vec3(p.x,gy,p.y);q.xz+=s*position.x*w+ld*bn*h*t*t;q.y+=h*t*(1.-.35*bn*t);vP=q;vC=vec4(aH.z,t,aH.w,k);gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);if(k<.02)gl_Position=vec4(2.,2.,2.,1.);}`,
      fragmentShader: `in vec3 vP;in vec4 vC;out vec4 o;uniform float uSnow,uWet,uNight;${COMMON}${LIGHT}${CLOUD}${SHADOW}${TERR}
      void main(){float dry=smoothstep(.8,1.,vC.z);vec3 al=mix(vec3(.1,.155,.035),vec3(.19,.185,.07),dry)*(.5+.75*vC.y)*(.8+.4*vC.x);al=mix(al,vec3(.75,.8,.88),uSnow*smoothstep(.2,.8,vC.y)*.9);al*=1.-.3*uWet;
       vec3 V=normalize(cameraPosition-vP);float sh=terSh(vP.xz)*cloudSh(vP)*mapShadow(vP,vec3(0.,1.,0.),gl_FragCoord.xy);float tr=pow(max(dot(-V,uKeyDir),0.),4.)*1.6*vC.y;
       vec3 c=al*(keyCol(vP.y)*sh*(max(uKeyDir.y,0.)*.9+.16+tr)/PI+ambUp()*(.3+.7*vC.y)+fieldLamp(vP.xz,0.,uNight)*(.6+.6*vC.y));o=vec4(c,0.);}` }));
    this.grass.frustumCulled = false; g.instanceCount = 90000; this.gOn = true; this.scene.add(this.grass);
  }
}
