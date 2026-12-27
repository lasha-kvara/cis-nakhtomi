import * as THREE from 'three';
import { COMMON, NOISE2, LIGHT, CLOUD, SHADOW, TERR } from './glsl.js';
import { S } from './shared.js';

// reflection ray against the height field: what a glossy surface in the sky really mirrors is the land below
const TRACE = `uniform float uRefl,uSnowL;
vec4 traceLand(vec3 p,vec3 r,float rough){
 float g=p.y-uGround;if(r.y>.12&&g>900.)return vec4(0.);float t=max(8.,r.y<0.?(p.y-uGround-3600.)/-r.y:8.),pt=0.;float st=g>900.?1.17:1.3;t=max(t,g*.12);
 for(int i=0;i<34;i++){vec3 w=p+r*t;if(w.y>uGround+4800.&&r.y>0.)return vec4(0.);if(t>9e4)break;float h=hAt(w.xz);
  if(h>w.y||w.y<0.){float a=pt,b=t;for(int k=0;k<5;k++){float m=(a+b)*.5;vec3 q=p+r*m;if(hAt(q.xz)>q.y||q.y<0.)b=m;else a=m;}
   w=p+r*b;h=hAt(w.xz);float e=b*.02+40.;vec3 n=normalize(vec3(hAt(w.xz-vec2(e,0.))-hAt(w.xz+vec2(e,0.)),2.*e,hAt(w.xz-vec2(0.,e))-hAt(w.xz+vec2(0.,e))));float s=1.-n.y;
   vec4 sp=textureLod(tSp,vec3(w.xz/LE[1]+.5,1.),0.);vec3 al;if(uBiome<.5)al=mix(mix(vec3(.1,.12,.04),vec3(.24,.21,.18),smoothstep(.22,.45,s)),vec3(.75,.8,.88),smoothstep(1850.,2500.,h+uSnowL)*smoothstep(.6,.35,s));else if(uBiome<1.5)al=mix(vec3(.07,.11,.03),vec3(.22,.2,.16),smoothstep(.4,.6,s));else if(uBiome>2.5)al=mix(vec3(.64,.45,.25),vec3(.42,.26,.16),smoothstep(.3,.5,s));else al=mix(vec3(.5,.28,.16),vec3(.42,.18,.09),smoothstep(.1,.3,s));
   al=mix(al,vec3(.04,.06,.022),sp.r*.7);if(sp.g>.3){vec2 id=floor(w.xz/vec2(150.,90.));al=mix(al,mix(vec3(.2,.18,.08),vec3(.11,.14,.045),hash12(id)),.6*exp(-b/9000.));}al=mix(al,vec3(.8,.84,.9),uSnow*smoothstep(.5,.2,s)*.9);
   vec3 c=al*(keyCol(h)*max(dot(n,uKeyDir),0.)*terSh(w.xz)*mix(cloudSh(w),.15,uOver*.6)/PI+ambUp()*(.5+.5*n.y));
   if(h<0.){vec3 wr=vec3(r.x,abs(r.y),r.z);c=vec3(.01,.045,.06)*(keyCol(0.)*max(uKeyDir.y,0.)/PI+ambUp())+ambHz()*(.04+.6*pow(1.-wr.y,5.));}
   float f=1.-exp(-b*5e-5*(1.+uOver*2.));c=mix(c,ambHz()*.9,f);
   if(uCl0.z>.001&&p.y>uCl0.y){float ym=mix(uCl0.x,uCl0.y,.35);vec3 q=p+r*((p.y-ym)/max(-r.y,.02));float cl=1.-exp(-cloudD(vec3(q.x,ym,q.z),ym,2.,true)*8.);c=mix(c,keyCol(2500.)*.2*max(uKeyDir.y,.1)+ambUp()*.7,cl*step(r.y,-.02));}
   return vec4(c,1.);}
  pt=t;t*=st;}
 return vec4(0.);}`;
const LM = `#include <lights_fragment_maps>
#if defined(USE_ENVMAP)&&defined(RE_IndirectSpecular)
if(uRefl>.5){vec3 wn=inverseTransformDirection(geometryNormal,viewMatrix),wv=normalize(vWP-cameraPosition);
 float gl=1.-smoothstep(.34,.56,material.roughness);
 #ifdef USE_CLEARCOAT
 vec3 wc=inverseTransformDirection(geometryClearcoatNormal,viewMatrix);if(gl<.01||dot(wn-wc,wn-wc)<.01){vec4 q=traceLand(vWP,reflect(wv,wc),.05);clearcoatRadiance=mix(clearcoatRadiance,q.rgb,q.a*.85);radiance=mix(radiance,q.rgb,q.a*gl*.7);}else
 #endif
 if(gl>.01){vec4 q=traceLand(vWP,reflect(wv,wn),material.roughness);radiance=mix(radiance,q.rgb,q.a*gl);}
}
#endif`;
const LB = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );',
  'getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=sceneShadow();');
if (!LB.includes('sceneShadow')) throw new Error('three.js light chunk changed');

export const GHOST = { on: false, k: { value: 1 } }; // materials made while `on` are see-through and glow at the rim
export const MATID = { v: 0 }; // overrides the object id while the partner's materials are created
// Physical material wired into the game's own shadows, clouds and material-ID channel.
// o: {id, far, vHead, vert, head, color, normal, rough, emis, uniforms, shadow}
export function mat(params, o = {}) {
  const m = new THREE.MeshPhysicalMaterial(params), key = JSON.stringify(o, (k, v) => (k === 'uniforms' || k === 'id' ? undefined : v)) + m.transparent + GHOST.on, gh = GHOST.on, uMatId = { value: MATID.v || o.id || 0 };
  m.customProgramCacheKey = () => key;
  if (m.transparent) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; m.depthWrite = false; }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, S, o.uniforms, { uMatId, uGk: GHOST.k });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP;varying vec3 vOb;uniform float uTime;${o.vHead || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvOb=position;${o.vert || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
       vec4 wq=vec4(transformed,1.);
       #ifdef USE_INSTANCING
       wq=instanceMatrix*wq;
       #endif
       wq=modelMatrix*wq;vWP=wq.xyz;
       ${o.far ? 'vec2 cr=wq.xz-cameraPosition.xz;wq.y-=dot(cr,cr)/12742000.;mvPosition=viewMatrix*wq;gl_Position=projectionMatrix*mvPosition;' : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP;varying vec3 vOb;uniform float uNight,uWet,uSnow,uBiome;
       ${COMMON.replace(/#ifndef PI[\s\S]*?#endif/, '')}${NOISE2}${LIGHT}${CLOUD}${SHADOW}${TERR}
       uniform float uSunVis,uGround,uClipY,uMatId,uGk;
       float sceneShadow(){vec3 gn=normalize(cross(dFdx(vWP),dFdy(vWP)));if(!gl_FrontFacing)gn=gn;gn*=sign(dot(gn,cameraPosition-vWP)+1e-9);
        return ${o.shadow || (o.far ? 'mapShadow(vWP,gn,gl_FragCoord.xy)*terSh(vWP.xz)*cloudSh(vWP)' : 'mapShadow(vWP,gn,gl_FragCoord.xy)*uSunVis*cloudSh(vWP)')};}
       ${o.far ? '' : TRACE}
       ${o.head || ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${o.far ? '' : 'if(vWP.y<uClipY)discard;'}${o.color || ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${o.rough || ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.normal || ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n{vec3 fL=fieldLamp(vWP.xz,vWP.y-uGround,uNight);if(fL.r>1e-4){vec2 c=vWP.x<-170.?vec2(-345.,60.):vec2(0.);vec3 l=normalize((viewMatrix*vec4(vec3(c.x-14.,uGround+16.,c.y+18.)-vWP,0.)).xyz);totalEmissiveRadiance+=diffuseColor.rgb*fL*(.3+.9*max(dot(normal,l),0.));}}\n${o.emis || ''}`)
      .replace('#include <lights_fragment_begin>', LB).replace('#include <lights_fragment_maps>', o.far || o.id === 9 ? '#include <lights_fragment_maps>' : LM)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${gh ? '{float fa=smoothstep(9.,30.,length(vViewPosition));float fr=pow(1.-abs(dot(normal,normalize(vViewPosition))),1.6);if(ign(gl_FragCoord.xy,uFrame)>uGk*mix(mix(.42,.95,fa),1.,fr))discard;gl_FragColor.rgb=gl_FragColor.rgb*.12*(1.-fa)+mix(vec3(.42,.78,1.),vec3(.03,.42,1.),fa)*(ambUp()*.55+keyCol(vWP.y)*.1)*(.35+1.5*fr);}' : ''}${m.transparent ? '' : `gl_FragColor.a=uMatId;`}`);
  };
  return m;
}
S.uSunVis = { value: 1 }; S.uClipY = { value: -1e4 };

// bump from a scalar field evaluated in object space (needs `float bumpH(vec3 p)` in head)
export const BUMP = (k, dist = 25) => `{vec3 dpx=dFdx(vOb),dpy=dFdy(vOb);float b0=bumpH(vOb),bx=bumpH(vOb+dpx)-b0,by=bumpH(vOb+dpy)-b0;
 vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);vec3 r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);
 float fd=1.-smoothstep(${(dist * .4).toFixed(1)},${dist.toFixed(1)},length(vViewPosition));vec3 gr=sign(dt)*(bx*r1+by*r2)*${k.toFixed(4)}*fd*faceDirection;normal=normalize(abs(dt)*normal-gr);}`;

export function merge(list) { // [{g, m, c}] → one geometry with vertex colours
  const P = [], Nn = [], C = [], I = []; let o = 0; const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const { g, m, c, col } of list) {
    const p = g.attributes.position, n = g.attributes.normal, gc = g.attributes.color; const M = m || new THREE.Matrix4(); nm.getNormalMatrix(M); const k = new THREE.Color(c ?? 0xffffff);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(M); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); Nn.push(v.x, v.y, v.z);
      if (col) { const q = col(p.getX(i), p.getY(i), p.getZ(i), i); C.push(...q); } else if (gc) C.push(gc.getX(i), gc.getY(i), gc.getZ(i)); else C.push(k.r, k.g, k.b);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) I.push(g.index.getX(i) + o); else for (let i = 0; i < p.count; i++) I.push(i + o);
    o += p.count;
  }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); r.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); r.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); r.setIndex(I); return r;
}
export const M4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
