// PIER 07 — isolated waterfront loop. All coordinates are metres.
import { Vector3 as V, Matrix4 as M, PerspectiveCamera } from '../lib/three.module.js';
import { VOX } from './vox.js';
import { CAR_CONFIGS } from './game-config.js?v=20270101-a2';

const R=42, Z=105, lap=4*Z+2*Math.PI*R, clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
function route(d){
  d=(d%lap+lap)%lap;
  const side=d<lap/2?1:-1;
  d%=lap/2;
  const a=Math.max(0,d-2*Z)/R;
  return [side*R*Math.cos(a),side*(Z-Math.min(2*Z,d)-R*Math.sin(a)),a+(side<0?Math.PI:0)];
}
let seed=7387;
const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
const verts=[], indices=[];
function face(a,b,c,d,col,kind=0){
  const k=verts.length/10;
  const n=new V().subVectors(b,a).cross(new V().subVectors(c,a)).normalize();
  for(const p of [a,b,c,d])verts.push(...p,...n,...col,kind);
  indices.push(k,k+1,k+2,k,k+2,k+3);
}
function solid(o,u,v,w,col,kind=0){
  const p=[];
  for(let j=0;j<8;j++)p.push(o.clone().addScaledVector(u,j&1?.5:-.5).addScaledVector(v,j&2?.5:-.5).addScaledVector(w,j&4?.5:-.5));
  for(const [a,b,c,d] of [[0,2,3,1],[4,5,7,6],[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3]])face(p[a],p[b],p[c],p[d],col,kind);
}
function box(x,y,z,w,h,l,col,k=0,a=0){
  const s=Math.sin(a),c=Math.cos(a);
  solid(new V(x,y,z),new V(c*w,0,-s*w),new V(0,h,0),new V(s*l,0,c*l),col,k);
}
function beam(a,b,w,col,k=0){
  const u=new V(...b).sub(new V(...a)),v=new V().crossVectors(u,Math.abs(u.x)>.01?new V(0,0,1):new V(1,0,0)).normalize().multiplyScalar(w);
  solid(new V(...a).addScaledVector(u,.5),u,v,new V().crossVectors(u,v).normalize().multiplyScalar(w),col,k);
}
const steel=[.19,.255,.32],dark=[.068,.085,.12],rust=[.65,.22,.095],amber=[1,.56,.19],ice=[.48,.86,1],red=[1,.055,.028],white=[.95,.94,.84];
// Illuminated skyline on the opposite shore.
for(let j=0;j<215;j++){
  let x=244+rnd()*332,z=-510+rnd()*960;
  if(j<104){x=-210+rnd()*540;z=(j%2?-1:1)*(395+rnd()*252)}
  const h=12+Math.pow(rnd(),3)*128,w=15+rnd()*27,l=17+rnd()*26;
  box(x,h/2,z,w,h,l,[.038+rnd()*.05,.07,.13],1);
  box(x,h+2,z,w*.6,4,l*.6,dark);
  if(j%5===0)box(x,h-.6,z,w+.15,.66,l+.15,j%3?ice:amber,2);
  if(h>90){box(x,h+7,z,.43,12,.43,steel);box(x,h+13,z,.97,1,.97,red,2)}
}
for(const side of [-1,1]){
  box(0,2,side*288,880,5,8,dark);
  for(let j=-32;j<=32;j++)box(j*9,5,side*283,.85,.52,.66,j%3?amber:ice,2);
}
// A suspension bridge above the channel.
box(131,12,0,9,2,480,steel);
box(126.44,13.48,0,.16,.91,478,dark,8);
box(126.44,14.08,0,.16,.24,478,ice,2);
for(let z=-207;z<210;z+=18){
  box(130,15.6,z,.14,5.7,.14,steel);
  box(130,18.45,z,2.8,.24,.52,amber,2);
}
for(let z=-170;z<=170;z+=31){
  const x=73+9*Math.sin(z*.11);
  box(x,.46,z,1.25,.94,1.25,rust);
  box(x,1.44,z,.3,1.12,.3,steel);
  box(x,2.22,z,.48,.54,.48,red,9);
}
for(const z of [-88,88]){
  for(const x of [126,136])box(x,28,z,2,56,3,steel);
  for(const y of [24,42,53])box(131,y,z,11,1.6,2,steel);
  box(126,56,z,1,.9,1,red,2);
}
function cable(z){return 17+36*Math.pow(Math.abs(z)<=88?z/88:(176-Math.abs(z))/88,2)}
for(let z=-176;z<176;z+=4){
  beam([126,cable(z),z],[126,cable(z+4),z+4],.29,ice,2);
  beam([126,13,z],[126,cable(z),z],.11,steel);
  box(126,13,z,.35,.4,.5,amber,2);
}
// The western breakwater and faceted rock face.
for(let j=0;j<83;j++){
  const z=j*4-164,h=14+12*Math.cos(z*.051)+rnd()*10;
  for(let k=0;k<2;k++){
    const x=-61-rnd()*9-k*13;
    solid(new V(x,0,z),new V(9,0,2),new V(-6,2*h+22*k,2),new V(-2,0,10),[.14+rnd()*.09,.19,.23],4);
  }
}
const digits=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
function number(x,y,z,n,sign){
  for(const k of digits[n]){
    const [dy,dz,h,w]=({a:[1,0,.16,1.16],b:[.5,.5,1,.16],c:[-.5,.5,1,.16],d:[-1,0,.16,1.16],e:[-.5,-.5,1,.16],f:[.5,-.5,1,.16],g:[0,0,.16,1.16]})[k];
    box(x,y+dy,z-sign*dz,.075,h,w,white,2);
  }
}
for(let j=0;j<5;j++){
  const z=-84+42*j;
  box(0,5.4,z,57,11,35,[.23,.35,.42],3);
  box(0,11.1,z,59,.55,36,dark);
  for(let k=-3;k<4;k++)box(0,11.6,z+k*5,51,.6,1.2,steel);
  for(const s of [-1,1]){
    const wall=(y,dz,t,h,w,col,k=0,off=.1)=>box(s*(28.5+off),y,z+dz,t,h,w,col,k);
    wall(7.55,0,.18,.64,35,rust);
    wall(9.7,0,.18,1.4,33,dark);
    for(let k=-15;k<=15;k+=2)wall(9.7,k,.18,1.03,1.7,rnd()>.36?(j%2?ice:amber):steel,2,.23);
    for(const dz of [-11,0,11]){
      wall(3,dz,.35,6,8,dark);
      wall(2.7,dz,.22,5.3,7.5,[.25,.29,.33],5,.26);
      wall(6.2,dz,2.2,.2,9,steel,0,.96);
      wall(6,dz,.32,.09,4,ice,2,1.86);
      for(const b of [-4,4])wall(.52,dz+b,.38,1.04,.38,amber,0,2);
    }
    number(s*28.77,5,5.5+z,1+j+(s<0?4:0),s);
  }
}
// Stacked containers and striped portal cranes.
for(const s of [-1,1]){
  for(let j=0;j<28;j++){
    const x=(j%7-3)*7,z=s*(111+Math.floor(j/7)*4);
    for(let k=0,count=1+Math.floor(rnd()*3);k<count;k++)box(x,1.32+k*2.68,z,6.7,2.64,3.75,[rust,steel,[.08,.42,.47],[.51,.36,.18]][(j+k)%4],3);
  }
  const z=s*97;
  for(const dx of [-7,7])for(const dz of [-6,6])beam([15+dx,0,z+dz],[15+dx*.64,24,z+dz*.44],1.2,rust);
  box(15,24,z,16,2,10,rust);
  box(15,28,z,6,7,6,steel);
  box(15,30,z,6.2,1.4,6.2,amber,2);
  for(const dz of [-1.8,1.8]){
    const point=(x,y)=>[x,y,z+dz];
    for(const h of [0,3])beam(point(-5,22+h),point(65,47+h),.52,rust);
    for(let i=0;i<14;i++)beam(point(-5+i*5,22+i*25/14+(i%2)*3),point(i*5,22+(i+1)*25/14+(1-i%2)*3),.3,rust);
    beam(point(17,46),point(65,49),.12,steel);beam(point(17,46),point(-5,22),.14,steel);
  }
  box(17,36,z,1.2,21,1.2,rust);box(17,47,z,.55,.55,.55,red,2);
  box(65,49,z,1,1,4,red,2);box(63,37,z,.1,19,.1,steel);
  for(let i=0;i<5;i++)box(19+i*5,31+i*25/14,z,4.2,1,4,amber,2);
}
// Camera-facing light volumes at the lamps, depth tested in both passes.
function halo(x,y,z,r,col){
  const k=verts.length/10;
  for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]])verts.push(x,y,z,u,v,r,...col,7);
  indices.push(k,k+1,k+2,k,k+2,k+3);
}
const lamps=[];
for(let j=0;j<Math.round(lap/3);j++){
  const [x,z,a]=route(j*lap/Math.round(lap/3)),c=Math.cos(a),s=Math.sin(a);
  const along=(d,y,w,h,l,col,k=0)=>box(x+c*d,y,z-s*d,w,h,l,col,k,a);
  along(8.6,.14,.44,.28,3.76,j%4<2?steel:amber);
  if(j%2===0){along(8.6,.69,.12,1.08,.12,steel);along(8.6,1.16,.15,.13,.16,ice,2)}
  along(8.6,1.05,.085,.085,3.78,steel);
  if(j%8===0){
    lamps.push([x+c*4.62,8.28,z-s*4.62,3.2,[1,.56,.18]]);
    along(7.35,4.3,.17,8.6,.17,steel);
    along(5.95,8.55,3,.14,.17,steel);
    along(4.62,8.46,1.16,.22,.54,dark);
    along(4.62,8.32,1.03,.10,.47,amber,2);
  }
}

const haloVS=`layout(location=0) in vec3 pos; layout(location=1) in vec3 extent;layout(location=2) in vec3 rgb;
uniform vec2 ratio; out vec2 at; out vec3 tint;
void main(){
  gl_Position=vp*vec4(pos.x,pos.y*mirror,pos.z,1.);
  gl_Position.xy+=ratio*extent.xy*extent.z;gl_Position.z-=.00018*gl_Position.w;
  at=extent.xy;tint=rgb;
}`;
const haloFS=`in vec2 at; in vec3 tint; out vec4 frag;
void main(){
 float r=length(at);
 float halo=exp(-6.*r)*.67+exp(-24.*r)+.10*exp(-75.*abs(at.y)-3.*abs(at.x));
 frag=vec4(tint*halo,1.);
}`;
const quad=`out vec2 uv;
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(2.*p-1.,0.,1.); }`;
const common=`
uniform mat4 vp,invVP,model;
uniform vec3 eye,car;
uniform float clock,heading,mirror,fx;
float hash(vec2 v){vec3 p=fract(v.xyx*vec3(.1031,.103,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
vec3 sky(vec3 d){
 vec3 moon=normalize(vec3(.32,.325,-1.));
 float m=length(d-moon);
 float v=clamp(d.y,0.,1.);
 vec2 q=d.xz/max(.026,v);
 float vapor=noise(q*.63+clock*.002)*.58+noise(q*1.8)*.27+noise(q*4.7)*.15;
 vec3 c=mix(vec3(.026,.053,.121),vec3(.23,.34,.46),exp(-v*6.5));
 c+=vec3(.28,.17,.11)*exp(-v*12.)*(.5+.5*d.x);
 c+=vec3(.08,.09,.12)*(vapor-.54)*smoothstep(.0,.09,v);
 c+=vec3(.52,.76,1.)*(.32*exp(-m*9.)+.17*exp(-m*36.)+1.-smoothstep(.021,.022,m));
 return c;
}
vec3 headlights(vec3 p){
 vec2 q=p.xz-car.xz; vec2 f=vec2(-sin(heading),-cos(heading));
 float z=dot(q,f), x=abs(dot(q,vec2(-f.y,f.x)));
 float k=smoothstep(1.9,4.,z)*(1.-smoothstep(8.,37.,z));
 return vec3(.39,.48,.58)*k*(1.-smoothstep(.18,.97,abs(x-.73)/max(1.,.33*z)))*(1.-smoothstep(1.,3.6,p.y));
}`;
const skyFS=`in vec2 uv; out vec4 frag;
vec3 ray(){vec4 p=invVP*vec4(uv*2.-1.,1.,1.);return normalize(p.xyz/p.w-eye);}
void main(){vec3 d=ray(); d.y*=mirror;frag=vec4(sky(d),1.);}`;
const cityVS=`
layout(location=0) in vec3 pos; layout(location=1) in vec3 normal;
layout(location=2) in vec3 rgb; layout(location=3) in float type;
out vec3 P,N,C; flat out int K;
void main(){ P=(model*vec4(pos,1.)).xyz; N=mat3(model)*normal;C=rgb; K=int(type);
 gl_Position=vp*vec4(P.x,P.y*mirror,P.z,1.); }`;
const cityFS=`
in vec3 P,N,C; flat in int K; out vec4 frag;
void main(){
 float d=length(P-eye);
 float u=abs(N.x)>.5?P.z:P.x;
 float lit=.45+.45*dot(N,normalize(vec3(.4,.84,-.43)));
 vec3 c=C*(.22+lit*vec3(.36,.54,.75));
 if(K==1 && abs(N.y)<.6){
   vec2 w=vec2(u*.34,P.y*.28);vec2 r=fract(w);
   float a=hash(floor(w)+floor(P.xz*.003));
   float row=hash(vec2(floor(w.y),floor((P.x+P.z)/56.)));
   float win=step(.19,r.x)*step(.28,r.y)*step(r.y,.88);
   c+=win*step(.56,a+.21*row)*(.42+.8*row)*mix(vec3(.52,.77,1.),vec3(1.,.75,.42),step(.65,hash(floor(w*.33))));
 }
 if(K==2)c=C*1.42;
 if(K==3||K==5){
   c*=.82+.18*smoothstep(-.5,.5,sin((K==5?P.y:u)*28.));
   if(abs(P.x)>27. && abs(P.x)<31.){
     float x=abs(mod(P.z+21.,42.)-21.);x=min(x,abs(11.-x));
     c+=vec3(.28,.51,.67)*exp(-.09*x*x-.37*abs(P.y-5.8));
   }
 }
 if(K==8){
   float stream=fract((P.z-clock*14.)*.026);
   c+=vec3(1.,.20,.081)*step(.93,stream)+vec3(.52,.83,1.)*step(.95,fract((P.z+clock*17.)*.039));
 }
 if(K==9)c=vec3(1.,.045,.02)*(.35+.9*smoothstep(.42,.68,sin(clock*2.+P.z)));
 if(K==4)c*=.37+noise(P.xy*.52+P.z*.27)*.79;
 if(K==6){
   c=C*(.22+lit*.39)+vec3(.044,.063,.10)*lit;
   if(C.r>C.g*2.5 && C.r>.18)c+=vec3(.49,.02,.005);
 }
 if(K==4)c+=vec3(.079,.064,.051)*max(0.,sin(.23*P.z))*exp(-P.y*.08);
 if(K!=2)c+=headlights(P)*.52;
 float haze=1.-exp(-d*.0020);c=mix(c,vec3(.11,.165,.257),haze*(K==2?.46:.89));
 frag=vec4(c,1.);
}`;
const groundFS=`
in vec2 uv; out vec4 frag; uniform sampler2D reflected;
void main(){
 vec4 h=invVP*vec4(uv*2.-1.,1.,1.);vec3 D=normalize(h.xyz/h.w-eye);
 if(D.y>=-.0001)discard;
 vec3 p=eye-D*eye.y/D.y;
 float dist=length(p-eye);if(dist>790.)discard;
 vec4 clip=vp*vec4(p,1.);gl_FragDepth=.5+.5*clip.z/clip.w;
 vec2 q=p.xz;float end=max(0.,abs(q.y)-105.);
 float lane=length(vec2(q.x,end))-42.;
 bool sea=lane>9.;
 float fade=1.-smoothstep(55.,220.,dist);
 vec3 col;
 if(sea){
   float w=noise(q*vec2(.24,1.6)+vec2(clock*.4,clock*.27))-.5;
   float v=noise(q*vec2(1.3,.5)+vec2(-clock*.56,clock*.3))-.5;
   vec2 offs=vec2(v*.015+w*.005,w*.057+v*.027);
   vec3 reflection=textureLod(reflected,uv+offs,1.18).rgb;
   col=vec3(.008,.045,.078)+reflection*(.69+w*.46+v*.17)*fx;
 } else {
   float arc=atan(end,max(.0001,abs(q.x)));
   float s=clamp(q.y,-105.,105.)+sign(q.y)*arc*42.;
   float grit=noise(q*6.7),patches=noise(q*.72)*.42+noise(q*.18)*.58;
   float rough=clamp(.28+grit*.32+patches*.42,0.,1.);
   float wet=1.-smoothstep(.28,.69,patches);
   float aa=clamp(fwidth(lane),.013,.45);
   float edge=1.-smoothstep(.054,.054+aa,abs(abs(lane)-5.82));
   float dash=(1.-smoothstep(.058,.058+aa,abs(lane)))*step(4.,mod(s,9.));
   float yard=step(lane,-6.24);
   float stripe=yard*step(-11.7,lane)*step(.82,fract((s-lane)*.32));
   vec3 asphalt=mix(vec3(.095,.114,.145),vec3(.20,.22,.25),yard);
   asphalt*=.65+.53*grit+.26*patches;
   vec3 paint=vec3(.46,.48,.49)*edge+vec3(.76,.45,.14)*(dash+.51*stripe);
   float station=q.y< -105.||q.y>105.?sign(q.y)*arc*42.:0.;
   float along=q.x>=0.?105.-clamp(q.y,-105.,105.)-station:210.+3.14159265*42.+105.+clamp(q.y,-105.,105.)+station;
   float period=683.89378*8./228.;
   vec2 lamp=vec2(lane-4.62,mod(along+period*.5,period)-period*.5);
   vec3 light=vec3(1.,.57,.23)*exp(-.021*dot(lamp,lamp));
   float z=abs(mod(q.y+21.,42.)-21.); z=min(z,abs(11.-z));
   light+=vec3(.24,.60,.86)*exp(-.042*pow(abs(abs(q.x)-30.),2.)-.07*z*z)*step(abs(q.y),104.);
   col=(asphalt+paint)*(.52+light*1.47+headlights(p)*1.7);
   vec2 offset=(vec2(grit,noise(q*vec2(2.,8.)))-.5)*(.019-.012*wet)*fade;
   vec3 reflection=textureLod(reflected,uv+offset,1.16+rough*2.2-wet*1.45).rgb;
   float sheen=.23+.59*wet+.22*pow(1.+D.y,4.);
   col+=fx*sheen*reflection*vec3(.84,.91,1.);
   vec2 local=q-car.xz;
   local=mat2(cos(heading),sin(heading),-sin(heading),cos(heading))*local;
   col*=.26+.74*smoothstep(.58,1.24,length(local/vec2(1.51,2.9)));
   col+=fx*vec3(.58,.016,.004)*exp(-5.*pow(abs(abs(local.x)-.78),2.)-.64*abs(local.y-2.4))*step(2.,local.y);
 }
 frag=vec4(mix(col,vec3(.17,.235,.311),smoothstep(110.,680.,dist)),1.);
}`;
// One world-space cell per rain instance. Both quads share a landing point
// and clock, so a visible drop is followed by its own splash and ripple.
const rainVS=`
out vec2 rainUV;
flat out vec3 rainLight;
flat out float age;
flat out int phase;
void main(){
  vec2 cell=floor(eye.xz/.64)+vec2(gl_InstanceID%72-36,gl_InstanceID/72-36);
  float seed=hash(cell);
  float t=clock*.84+seed;
  vec2 key=cell+floor(t)*vec2(13.,37.);
  vec2 hit=(cell+.08+.84*vec2(hash(key+9.4),hash(key+71.3)))*.64;
  float dist=length(hit-eye.xz);
  age=fract(t)-.64;
  bool ring=gl_VertexID>=6;
  phase=ring?2:(age<0.?0:1);
  gl_Position=vec4(2.,2.,2.,1.);
  rainUV=vec2(0.); rainLight=vec3(0.);
  if(dist>22. || (ring && (age<0. || dist>15.)) || (!ring && age>.15))return;
  vec2 a=vec2(hit.x,max(0.,abs(hit.y)-105.));
  float lane=length(a)-42.;
  if(age>=0. && (length(hit-car.xz)<1.28 || abs(hit.x)<29. && abs(hit.y)<104. || lane < -13.))return;
  int j=gl_VertexID%6;
  vec2 uv=vec2(j==0||j==3||j==5?-1.:1.,j==0||j==1||j==3?-1.:1.);
  rainUV=uv;
  vec3 p=vec3(hit.x,.009,hit.y);
  vec2 side=normalize(vec2(eye.z-hit.y,hit.x-eye.x)+vec2(.0001));
  float size=.67+.64*hash(key+4.7);
  if(phase==0){
    float h=-age*(13.+3.*seed)+(.5+.5*uv.y)*.51*size;
    p.y+=h;
    p.xz+=vec2(-.087,.032)*h+side*uv.x*(.007+.00125*dist);
  }else if(phase==1){
    p.y+=(1.+uv.y)*.078*size;
    p.xz+=side*uv.x*.155*size;
  }else{
    p.xz+=uv*(.047+age*.65)*size;
  }
  float s=105.-clamp(hit.y,-105.,105.)-sign(hit.y)*atan(a.y,max(abs(a.x),.001))*42.;
  float along=hit.x>=0.?s:551.94689-s;
  float period=683.89378*8./228.;
  vec2 offset=vec2(lane-4.62,mod(along+period*.5,period)-period*.5);
  vec3 light=vec3(.37,.54,.73)+vec3(1.,.61,.24)*exp(-.052*dot(offset,offset));
  light+=headlights(p)*1.3;
  rainLight=light*(1.-smoothstep(phase==2?7.:12.,phase==2?15.:22.,dist))*smoothstep(.55,2.,length(p-eye));
  gl_Position=vp*vec4(p,1.);
}`;
const rainFS=`
in vec2 rainUV;
flat in vec3 rainLight;
flat in float age;
flat in int phase;
out vec4 frag;
void main(){
  float strength;
  if(phase==0){
    strength=.255*(1.-abs(rainUV.x))*(1.-rainUV.y*.66);
  }else if(phase==1){
    float t=age/.15;
    vec2 q=vec2(abs(rainUV.x),rainUV.y*.5+.5);
    q.y*=rainUV.x<0.?1.28:1.;
    vec2 jet=q-vec2(.045+.84*t,2.85*t*(1.-t));
    vec2 spray=q-vec2(.02+.43*t,1.52*t*(1.-t));
    strength=(1.-smoothstep(.025,.19,min(length(jet),length(spray))))*(1.-t)*.95;
  }else{
    float radius=length(rainUV);
    float edge=.94-.038/(.047+age*.65);
    float width=max(.082,fwidth(radius)*.78);
    strength=(1.-smoothstep(.0,width,abs(radius-edge)))*(.64-smoothstep(.0,.36,age)*.64)*min(1.,.31/width);
  }
  frag=vec4(rainLight*strength,0.);
}`;
const postFS=`
in vec2 uv; out vec4 frag; uniform sampler2D frame;
vec3 glow(float l){return max(textureLod(frame,uv,l).rgb-vec3(.33),vec3(0.));}
void main(){
 vec3 c=textureLod(frame,uv,0.).rgb;
 if(fx>.5){
  vec3 b=glow(1.6)*.28+glow(2.7)*.43+glow(4.)*.64+glow(5.3)*.52;
  c+=b*(1.-c*.56);
  c=clamp((c-.17)*1.12+.17,0.,1.);
  c+=vec3(-.014,.014,.029)*(1.-c)*smoothstep(.01,.28,c.g);
  c*=1.-.47*dot(uv-.5,uv-.5);
  c+=(hash(gl_FragCoord.xy)-.5)*.012;
 }
 frag=vec4(c,1.);
}`;

const canvas=document.createElement('canvas');
const panel=document.createElement('div');
document.body.replaceChildren(canvas,panel);
canvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;touch-action:none;display:block';
panel.style.cssText='position:fixed;bottom:3%;left:3%;right:3%;color:#fff;font:600 clamp(11px,1.3vw,15px) system-ui;text-shadow:0 2px 5px black;pointer-events:none;display:flex;align-items:end;justify-content:space-between;gap:10px;flex-wrap:wrap';
panel.innerHTML='<div><small style="letter-spacing:.24em;color:#9edfea">PIER 07　/　夜の倉庫街</small><div id="readout" style="font:600 21px monospace">LOADING</div></div><div id="keys" style="pointer-events:auto;display:flex;flex-wrap:wrap;gap:5px"></div>';
document.body.style.background="#04101b";
const status=panel.querySelector('#readout');
const gl=canvas.getContext('webgl2',{alpha:false,antialias:false});
let auto=true,paused=false,raining=true,fx=1,view=0,clock=0,distance=23,speed=12,lane=-2.75,steer=0,heading=0;
const held=new Set();
function reset(){distance=23;speed=0;steer=0;lane=-2.75;auto=true;paused=false}
const actions={
 KeyY:()=>{auto=!auto;steer=0},KeyC:()=>view=(view+1)%4,
 KeyT:()=>{raining=!raining},KeyF:()=>fx=1-fx,Space:()=>paused=!paused,KeyR:reset,
 Escape:()=>location.href=location.pathname
};
for(const [key,name] of Object.entries({KeyY:'Y 自動',KeyC:'C 視点',KeyF:'F 演出',KeyT:'T 雨',Space:'Space 停止',KeyR:'R 復帰',Escape:'戻る'})){
 const b=document.createElement('button');b.textContent=name;
 b.style.cssText='color:white;border:1px solid #ffffff44;background:#061625ad;padding:7px 10px;border-radius:4px;font:inherit;cursor:pointer';
 b.onclick=()=>{b.blur();actions[key]()};panel.querySelector('#keys').append(b);
}
const keyOf=k=>({ArrowUp:'KeyW',ArrowDown:'KeyS',ArrowLeft:'KeyA',ArrowRight:'KeyD'})[k]||k;
addEventListener('keydown',e=>{
 const k=keyOf(e.code);
 if(e.repeat)return;
 if(k in actions){e.preventDefault();actions[k]();return}
 if(['KeyW','KeyS','KeyA','KeyD'].includes(k)){e.preventDefault();auto=false;paused=false;held.add(k)}
});
addEventListener('keyup',e=>held.delete(keyOf(e.code)));
addEventListener('blur',()=>held.clear());
let drag=null,orbit=0;
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=e.clientX};
canvas.onpointermove=e=>{if(drag!==null){orbit+=(e.clientX-drag)*.008;drag=e.clientX}};
canvas.onlostpointercapture=()=>{drag=null;orbit=0};

function program(v,f){
 const p=gl.createProgram();
 for(const [type,src] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
  const shader=gl.createShader(type);
  gl.shaderSource(shader,'#version 300 es\nprecision highp float;\nprecision highp int;\n'+common+src);
  gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
  gl.attachShader(p,shader);gl.deleteShader(shader);
 }
 gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
 const u={};
 for(const k of ['vp','invVP','model','eye','car','clock','heading','mirror','fx','reflected','frame'])u[k]=gl.getUniformLocation(p,k);
 return {p,u};
}
function mesh(v,i){
 const count=i.length,vao=gl.createVertexArray();gl.bindVertexArray(vao);
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(v),gl.STATIC_DRAW);
 for(let j=0;j<4;j++){gl.enableVertexAttribArray(j);gl.vertexAttribPointer(j,j===3?1:3,gl.FLOAT,false,40,j*12)}
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(i),gl.STATIC_DRAW);
 gl.bindVertexArray(null);
 return ()=>{gl.bindVertexArray(vao);gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,0);gl.bindVertexArray(null)};
}
function target(){
 const tex=gl.createTexture(),fb=gl.createFramebuffer(),depth=gl.createRenderbuffer();
 return {tex,fb,resize(w,h){
  this.w=w;this.h=h;
  gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
  gl.bindRenderbuffer(gl.RENDERBUFFER,depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Framebuffer');
 }};
}
const cam=new PerspectiveCamera(61,1,.12,940),vp=new M(),inv=new M(),id=new M(),model=new M(),car=new V();
function update(dt){
 if(!paused){
  clock+=dt;
  const bend=1-Math.cos(route(distance+24)[2]-route(distance)[2]);
  if(auto){
   speed+=( (bend>.03?10:15)-speed)*dt*1.2;
   lane+=(-2.75-lane)*dt*1.5;
  }else{
   const gas=held.has('KeyW'),brake=held.has('KeyS');
   speed=clamp(speed+dt*(gas?6.8:brake?(speed>0?-12:-4):-Math.sign(speed)*Math.min(2,Math.abs(speed)*6)),-8,31);
   steer+=(Number(held.has('KeyD'))-Number(held.has('KeyA'))-steer)*Math.min(1,dt*7);
   lane=clamp(lane+steer*speed*dt*.43,-4.85,5.85);
  }
  distance+=speed*dt;
 }
 const [x,z,a]=route(distance),c=Math.cos(a),s=Math.sin(a);
 heading=a-steer*.23;car.set(x+c*lane,.015,z-s*lane);
 model.makeRotationY(heading+Math.PI).setPosition(car);
 const angle=a+orbit+(view===2?-1.14:0);
 const back=view===1?-2.6:view===3?19:view===2?7:7.7;
 cam.position.set(car.x+back*Math.sin(angle),[2.72,1.28,1.08,11][view],car.z+back*Math.cos(angle));
 const focus=route(distance+(view===2||drag!==null?0:13));
 if(view===1&&drag!==null)cam.lookAt(car.x-14*Math.sin(angle),1.22,car.z-14*Math.cos(angle));
 else cam.lookAt(focus[0]+lane*Math.cos(focus[2]),view===2?.76:1.18,focus[1]-lane*Math.sin(focus[2]));
 cam.updateMatrixWorld();vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);inv.copy(vp).invert();
 status.textContent=Math.round(Math.abs(speed)*3.6)+' km/h · '+(paused?'PAUSE':auto?'AUTO':'MANUAL')+' · FX '+(fx?'ON':'OFF')+(raining?' · RAIN':'');
}
async function launch(){
 if(!gl)throw Error('WebGL 2 が必要です');
 const carKey=new URLSearchParams(location.search).get('car');
 const cfg=CAR_CONFIGS[carKey]||CAR_CONFIGS.toyota86;
 const carMesh=await VOX.load(cfg.nightModel||cfg.model,{scale:.06});
 const {attributes:{position,normal,color},index}=carMesh.geometry;
 const cv=new Float32Array(position.count*10);
 for(let i=0;i<position.count;i++){
  for(let j=0;j<3;j++){
   cv[10*i+j]=position.array[i*3+j];cv[10*i+3+j]=normal.array[i*3+j];
   cv[10*i+6+j]=Math.pow(color.array[i*3+j],.455);
  }
  cv[10*i+9]=6;
 }
 const world=mesh(verts,indices),vehicle=mesh(cv,index.array);
 verts.length=indices.length=0;
 for(const args of lamps)halo(...args);
 for(const sign of [-1,1]){
  for(const z of [-88,88])halo(126,56,z,5,red);
  halo(17,47,97*sign,4,red);
  for(let i=-2;i<=2;i++)for(const dz of [-11,0,11])halo(30.46*sign,5.96,42*i+dz,2.9,[.22,.52,.75]);
 }
 const halos=mesh(verts,indices),lit=program(haloVS,haloFS);
 const ratio=gl.getUniformLocation(lit.p,'ratio');
 const city=program(cityVS,cityFS),ground=program(quad,groundFS),skybox=program(quad,skyFS),post=program(quad,postFS);
 const rain=program(rainVS,rainFS);
 const frame=target(),reflection=target();
 function resize(){
  const ratio=Math.min(devicePixelRatio,1600/innerWidth,900/innerHeight);
  const w=canvas.width=Math.max(8,Math.floor(innerWidth*ratio)),h=canvas.height=Math.max(8,Math.floor(innerHeight*ratio));
  cam.aspect=w/h;cam.updateProjectionMatrix();frame.resize(w,h);reflection.resize(w>>1,h>>1);
 }
 resize();addEventListener('resize',resize);
 function use({p,u},mirror=1){
  gl.useProgram(p);
  gl.uniformMatrix4fv(u.vp,false,vp.elements);gl.uniformMatrix4fv(u.invVP,false,inv.elements);
  gl.uniformMatrix4fv(u.model,false,id.elements);
  gl.uniform3fv(u.eye,cam.position.toArray());gl.uniform3fv(u.car,car.toArray());
  gl.uniform1f(u.clock,clock);gl.uniform1f(u.heading,heading);gl.uniform1f(u.mirror,mirror);gl.uniform1f(u.fx,fx);
 }
 function begin(t){
  gl.bindFramebuffer(gl.FRAMEBUFFER,t?.fb||null);
  gl.viewport(0,0,t?.w||canvas.width,t?.h||canvas.height);
  gl.clear(gl.DEPTH_BUFFER_BIT|gl.COLOR_BUFFER_BIT);
 }
 function sample(t){
  gl.bindTexture(gl.TEXTURE_2D,t.tex);gl.generateMipmap(gl.TEXTURE_2D);
 }
 const screen=()=>gl.drawArrays(gl.TRIANGLES,0,3);
 function objects(t,m){
  begin(t);gl.disable(gl.DEPTH_TEST);use(skybox,m);screen();
  gl.enable(gl.DEPTH_TEST);use(city,m);world();
  if(view!==1){gl.uniformMatrix4fv(city.u.model,false,model.elements);vehicle()}
  if(fx){
    use(lit,m);gl.uniform2fv(ratio,[cam.projectionMatrix.elements[0],cam.projectionMatrix.elements[5]]);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false);halos();
    gl.depthMask(true);gl.disable(gl.BLEND);
  }
 }
 let previous=performance.now();
 function animate(now){
  update(clamp((now-previous)*.001,0,.08));previous=now;
  if(fx)objects(reflection,-1);
  objects(frame,1);sample(reflection);use(ground);screen();
  if(raining){
   use(rain);
   gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false);
   gl.drawArraysInstanced(gl.TRIANGLES,0,12,72*72);
   gl.depthMask(true);gl.disable(gl.BLEND);
  }
  begin(null);sample(frame);gl.disable(gl.DEPTH_TEST);use(post);screen();
  requestAnimationFrame(animate);
 }
 requestAnimationFrame(animate);
}
launch().catch(e=>{status.textContent='起動エラー：'+e.message;console.error(e)});
