// 短い草の株(絵は描いて作る)。稚内の道ばた(wakkanai-verge.js)と、富士などのガードレールの根元で使う
import * as T from '../lib/three.module.js';

export function picture(draw){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;draw(canvas.getContext('2d'));
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map;
}
let seed=20261227;export const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const shades=[[124,142,84],[112,132,74],[134,146,92],[146,146,98],[100,122,68]];
export const ink=(v=1)=>'rgb('+shades[Math.floor(rnd()*shades.length)].map(a=>Math.round(a*v*(.9+rnd()*.2)))+')';

let blades=null,cross=null;
export function bladeMap(){
  return blades??=picture(c=>{for(let k=0;k<74;k++){const x=6+rnd()*116,h=(26+rnd()*96)*(.55+.45*Math.sin(x/128*3.14)),lean=(rnd()-.5)*44;c.strokeStyle=ink(.86);c.lineWidth=1.1+rnd()*1.5;c.beginPath();c.moveTo(x,128);c.quadraticCurveTo(x+lean*.25,128-h*.6,x+lean,128-h);c.stroke()}});
}
// 十字に組んだ 2 枚の板(幅・高さ 1 m)
export function crossBlade(){
  if(cross)return cross;cross=new T.BufferGeometry();const pos=[],uv=[];
  for(const a of [.4,1.97]){const x=Math.cos(a)*.5,z=Math.sin(a)*.5;pos.push(-x,0,-z,x,0,z,x,1,z,-x,0,-z,x,1,z,-x,1,-z);uv.push(0,0,1,0,1,1,0,0,1,1,0,1)}
  cross.setAttribute('position',new T.Float32BufferAttribute(pos,3));cross.setAttribute('uv',new T.Float32BufferAttribute(uv,2));cross.setAttribute('normal',new T.Float32BufferAttribute(pos.map((_,i)=>i%3===1?1:0),3));
  return cross;
}
// まとめて置く板。日の当たり方は裏表とも同じ
export function grassMesh(geo,map,n,name){
  const m=new T.MeshLambertMaterial({map,alphaTest:.4,side:T.DoubleSide});
  m.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_begin>','float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 geometryNormal=normal;')};m.customProgramCacheKey=()=>'grass-tufts';
  const o=new T.InstancedMesh(geo,m,n);o.name=name;o.frustumCulled=false;o.count=0;return o;
}
// spots: [[x,y,z,向き,幅,高さ]] を、カメラに近い分だけ置く
export function grassTufts({spots,name,reach=80,night=36,cap=1500,tint=0xffffff,geometry=crossBlade(),map=bladeMap()}){   // geometry・map: ほかの形(木の根元の平らな草など)
  const mesh=grassMesh(geometry,map,Math.max(1,Math.min(cap,spots.length)),name),CELL=32,grid=new Map(),P=mesh.instanceMatrix.array;mesh.material.color.set(tint);
  for(const s of spots){const k=Math.floor(s[0]/CELL)*65536+Math.floor(s[2]/CELL);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(s)}
  let ax=1e9,az=1e9,was=null;
  return {mesh,update({x,z},dark=false){
    if(was===dark&&Math.hypot(x-ax,z-az)<5)return;ax=x;az=z;was=dark;const R=dark?night:reach;let n=0;
    for(let i=Math.floor((x-R)/CELL);i<=Math.floor((x+R)/CELL);i++)for(let j=Math.floor((z-R)/CELL);j<=Math.floor((z+R)/CELL);j++)for(const [a,y,b,t,w,h] of grid.get(i*65536+j)||[]){
      const d=Math.hypot(a-x,b-z);if(d>R||n>=mesh.instanceMatrix.count)continue;const s=Math.min(1,.15+(R-d)/16),c=Math.cos(t)*w*s,e=Math.sin(t)*w*s,o=n++*16;
      P.fill(0,o,o+16);P[o]=c;P[o+2]=e;P[o+5]=h*s;P[o+8]=-e;P[o+10]=c;P[o+12]=a;P[o+13]=y;P[o+14]=b;P[o+15]=1;
    }
    mesh.count=n;mesh.visible=n>0;mesh.instanceMatrix.needsUpdate=true;
  }};
}
