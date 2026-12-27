// Nine-cell ram-air canopy rebuilt every frame from inflation, brakes and collapse state.
import * as THREE from 'three';
import { mat, BUMP } from './mat.js';
import { clamp, lerp, sstep } from './lib.js';

const CELLS = 9, SUB = 6, NC = CELLS * SUB + 1, CH = 16, LEN = 6.1, TH = .68;
export class Canopy {
  constructor() {
    this.group = new THREE.Group(); this.group.visible = false;
    const nv = NC * CH * 2 + (CELLS + 1) * CH * 2; this.pos = new Float32Array(nv * 3); const uv = new Float32Array(nv * 3), I = [];
    const id = (s, c, i) => (s * NC + c) * CH + i, R0 = NC * CH * 2;
    for (let s = 0; s < 2; s++) for (let c = 0; c < NC; c++) for (let i = 0; i < CH; i++) uv.set([c / SUB, i / (CH - 1), s], id(s, c, i) * 3);
    for (let s = 0; s < 2; s++) for (let c = 0; c < NC - 1; c++) for (let i = 0; i < CH - 1; i++) { const a = id(s, c, i), b = id(s, c + 1, i); s ? I.push(a, b, a + 1, b, b + 1, a + 1) : I.push(a, a + 1, b, b, a + 1, b + 1); }
    for (let r = 0; r <= CELLS; r++) for (let i = 0; i < CH; i++) { const o = R0 + (r * CH + i) * 2; uv.set([r, i / (CH - 1), 2, r, i / (CH - 1), 2.5], o * 3); if (i < CH - 1) I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', this.pa = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aU', new THREE.BufferAttribute(uv, 3)); g.setIndex(I); g.computeVertexNormals();
    this.R0 = R0; this.id = id;
    this.col = { uA: { value: new THREE.Color(.8, .05, .03) }, uB: { value: new THREE.Color(.85, .85, .82) }, uC: { value: new THREE.Color(.02, .05, .12) }, uPat: { value: 0 } };
    this.mat = mat({ side: THREE.DoubleSide, roughness: .55, sheen: .35, sheenRoughness: .4, specularIntensity: .5 }, {
      id: 1, uniforms: this.col, vHead: 'attribute vec3 aU;varying vec3 vU;', vert: 'vU=aU;',
      head: `varying vec3 vU;uniform vec3 uA,uB,uC;uniform float uPat;
       vec3 pat(vec2 u){float c=floor(clamp(u.x,0.,8.999)),k=abs(c-4.);vec3 r;
        if(uPat<.5)r=k<.5?uB:k<1.5?uA:k<2.5?uC:k<3.5?uA:uB;
        else if(uPat<1.5){float s=u.y*1.15+abs(u.x-4.5)*.16;r=s<.42?uA:s<.62?uB:s<.86?uC:uA;}
        else if(uPat<2.5){float s=fract((u.x*.5+u.y*2.));r=mod(c,2.)<.5?uA:uB;if(u.y<.09||u.y>.93)r=uC;}
        else if(uPat>4.5){vec2 g=vec2(u.x*.6667,u.y*2.4+.1);g.x+=.5*mod(floor(g.y),2.);vec2 q=(fract(g)-.5)*vec2(1.5,1.25);float a=atan(q.x,-q.y),d=length(q),m=abs(fract(a*.79577+.5)-.5)*2.;r=d<mix(.19,.46,pow(1.-m,1.6))?uB:uA;if(u.y<.07||u.y>.95)r=uC;}
        else if(uPat>3.5){vec2 q=vec2((u.x-4.5)*.92,(1.02-u.y)*3.4);float a=atan(q.x,q.y),d=length(q);r=mod(floor(a*3.5+.5),2.)<.5?uB:uA;if(d<1.25)r=uC;if(d<.95)r=uB;}
        else{vec2 q=vec2((u.x-4.5)*.92,(u.y-.45)*3.);float d=length(q);r=uA;if(d<1.9)r=uB;if(d<1.55)r=uA;if(max(abs(q.x)*.33,abs(q.y))<.42&&d<1.55||max(abs(q.x),abs(q.y)*.33)<.42&&d<1.55)r=uB;if(u.x<1.||u.x>8.)r=uC;}
        return r;}`,
      color: `{diffuseColor.rgb=pat(vU.xy);if(vU.z>1.5)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8),.4);float f=fract(vU.x),e=min(f,1.-f);float w=fwidth(vU.x);diffuseColor.rgb*=mix(.72,1.,smoothstep(.006,.014+w,e));vec2 rs=abs(fract(vec2(vU.x*32.,vU.y*92.))-.5);float rf=smoothstep(.2,.02,fwidth(vU.x*32.));diffuseColor.rgb*=1.-.07*rf*step(.45,max(rs.x,rs.y));diffuseColor.rgb*=.9+.14*n2(vU.xy*vec2(3.,9.));}`,
      emis: `{vec3 gn=normalize(cross(dFdx(vWP),dFdy(vWP)));vec3 tv=cameraPosition-vWP;float a=dot(gn,uKeyDir),b=dot(gn,tv);float back=a*b<0.?abs(a):0.;vec3 dc=diffuseColor.rgb;vec3 t=pow(dc,vec3(1.25))*1.05;
       totalEmissiveRadiance+=t*keyCol(vWP.y)*back*.42/PI*uSunVis*cloudSh(vWP)*(vU.z>1.5?.4:1.);totalEmissiveRadiance+=dc*ambUp()*.16;}`,
    });
    const m = this.mesh = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.layers.enable(1); this.group.add(m);
    this.lp = new Float32Array(400 * 6); const lg = this.lg = new THREE.BufferGeometry(); lg.setAttribute('position', this.la = new THREE.BufferAttribute(this.lp, 3).setUsage(THREE.DynamicDrawUsage));
    // thin camera-facing strips would alias; tapered tubes stay stable under TAA
    const tg = new THREE.InstancedBufferGeometry(), cy = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true); tg.index = cy.index; tg.attributes = { ...cy.attributes }; this.ia = new THREE.InstancedBufferAttribute(new Float32Array(260 * 3), 3); this.ib = new THREE.InstancedBufferAttribute(new Float32Array(260 * 4), 4); tg.setAttribute('iA', this.ia); tg.setAttribute('iB', this.ib); this.tg = tg;
    const lm = mat({ color: 0xb9b6ac, roughness: .8 }, { id: 1, vHead: 'attribute vec3 iA;attribute vec4 iB;', vert: `{vec3 d=iB.xyz-iA;float l=max(length(d),1e-4);d/=l;vec3 s=normalize(cross(d,abs(d.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.)));vec3 u=cross(d,s);vec3 mid=mix(iA,iB.xyz,position.y+.5);float dist=length((modelViewMatrix*vec4(mid,1.)).xyz);float r=max(abs(iB.w),dist*.00042);transformed=mid+(s*position.x+u*position.z)*r*(iB.w<0.?2.4:1.);}`, color: '' });
    this.lines = new THREE.Mesh(tg, lm); this.lines.frustumCulled = false; this.group.add(this.lines);
    const sg = new THREE.PlaneGeometry(.62, .46, 8, 6); sg.rotateX(-Math.PI / 2); this.slider = new THREE.Mesh(sg, mat({ color: 0x20262e, side: THREE.DoubleSide, roughness: .7 }, { id: 1 })); this.slider.layers.enable(1); this.slider.frustumCulled = false; this.group.add(this.slider);
    const pg = new THREE.SphereGeometry(.4, 20, 8, 0, 6.2832, 0, 1.4); this.pilot = new THREE.Mesh(pg, mat({ color: 0xd9d4c8, side: THREE.DoubleSide, roughness: .7 }, { id: 1 })); this.pilot.layers.enable(1); this.pilot.frustumCulled = false; this.group.add(this.pilot);
    this.s = { line: 0, open: 0, bl: 0, br: 0, fr: 0, dead: 0, spd: 12 };
  }
  // u 0..1 across the span (+x side is u=1), t 0..1 along the chord
  pt(u, t, top, b, o, time) {
    const { bl, br, line, fr } = this.s, th = (u - .5) * 2 * TH * lerp(.06, 1, o), c = 2.95 * (1 - .2 * Math.abs(2 * u - 1) ** 2.4), f = sstep(.1, 1, o);
    const nt = t < 1 ? 5 * .17 * (.2969 * Math.sqrt(t + .012) - .126 * t - .3516 * t * t + .2843 * t ** 3 - .1036 * t ** 4) * c : 0;
    let h = top ? nt * .95 + .1 * b * Math.sqrt(Math.max(0, Math.sin(Math.PI * Math.min(1, t * .92 + .08)))) * c * .36 : -nt * .28 + .025 * b * Math.sin(Math.PI * t);
    h *= f; let z = (.33 - t) * c * lerp(.35, 1, o);
    const br2 = lerp(br, bl, sstep(.32, .68, u)) * f; if (t > .55) { const k = ((t - .55) / .45) ** 1.7; h -= k * (.08 + .72 * br2); z += k * .2 * br2; } if (t < .3) h -= (1 - t / .3) * fr * .22;
    const fl = (1 - f) * .34 + .012 + .03 * br2; const w = Math.sin(time * 17 + u * 31 + t * 9) * Math.sin(time * 11.3 + u * 13 - t * 17);
    h += w * fl * (.3 + t); const R = LEN * line + h; const x = Math.sin(th) * R + (1 - f) * .25 * Math.sin(u * 47 + time * 13) * (.4 + t);
    let y = Math.cos(th) * R + .72; z += (1 - f) * .22 * Math.cos(u * 39 + time * 15);
    const a = -.1 * f; // nose-down trim
    return [x, y * Math.cos(a) - z * Math.sin(a) * 1, z * Math.cos(a) + (y - LEN) * Math.sin(a) * .5];
  }
  update(time, hands) {
    const s = this.s, P = this.pos, o = s.open, dead = s.dead;
    const put = (k, p) => { if (dead > 0) { const n = Math.sin(p[0] * 3.1 + p[2] * 2.3) * .5 + Math.sin(p[0] * 7.3 - p[2] * 5.1) * .3; const d = sstep(0, 1, dead); const a = d * 1.5, y = p[1], z = p[2]; let Y = y * Math.cos(a) - z * Math.sin(a) * -.2, Z = -y * Math.sin(a) * .95 + z * lerp(1, .55, d); Y = lerp(Y, -.93 + (n + .8) * .16 + Math.max(0, .1 * (y - LEN)), d * d); P[k] = p[0] * lerp(1, .72, d) + n * .2 * d; P[k + 1] = Y; P[k + 2] = Z; } else { P[k] = p[0]; P[k + 1] = p[1]; P[k + 2] = p[2]; } };
    for (let c = 0; c < NC; c++) { const u = c / (NC - 1), b = Math.sqrt(Math.abs(Math.sin(Math.PI * (c % SUB) / SUB))); for (let i = 0; i < CH; i++) { const t = (i / (CH - 1)) ** 1.35; put(this.id(0, c, i) * 3, this.pt(u, t, true, b, o, time)); const t2 = Math.max(.035, t); put(this.id(1, c, i) * 3, this.pt(u, t2, false, b, o, time)); } }
    for (let r = 0; r <= CELLS; r++) for (let i = 0; i < CH; i++) { const q = (this.R0 + (r * CH + i) * 2) * 3, a = this.id(0, r * SUB, i) * 3, b = this.id(1, r * SUB, i) * 3; for (let k = 0; k < 3; k++) { P[q + k] = P[a + k]; P[q + 3 + k] = P[b + k]; } }
    this.pa.needsUpdate = true; this.geo.computeVertexNormals(); this.mesh.visible = s.line > .15;
    let n = 0; const A = this.ia.array, B = this.ib.array, L = (a, b, r) => { if (n >= 260) return; A.set(a, n * 3); B[n * 4] = b[0]; B[n * 4 + 1] = b[1]; B[n * 4 + 2] = b[2]; B[n * 4 + 3] = r; n++; };
    const V = (k) => [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]], mid = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
    const hy = lerp(.62, -.75, dead), sh = lerp(.19, .19, o), slid = lerp(.93, .16, sstep(.35, 1, o));
    if (s.line > .05) for (let r = 0; r <= CELLS; r++) {
      const L1 = r > 4.5 ? 1 : -1, F = [L1 * sh, hy, .06], K = [L1 * sh, hy, -.09]; if (dead > 0 && s.hp) { const e = Math.min(1, dead * 5); for (const q of [F, K]) { q[0] = lerp(q[0], s.hp[0] + L1 * .12, e); q[1] = lerp(q[1], s.hp[1] + .32, e); q[2] = lerp(q[2], s.hp[2] - .12, e); } } const a = V(this.id(1, r * SUB, 1)), b = V(this.id(1, r * SUB, 6)), c = V(this.id(1, r * SUB, 10)), d = V(this.id(1, r * SUB, 13));
      const sp = [L1 * lerp(.05, .24, o), 0, 0]; const ring = (p, q) => { const t = mid(q, p, slid); t[0] = lerp(t[0], sp[0] + q[0] * .1, lerp(.8, .25, o)); return t; };
      const m1 = mid(a, b, .5), j1 = mid(F, m1, .62), m2 = mid(c, d, .5), j2 = mid(K, m2, .62);
      if (dead < .02) { const r1 = ring(j1, F), r2 = ring(j2, K); L(a, j1, .0011); L(b, j1, .0011); L(c, j2, .0011); L(d, j2, .0011); L(j1, r1, .0013); L(r1, [F[0], F[1] + .34, F[2]], .0013); L(j2, r2, .0013); L(r2, [K[0], K[1] + .34, K[2]], .0013); } else { L(m1, F, .0012); L(m2, K, .0012); }
    }
    if (dead < .02) for (const q of [1, -1]) { L([q * sh, hy + .34, .06], [q * .17, hy - .2, .06], -.007); L([q * sh, hy + .34, -.09], [q * .17, hy - .2, -.05], -.007); }
    if (o > .5 && hands && dead < .5) for (const q of [1, -1]) { const h = q > 0 ? hands[0] : hands[1], G = [q * .25, hy + .45, -.12], J = mid(G, V(this.id(0, q > 0 ? NC - 10 : 9, CH - 1)), .6); L(h, G, .0014); L(G, J, .0014); for (let k = 0; k < 5; k++) L(J, V(this.id(0, q > 0 ? NC - 1 - k * 5 : k * 5, CH - 1)), .0011); }
    // bridle and pilot chute
    const top = V(this.id(0, (NC - 1) / 2, 7)); const pc = s.line < 1 ? [0, .8 + (LEN + 3) * clamp(s.line * 1.7 + .12, 0, 1), -.1 * s.line] : o < .95 ? [top[0], top[1] + 2.2, top[2] - .6] : [top[0] + .1 * Math.sin(time * 5), top[1] + .32, top[2] - 1.6 + .07 * Math.sin(time * 7)];
    this.pilot.visible = dead < .05; const base = s.line < .16 ? [0, .3, -.2] : top; if (dead < .05) L(base, pc, -.0035); this.pilot.position.set(...pc); const dl = o > .95 ? 1 : 0; this.pilot.rotation.x = -dl * 1.3; this.pilot.scale.set(lerp(1, .55, dl), lerp(1, .8, dl), lerp(1, .55, dl));
    this.tg.instanceCount = n; this.ia.needsUpdate = this.ib.needsUpdate = true;
    this.slider.visible = s.line > .3 && dead < .02; this.slider.position.set(0, hy + .34 + (LEN * s.line * .62 - .3) * slid, 0); this.slider.scale.set(lerp(.4, .8, o), 1, lerp(.5, .8, o)); this.slider.rotation.x = .1 * Math.sin(time * 14);
  }
}
