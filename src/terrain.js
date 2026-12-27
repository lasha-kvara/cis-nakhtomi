import * as THREE from 'three';
import { COMMON, NOISE2, SKYLOOK, LIGHT, CLOUD, SHADOW, TERR } from './glsl.js';
import { Pass, rt, rtArray, mips } from './lib.js';
import { S, pick } from './shared.js';
import { PLACES } from './data.js';

export const LE = [12288, 49152, 196608];
const N = 2048;

// District voronoi: gives field parcels and the road network between them.
const DIST = /* glsl */`
vec4 district(vec2 p){ // id.xy, edge distance (m), rotation
 p+=45.*vec2(sin(p.y/310.),sin(p.x/270.));
 vec2 q=p/760.,i=floor(q),f=fract(q);vec2 mo=vec2(0.),mr=vec2(0.);float md=9.;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){vec2 g=vec2(x,y),r=g+.15+.7*hash22(i+g)-f;float d=dot(r,r);if(d<md){md=d;mr=r;mo=g;}}
 md=9.;for(int x=-2;x<=2;x++)for(int y=-2;y<=2;y++){vec2 g=mo+vec2(x,y),r=g+.15+.7*hash22(i+g)-f;if(dot(mr-r,mr-r)>1e-5)md=min(md,dot(.5*(mr+r),normalize(r-mr)));}
 return vec4(i+mo,md*760.,hash12(i+mo+7.)*3.14);}
`;

const HEIGHT = /* glsl */`
uniform float uBiome,uMap,uWing,uSnowL;uniform vec4 uV0,uV1,uV2,uV3; // uV: see valley()
float air(vec2 p){return uWing>.5?1.-smoothstep(130.,400.,length(p)):1.-smoothstep(820.,1900.,length(p*vec2(1.,.8)));}
vec2 rotv(vec2 p){return vec2(p.x*.94-p.y*.34,p.y*.94+p.x*.34);}
float cx(float z){return (1.-smoothstep(-1300.,-450.,z))*smoothstep(-5330.,-4600.,z)*(uV0.x*sin(z/uV0.y+uV1.x+.9*sin(z/(uV0.y*3.7)))+uV0.z*sin(z/uV0.w+uV1.y));}
float flr(float s){float t=clamp(s,0.,5600.);return uV2.z+uV2.x*max(t-500.,0.)+uV2.y*smoothstep(430.,740.,t)+24.*sin(t/210.)*smoothstep(900.,1500.,t);}
// the Dolomites: scree gully, forest apron, meadow
float gflr(float s){float t=clamp(s,0.,5600.);return uV2.z+.04*clamp(t-200.,0.,550.)+uV2.y*smoothstep(430.,790.,t)+.28*clamp(t-750.,0.,2000.)+uV2.x*max(t-2750.,0.)+9.*sin(t/170.)*smoothstep(900.,1500.,t);}
float roadZ(float x){return 345.+55.*sin(x/280.)+90.*sin(x/900.+1.);}
float exitR(vec2 p){return length(vec2(p.x-cx(p.y),-p.y-5385.));}
`;
// one function per kind of relief; only the one in use is compiled
const RELIEF = /* glsl */`
float alps(vec2 p){
 float kO=smoothstep(900.,6000.,length(p));
 vec2 w=p+(vec2(fbm(p/7000.,4),fbm(p/7000.+17.,4))-.5)*3600.*kO;vec2 q=rotv(w);
 float vd=abs(q.y)/1000.;float m=smoothstep(1.7,8.5,vd+(fbm(p/3100.,3)-.5)*1.6);
 float big=ridged(w/10500.+3.1,6),sec=ridged(w/4200.+9.,5);
 float h=34.+26.*fbm(p/1100.,4)+smoothstep(1.,4.,vd)*230.*fbm(p/2300.+4.,4);
 h+=m*(160.+3300.*pow(big,1.35)+700.*sec*big);
 float ry=-1750.+330.*sin(q.x/1500.)+140.*sin(q.x/530.+1.);float rd=abs(q.y-ry);
 h=mix(-3.5,h,mix(1.,smoothstep(18.,420.,rd)*.45+.55*smoothstep(14.,60.,rd)*smoothstep(0.,420.,rd),1.-smoothstep(300.,700.,h)));
 float ld=length((q-vec2(2900.,-1900.))/vec2(2100.,760.))+(fbm(p/700.,4)-.5)*.5;h=mix(-46.,h,smoothstep(.5,1.18,ld));
 ld=length((q-vec2(-5200.,-1500.))/vec2(1500.,600.))+(fbm(p/600.+8.,4)-.5)*.5;h=mix(-30.,h,smoothstep(.5,1.2,ld));
 h=mix(h,-90.,smoothstep(26000.,36000.,-p.x+9000.*(fbm(p/8000.,4)-.5)));
 return h;}
float shore(float h){float a=abs(h);if(h<0.)return a<95.?-95.*pow(a/95.,2.7):h;return a<70.?70.*pow(a/70.,1.7):h;}
float isles(vec2 p){
 vec2 w=p+(vec2(fbm(p/2600.,4),fbm(p/2600.+17.,4))-.5)*1900.*smoothstep(500.,3500.,length(p));
 float far=smoothstep(7000.,12000.,length(p));
 float n=fbm(w/8200.+5.3,5);float h=(n-.56)*2600.*far-95.*(1.-far*.4);
 float d=length((w-vec2(1500.,-700.))/vec2(4300.,3000.));h=max(h,mix(150.,-95.,smoothstep(.2,1.12,d)));
 d=length(w-vec2(3300.,-1500.));float c=smoothstep(2500.,150.,d);h+=940.*pow(c,1.7)*(.75+.5*ridged(w/1500.,4))*smoothstep(-60.,40.,h);
 h-=90.*smoothstep(260.,60.,d);
 d=length((w-vec2(-3600.,2900.))/vec2(1300.,1000.));h=max(h,mix(210.,-95.,smoothstep(0.,1.1,d)));
 d=length((w-vec2(-1500.,-4700.))/vec2(1500.,800.));h=max(h,mix(260.,-95.,smoothstep(0.,1.1,d)));
 h=shore(h);
 vec2 g=p/1250.,i=floor(g);float tw=-1e3;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){vec2 c2=i+vec2(x,y);vec2 r=hash22(c2+3.);float hh=hash12(c2+11.);if(hh<.68)continue;vec2 ce=(c2+.25+.5*r)*1250.;if(length(ce)<2600.||length(ce-vec2(3300.,-1500.))<3300.)continue;
  float R=110.+190.*r.x,H=90.+190.*r.y;float dd=length((p-ce)*vec2(1.,.6+.8*r.y))/R+(fbm(p/90.,4)-.5)*.55;
  tw=max(tw,mix(-60.,H*(.8+.4*fbm(p/70.,3)),smoothstep(1.,.72,dd)));}
 h=max(h,tw);
 h=max(h,-95.);
 float ring=length((w-vec2(-5200.,-600.))/vec2(1100.,900.));h=max(h,mix(-60.,2.6,smoothstep(.2,.03,abs(ring-1.))));h=max(h,mix(-60.,-2.2,smoothstep(1.02,.8,ring)));
 return h;}
float steps(float t,float n){float s=t*n;return (floor(s)+smoothstep(.62,1.,fract(s))+.12*fract(s))/n;}
float canyon(vec2 p){
 float kO=smoothstep(900.,4000.,length(p));
 vec2 w=p+(vec2(fbm(p/5200.,4),fbm(p/5200.+17.,4))-.5)*2800.*kO;vec2 q=rotv(w);
 float h=430.+30.*fbm(p/1500.,4);
 float ms=fbm(w/3600.+2.,5);float mt=smoothstep(.52,.74,ms)*kO;h+=steps(mt,3.)*380.;
 float ry=-2150.+620.*sin(q.x/1700.)+260.*sin(q.x/640.+1.);float side=ridged(w/2600.+5.,5);
 float rd=abs(q.y-ry)-side*side*1250.+(fbm(p/420.,4)-.5)*300.+430.;
 float t=smoothstep(60.,1250.,rd);h=mix(-5.,h,min(1.,steps(t,5.)*1.02));
 float r2=abs(q.y-ry);h=mix(-5.,h,smoothstep(24.,95.,r2));
 vec2 g=p/1700.,i=floor(g);
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){vec2 c2=i+vec2(x,y);vec2 r=hash22(c2+3.);if(hash12(c2+19.)<.6)continue;vec2 ce=(c2+.25+.5*r)*1700.;if(length(ce)<2100.||h<400.)continue;
  float R=90.+210.*r.x,H=150.+170.*r.y;float dd=length((p-ce)*vec2(1.,.55+.9*r.y))/R+(fbm(p/120.,4)-.5)*.3;
  h+=H*smoothstep(1.02,.9,dd)+75.*smoothstep(2.6,.95,dd);}
 float mr=ridged(w/15000.+1.,6);h+=2600.*pow(mr,1.6)*smoothstep(16000.,34000.,abs(q.y)+5000.*(fbm(p/9000.,3)-.5));
 return h;}
float dune(vec2 p,float L,float k){float x=p.x/L+(fbm(p/(L*2.7),4)-.5)*k,t=fract(x);return t<.72?smoothstep(0.,.76,t):1.-smoothstep(.72,1.,t);}
float desert(vec2 p){
 float kO=smoothstep(700.,2300.,length(p));float am=.3+1.25*fbm(p/2300.+3.,3);
 float h=9.+175.*am*kO*dune(rotv(p),760.,3.4)+17.*am*dune(p.yx*vec2(.8,1.)+90.,210.,2.6)*smoothstep(500.,1300.,length(p));
 float ms=fbm(p/2100.+6.,5)*.6+ridged(p/4100.+2.,4)*.55;float mt=smoothstep(.6,.72,ms)*smoothstep(1800.,4200.,length(p));
 h+=mt*(210.+420.*fbm(p/800.,4))+140.*smoothstep(.66,.8,ms)*mt*ridged(p/420.,4);
 float o=length((p-vec2(1500.,-1150.))/vec2(330.,210.))+(fbm(p/170.,4)-.5)*.6;h=mix(h,mix(-7.,7.,smoothstep(.35,1.25,o)),smoothstep(2.7,1.5,o));
 float mr=ridged(p/14000.+1.,6);h+=900.*pow(mr,1.5)*smoothstep(15000.,34000.,length(p));
 return h;}
float arctic(vec2 p){
 float kO=smoothstep(900.,5000.,length(p));vec2 w=p+(vec2(fbm(p/5200.,4),fbm(p/5200.+17.,4))-.5)*2600.*kO;
 float co=w.y-1500.+500.*(fbm(p/900.+2.,4)-.5);
 float m=smoothstep(900.,6500.,-w.y+900.);float h=15.+20.*fbm(p/900.,4)+m*(90.+2300.*pow(ridged(w/7800.+5.1,6),1.3)+420.*ridged(w/2600.+1.,5)*m);
 float gl=smoothstep(900.,250.,abs(w.x-2600.-.25*w.y))*step(w.y,1500.);h=mix(h,20.+.055*max(-w.y,0.)+7.*ridged(p/90.,3),gl*.9);
 h=mix(h,-60.,smoothstep(0.,130.,co));
 vec2 g=p/760.,i=floor(g);float tw=-1e3;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){vec2 c2=i+vec2(x,y),r=hash22(c2+5.);float hh=hash12(c2+23.);if(hh<.5)continue;vec2 ce=(c2+.2+.6*r)*760.;if(ce.y<2100.)continue;
  float R=60.+230.*r.x*r.x;float dd=length((p-ce)*vec2(1.,.6+.8*r.y))/R+(fbm(p/70.,4)-.5)*.5;float tp=hh>.8?26.+34.*r.y:(18.+95.*r.y)*(.3+1.1*ridged(p/130.+hh*9.,3));tw=max(tw,mix(-60.,tp,smoothstep(1.,.88,dd)));}
 h=max(h,tw*step(0.,co)+min(0.,co)*9.);
 float fl=fbm(p/130.,4)+.35*fbm(p/900.+4.,3);if(co>120.)h=max(h,mix(-60.,1.3,smoothstep(.735,.745,fl)));
 return h;}
float volcano(vec2 p){
 float kO=smoothstep(900.,5000.,length(p));vec2 w=p+(vec2(fbm(p/4200.,4),fbm(p/4200.+17.,4))-.5)*1700.*kO;
 vec2 e=p-vec2(4300.,-6200.);float r=length(e),an=atan(e.y,e.x);
 float h=44.+34.*fbm(p/1300.,4)+kO*620.*pow(fbm(w/3100.+7.,5),2.2);
 float gy=ridged(vec2(an*4.4,r/5200.),4)*smoothstep(500.,1700.,r)*smoothstep(8200.,3500.,r);
 float c=3350.*pow(max(0.,1.-r/9200.),2.35);c-=gy*150.*smoothstep(0.,900.,c);c=min(c,2820.+110.*fbm(p/260.,4));c-=330.*smoothstep(560.,150.,r);h+=c;
 float l=length((w-vec2(-3300.,-1500.))/vec2(1700.,980.))+(fbm(p/600.,4)-.5)*.6;h=mix(-38.,h,smoothstep(.55,1.15,l));
 l=length((w-vec2(1900.,2700.))/vec2(1250.,640.))+(fbm(p/500.+8.,4)-.5)*.6;h=mix(-24.,h,smoothstep(.5,1.15,l));
 l=length((w-vec2(-1200.,5600.))/vec2(2100.,900.))+(fbm(p/500.+3.,4)-.5)*.6;h=mix(-30.,h,smoothstep(.5,1.15,l));
 h+=1500.*pow(ridged(w/12000.+4.,6),1.5)*smoothstep(12000.,26000.,length(p));
 return h;}
// ---- wingsuit maps: one winding valley from the exit cliff down to the landing meadow ----
float valley(vec2 p){
 float s=-p.y,x=p.x-cx(p.y),sd=sign(x),cv=(cx(p.y+4.)-cx(p.y-4.))/8.,d=abs(x)/sqrt(1.+cv*cv),F=flr(s); // distance across the bend
 if(uV3.z>.5)F=mix(F,-70.,smoothstep(300.,520.,-s+60.*(fbm(p/150.,3)-.5)));
 float rib=ridged(vec2(s/430.+sd*7.3,sd*3.),3);
 float hw=max(uV1.z*(1.+.25*sin(s/390.+sd))*(1.2-.6*rib),46.);hw=mix(520.+.3*clamp(-s,0.,1500.),hw,smoothstep(250.,1000.,s));
 float e=d-hw+(fbm(p/230.,4)-.5)*120.*smoothstep(45.,140.,d);
 float H=uV2.w*(.7+.6*fbm(p/900.+5.,3)),t=sat(e/uV1.w);
 float h=F+mix(smoothstep(0.,1.,t),steps(t,4.),uV3.y)*H+20.*pow(min(d/hw,1.),3.);
 float o=max(e-uV1.w,0.);h+=(1.-exp(-o/1300.))*uV3.w*(.4+1.7*pow(ridged(p/3400.+2.,6),1.3))+min(o,700.)*.12;
 if(uV3.z<.5)h=max(h,F+smoothstep(1500.,5200.,-s+1400.*(fbm(p/1500.+3.,4)-.5))*(180.+uV3.w*2.6*pow(ridged(p/4300.+7.,6),1.25)));
 if(uV3.x>.5&&s>700.&&s<5150.){vec2 g=p/215.,i=floor(g);
  for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++){vec2 c2=i+vec2(a,b),r=hash22(c2+3.);if(hash12(c2+11.)<.3)continue;vec2 ce=(c2+.2+.6*r)*215.;float dc=abs(ce.x-cx(ce.y));if(dc<92.+36.*r.y||dc>1100.||ce.y>-900.||ce.y<-4950.)continue;
   float R=26.+36.*r.y,dd=length((p-ce)*vec2(1.,.75+.5*r.x))/R+(fbm(p/38.,3)-.5)*.55;float tp=flr(-ce.y)+130.+360.*hash12(c2+5.)+14.*fbm(p/25.,3);h=max(h,mix(h,tp,smoothstep(1.2,.86,dd)));}}
 float q=exitR(p),cl=smoothstep(5255.,5330.,s+(fbm(p/70.,3)-.5)*22.);
 float top=flr(5300.)+700.+min(.55*max(s-5490.,0.),520.)+(ridged(p/900.,5)-.25)*330.*smoothstep(90.,460.,q);
 return mix(h,max(h,top),cl);}
// one straight, steep gully through a pale wall, a free-standing tower at its mouth, forest and a village green below
float gully(vec2 p){
 float s=-p.y,x=p.x-cx(p.y),sd=sign(x),d=abs(x),F=gflr(s);
 float rib=ridged(vec2(s/270.+sd*7.3,sd*3.),3);
 float hw=max(uV1.z*(1.+.25*sin(s/310.+sd*1.3))*(1.25-.7*rib),38.)+70.*smoothstep(3000.,2650.,s);
 float e=d-hw+(fbm(p/130.,4)-.5)*85.*smoothstep(25.,90.,d);
 float H=uV2.w*(.7+.6*fbm(p/700.+5.,3)),t=sat(e/uV1.w),o=max(e-uV1.w,0.);
 float wall=F+mix(smoothstep(0.,1.,t),steps(sat(t+(fbm(p/45.,3)-.5)*.22*smoothstep(0.,.15,t)),5.),.72)*H+13.*pow(min(d/hw,1.),2.)+(1.-exp(-o/600.))*uV3.w*(.3+1.5*pow(ridged(p/1500.+2.,6),1.25));
 float A=F+50.*(fbm(p/420.+2.,4)-.5)*smoothstep(500.,1000.,s)*smoothstep(20.,150.,d)+.015*d*smoothstep(400.,1200.,s);
 float h=mix(A,wall,smoothstep(0.,150.,s-2640.-.05*d+(fbm(p/260.+9.,4)-.5)*460.*smoothstep(60.,300.,d)));
 h+=(ridged(p/64.+3.,4)-.4)*26.*smoothstep(.12,.5,t)*smoothstep(2600.,2800.,s);
 for(int i=0;i<4;i++){vec4 T=i==0?vec4(98.,2545.,33.,225.):i==1?vec4(-190.,2500.,24.,120.):i==2?vec4(250.,2480.,28.,150.):vec4(-330.,2560.,34.,190.);
  vec2 c=vec2(cx(-T.y)+T.x,-T.y);float dd=length((p-c)*vec2(1.,.8))/T.z+(fbm(p/28.,3)-.5)*.5;h+=38.*smoothstep(3.4,.9,dd);h=max(h,mix(h,gflr(T.y)+T.w*(.62+.38*smoothstep(.72,.6,dd))+22.*fbm(p/13.,3),smoothstep(1.25,.95,dd)));}
 float b=-s+520.*(fbm(p/1300.+3.,4)-.5);h=max(h,F+smoothstep(650.,2500.,b)*(430.+620.*fbm(p/2300.+8.,4)));
 h=max(h,F+smoothstep(5500.,13000.,-s+.25*d+3000.*(fbm(p/4000.+1.,3)-.5))*(250.+uV3.w*3.6*pow(ridged(p/5600.+7.,6),1.3)));
 float cl=smoothstep(5255.,5330.,s+(fbm(p/70.,3)-.5)*22.);
 float top=gflr(5300.)+330.+min(.55*max(s-5490.,0.),420.)+smoothstep(75.,200.,d+(fbm(p/90.,3)-.5)*60.)*(230.+160.*ridged(p/420.,4));
 return mix(h,max(h,top),cl);}
float airH(){return uWing>.5?uV2.z:uMap<.5?58.:uMap<1.5?13.:uMap<2.5?445.:uMap<3.5?11.:uMap<4.5?17.:62.;}
`;

const EROSION = /* glsl */`
vec2 stripes(vec2 p,vec2 dir){ // stripe wave aligned with the slope, phase-blended between cells
 vec2 i=floor(p),f=p-i,s=dir.yx*vec2(-1.,1.)*6.2832;vec2 a=vec2(0.);float ws=0.;
 for(int x=-1;x<=2;x++)for(int y=-1;y<=2;y++){vec2 g=vec2(x,y);vec2 r=hash22(i+g)*.5;vec2 v=f-g-r;float w=max(exp(-dot(v,v)*2.)-.0111,0.);float ph=dot(v,s);a+=vec2(cos(ph),sin(ph))*w;ws+=w;}
 a/=ws;return a/max(length(a),.55);}
`;

export class Terrain {
  constructor(renderer) {
    this.r = renderer; this.biome = -1;
    this.H = rtArray(N, 3, { type: THREE.FloatType, format: THREE.RedFormat });
    this.Nm = rtArray(N, 3, { minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 });
    this.Sp = rtArray(N, 3, { type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 });
    this.Sh = rtArray(1024, 3, { type: THREE.UnsignedByteType, format: THREE.RedFormat });
    this.Mat = rtArray(1024, 4, { type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 });
    S.tH.value = this.H.texture; S.tNm.value = this.Nm.texture; S.tSp.value = this.Sp.texture; S.tTSh.value = this.Sh.texture; S.tMat.value = this.Mat.texture;
    this.tmp = rt(N, N, { type: THREE.FloatType, format: THREE.RedFormat });
    const U = { uL: { value: 0 }, uE: { value: 1 }, ...pick('uBiome', 'uMap', 'uWing', 'uSnowL', 'uV0', 'uV1', 'uV2', 'uV3'), tB: { value: this.tmp.texture } };
    const head = COMMON + NOISE2 + 'uniform float uL,uE;out vec4 o;';
    this.pB = {}; this.base = (f) => this.pB[f] ||= new Pass(`${head}${HEIGHT}${RELIEF}void main(){vec2 p=(gl_FragCoord.xy/2048.-.5)*uE;o=vec4(mix(${f}(p),airH()+.9*(fbm(p/260.,3)-.5),air(p)),0.,0.,1.);}`, U);
    this.pE = new Pass(`${head}${HEIGHT}${EROSION}uniform sampler2D tB;
     float B(vec2 u){return textureLod(tB,u,0.).r;}
     void main(){vec2 u=gl_FragCoord.xy/2048.,p=(u-.5)*uE;float tx=uE/2048.,h=B(u);
      float k=max(1.,40./tx);vec2 e=vec2(k/2048.,0.);vec2 g=vec2(B(u+e)-B(u-e),B(u+e.yx)-B(u-e.yx))/(2.*k*tx);
      float sl=length(g);float m=smoothstep(.05,.5,sl)*(uBiome>.5?smoothstep(2.4,1.1,sl):1.)*(1.-air(p))*smoothstep(-20.,30.,h);if(uWing>.5)m*=smoothstep(90.,260.,exitR(p));if(uBiome>2.5)m*=smoothstep(.55,1.,sl);if(uMap>3.5&&uMap<4.5)m*=smoothstep(30.,90.,h);
      float wl=uBiome<.5?1500.:uBiome<1.5?950.:420.,amp=uBiome<.5?.085:uBiome<1.5?.125:.05;if(uWing>.5){wl=uBiome>1.5?300.:460.;amp=uBiome>1.5?.03:.07;}float mask=m,rg=0.;vec2 gs=g;
      for(int i=0;i<7;i++){if(wl<tx*3.5)break;vec2 d=normalize(gs+1e-5);vec2 s=stripes(p/wl+float(i)*7.3,d);
       float a=amp*wl*mask;h+=a*(s.x*.5+.5-.62);rg+=s.x*mask/pow(1.55,float(i));
       vec2 sd=d.yx*vec2(-1.,1.);gs+=sd*s.y*amp*6.2832*-1.*mask*.75;
       mask*=mix(1.,sat(.45+.8*abs(s.y)),.8);wl*=.5;}
      o=vec4(h,0.,0.,1.);}`, U);
    this.pN = new Pass(`${head}uniform sampler2DArray tH;
     float H(vec2 u){return textureLod(tH,vec3(u,uL),0.).r;}
     void main(){vec2 u=gl_FragCoord.xy/2048.;float tx=uE/2048.,e=1./2048.;float h=H(u);
      vec3 n=normalize(vec3(H(u-vec2(e,0.))-H(u+vec2(e,0.)),2.*tx,H(u-vec2(0.,e))-H(u+vec2(0.,e))));
      float ao=0.,cv=0.;for(int i=0;i<12;i++){float a=float(i)*.5236;vec2 d=vec2(cos(a),sin(a));float mx=0.;float r=1.6;for(int j=0;j<6;j++){float dh=H(u+d*r*e)-h;mx=max(mx,dh/(r*tx));if(j==1)cv+=dh/tx;r*=1.9;}
       ao+=1.-mx/sqrt(1.+mx*mx);}
      o=vec4(n.x,n.z,clamp(-cv/12.,-1.,1.),pow(ao/12.,1.25));}`, { ...U, tH: S.tH });
    this.pS = new Pass(`${head}${HEIGHT}${DIST}uniform sampler2DArray tH,tNm;
     void main(){vec2 u=gl_FragCoord.xy/2048.,p=(u-.5)*uE;float h=textureLod(tH,vec3(u,uL),0.).r;vec4 n=textureLod(tNm,vec3(u,uL),0.);
      float sl=1.-sqrt(max(0.,1.-dot(n.xy,n.xy)));vec2 aq=abs(p-vec2(-150.,0.))-vec2(270.,560.);float A=1.-smoothstep(0.,40.,length(max(aq,0.))+(fbm(p/160.,3)-.5)*260.-70.);if(uWing>.5)A=1.-smoothstep(150.,240.,length(p)+(fbm(p/90.,3)-.5)*120.);
      float f=0.,fd=0.,tn=0.,rd=1.;float nz=fbm(p/420.+3.,5),nb=fbm(p/2100.+9.,4);
      vec4 D=district(p);
      if(uBiome<.5){
       fd=smoothstep(.075,.03,sl)*smoothstep(4.,11.,h)*smoothstep(330.,170.,h)*(1.-uWing)*step(uSnowL,1500.);
       f=smoothstep(.46,.53,nz*.55+nb*.45+smoothstep(70.,320.,h)*.17-smoothstep(1450.,2150.,h+uSnowL+300.*(nz-.5))*.6-n.z*.06)*smoothstep(.55,.3,sl)*smoothstep(3.,8.,h);
       f*=1.-fd*smoothstep(.4,.5,nb+.1);
       tn=fd*smoothstep(.56,.66,fbm(p/2600.+21.,3)+.55*smoothstep(1500.,500.,length(p-vec2(-1900.,900.))));f*=1.-tn;
       if(uMap>9.5){float s=-p.y,x=abs(p.x-cx(p.y)-(85.*sin(s/290.)+28.*sin(s/97.))*smoothstep(2500.,2100.,s)),mz=smoothstep(2560.,2720.,s);
        fd=(1.-smoothstep(0.,16.,x+(fbm(p/38.,3)-.5)*34.-mix(15.,120.,smoothstep(1900.,2620.,s))))*smoothstep(1150.,1350.,s);fd=max(fd*(1.-mz),mz*smoothstep(.36,.2,sl));
        float md=smoothstep(760.,620.,abs(s+90.)+(fbm(p/210.,3)-.5)*220.);f=smoothstep(.33,.41,nz*.55+nb*.45+.04)*smoothstep(.42,.27,sl)*(1.-smoothstep(2500.,3300.,s)*.9);
        f=max(f,smoothstep(900.,1500.,-s)*smoothstep(.27,.36,nz*.6+nb*.4+.06)*smoothstep(.62,.46,sl));float gv=fbm(p/520.+4.,3);f=mix(f,max(smoothstep(.6,.66,fbm(p/46.,3)*.5+gv*.55)*smoothstep(.5,.6,gv),smoothstep(26.,14.,abs(p.y-roadZ(p.x)-24.))*smoothstep(.56,.62,fbm(p/60.+8.,2)))*.95,md)*(1.-smoothstep(.15,.5,fd));
        tn=max(smoothstep(250.,170.,length((p-vec2(440.,345.))*vec2(.7,1.))),smoothstep(230.,150.,length((p-vec2(-560.,300.))*vec2(.7,1.))));f*=1.-tn;}
      }else if(uBiome<1.5){
       f=smoothstep(3.,9.,h)*smoothstep(.62,.4,sl)*smoothstep(.36,.48,nz+smoothstep(10.,60.,h)*.12);
       tn=smoothstep(3.,8.,h)*smoothstep(.05,.02,sl)*smoothstep(900.,500.,length(p-vec2(-750.,1500.)))*(1.-uWing);f*=1.-tn;fd=0.;
      }else if(uBiome>2.5){float o=length((p-vec2(1500.,-1150.))/vec2(330.,210.));f=smoothstep(3.1,1.2,o+(nz-.5)*2.)*smoothstep(.4,1.5,h)*.95;tn=0.;
      }else{f=smoothstep(.5,.62,nz)*smoothstep(.06,.02,sl)*.6;tn=(1.-uWing)*smoothstep(700.,400.,length(p-vec2(-1300.,900.)))*smoothstep(.05,.02,sl);f*=1.-tn;}
      float rk=uMap>9.5?tn:max(fd,tn);rd=rk>.35?abs(D.z):60.;if(uMap>9.5&&abs(p.x)<3200.)rd=min(rd,abs(p.y-roadZ(p.x))*.97);
      f*=(1.-A);fd*=1.-A;tn*=1.-A;f*=smoothstep(7.,14.,rd);if(A>.4)rd=60.;
      o=vec4(f,fd,tn,sat(rd/60.));}`, { ...U, tH: S.tH, tNm: S.tNm });
    this.pSh = new Pass(`${COMMON}${TERR}uniform float uL,uE;uniform vec3 uKeyDir;out vec4 o;
     void main(){vec2 u=gl_FragCoord.xy/1024.,p=(u-.5)*uE;float tx=uE/2048.;float h=textureLod(tH,vec3(u,uL),0.).r;h=max(h,0.);
      if(uKeyDir.y<=.004){o=vec4(0.);return;}
      vec2 d=normalize(uKeyDir.xz+1e-6);float sl=uKeyDir.y/max(length(uKeyDir.xz),1e-4);float s=1.,t=tx*1.5;
      for(int i=0;i<110;i++){float y=h+tx*.25+sl*t;if(y>4600.)break;float q=hAt(p+d*t);s=min(s,.5+(y-q)/(t*.022));if(s<=0.)break;t+=max(tx*.8,t*.045);}
      o=vec4(smoothstep(0.,1.,s));}`, { ...U, uKeyDir: S.uKeyDir, ...pick('tH', 'tNm', 'tSp', 'tTSh') });
    this.pR = new Pass(`${head}uniform sampler2DArray tH;void main(){vec2 c=(floor(gl_FragCoord.xy)*2.);float l=uL;
      #define F(x,y) texelFetch(tH,ivec3(ivec2(c)+ivec2(x,y),int(l)),0).r
      o=vec4(F(0,0),F(1,0),F(0,1),F(1,1));}`, { ...U, tH: S.tH });
    this.pRs = new Pass(`${head}uniform sampler2DArray tSp;void main(){o=texelFetch(tSp,ivec3(ivec2(gl_FragCoord.xy),0),0);}`, { ...U, tSp: S.tSp });
    this.U = U; this.materials(); this.build();
  }

  materials() {
    const P = `
    float vn(vec2 u,float P){u*=P;vec2 i=floor(u),f=fract(u);f=f*f*(3.-2.*f);
     return mix(mix(hash12(mod(i,P)),hash12(mod(i+vec2(1,0),P)),f.x),mix(hash12(mod(i+vec2(0,1),P)),hash12(mod(i+vec2(1,1),P)),f.x),f.y);}
    vec3 wo(vec2 u,float P){u*=P;vec2 i=floor(u),f=fract(u);float a=9.,b=9.,id=0.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){vec2 g=vec2(x,y),c=mod(i+g,P);vec2 r=g+.1+.8*hash22(c+1.7)-f;float s=.75+.5*hash12(c+9.);float d=length(r)/s;if(d<a){b=a;a=d;id=hash12(c+4.4);}else if(d<b)b=d;}return vec3(a,b,id);}
    vec2 height(vec2 u){float h=0.,x=0.;
     if(uL<.5){float a=.5,F=8.;for(int i=0;i<7;i++){h+=a*vn(u+float(i)*.13,F);F*=2.;a*=.62;}h=h*.72;vec3 w=wo(u,40.);h+=.22*(1.-w.x);x=vn(u,5.)*.5+vn(u,17.)*.3+vn(u,60.)*.2;}
     else if(uL<1.5){float a=.5,F=4.,s=0.;for(int i=0;i<8;i++){float n=1.-abs(vn(u+float(i)*.17,F)*2.-1.);s+=a*n*n;F*=2.;a*=.56;}vec3 w=wo(u,7.),w2=wo(u+.3,19.);h=s*.62+.22*smoothstep(0.,.25,w.y-w.x)+.14*smoothstep(0.,.3,w2.y-w2.x)+.12*w.z;x=vn(u,3.)*.5+vn(u,11.)*.3+vn(u,43.)*.2;}
     else if(uL<2.5){vec3 w=wo(u,48.);float c=sqrt(max(0.,1.-w.x*w.x*1.55));h=c*(.62+.38*w.z)+.13*vn(u,384.)*c+.05*vn(u,190.);x=w.z;}
     else{for(int i=0;i<34;i++){float fi=float(i);vec2 r=hash22(vec2(fi,3.));float an=(r.x-.5)*2.4+.6;float k=2.+pow(fi/34.,1.7)*46.;vec2 kv=floor(vec2(cos(an),sin(an))*k+.5);float ph=6.2832*(dot(u,kv)+r.y);h+=pow(sin(ph)*.5+.5,1.8)*1.5/(k+3.);}h*=.62;x=vn(u,16.);}
     return vec2(h,x);}`;
    const U = { uL: { value: 0 }, tB: { value: null } };
    const t = rt(1024, 1024, { type: THREE.FloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
    const a = new Pass(`${COMMON}uniform float uL;out vec4 o;${P}void main(){o=vec4(height(gl_FragCoord.xy/1024.),0.,1.);}`, U);
    const b = new Pass(`${COMMON}uniform float uL;uniform sampler2D tB;out vec4 o;void main(){vec2 u=gl_FragCoord.xy/1024.;float e=1./1024.;vec4 c=texture(tB,u);
     float k=uL<.5?26.:uL<1.5?46.:uL<2.5?15.:90.;vec2 n=vec2(texture(tB,u-vec2(e,0.)).r-texture(tB,u+vec2(e,0.)).r,texture(tB,u-vec2(0.,e)).r-texture(tB,u+vec2(0.,e)).r)*k*.5;n/=sqrt(1.+dot(n,n));
     o=vec4(n*.5+.5,c.r,c.g);}`, U);
    for (let l = 0; l < 4; l++) { U.uL.value = l; a.render(this.r, t); U.tB.value = t.texture; b.render(this.r, this.Mat, l); U.tB.value = null; }
    mips(this.r, this.Mat); t.dispose();
  }

  generate(biome) { // index in PLACES
    if (biome === this.biome) return; this.biome = biome; const D = PLACES[biome], w = D.w; S.uBiome.value = D.st; S.uMap.value = biome; S.uSnowL.value = D.sn; S.uWing.value = w ? 1 : 0;
    if (w) { S.uV0.value.set(w.a, w.la, w.b, w.lb); S.uV1.value.set(w.pa, w.pb, w.hw, w.steep); S.uV2.value.set(w.slope, w.lip, w.lz, w.H); S.uV3.value.set(w.pil, w.step, w.sea, w.mt); }
    const U = this.U, pB = this.base(w ? w.dol ? 'gully' : 'valley' : ['alps', 'isles', 'canyon', 'desert', 'arctic', 'volcano'][biome]);
    for (let l = 0; l < 3; l++) {
      U.uL.value = l; U.uE.value = LE[l];
      pB.render(this.r, this.tmp); this.pE.render(this.r, this.H, l); this.pN.render(this.r, this.Nm, l); this.pS.render(this.r, this.Sp, l);
    }
    mips(this.r, this.Nm); mips(this.r, this.Sp);
    // CPU copies for physics and scattering
    const c = rt(N / 2, N / 2, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.cpu = [];
    for (let l = 0; l < 3; l++) {
      U.uL.value = l; this.pR.render(this.r, c); const b = new Float32Array(N * N);
      this.r.readRenderTargetPixels(c, 0, 0, N / 2, N / 2, b);
      const h = new Float32Array(N * N);
      for (let y = 0; y < N / 2; y++) for (let x = 0; x < N / 2; x++) { const i = (y * N / 2 + x) * 4, o = y * 2 * N + x * 2; h[o] = b[i]; h[o + 1] = b[i + 1]; h[o + N] = b[i + 2]; h[o + N + 1] = b[i + 3]; }
      this.cpu.push(h);
    }
    c.dispose();
    const s = rt(N, N, { type: THREE.UnsignedByteType }); this.pRs.render(this.r, s); this.sp = new Uint8Array(N * N * 4);
    this.r.readRenderTargetPixels(s, 0, 0, N, N, this.sp); s.dispose();
    S.uGround.value = this.height(0, 0);
  }

  bakeShadow() { for (let l = 0; l < 3; l++) { this.U.uL.value = l; this.U.uE.value = LE[l]; this.pSh.render(this.r, this.Sh, l); } }

  height(x, z) {
    const a = Math.max(Math.abs(x), Math.abs(z)); const l = a < 5700 ? 0 : a < 23000 ? 1 : 2;
    const h = this.cpu[l], u = Math.min(N - 2, Math.max(0, (x / LE[l] + .5) * N - .5)), v = Math.min(N - 2, Math.max(0, (z / LE[l] + .5) * N - .5));
    const i = u | 0, j = v | 0, f = u - i, g = v - j, o = j * N + i;
    return (h[o] * (1 - f) + h[o + 1] * f) * (1 - g) + (h[o + N] * (1 - f) + h[o + N + 1] * f) * g;
  }
  surface(x, z) { return Math.max(0, this.height(x, z)); }
  splat(x, z) { // forest, field, town, road distance (m) inside the inner level
    const u = Math.floor((x / LE[0] + .5) * N), v = Math.floor((z / LE[0] + .5) * N); if (u < 0 || v < 0 || u >= N || v >= N) return [0, 0, 0, 60];
    const i = (v * N + u) * 4; return [this.sp[i] / 255, this.sp[i + 1] / 255, this.sp[i + 2] / 255, this.sp[i + 3] / 255 * 60];
  }

  build() {
    const G = this.G = 56, g = new THREE.InstancedBufferGeometry(), v = [], ix = [];
    for (let y = 0; y <= G; y++) for (let x = 0; x <= G; x++) v.push(x / G, 0, y / G);
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { const a = y * (G + 1) + x; ix.push(a, a + G + 1, a + 1, a + 1, a + G + 1, a + G + 2); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix);
    this.max = 1600; this.inst = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 3), 3); this.inst.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aT', this.inst); g.instanceCount = 0;
    this.camGround = { value: 100 };
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, toneMapped: false,
      uniforms: { ...S, uAgl: this.camGround },
      vertexShader: `in vec3 aT;uniform float uAgl;out vec3 vW;${TERR}
      void main(){vec2 g=position.xz*${G}.;float s=aT.z;vec2 p=aT.xy+position.xz*s;
       float d=length(vec3(p.x-cameraPosition.x,uAgl,p.y-cameraPosition.z));
       float m=clamp((d-4.6*s)/(1.3*s),0.,1.);p-=fract(g*.5)*2./${G}.*s*m;
       float h=max(hAt(p),0.);vec2 r=p-cameraPosition.xz;
       vW=vec3(p.x,h,p.y);gl_Position=projectionMatrix*viewMatrix*vec4(p.x,h-dot(r,r)/12742000.,p.y,1.);}`,
      fragmentShader: FRAG,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false;
    this.fr = new THREE.Frustum(); this.bx = new THREE.Box3();
  }
  update(cam) {
    const cx = cam.position.x, cz = cam.position.z, agl = this.camGround.value = Math.max(2, cam.position.y - this.surface(cx, cz));
    cam.near = 1; cam.far = 5e5; cam.updateProjectionMatrix(); this.fr.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const a = this.inst.array; let n = 0; const MIN = 96, K = 3, ym = PLACES[this.biome].top;
    const rec = (x, z, s) => {
      const dx = Math.max(x - cx, 0, cx - x - s), dz = Math.max(z - cz, 0, cz - z - s), d2 = dx * dx + dz * dz, d = Math.sqrt(d2 + agl * agl);
      const far = (Math.sqrt(d2) + s * 1.5) ** 2 / 12742000;
      this.bx.min.set(x, -far - 5, z); this.bx.max.set(x + s, ym, z + s);
      if (!this.fr.intersectsBox(this.bx)) return;
      if (s > MIN && d < K * s) { const h = s / 2; rec(x, z, h); rec(x + h, z, h); rec(x, z + h, h); rec(x + h, z + h, h); return; }
      if (n < this.max) { a[n * 3] = x; a[n * 3 + 1] = z; a[n * 3 + 2] = s; n++; }
    };
    const R = MIN * 2048; rec(-R / 2, -R / 2, R);
    this.mesh.geometry.instanceCount = n; this.inst.needsUpdate = true; this.count = n;
  }
}

const FRAG = /* glsl */`
in vec3 vW;out vec4 oCol;
uniform sampler2DArray tMat;uniform float uMap,uWing,uSnowL,uNight,uWet,uSnow,uBiome,uGround,uAgl;uniform vec3 uWind;
${COMMON}${NOISE2}${SKYLOOK}${LIGHT}${CLOUD}${SHADOW}${TERR}${DIST}
vec2 P,DX,DY;
vec4 mt(float l,float s){return textureGrad(tMat,vec3(P/s,l),DX/s,DY/s);}
vec4 mtu(float l,vec2 u,vec2 a,vec2 b){return textureGrad(tMat,vec3(u,l),a,b);}
vec3 bumpN(vec3 N,vec2 n,float k){return normalize(N+vec3(n.x,0.,n.y)*k);}
float rect(vec2 p,vec2 c,vec2 h){vec2 d=abs(p-c)-h;return max(d.x,d.y);}
float aa(float d,float w){return 1.-smoothstep(-w,w,d);}

vec3 macro(vec2 p,float h,vec3 N){ // cheap albedo used for ray-traced water reflections
 float s=1.-N.y;vec3 c;
 if(uBiome<.5){c=mix(vec3(.07,.1,.03),vec3(.2,.18,.15),smoothstep(.25,.5,s));c=mix(c,vec3(.75,.8,.88),smoothstep(1900.,2500.,h+uSnowL)*smoothstep(.65,.4,s));}
 else if(uBiome<1.5)c=mix(vec3(.05,.1,.025),vec3(.2,.17,.13),smoothstep(.45,.7,s));
 else if(uBiome>2.5)c=mix(vec3(.62,.43,.24),vec3(.4,.24,.15),smoothstep(.3,.5,s));
 else c=mix(vec3(.5,.25,.13),vec3(.42,.17,.08),.5+.5*sin(h*.09));
 return mix(c,vec3(.8,.84,.9),uSnow*smoothstep(.5,.2,s)*.9);}

vec3 shadeWater(float h,float dist,vec3 V,float shT){
 float t=uTime;vec2 wd=normalize(uWind.xz+vec2(1e-3,2e-3));float ws=length(uWind);
 mat2 R=mat2(wd.x,wd.y,-wd.y,wd.x);vec2 q=P*R;vec2 a=DX*R,b=DY*R;
 float amp=mix(.35,1.,sat(ws/10.));
 vec2 n=(mtu(3.,q/31.-vec2(t*.05,0.),a/31.,b/31.).xy-.5)*.55;
 n+=(mtu(3.,q*mat2(.87,.5,-.5,.87)/83.+vec2(t*.013,-t*.021),a/83.,b/83.).xy-.5)*.5;
 n+=(mtu(3.,q/7.3-vec2(t*.12,t*.03),a/7.3,b/7.3).xy-.5)*.5;
 n+=(mtu(3.,q*mat2(.94,-.34,.34,.94)/530.-vec2(t*.008,0.),a/530.,b/530.).xy-.5)*.22;
 float gust=mt(0.,2600.).a*.6+mt(0.,900.).a*.4;amp*=.45+1.1*gust;float far=smoothstep(700.,5000.,dist/max(V.y,.25)*.6);amp*=mix(1.,.3,far);
 vec3 N=normalize(vec3(-(n.x*wd.x-n.y*wd.y)*amp*-1.,1.,(n.x*wd.y+n.y*wd.x)*amp));
 float rough=mix(.1,.2,sat(ws/12.))+.12*sat(log2(max(dist,1.)/200.)/7.)*(.5+gust)+.13*far;
 vec3 Vv=V;float nv=max(dot(N,Vv),.02);vec3 Rr=reflect(-Vv,N);Rr.y=abs(Rr.y)+.004;Rr=normalize(Rr);
 float F=.02+.98*pow(1.-nv,5.)*mix(1.,.62,sat(rough*2.5));
 vec3 rc=mix(min(skyLut(Rr),vec3(mix(20.,1.6,far))),overGrey()*(.8+.4*Rr.y),uOver*.92);
 // cloud layer seen in the mirror
 {float ym=mix(uCl0.x,uCl0.y,.3);float cl=1.-exp(-cloudD(vec3(P.x,ym,P.y)+Rr*(ym/max(Rr.y,.06)),ym,3.,true)*9.);rc=mix(rc,mix(keyCol(2000.)*.09,ambUp(),.4)+ambUp()*.4,cl*(1.-uOver)*smoothstep(.02,.15,Rr.y));}
 // ray-traced reflection against the height field
 {vec2 rd=Rr.xz;float t0=6.+dist*.01,jt=ign(gl_FragCoord.xy,uFrame);t0*=1.+.35*jt;
  for(int i=0;i<30;i++){vec3 w=vec3(P.x,0.,P.y)+Rr*t0;if(w.y>4200.)break;float hh=hAt(w.xz);
   if(hh>w.y){float e=t0*.04+4.;vec3 n2=normalize(vec3(hh-hAt(w.xz+vec2(e,0.)),e,hh-hAt(w.xz+vec2(0.,e))));
    vec3 al=macro(w.xz,hh,n2);vec3 li=keyCol(hh)*max(dot(n2,uKeyDir),0.)*terSh(w.xz)*mix(cloudSh(w),.12,uOver*.6)/PI+ambUp()*(.5+.5*n2.y);
    float fg=1.-exp(-t0*uMieF());rc=mix(al*li,rc,fg);break;}
   t0*=1.27;}}
 float depth=-h;float cs=cloudSh(vec3(P.x,0.,P.y));float sh=shT*cs;
 vec3 li=keyCol(0.)*max(uKeyDir.y,0.)*sh/PI*.9+ambUp()*.9;
 vec3 ab=uBiome<.5?vec3(.42,.13,.11):uBiome<1.5?vec3(.36,.06,.035):vec3(.5,.3,.35);
 vec3 bed=uBiome<.5?vec3(.2,.19,.14):uBiome<1.5?vec3(.72,.66,.5)*(.72+.4*smoothstep(.35,.6,mt(0.,170.).a)):vec3(.36,.22,.13);
 if(uBiome>.5&&uBiome<1.5)bed=mix(bed,vec3(.11,.13,.08),smoothstep(.5,.62,mt(0.,95.).a*.6+mt(0.,460.).a*.4)*smoothstep(1.,5.,depth));
 float pl=depth/max(nv,.35)+depth;vec3 deep=uBiome<.5?vec3(.004,.03,.036):uBiome<1.5?vec3(.0025,.022,.042):vec3(.05,.045,.02);
 vec3 body=bed*exp(-ab*pl)+deep*(1.-exp(-ab*pl*.6))+(uBiome<1.5?vec3(.0,.05,.045):vec3(0.))*exp(-pl*.09)*(1.-exp(-pl*.3));
 vec3 c=mix(body*li,rc,F);
 // sun glitter
 vec3 H=normalize(Vv+uKeyDir);float nh=max(dot(N,H),0.),al=rough*rough;float k=nh*nh*(al*al-1.)+1.;float D=al*al/(PI*k*k);
 float nl=max(dot(N,uKeyDir),0.);float vis=.25/max(mix(nl*nv,1.,al*.5),.02);float FH=.02+.98*pow(1.-max(dot(H,Vv),0.),5.);
 {float gl=D*vis*FH*nl,gm=mix(60.,.055,far);c+=keyCol(0.)*sh*gl/(1.+gl/gm);}
 // foam
 float sw=sin(t*.6+mt(0.,120.).a*18.-depth*1.1)*.5+.5;float fm=smoothstep(2.4,.1,depth-sw*.9)*smoothstep(.42,.72,mt(0.,17.).b*.6+mt(3.,23.).b*.5);
 fm+=smoothstep(7.,13.,ws)*smoothstep(.7,.86,mtu(3.,q/vec2(41.,90.)-vec2(t*.04,0.),a/60.,b/60.).b+gust*.25)*.5;
 c=mix(c,vec3(.8)*li,sat(fm)*.85);
 return c;}

void main(){
 P=vW.xz;DX=dFdx(P)*.72;DY=dFdy(P)*.72;
 vec3 toC=cameraPosition-vW;float dist=length(toC);vec3 V=toC/dist;
 vec4 nx=lvG(tNm,P,DX,DY),sp=lvG(tSp,P,DX,DY);float h=hAt(P);
 vec3 N=normalize(vec3(nx.x,sqrt(max(.02,1.-dot(nx.xy,nx.xy))),nx.y));float ao=nx.w,cv=nx.z;
 float shT=terSh(P);float scr=0.;if(uMap>9.5){scr=sp.g;sp.g=0.;}
 vec4 g1=mt(0.,5.7),g2=mix(mt(0.,61.),mtu(0.,(P*mat2(.6,.8,-.8,.6))/143.,DX/143.,DY/143.),.5),g3=mt(0.,730.);float px=max(length(DX),length(DY));
 float wl=h+(g2.b-.5)*1.4*smoothstep(12.,0.,abs(h));
 if(wl<0.&&length(P)>mix(900.,250.,uWing)){oCol=vec4(shadeWater(min(wl,-.02),dist,V,shT),0.);return;}
 float sl=1.-N.y;
 float mac=g3.a*.55+mt(0.,3900.).a*.45;
 // --- rock (triplanar on steep faces) ---
 vec4 rk;{vec3 w=pow(abs(N),vec3(4.));w/=w.x+w.y+w.z;float y=vW.y;vec2 ux=vec2(P.y,y),uz=vec2(P.x,y);vec2 dy2=vec2(dFdx(y),dFdy(y))*.72;
  vec4 a=mtu(1.,ux/27.,vec2(DX.y,dy2.x)/27.,vec2(DY.y,dy2.y)/27.),b=mtu(1.,uz/27.,vec2(DX.x,dy2.x)/27.,vec2(DY.x,dy2.y)/27.),c=mt(1.,27.);
  vec4 a2=mtu(1.,ux/210.,vec2(DX.y,dy2.x)/210.,vec2(DY.y,dy2.y)/210.),b2=mtu(1.,uz/210.,vec2(DX.x,dy2.x)/210.,vec2(DY.x,dy2.y)/210.),c2=mt(1.,210.);
  rk=(a*w.x+b*w.z+c*w.y)*.5+(a2*w.x+b2*w.z+c2*w.y)*.5;
  if(uWing>.5){ // close to the walls: weathered streaks and layers instead of one crack pattern
   vec4 sa=mtu(0.,ux*vec2(1.,.13)/71.,vec2(DX.y,dy2.x*.13)/71.,vec2(DY.y,dy2.y*.13)/71.),sb=mtu(0.,uz*vec2(1.,.13)/71.,vec2(DX.x,dy2.x*.13)/71.,vec2(DY.x,dy2.y*.13)/71.);
   vec4 fa=mtu(1.,ux.yx/17.,vec2(dy2.x,DX.y)/17.,vec2(dy2.y,DY.y)/17.),fb=mtu(1.,uz.yx/17.,vec2(dy2.x,DX.x)/17.,vec2(dy2.y,DY.x)/17.);
   float wv=w.x+w.z;vec4 s4=(sa*w.x+sb*w.z)/max(wv,.01),f4=(fa*w.x+fb*w.z)/max(wv,.01);float lay=n2(vec2(y*.11+mt(0.,190.).a*5.,2.));
   vec4 m=vec4(mix(vec2(.5),rk.xy,.24)+(s4.xy-.5)*vec2(.7,.25)+(f4.xy-.5)*.3,rk.b*.2+s4.b*.52+f4.b*.16+lay*.14-.02,rk.a*.6+s4.a*.4);rk=mix(rk,m,wv);rk.b=(rk.b-.45)*1.35+.36;}}
 vec3 al;float rough=.92,bk=.5;vec2 bn=(g1.xy-.5)*.7+(g2.xy-.5)*.5;vec3 em=vec3(0.);
 float rockM;float forest=sp.r;float fNear=smoothstep(60.,420.,dist);
 vec4 cn=mt(2.,408.),cn2=mtu(2.,(P*mat2(.8,.6,-.6,.8))/655.,DX/655.,DY/655.);
 if(uBiome<.5){
  vec3 gr=mix(vec3(.062,.098,.022),vec3(.135,.155,.045),sat(mac*1.4-.3+(g2.a-.5)*.7));
  gr=mix(gr,vec3(.17,.145,.07),smoothstep(1100.,2300.,h+uSnowL)*.75);gr*=.62+.75*g1.b;
  vec3 rc=mix(vec3(.13,.12,.11),vec3(.34,.315,.285),rk.b*1.25-.12);rc=mix(rc,vec3(.3,.235,.17),smoothstep(.55,.75,rk.a)*.45);
  rc*=.9+.16*sin(vW.y*.043+g2.a*5.+mac*23.)+.1*sin(vW.y*.21+g2.b*7.);rc=mix(rc,vec3(.27,.25,.225)*(.6+.8*g1.b),smoothstep(-.05,-.32,cv)*.6);gr=mix(gr,vec3(.045,.075,.02)*(.6+.8*g1.b),smoothstep(-.02,-.25,cv)*.55);gr=mix(gr,vec3(.19,.17,.085)*(.6+.7*g1.b),smoothstep(.05,.3,cv)*.45);
  if(uMap>9.5){ // pale dolomite with ochre and rose stains
   gr*=mix(vec3(.45,.56,.44),vec3(.66,.67,.52),smoothstep(.42,.62,mt(0.,410.).a*.6+g2.a*.4));rc=mix(vec3(.06,.056,.054),vec3(.215,.2,.18),rk.b*1.25-.1);rc=mix(rc,vec3(.25,.165,.085),smoothstep(.54,.72,rk.a*.5+g2.a*.25+mt(0.,270.).a*.25)*.65);rc=mix(rc,vec3(.2,.145,.122),smoothstep(.5,.7,mt(0.,330.).a)*.45);
   {float yy=vW.y+(mac-.5)*60.+(g2.a-.5)*14.,l1=n2(vec2(yy*.021,2.)),l2=n2(vec2(yy*.075,6.));rc*=.72+.5*l1;rc*=mix(1.,.62,smoothstep(.6,.78,l2)*smoothstep(16.,4.,px));rc*=mix(1.,.55,smoothstep(.56,.76,mtu(0.,vec2(P.x+P.y*.8,vW.y*.09)/210.,vec2(DX.x+DX.y*.8,0.)/210.,vec2(DY.x+DY.y*.8,0.)/210.).b)*smoothstep(.3,.6,sl));}
   rc*=.88+.2*sin(vW.y*.12+g2.a*5.+mac*19.)*smoothstep(6.,.8,px)+.12*sin(vW.y*.43+g2.b*6.)*smoothstep(1.2,.2,px);rc*=1.-.3*smoothstep(.72,.95,fract(vW.y*.047+rk.b*.5+mac*2.))*smoothstep(.45,.6,g2.b*.5+mt(0.,37.).a*.5)*smoothstep(5.,1.,px);}
  rockM=smoothstep(.2,.36,sl+(rk.b-.5)*.18+(g2.b-.5)*.1+smoothstep(1700.,3000.,h+uSnowL)*.08);al=mix(gr,rc,rockM);
  rockM=max(rockM,smoothstep(20.,4.,h)*smoothstep(.0,.03,sl)*.0);
  {float sk=smoothstep(.25,.6,scr+(g2.b-.5)*.3)*(1.-rockM);al=mix(al,mix(vec3(.125,.115,.1),vec3(.21,.193,.165),g2.a)*(.5+.75*g1.b)*(.85+.3*cn.b),sk);bk=mix(bk,1.1,sk);}
  al=mix(al,vec3(.2,.185,.15)*(.6+.8*g1.b),smoothstep(5.5,1.,h));
  float sn=smoothstep(1750.,2450.,h+uSnowL+(mac-.5)*800.+(g2.b-.5)*260.+cv*420.+N.z*-180.+(rk.b-.5)*70.);sn*=smoothstep(.6,.36,sl-(rk.b-.5)*.12-cv*.12);if(uMap>9.5)sn*=smoothstep(7500.,10500.,length(P));
  bk=mix(bk,1.5,rockM);bn=mix(bn,(rk.xy-.5)*2.,rockM);
  al=mix(al,vec3(.82,.86,.92),sn);rough=mix(rough,.55,sn);bk=mix(bk,.25,sn);forest*=1.-sn;
 }else if(uBiome<1.5){
  vec3 gr=mix(vec3(.05,.1,.018),vec3(.12,.16,.035),sat(mac*1.4-.3+(g2.a-.5)*.7))*(.62+.75*g1.b);
  vec3 rc=mix(vec3(.09,.08,.07),vec3(.36,.33,.28),rk.b*1.2-.1);rc=mix(rc,vec3(.05,.085,.02),smoothstep(.5,.35,rk.a+sl*.35));
  rockM=smoothstep(.38,.56,sl+(rk.b-.5)*.2);al=mix(gr,rc,rockM);
  vec3 sd=vec3(.66,.57,.42)*(.82+.28*g1.b)*(.9+.2*g2.a);float sm=smoothstep(6.5,3.2,h+(g2.a-.5)*4.)*smoothstep(.3,.12,sl);al=mix(al,sd,sm);al*=mix(1.,.55,smoothstep(.9,.0,h)*sm);
  bk=mix(bk,1.4,rockM);bn=mix(bn,(rk.xy-.5)*2.,rockM);
 }else if(uBiome>2.5){ // sand with wind ripples, sandstone where it is steep
  vec3 sd=mix(vec3(.44,.285,.15),vec3(.53,.365,.205),mac)*(.86+.22*g1.b);sd=mix(sd,vec3(.46,.29,.16),smoothstep(.02,.12,-cv)*.35);
  float wv=sin(dot(P,vec2(.93,.37))*5.6+4.*g2.a+2.5*mt(0.,23.).a)*smoothstep(.45,.08,px);bn+=vec2(.93,.37)*wv*.16;sd*=1.+.05*wv;
  float s1=n2(vec2((vW.y+(mac-.5)*26.)*.07,3.)),s2=n2(vec2(vW.y*.31,8.));vec3 rc=mix(vec3(.33,.18,.1),vec3(.56,.36,.21),s1);rc=mix(rc,vec3(.25,.13,.08),smoothstep(.62,.8,s2)*.5);rc*=.5+.8*rk.b;
  rockM=smoothstep(.24,.36,sl+(rk.b-.5)*.12);al=mix(sd,rc,rockM);bk=mix(.35,1.5,rockM);bn=mix(bn,(rk.xy-.5)*2.,rockM);
  al=mix(al,vec3(.1,.14,.04)*(.6+.8*g1.b),smoothstep(.15,.5,forest)*.8);al*=mix(1.,.6,smoothstep(1.4,.1,h));
 }else{
  float st=vW.y+(mac-.5)*30.+(rk.b-.5)*9.;float s1=n2(vec2(st*.045,3.)),s2=n2(vec2(st*.17,8.)),s3=n2(vec2(st*.6,1.));
  vec3 rc=mix(vec3(.36,.13,.06),vec3(.62,.36,.2),s1);rc=mix(rc,vec3(.66,.5,.36),smoothstep(.62,.8,s2)*.6);rc=mix(rc,vec3(.25,.09,.05),smoothstep(.65,.85,s3)*.5);rc*=.55+.75*rk.b;
  rc=mix(rc,rc*vec3(.45,.42,.42),smoothstep(.55,.72,mt(0.,90.).a)*smoothstep(.4,.7,sl)*.6);
  vec3 sd=mix(vec3(.48,.25,.13),vec3(.57,.37,.22),mac)*(.72+.45*g1.b);sd=mix(sd,vec3(.2,.19,.1),smoothstep(.55,.72,g2.a*.6+g1.a*.4)*.55);
  rockM=smoothstep(.07,.22,sl+(rk.b-.5)*.08);al=mix(sd,rc,rockM);bk=mix(bk,1.5,rockM);bn=mix(bn,(rk.xy-.5)*2.,rockM);
  al=mix(al,vec3(.1,.13,.04)*(.6+.8*g1.b),smoothstep(16.,4.,h)*smoothstep(.2,.05,sl)*.9);
 }
 // relief finer than the height map, so distant slopes keep gullies and ledges instead of turning to clay
 {float k=smoothstep(500.,2500.,dist),st=smoothstep(.015,.16,sl);vec4 d1=mt(1.,960.),d2=mtu(1.,(P*mat2(.8,.6,-.6,.8))/3300.,DX/3300.,DY/3300.);bn+=((d1.xy-.5)*1.5+(d2.xy-.5)*1.2)*k*(.25+.95*st);al*=mix(1.,.66+.68*(d1.b*.6+d2.b*.4),k*(.35+.65*st));ao*=mix(1.,.72+.5*d1.b,k*st);bk=mix(bk,max(bk,1.),k*st);}
 // --- farmland ---
 vec4 D=vec4(0.);
 if(sp.g>.04||sp.b>.04){D=district(P);
  float ca=cos(D.w),sa=sin(D.w);vec2 q=mat2(ca,-sa,sa,ca)*P;vec2 cs=vec2(150.,64.)*(.75+.9*hash12(D.xy+2.));vec2 gi=q/cs;gi.x+=.5*mod(floor(gi.y),2.)+hash12(D.xy);vec2 id=floor(gi),f=fract(gi);
  float r=hash12(id+D.xy*13.),r2=hash12(id+D.xy*13.+5.);
  vec3 c=r<.22?vec3(.3,.24,.11):r<.46?vec3(.085,.135,.03):r<.55?vec3(.15,.11,.07):r<.72?vec3(.16,.18,.055):r<.78?vec3(.36,.32,.06):r<.8?vec3(.17,.12,.18):vec3(.1,.13,.04);c=mix(c,vec3(.13,.155,.05),.28);
  c*=.8+.4*r2;float rw=r2<.5?q.x:q.y;float rp=r2*1.7+1.8;c*=1.+.28*sin(rw*6.2832/rp)*smoothstep(rp*.6,rp*.12,px);c*=.9+.25*sin(rw*.28+r*9.)*.5;c*=.72+.55*g1.b;c*=.88+.3*g2.a;
  float ed=min(min(f.x,1.-f.x)*cs.x,min(f.y,1.-f.y)*cs.y);float w=max(px,.6);
  float hedge=aa(ed-3.4-2.*cn2.b,w)*step(.35,hash12(id.yy+D.xy));c=mix(c,vec3(.03,.05,.014)*(.5+cn2.b),hedge);c=mix(c,vec3(.16,.13,.08),aa(ed-1.2,w)*(1.-hedge)*.7);
  float k=smoothstep(.35,.6,sp.g)*(1.-smoothstep(.3,.5,sp.b))*(1.-smoothstep(.2,.45,forest));al=mix(al,c,k);rockM*=1.-k;
  // village gardens
  k=smoothstep(.3,.5,sp.b);if(k>0.){vec2 g=fract(q/27.);float e=min(min(g.x,1.-g.x),min(g.y,1.-g.y))*27.;float gr=hash12(floor(q/27.)+3.);
   vec3 y=mix(al,uBiome>1.5?vec3(.4,.26,.16):mix(vec3(.065,.1,.028),vec3(.13,.13,.07),step(.72,gr))*(.6+.8*g1.b),.8);y=mix(y,vec3(.05,.075,.025)*(.6+.8*g1.b),aa(e-.6,max(px,.5))*.75);
   if(px>9.){vec3 rf=gr<.5?vec3(.34,.12,.07):vec3(.24,.22,.2);y=mix(y,rf,.3*step(.62,hash12(floor(q/27.)+8.))*smoothstep(9.,20.,px));}
   al=mix(al,y,k);}
 }
 // --- roads ---
 float rd=sp.a*60.;float rdK=smoothstep(58.,40.,rd);
 if(rd<56.){float w=max(px*.8,.35);float rw=sp.b>.4?4.2:3.4;vec3 as=(uBiome>1.5?vec3(.3,.2,.13):vec3(.085,.085,.09))*(.75+.45*g1.b);al=mix(al,uBiome>1.5?vec3(.4,.26,.16):vec3(.2,.18,.13),aa(rd-rw-1.6,w)*.8);al=mix(al,as,aa(rd-rw,w));al=mix(al,vec3(.55),aa(rd-.12,max(px*.7,.07))*.7*step(px,2.));rough=mix(rough,.75,aa(rd-rw,w));}
 // --- forest canopy seen from the air ---
 {float k=uBiome>1.5?smoothstep(.55,.75,cn.b*.8+forest*.35-.05)*smoothstep(.02,.25,forest)*.85*(1.-uWing*rockM):smoothstep(.28,.5,forest+(cn.b-.55)*.55);vec3 fc=uBiome<.5?mix(vec3(.012,.026,.008),vec3(.052,.075,.02),cn.b*.75+cn.a*.35):uBiome<1.5?mix(vec3(.008,.024,.005),vec3(.045,.08,.016),cn.b*.7+cn.a*.4):vec3(.09,.1,.05);
  if(uBiome<.5)fc=mix(fc,vec3(.1,.115,.028)*(.4+cn.b),smoothstep(.52,.7,mt(0.,1500.).a)*step(h,900.)*.8*step(uMap,9.5));if(uMap>9.5)fc*=mix(vec3(.4,.52,.34),vec3(.78,.8,.4),smoothstep(.52,.66,mt(0.,620.).a));fc*=.75+.5*cn2.b;fc*=.8+.45*g3.a;
  if(uMap>9.5){float rg=smoothstep(600.,1100.,P.y);fc*=mix(1.,.5,rg);k*=1.-rockM*(1.-rg);}vec3 flr=al*vec3(.55,.5,.4);float kk=k*mix(.75,1.,fNear);al=mix(al,mix(flr,fc,fNear),kk);bn=mix(bn,(cn.xy-.5)*2.6*mix(1.,.55,smoothstep(1.,9.,px)),kk*fNear);bk=mix(bk,.9,kk);ao*=mix(1.,mix(.35,1.1,cn.b),kk*fNear*.8);rough=mix(rough,.97,kk);}
 // --- airfield ---
 float Lr=length(P);
 if(Lr<1500.){float w=max(px*.75,.05);vec2 aq=abs(P-vec2(-150.,0.))-vec2(270.,560.);float A=1.-smoothstep(0.,60.,length(max(aq,0.))+(fbm(P/160.,3)-.5)*260.-60.);if(uWing>.5)A=1.-smoothstep(140.,260.,Lr+(fbm(P/90.,3)-.5)*120.);
  vec3 lawn=uBiome>1.5||uSnowL>1500.?al:mix(vec3(.075,.12,.026),vec3(.11,.155,.036),.5+.5*sign(sin(P.x*.42))*smoothstep(3.,.5,px)*.5)*(.6+.8*g1.b)*(.85+.3*g2.a);if(uMap>9.5)lawn*=vec3(.74,.75,.86);al=mix(al,lawn,A*.85);
  vec2 q=P-vec2(-250.,0.);if(uWing>.5)q=vec2(4e3);float ru=rect(q,vec2(0.),vec2(15.,620.));
  vec3 tar=vec3(.075,.076,.08)*(.72+.5*g1.b)*(.85+.3*g2.a);tar=mix(tar,vec3(.03),smoothstep(5.,2.,abs(abs(q.x)-3.2))*smoothstep(620.,480.,abs(q.y))*smoothstep(300.,460.,abs(q.y))*.6);
  vec2 P0=P;if(uWing>.5)P0=vec2(4e3);
  float ap=min(rect(P0,vec2(-360.,60.),vec2(44.,150.)),min(rect(P0,vec2(-290.,190.),vec2(30.,8.)),rect(P0,vec2(-290.,-70.),vec2(30.,8.))));
  al=mix(al,vec3(.17,.165,.155)*(.7+.5*g1.b),aa(ap,w));al=mix(al,tar,aa(ru,w));
  float mk=aa(rect(q,vec2(0.,0.),vec2(.45,560.)),w)*step(.45,fract(q.y/50.));mk=max(mk,aa(abs(abs(q.x)-14.)-.35,w)*aa(ru,w));
  float zb=step(abs(abs(q.y)-592.),14.)*step(abs(q.x),12.5)*smoothstep(.2,.3,abs(fract(q.x/3.2)-.5));mk=max(mk,zb);mk=max(mk,aa(rect(abs(q),vec2(5.,460.),vec2(2.2,22.)),w));
  al=mix(al,vec3(.72),mk*.85);rough=mix(rough,.7,aa(ru,w));
  float ln=aa(abs(rect(P0,vec2(-360.,60.),vec2(30.,130.)))-.12,w);al=mix(al,vec3(.6,.45,.05),ln*.8);
  // landing bullseye
  float wob=(g1.b-.5)*.25;float r=Lr+wob;vec3 pea=vec3(.5,.45,.36)*(.55+.8*mtu(0.,P/1.1,DX/1.1,DY/1.1).b);al=mix(al,pea,aa(r-27.,w));
  float ring=aa(abs(r-24.)-.7,w)+aa(abs(r-15.)-.6,w);al=mix(al,vec3(.78),sat(ring)*.92);al=mix(al,vec3(.72,.07,.03),aa(r-7.,w)*.95);al=mix(al,vec3(.85),aa(abs(r-3.6)-.5,w)*.95);al=mix(al,vec3(.9,.72,.05),aa(r-.8,w));
  bk*=mix(1.,.35,max(aa(ru,w),aa(ap,w)));
  // lights
  if(uNight>.01){vec2 e=vec2(abs(q.x)-16.5,mod(q.y+30.,60.)-30.);float s=max(.35,px);float gl=exp(-dot(e,e)/(s*s*3.))*step(abs(q.y),625.)*clamp(.5/(s*s),.05,1.);em+=vec3(1.,.82,.5)*gl*2.2;em+=vec3(1.,.75,.4)*exp(-dot(e,e)/60.)*al*.6*step(abs(q.y),640.);
   float a=atan(P.y,P.x)*24./6.2832;vec2 c=vec2((fract(a)-.5)*7.3,Lr-28.);em+=vec3(.15,1.,.45)*exp(-dot(c,c)/(s*s*2.5))*2.5*clamp(.6/(s*s),.1,1.)+vec3(.2,1.,.5)*exp(-dot(c,c)/16.)*al*.25;
   em+=al*fieldLamp(P,0.,1.);}
 }
 // --- settlement lights at night ---
 if(uNight>.01&&sp.b>.02){
  vec2 c=P/34.,i=floor(c);vec2 o=(i+.5+(hash22(i)-.5)*.5)*34.-P;float s=max(1.1,px*.8);float on=hash12(i+.3);
  float near=smoothstep(26.,9.,rd);float e=exp(-dot(o,o)/(s*s*2.))*clamp(3./(s*s),.04,1.)*1.9*near+exp(-dot(o,o)/150.)*.12*near;
  vec3 lc=mix(vec3(1.,.62,.26),vec3(.95,.92,.85),step(.82,on));em+=lc*e*smoothstep(.1,.5,sp.b);
  em+=lc*smoothstep(8.,40.,px)*sp.b*(.05+.55*pow(hash12(floor(P/max(px*1.5,60.))),9.));
 }
 em*=uNight;
 // --- weather response ---
 if(uSnow>.001){float s=smoothstep(.6,.25,sl+(g2.b-.5)*.2)*uSnow;s*=mix(1.,.62,forest*fNear*(1.-cn.b*.6));if(Lr<900.)s*=.97;al=mix(al,vec3(.78,.82,.89)*(.9+.14*g1.b),sat(s*1.15));rough=mix(rough,.6,s);}
 float pud=0.;if(uWet>.001){al*=mix(1.,.58,uWet);rough=mix(rough,.42,uWet*.8);pud=uWet*smoothstep(.6,.72,mt(0.,33.).a)*smoothstep(.02,.004,sl)*smoothstep(900.,200.,dist);}
 bk*=1.-pud;
 vec3 Nb=bumpN(N,bn,bk);Nb=mix(Nb,N,pud);
 // --- lighting ---
 float cs=cloudSh(vW);float ms=dist<1500.?mapShadow(vW,N,gl_FragCoord.xy):1.;float sh=shT*cs*ms;
 float nl=dot(Nb,uKeyDir);float wrap=forest*.25*fNear;nl=max((nl+wrap)/(1.+wrap),0.)*smoothstep(-.12,.08,dot(N,uKeyDir)+wrap);
 vec3 kc=keyCol(vW.y);vec3 au=ambUp(),ah=ambHz();
 ao*=mix(1.,.62+.76*g2.b,smoothstep(3500.,300.,dist)*.5);vec3 am=mix(ah*.75,au,sat(Nb.y*.5+.5))*ao;am+=al*kc*max(uKeyDir.y,0.)*shT*cs*(1.-ao*.6)*.18*(1.-Nb.y*.4);am*=1.+.55*uWing+.35*step(2.5,uBiome); // narrow valleys and bright sand throw light back; bounced sunlight
 vec3 c=al*(kc*nl*sh/PI+am);
 {vec3 H=normalize(V+uKeyDir);float a=max(rough*rough,.02),nh=max(dot(Nb,H),0.),k=nh*nh*(a*a-1.)+1.;float D=a*a/(PI*k*k);float F=.04+.96*pow(1.-max(dot(V,H),0.),5.);c+=kc*nl*sh*min(D*F*.25/max(dot(Nb,V),.15),8.)*(uMap>9.5?.2:1.);
  float fr=.04+.9*pow(1.-max(dot(Nb,V),0.),5.);vec3 R=reflect(-V,Nb);R.y=abs(R.y);vec3 sk=mix(min(skyLut(normalize(R)),vec3(10.)),overGrey(),uOver*.9);c+=sk*fr*(pud*.9+.12*uWet*(1.-rough))*ao;}
 oCol=vec4(c+em,0.);
}
`.replace('vec3 shadeWater', 'float uMieF(){return 1.6e-5*(1.+uOver*3.);}\nvec3 shadeWater');
