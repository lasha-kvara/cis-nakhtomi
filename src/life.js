// The living world: hot air balloons to visit, an eagle that keeps the player company, and an avalanche down the valley.
import * as THREE from 'three';
import { COMMON, LIGHT, TERR } from './glsl.js';
import { mat, merge, M4, MATID } from './mat.js';
import { S, pick, nearD } from './shared.js';
import { rng, clamp, lerp, sstep, damp } from './lib.js';
import { midX } from './data.js';

const V = THREE.Vector3, UP = new V(0, 1, 0);
const still = (o) => { o.traverse((m) => { m.frustumCulled = false; }); return o; }, noShadow = (o) => { o.traverse((m) => m.layers.disable(1)); return o; };

// ---------------- balloons ----------------
const LOOKS = [['#d3261c', '#f4efe2', '#16254f', 0], ['#1f6fe0', '#f7c81e', '#f4efe2', 1], ['#f06a1a', '#5a1a6e', '#f7c81e', 2], ['#0f8a4b', '#f4efe2', '#f3c11c', 0], ['#e0418f', '#2a2f7a', '#f4efe2', 1]];
export const AIR = 9.2; // radius of the envelope
class Balloon {
  constructor(i) {
    const L = LOOKS[i % LOOKS.length], c = (h) => ({ value: new THREE.Color(h) }); this.glow = { value: 0 }; this.group = new THREE.Group(); this.ph = i * 1.7;
    // envelope: crown at the top, sixteen bulging gores, mouth above the burner
    const P = [[0, 9.1], [1.6, 9], [3.4, 8.45], [5.4, 7.2], [7.3, 5.3], [8.6, 3], [9.15, .6], [8.95, -1.6], [8, -4.1], [6.4, -6.6], [4.6, -8.9], [3, -10.8], [1.9, -12.1], [1.75, -12.7]], crv = new THREE.SplineCurve(P.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(44).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
    const g = new THREE.LatheGeometry(crv, 96), a = g.attributes.position; for (let k = 0; k < a.count; k++) { const x = a.getX(k), z = a.getZ(k), b = 1 - .035 * (1 - Math.abs(Math.sin(Math.atan2(z, x) * 8))) ** 2; a.setX(k, x * b); a.setZ(k, z * b); } g.computeVertexNormals();
    this.skin = new THREE.Mesh(g, mat({ color: 0xffffff, roughness: .62, side: THREE.DoubleSide }, { uniforms: { uBa: c(L[0]), uBb: c(L[1]), uBc: c(L[2]), uPt: { value: L[3] }, uGlow: this.glow }, head: 'uniform vec3 uBa,uBb,uBc;uniform float uPt,uGlow;',
      color: `{float ga=atan(vOb.z,vOb.x)/6.2831853*16.,gi=floor(ga),h=(vOb.y+12.7)/21.8;vec3 q;
       if(uPt<.5){q=mod(gi,2.)<.5?uBa:uBb;q=mix(q,uBc,step(.44,h)*step(h,.56));q=mix(q,uBa,step(.93,h));}
       else if(uPt<1.5){float zz=abs(fract(ga*.5)-.5)*2.;float b=floor(h*7.+zz*.9);q=mod(b,3.)<.5?uBb:mod(b,3.)<1.5?uBa:uBc;}
       else{float b=floor(h*9.+ga*.5);q=mod(b,3.)<.5?uBa:mod(b,3.)<1.5?uBb:uBc;}
       float sm=1.-smoothstep(.0,.035,min(fract(ga),1.-fract(ga)));diffuseColor.rgb=q*(1.-.35*sm);if(!gl_FrontFacing)diffuseColor.rgb*=.5;}`,
      emis: '{float k=smoothstep(9.,-12.,vOb.y);totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.62,.3)*uGlow*(.12+k*k);}' })); this.group.add(this.skin);
    // basket, frame, cables and two people
    const B = [], add = (g0, m, col) => B.push({ g: g0, m, c: col }), wick = 0x8a5a2c, box = (x, y, z) => new THREE.BoxGeometry(x, y, z), rod = (a0, b0, r, col) => { const d = b0.clone().sub(a0), l = d.length(), q = new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()); add(new THREE.CylinderGeometry(r, r, l, 6), new THREE.Matrix4().compose(a0.clone().add(b0).multiplyScalar(.5), q, new V(1, 1, 1)), col); };
    for (const [x, z, w, d] of [[0, .78, 1.7, .09], [0, -.78, 1.7, .09], [.82, 0, .09, 1.6], [-.82, 0, .09, 1.6]]) { add(box(w, 1.08, d), M4(x, -16.45, z), wick); add(new THREE.CylinderGeometry(.075, .075, Math.max(w, d) + .08, 8), M4(x, -15.9, z, w > d ? 0 : Math.PI / 2, 0, w > d ? Math.PI / 2 : 0), 0x3a2313); } add(box(1.7, .1, 1.6), M4(0, -16.98, 0), 0x4a3018);
    for (const x of [-1, 1]) for (const z of [-1, 1]) { rod(new V(x * .8, -15.9, z * .76), new V(x * .55, -14.1, z * .5), .035, 0x2a2d30); rod(new V(x * .55, -14.1, z * .5), new V(x * 1.24, -12.65, z * 1.24), .012, 0x2a2d30); }
    add(new THREE.TorusGeometry(.62, .04, 6, 20), M4(0, -14.1, 0, Math.PI / 2), 0x55595c); for (const x of [-.2, .2]) add(new THREE.CylinderGeometry(.12, .15, .42, 10), M4(x, -13.95, 0), 0x9aa0a4);
    for (const [x, z, top, sk] of [[-.32, .2, 0x1f4f9a, 0xc98f6b], [.36, -.15, 0xc4452a, 0xe0ac86]]) { add(new THREE.CapsuleGeometry(.2, .5, 4, 10), M4(x, -15.95, z), top); add(new THREE.SphereGeometry(.13, 12, 10), M4(x, -15.4, z), sk); add(new THREE.SphereGeometry(.14, 12, 8, 0, 6.3, 0, 1.5), M4(x, -15.37, z), 0x2b1c12); add(new THREE.CapsuleGeometry(.055, .5, 3, 6), M4(x + .3, -15.35, z, 0, 0, -.55), top); }
    this.group.add(new THREE.Mesh(merge(B), mat({ vertexColors: true, roughness: .85 }, { color: '{float w=step(vOb.y,-15.94)*step(-17.,vOb.y);float k=sin(vOb.y*70.)*sin((vOb.x+vOb.z)*46.);diffuseColor.rgb*=1.-w*.28*smoothstep(-.2,.6,k);}' })));
    this.flame = new THREE.Mesh(new THREE.ConeGeometry(.24, 2.4, 10, 6, true), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { uGlow: this.glow, uTime: S.uTime }, vertexShader: 'out vec3 q;uniform float uTime;void main(){q=position;vec3 p=position;p.x+=sin(uTime*31.+p.y*4.)*.05*(p.y+1.2);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}', fragmentShader: 'in vec3 q;out vec4 o;uniform float uGlow;void main(){float h=(q.y+1.2)/2.4;o=vec4(mix(vec3(.35,.6,1.),vec3(1.,.5,.12),smoothstep(0.,.35,h))*(3.+9.*(1.-h)),uGlow*(1.-h)*.85);}' })); this.flame.position.y = -12.6; this.group.add(this.flame);
    still(this.group); this.group.visible = false; this.base = new V(); this.c = new V();
  }
  put(p, r) { this.base.copy(p); this.group.rotation.y = r() * 6.28; this.min = 1e9; this.won = false; this.hitT = -9; this.fire = r() * 5; this.burn = 0; this.on = true; }
}

// ---------------- eagle ----------------
const EID = 6; // object id for the motion history, the same slot as a fifth player
function wingShape(outer) {
  const s = new THREE.Shape(); if (!outer) { s.moveTo(0, .2); s.quadraticCurveTo(.3, .3, .56, .24); s.lineTo(.58, -.2); for (let i = 0; i < 6; i++) { const x = .58 - i * .097; s.quadraticCurveTo(x - .05, -.275, x - .097, -.2); } s.lineTo(0, .2); return s; }
  s.moveTo(-.09, .235); s.lineTo(0, .24); s.quadraticCurveTo(.18, .25, .34, .15); const F = [[.62, .05], [.66, -.04], [.62, -.14], [.52, -.22], [.4, -.28]]; let y = .13; for (const [fx, fy] of F) { s.lineTo(fx - .04, fy + .03); s.quadraticCurveTo(fx + .02, fy, fx - .02, fy - .025); y -= .055; s.lineTo(.3, y - .02); } s.quadraticCurveTo(.16, -.29, .06, -.24); s.lineTo(-.09, -.21); s.lineTo(-.09, .235); return s;
}
class Eagle {
  constructor(near) {
    this.near = near; MATID.v = EID; const G = this.group = new THREE.Group(), col = `{float n=n2(vOb.xz*vec2(38.,14.))*.5+n2(vOb.xz*90.)*.5;float cov=smoothstep(-.12,.1,vOb.z);vec3 dk=vec3(.018,.011,.007),md=vec3(.055,.029,.013),gd=vec3(.13,.068,.022);diffuseColor.rgb=mix(dk,mix(md,gd,smoothstep(.1,.22,vOb.z)*.6),cov)*(.7+.6*n);float fe=abs(fract(vOb.x*15.)-.5)*2.;diffuseColor.rgb*=mix(1.,.55+.6*fe,1.-cov);float row=fract(vOb.z*17.+.35*sin(vOb.x*75.));diffuseColor.rgb*=1.-.16*smoothstep(.6,1.,row)*cov;}`;
    const pan = (o, sx) => { const g = new THREE.ExtrudeGeometry(wingShape(o), { depth: .006, bevelEnabled: true, bevelThickness: .005, bevelSize: .005, bevelSegments: 1, curveSegments: 5 }); g.rotateX(Math.PI / 2); if (sx < 0) { g.scale(-1, 1, 1); const ix = g.attributes.position, nn = g.attributes.normal; for (let i = 0; i < ix.count; i += 3) for (const a of [ix, nn]) for (const q of [0, 1, 2]) { const t = a.array[i * 3 + q]; a.array[i * 3 + q] = a.array[i * 3 + 6 + q]; a.array[i * 3 + 6 + q] = t; } } return new THREE.Mesh(g, wm); };
    const wm = mat({ color: 0xffffff, roughness: .8, side: THREE.DoubleSide }, { color: col }); this.w = [1, -1].map((s) => { const a = new THREE.Group(), b = new THREE.Group(); a.position.set(s * .07, .05, .1); b.position.set(s * .56, 0, 0); a.add(pan(false, s), b); b.add(pan(true, s)); G.add(a); return { a, b, s }; });
    const lathe = (P, n = 14) => { const g = new THREE.LatheGeometry(new THREE.SplineCurve(P.map(([r, z]) => new THREE.Vector2(r, z))).getPoints(20).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), n); g.rotateX(Math.PI / 2); return g; };
    const br = new THREE.Color(.045, .024, .011), gd = new THREE.Color(.16, .083, .026), dk = new THREE.Color(.018, .011, .007), mix3 = (z) => { const k = sstep(.18, .42, z), d = sstep(-.05, -.4, z), q = br.clone().lerp(gd, k).lerp(dk, d); return [q.r, q.g, q.b]; };
    G.add(new THREE.Mesh(merge([{ g: lathe([[0, -.42], [.05, -.36], [.1, -.15], [.135, .08], [.12, .26], [.075, .36], [.07, .4]]), m: M4(0, 0, 0, 0, 0, 0, 1, .92, 1), col: (x, y, z) => mix3(z) }]), mat({ vertexColors: true, roughness: .85 })));
    const H = this.head = new THREE.Group(); H.position.set(0, .02, .37); H.scale.set(.84, .84, .95); G.add(H); const eye = (s) => ({ g: new THREE.SphereGeometry(.0125, 8, 6), m: M4(s * .047, .022, .075), c: 0x080604 });
    H.add(new THREE.Mesh(merge([{ g: lathe([[0, -.06], [.066, -.03], [.07, .03], [.052, .09], [.02, .115], [0, .12]]), col: () => [gd.r, gd.g, gd.b] }, { g: new THREE.ConeGeometry(.024, .075, 8), m: M4(0, -.005, .135, Math.PI / 2 + .28), c: 0xd9a21c }, { g: new THREE.ConeGeometry(.013, .04, 6), m: M4(0, -.026, .166, Math.PI * .86), c: 0x24211f }, eye(1), eye(-1)]), mat({ vertexColors: true, roughness: .55 })));
    const ts = new THREE.Shape(); ts.moveTo(-.05, 0); ts.lineTo(-.17, -.32); for (let i = 0; i < 6; i++) { const x = -.17 + i * .0567; ts.quadraticCurveTo(x + .028, -.375 - .02 * Math.sin((i + .5) / 6 * 3.14), x + .0567, -.32 - (i < 5 ? .02 * Math.sin((i + 1) / 6 * 3.14) : 0)); } ts.lineTo(.05, 0); const tg = new THREE.ExtrudeGeometry(ts, { depth: .012, bevelEnabled: false }); tg.rotateX(Math.PI / 2); this.tail = new THREE.Mesh(tg, mat({ color: 0xffffff, roughness: .8, side: THREE.DoubleSide }, { color: '{float b=smoothstep(-.24,-.28,vOb.z);float n=n2(vOb.xz*vec2(60.,20.));diffuseColor.rgb=mix(vec3(.12,.09,.06),vec3(.018,.011,.007),b)*(.7+.6*n);}' })); this.tail.position.set(0, .01, -.3); G.add(this.tail);
    MATID.v = 0; G.scale.setScalar(1.3); noShadow(still(G)); G.visible = false; near.add(G); this.st = 0; this.o = new V(); this.p = new V(); this.v = new V(); this.fl = 0; this.fo = 0; this.bk = 0;
  }
  get live() { return this.st > 0; }
  come(side) { this.st = 1; this.t = 0; this.side = side; this.first = true; }
  leave() { if (this.st && this.st < 3) { this.st = 3; this.t = 0; this.from = this.o.clone(); } }
  hide() { this.st = 0; this.group.visible = false; }
  // everything happens in the player's own frame, so the bird keeps its place at any speed
  update(dt, t, J, asp, ter) {
    if (!this.st || dt <= 0) return ''; let ev = ''; this.t += dt; const wing = J.mode === 'wing', tall = asp < 1, s = this.side, at = new V(s * (wing ? tall ? 1.6 : 2.4 : tall ? 1.9 : 3.3), wing ? .35 : .5, wing ? tall ? 3.6 : 2.1 : 3).add(new V(Math.sin(t * .8) * .35, Math.sin(t * 1.15 + 1) * .3, Math.sin(t * .55) * .5)), T = this.t;
    if (this.st === 1) { const k = sstep(0, 4, T); this.o.set(lerp(s * 24, at.x, k), lerp(15, at.y, k), lerp(-34, at.z, sstep(0, 3.6, T))); if (T > 4) { this.st = 2; this.t = 0; ev = 'here'; } } else if (this.st === 2) { this.o.copy(at); if (T > 11.5) { ev = 'done'; this.leave(); } } else { const k = T * T; this.o.copy(this.from).add(new V(s * k * 2.6, k * 1.5, T * 3 + k * 1.6)); if (T > 5.5) { this.hide(); return ev; } }
    this.hd = this.first ? J.heading : this.hd + Math.atan2(Math.sin(J.heading - this.hd), Math.cos(J.heading - this.hd)) * (1 - Math.exp(-dt * 5)); const c = Math.cos(this.hd), n = Math.sin(this.hd), P = new V(this.o.x * c + this.o.z * n, this.o.y, -this.o.x * n + this.o.z * c).add(J.pos); P.y = Math.max(P.y, ter.surface(P.x, P.z) + 2.2);
    const v = this.first ? J.vel.clone() : P.clone().sub(this.p).divideScalar(dt); this.p.copy(P); if (this.first) this.v.copy(v); const lat = -(v.x - this.v.x) * c + (v.z - this.v.z) * n; this.v.lerp(v, 1 - Math.exp(-dt * 6)); this.bk = damp(this.bk, clamp(lat * .06 + (wing ? J.phi * .7 : 0) + (this.st === 3 ? -s * .7 : 0), -1, 1), 3, dt); this.first = false;
    const G = this.group, sp = this.v.length(), d = this.v.clone().divideScalar(Math.max(sp, .1)); G.visible = true; G.position.copy(P); G.rotation.set(Math.asin(clamp(-d.y, -.95, .95)) * .85, Math.atan2(d.x, d.z), this.bk, 'YXZ');
    // fast air: wings half closed and only a few beats; slow air: long soaring with lazy strokes
    const fast = sstep(18, 48, sp), beat = this.st !== 2 ? 1 : sstep(.45, .8, Math.sin(t * .75 + 1)), A = beat * lerp(.62, .3, fast); this.fo = damp(this.fo, fast * lerp(.75, .4, beat), 3, dt); this.fl += dt * lerp(10.5, 13, fast) * (beat > .02 ? 1 : 0); const up = Math.sin(this.fl) * A + .1 + .06 * Math.sin(t * 3.1), tip = Math.sin(this.fl - .9) * A * .9 + .14 * (1 - fast);
    for (const w of this.w) { w.a.rotation.set(0, w.s * this.fo * .5, w.s * up); w.b.rotation.set(0, w.s * this.fo * 1.05, w.s * tip); } this.tail.rotation.set(-.05 + Math.sin(t * 2.3) * .05, 0, -this.bk * .5); this.tail.scale.x = lerp(1.15, .62, fast);
    this.head.rotation.set(.08 + G.rotation.x * -.35, this.st === 2 ? -s * (.35 + .5 * sstep(.2, .7, Math.sin(t * .9))) : 0, 0); return ev;
  }
}

// ---------------- avalanche ----------------
const NP = 760;
class Slide {
  constructor(far) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2]); this.aP = new THREE.InstancedBufferAttribute(new Float32Array(NP * 4), 4); this.aQ = new THREE.InstancedBufferAttribute(new Float32Array(NP * 3), 3); this.aP.setUsage(THREE.DynamicDrawUsage); this.aQ.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', this.aP); g.setAttribute('aQ', this.aQ); g.instanceCount = 0; this.col = { value: new THREE.Color(.86, .9, .96) };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { ...pick('uKeyDir', 'uKeyLow', 'uKeyHigh', 'tAmb', 'uOver', 'uFlash', 'tN3', 'tH', 'tNm', 'tSp', 'tTSh', 'uNF'), uC: this.col },
      vertexShader: `in vec4 aP;in vec3 aQ;out vec2 q;out vec3 vR,vU,vF;out float vA,vS,vL,vY;uniform vec4 uNF;${TERR}
      void main(){vec3 f=aP.xyz-cameraPosition;float d=length(f);f/=max(d,.01);vec3 r=normalize(cross(f,vec3(0.,1.,0.))),u=cross(r,f);float a=aQ.y*6.283;float s=sin(a),c=cos(a);q=position.xy;vR=r*c+u*s;vU=u*c-r*s;vF=-f;
       vA=aQ.x*smoothstep(uNF.z+4.,uNF.z+34.+aP.w,d);vS=aQ.y;vL=aQ.z;vY=aP.y;gl_Position=vA<.003?vec4(0.,0.,2.,1.):projectionMatrix*viewMatrix*vec4(aP.xyz+(vR*position.x+vU*position.y)*aP.w,1.);vA*=1.;vL=terSh(aP.xz)+floor(aQ.z)*0.;}`,
      fragmentShader: `in vec2 q;in vec3 vR,vU,vF;in float vA,vS,vL,vY;out vec4 o;uniform vec3 uC;uniform highp sampler3D tN3;${COMMON}${LIGHT}
      void main(){float r=length(q);if(r>1.)discard;vec4 n=textureLod(tN3,vec3(q*.17+vS*7.3,vS*3.1),0.),m=textureLod(tN3,vec3(q*.46+vS*3.7,vS*5.3+.3),0.);float k=n.g*.6+m.g*.4;float a=vA*smoothstep(0.,.42,1.-r-(1.-k)*.52);if(a<.004)discard;
       vec3 N=normalize(vR*(q.x+(n.b-.5)*.9)+vU*(q.y+(m.b-.5)*.9)+vF*sqrt(max(0.,1.-r*r)));float dl=dot(N,uKeyDir);vec3 kc=keyCol(vY)*vL;vec3 c=uC*(kc*(max(dl*.62+.38,0.)*.95+.05)/PI*(.72+.5*k)+mix(ambHz()*.75,ambUp(),N.y*.5+.5)*(.72+.4*k));o=vec4(c,a);}` })); this.mesh.frustumCulled = false; this.mesh.layers.disable(1); this.mesh.renderOrder = 15; this.mesh.visible = false; far.add(this.mesh);
    this.L = Array.from({ length: NP }, () => ({ a: 0, l: 0, p: new V(), v: new V() })); this.st = 0;
  }
  get live() { return this.st === 1 || this.st === 2; }
  hide() { this.st = 0; this.mesh.visible = false; this.L.forEach((q) => { q.l = 0; }); this.gap = 1e3; this.k = 0; }
  spawn(x, y, z, vx, vy, vz, r0, r1, life, al = .9, fall = 0) { const i = this.i = ((this.i || 0) + 1) % NP, q = this.L[i]; q.p.set(x, y, z); q.v.set(vx, vy, vz); q.a = 0; q.l = life; q.r0 = r0; q.r1 = r1; q.al = al; q.fall = fall; q.sd = Math.random(); }
  // breaks loose on a side wall a little ahead of the player
  start(w, s, ter, red) {
    this.w = w; this.ter = ter; this.st = 1; this.t = 0; this.sF = s - 310; this.vF = 45; this.acc = 0; this.nx = 1; this.cur = null; this.col.value.set([0xe6edf7, 0xc08a66, 0xcfc4b4][red]); const m = midX(w, -this.sF), R = w.hw * 2; this.side = ter.surface(m + R, -this.sF) > ter.surface(m - R, -this.sF) ? 1 : -1; this.mesh.visible = true;
  }
  rim(s, side) { const m = midX(this.w, -s), fl = this.ter.surface(m, -s); let x = m, h = fl; for (let k = this.w.hw * .5; k < this.w.hw * 2.6; k += 12) { const X = m + side * k, H = this.ter.surface(X, -s); if (H > h) { h = H; x = X; } if (H > fl + 210) break; } return [x, h, m, fl]; }
  update(dt, J, cam) {
    if (!this.st) return ''; let ev = ''; const R = Math.random, s0 = -J.pos.z, ter = this.ter; this.t += dt;
    if (this.st === 1) { // the slab pours down the wall
      for (this.acc += dt * 120; this.acc > 1; this.acc--) { const s = this.sF + (R() - .5) * 170, [x, h, m] = this.rim(s, this.side), d = Math.sign(m - x); this.spawn(x, h + 3, -s, d * (12 + R() * 14), 2, 6 * R(), 6 + R() * 5, 19 + R() * 13, 4.8 + R() * 1.6, .95, 1); }
      if (this.t > 3.4 && this.sF - s0 > 95) { this.st = 2; this.t = 0; }
    } else if (this.st === 2) { // the front runs down the valley floor; it speeds up when left behind
      const g = this.sF - s0; this.gap = g; this.vF = damp(this.vF, clamp(56 + (g - 85) * .16, 38, 84), 1.2, dt); this.sF -= this.vF * dt; if (this.sF < 1300) { this.st = 3; this.t = 0; ev = 'end'; } else if (g < -25) { this.st = 3; this.t = 0; ev = J.pos.y - ter.surface(midX(this.w, -s0), -s0) < 85 ? 'hit' : 'under'; }
    } else { this.vF = damp(this.vF, 0, .8, dt); this.sF -= this.vF * dt; this.gap = 1e3; if (this.t > 9) { this.hide(); return ev; } }
    if (this.st > 1 && this.vF > 8) { const hw = this.w.hw; for (this.acc += dt * (this.st === 2 ? 118 : 60); this.acc > 1; this.acc--) { const u = (R() + R() - 1) * .95, s = this.sF - 85 * u * u + R() * 22, m = midX(this.w, -s), x = m + u * hw * 1.15, tx = (midX(this.w, -s + 6) - midX(this.w, -s - 6)) / 12, v = this.vF * (.75 + R() * .3), r = 6 + R() * 5; this.spawn(x, ter.surface(x, -s) + r * .45, -s, tx * v, 7 + R() * 11, v, r, 24 + R() * 16, 3.8 + R() * 1.6); } }
    // smaller slides over the rims ahead, where the player looks
    if (this.st === 2) { this.nx -= dt; if (this.nx < 0 && !this.cur) { this.cur = { t: 1.9, s: s0 - 230 - R() * 130, side: R() < .5 ? 1 : -1, a: 0 }; this.nx = 1.7 + R() * 1.4; } const c = this.cur; if (c) { c.t -= dt; for (c.a += dt * 46; c.a > 1; c.a--) { const s = c.s + (R() - .5) * 46, [x, h, m] = this.rim(s, c.side), d = Math.sign(m - x); this.spawn(x, h + 1, -s, d * (7 + R() * 9), 1, 0, 3 + R() * 2.5, 10 + R() * 8, 3.4 + R() * 1.2, .85, 1); } if (c.t < 0) this.cur = null; } }
    const O = []; for (const q of this.L) { if (q.a >= q.l) continue; q.a += dt; const k = q.a / q.l, r = q.r = lerp(q.r0, q.r1, 1 - (1 - Math.min(1, k)) ** 2); q.v.multiplyScalar(Math.exp(-dt * (q.fall ? .35 : .62))); if (q.fall) q.v.y -= 15 * dt; else q.v.y -= 1.2 * dt; q.p.addScaledVector(q.v, dt); const fl = ter.surface(q.p.x, q.p.z) + r * .4; if (q.p.y < fl) { q.p.y = fl; if (q.v.y < 0) q.v.y *= q.fall ? .2 : 0; } q.d = q.p.distanceToSquared(cam); q.o = q.al * sstep(0, .07, k) * (1 - sstep(.45, 1, k)); if (k < 1) O.push(q); }
    O.sort((a, b) => b.d - a.d); const P = this.aP.array, Q = this.aQ.array; O.forEach((q, i) => { P[i * 4] = q.p.x; P[i * 4 + 1] = q.p.y; P[i * 4 + 2] = q.p.z; P[i * 4 + 3] = q.r; Q[i * 3] = q.o; Q[i * 3 + 1] = q.sd; Q[i * 3 + 2] = 1; }); this.aP.needsUpdate = this.aQ.needsUpdate = true; this.mesh.geometry.instanceCount = O.length; this.n = O.length; this.k = this.st === 1 ? .55 : this.st === 2 ? clamp(1.1 - this.gap / 330, .25, 1) : Math.max(0, .5 - this.t * .12); return ev;
  }
}

// ---------------- all together ----------------
export class Life {
  constructor(near, far) { this.near = near; this.far = far; this.B = LOOKS.map((_, i) => { const b = new Balloon(i); far.add(b.group); return b; }); this.eagle = new Eagle(near); this.slide = new Slide(far); this.eng = 0; this.clear(); }
  clear() { this.B.forEach((b) => { b.on = false; b.group.visible = false; }); this.eagle.hide(); this.slide.hide(); this.done = {}; this.run = 0; this.eng = 0; this.touchT = 0; }
  // drawn once behind the black of the fade, so no shader is built in mid-air
  warm(at) { this.warmed = true; for (const b of this.B) { this.near.add(b.group); b.group.visible = true; b.group.position.copy(at); b.group.scale.setScalar(.01); } const e = this.eagle.group; e.visible = true; e.position.copy(at); this.slide.mesh.visible = true; this.slide.mesh.geometry.instanceCount = 1; }
  cool() { if (!this.warmed) return; this.warmed = false; for (const b of this.B) { b.group.scale.setScalar(1); b.group.visible = false; } this.eagle.group.visible = false; this.slide.mesh.visible = false; }
  // open air around a balloon: far enough from the ground and from every hoop
  free(p, surf, hoops, gap) { for (let i = 0; i < 9; i++) { const a = i * .785, q = i < 8 ? 13 : 0; if (p.y - 19 < surf(p.x + Math.cos(a) * q, p.z + Math.sin(a) * q)) return false; } for (let i = 0; i < hoops.length; i++) { const a = hoops[i].pos, b = hoops[Math.min(i + 1, hoops.length - 1)].pos, d = b.clone().sub(a), k = clamp(p.clone().sub(a).dot(d) / Math.max(1, d.lengthSq()), 0, 1); if (d.multiplyScalar(k).add(a).distanceTo(p) < gap) return false; } return this.B.every((b) => !b.on || b.base.distanceTo(p) > 60); }
  // beside the line of hoops: down the valley, or around the fall line and the way to the target
  place(course, surf, seed, wing) {
    const r = rng(seed + 4099), H = course.list; this.B.forEach((b) => { b.on = false; }); if (!H.length) return; let n = 0; const add = (p) => { const b = this.B[n]; if (!b) return; b.put(p, r); n++; };
    const beside = (o, dir, lat, up) => { for (let k = 0; k < 12; k++) { const s = (k % 2 ? -1 : 1) * (r() < .5 ? 1 : -1), l = lat + (k >> 2) * 9, p = new V(o.x + dir.z * s * l, o.y + up + (k >> 1) * 7, o.z - dir.x * s * l); if (this.free(p, surf, H, wing ? 25 : 27)) return add(p); } };
    if (wing) { for (const f of [.2, .4, .58, .74, .88]) { const i = Math.min(H.length - 1, Math.round(f * H.length + r())), a = H[i]; beside(a.pos, a.n.clone().setY(0).normalize(), 31, 8); } return; }
    const e = H.at(-1).pos, a = H[Math.max(0, H.length - 3)]; beside(a.pos, new V(Math.cos(r() * 6), 0, Math.sin(r() * 6)).normalize(), 33, -20); const d = new V(-e.x, 0, -e.z), L = d.length(); if (L < 60) d.set(Math.cos(seed), 0, Math.sin(seed)); d.normalize();
    [.3, .5, .68, .84].forEach((f, i) => { const p = new V(lerp(e.x, 0, f), 0, lerp(e.z, 0, f)), s = i % 2 ? 1 : -1, l = 42 + r() * 40 + Math.max(0, 150 - L * (1 - f)); p.x += d.z * s * l; p.z -= d.x * s * l; p.y = surf(p.x, p.z) + Math.max(95, 880 * (1 - f) * (.8 + r() * .2)); if (this.free(p, surf, H, 27)) add(p); });
  }
  // hoops laid out later step aside from the balloons
  yield(course) { for (const o of course.list) for (const b of this.B) if (b.on) { const d = o.pos.clone().sub(b.base).setY(0), l = d.length(); if (Math.abs(o.pos.y - b.base.y) < 30 && l < 27) { d.setLength(27 - l || 1); if (!l) d.set(27, 0, 0); o.pos.add(d); o.g.position.copy(o.pos); } } }
  // c: {phase, J, cam, asp, ter, w, alone, eagle, slide, night, dir}; returns what happened
  update(dt, t, c) {
    const ev = [], J = c.J, fly = c.phase === 'fly', me = J.pos; this.cool();
    this.B.forEach((b, i) => {
      if (!b.on) return; const G = b.group, p = G.position.copy(b.base); p.y += Math.sin(t * .23 + b.ph) * 1.6; p.x += Math.sin(t * .11 + b.ph * 2) * 2.2; p.z += Math.cos(t * .09 + b.ph) * 2.2; G.rotation.set(Math.sin(t * .5 + i) * .012, G.rotation.y + dt * .02, Math.cos(t * .43 + i) * .012);
      const dc = p.distanceTo(c.cam); G.visible = dc < 9000; const sc = dc < nearD() + 22 ? this.near : this.far; if (G.parent !== sc) sc.add(G); b.fire -= dt; if (b.fire < 0) { b.fire = 5 + Math.random() * 7; b.burn = 1.5 + Math.random(); if (dc < 260) ev.push({ k: 'burner', g: clamp(1 - dc / 280, 0, 1) ** 1.5, s: b.burn }); } b.burn -= dt; b.glow.value = damp(b.glow.value, b.burn > 0 ? lerp(.5, 1, c.night) * (.85 + .15 * Math.sin(t * 40)) : 0, 9, dt) ; this.flameOn(b);
      if (!fly) return; // how close the player came, and bumping into the cloth
      const parts = [[0, AIR], [-7.6, 5.6], [-16.3, 1.4]], cn = J.mode === 'canopy' || J.mode === 'deploy' && J.open > .5; let d = 1e9; for (const [y, r] of parts) { const q = b.c.set(p.x, p.y + y, p.z), e = me.distanceTo(q) - r; d = Math.min(d, e); for (const [h, m] of cn ? [[0, .7], [6.4, 3]] : [[0, .9]]) { const n = me.clone().setY(me.y + h).sub(q), l = n.length(); if (l < r + m) { n.divideScalar(l || 1); me.addScaledVector(n, r + m - l); const vn = J.vel.dot(n); if (vn < 0) J.vel.addScaledVector(n, -vn * 1.25); J.vel.multiplyScalar(t - b.hitT > .5 ? .82 : .99); if (J.mode === 'wing') { J.heading = Math.atan2(J.vel.x, J.vel.z); J.gam = Math.asin(clamp(-J.vel.y / Math.max(1, J.vel.length()), -1, 1)); J.yawRate *= .3; } if (t - b.hitT > .5) ev.push({ k: 'bump' }); b.hitT = t; b.won = true; } } }
      if (d < b.min) b.min = d; else if (!b.won && b.min < 24 && d > b.min + 3) { b.won = true; ev.push({ k: 'balloon', x: b.min < 9 ? 250 : 150 }); }
    });
    const E = this.eagle, A = this.slide; if (!fly || J.mode === 'deploy') E.leave();
    if (fly && c.eagle && !this.done.eagle && !A.st && (J.mode === 'wing' ? J.t > 5.5 && -me.z > 2600 : J.mode === 'canopy' && J.canT > 7 && J.agl > 260)) { this.done.eagle = 1; const l = new V(Math.cos(J.heading), 0, -Math.sin(J.heading)), h = (s) => c.ter.surface(me.x + l.x * s * 14, me.z + l.z * s * 14); E.come(Math.abs(h(1) - h(-1)) < 8 ? (Math.floor(me.x) % 2 ? 1 : -1) : h(1) < h(-1) ? 1 : -1); ev.push({ k: 'cry' }); }
    if (fly && J.mode === 'canopy' && J.agl < 60) E.leave(); const e = E.update(dt, t, J, c.asp, c.ter); if (e) ev.push({ k: 'eagle-' + e });
    if (fly && J.mode === 'wing' && c.slide && !this.done.slide && -me.z < 3950 && -me.z > 2800) { this.done.slide = 1; A.start(c.w, -me.z, c.ter, c.slide - 1); E.leave(); ev.push({ k: 'break' }); }
    if (A.st) { const was = A.st, q = A.update(dt, J, c.cam); if (was === 2 && fly && J.mode === 'wing' && A.st === 2) { const H = me.y - c.ter.surface(midX(c.w, me.z), me.z); if (A.gap < 230 && H < 150) { const b = this.run; this.run = Math.min(400, b + 24 * dt); if (Math.floor(this.run / 100) > Math.floor(b / 100)) ev.push({ k: 'ahead', x: 100 }); } } if (q === 'hit' && fly && J.mode === 'wing') { this.eng = 1; ev.push({ k: 'hit' }); } else if (q === 'end' && fly && this.run > 60) ev.push({ k: 'escaped', x: 200 }); else if (q) ev.push({ k: 'over' }); }
    this.eng = Math.max(0, this.eng - dt / 2.6); return ev;
  }
  flameOn(b) { b.flame.visible = b.glow.value > .02; }
}
