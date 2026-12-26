// 稚内: 道と草地のさかい目。まっすぐな切れ目に、草のちぎれた縁(平らな板)と短い草の株をまばらに置いてぼかす。
// 空き地や庭の草にも、ところどころ株を生やす。自車のまわりだけ、24 m のますごとに一度だけ計算して使い回す。
import * as T from '../lib/three.module.js';
import { hash, lump } from './tree-art.js?v=4';

const CELL=24,REACH={day:70,night:34},TUFTS=2600,EDGES=1100;

function picture(draw){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;draw(canvas.getContext('2d'));
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map;
}
let seed=20261227;const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const shades=[[124,142,84],[112,132,74],[134,146,92],[146,146,98],[100,122,68]];
const ink=(v=1)=>'rgb('+shades[Math.floor(rnd()*shades.length)].map(a=>Math.round(a*v*(.9+rnd()*.2)))+')';

// grassy(x,z): そこが草か / free(x,z): 建物・電柱・車などがないか
export function roadVerge(root,streets,height,grassy,free){
  const blades=picture(c=>{for(let k=0;k<74;k++){const x=6+rnd()*116,h=(26+rnd()*96)*(.55+.45*Math.sin(x/128*3.14)),lean=(rnd()-.5)*44;c.strokeStyle=ink(.86);c.lineWidth=1.1+rnd()*1.5;c.beginPath();c.moveTo(x,128);c.quadraticCurveTo(x+lean*.25,128-h*.6,x+lean,128-h);c.stroke()}});
  const mat=c=>new T.MeshLambertMaterial({map:c,alphaTest:.4,side:T.DoubleSide});
  const flat=picture(c=>{   // 下の辺が草地の側。上へ行くほどまばら
    for(let k=0;k<900;k++){const y=rnd()**.62,x=rnd(),far=1-y;if(far>.32+.60*(.5+.5*Math.sin(x*17+1.3)*Math.sin(x*7.1))*(.6+rnd()*.4))continue;const side=Math.min(x,1-x)*9;if(side<rnd())continue;
      c.fillStyle=ink(.92+.1*rnd());c.beginPath();c.ellipse(x*128,y*128,2+rnd()*4,1.4+rnd()*2.6,rnd()*3,0,7);c.fill()}
  });
  const cross=new T.BufferGeometry(),pos=[],uv=[];
  for(const a of [.4,1.97]){const x=Math.cos(a)*.5,z=Math.sin(a)*.5;pos.push(-x,0,-z,x,0,z,x,1,z,-x,0,-z,x,1,z,-x,1,-z);uv.push(0,0,1,0,1,1,0,0,1,1,0,1)}
  cross.setAttribute('position',new T.Float32BufferAttribute(pos,3));cross.setAttribute('uv',new T.Float32BufferAttribute(uv,2));cross.setAttribute('normal',new T.Float32BufferAttribute(pos.map((_,i)=>i%3===1?1:0),3));
  const sheet=new T.BufferGeometry();   // x = 道にそう向き、z = 0(草地の側)〜1(道の側)
  sheet.setAttribute('position',new T.Float32BufferAttribute([-.5,0,0,.5,0,0,.5,0,1,-.5,0,1],3));sheet.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1,0,1],2));sheet.setAttribute('normal',new T.Float32BufferAttribute([0,1,0,0,1,0,0,1,0,0,1,0],3));sheet.setIndex([0,1,2,0,2,3]);
  const make=(geo,m,n,name)=>{m.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_begin>','float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 geometryNormal=normal;')};m.customProgramCacheKey=()=>'wakkanai-verge';
    const o=new T.InstancedMesh(geo,m,n);o.name=name;o.frustumCulled=false;o.count=0;o.renderOrder=.7;root.add(o);return o};
  const tufts=make(cross,mat(blades),TUFTS,'wakkanai-verge-tufts'),edges=make(sheet,mat(flat),EDGES,'wakkanai-verge-edges');
  edges.material.polygonOffset=true;edges.material.polygonOffsetFactor=edges.material.polygonOffsetUnits=-3;

  // 歩道のない道を、ますごとに
  const roads=new Map(),id=(i,j)=>i*65536+j;
  for(const r of streets.all){
    if(r.w>12)continue;const n=Math.ceil(r.len/8),seen=new Set();
    for(let k=0;k<=n;k++){const x=r.x+(r.u-r.x)*k/n,z=r.z+(r.v-r.z)*k/n;for(let a=-1;a<2;a++)for(let b=-1;b<2;b++){const c=id(Math.floor(x/CELL)+a,Math.floor(z/CELL)+b);if(seen.has(c))continue;seen.add(c);if(!roads.has(c))roads.set(c,[]);roads.get(c).push(r)}}
  }
  const cells=new Map();
  function grow(i,j){
    const x0=i*CELL,z0=j*CELL,T1=[],E1=[],here=(x,z)=>x>=x0&&x<x0+CELL&&z>=z0&&z<z0+CELL;
    const tuft=(x,z,tall)=>{const h=(.16+hash(x,z,2)*.26)*tall,w=.34+hash(x,z,3)*.4,a=hash(x,z,4)*3.14;T1.push([x,height(x,z)-.03,z,Math.cos(a)*w,Math.sin(a)*w,h])};
    for(const r of roads.get(id(i,j))||[])for(const side of [-1,1]){
      if(r.heights?.[side]&&(!r.walkSide||r.walkSide===side)&&r.walk>1)continue;   // 縁石のある歩道はそのまま
      const nx=r.dz*side,nz=-r.dx*side;
      for(let t=.5;t<r.len;t+=.95){
        const s=t/r.len,A=r.a(side*r.w),B=r.b(side*r.w),x=A[0]+(B[0]-A[0])*s,z=A[1]+(B[1]-A[1])*s;if(!here(x,z))continue;
        const gx=x+nx*.75,gz=z+nz*.75;if(!grassy(gx,gz)||!streets.clear(x+nx*1.0,z+nz*1.0))continue;
        const len=1.35+hash(x,z,5)*.7,deep=.42+hash(x,z,6)*.42,ox=x+nx*.16,oz=z+nz*.16,y=height(ox,oz)+.034;
        E1.push([ox,y,oz,r.dx*len,height(ox+r.dx*len/2,oz+r.dz*len/2)-height(ox-r.dx*len/2,oz-r.dz*len/2),r.dz*len,-nx*deep,height(ox-nx*deep,oz-nz*deep)-height(ox,oz),-nz*deep]);
        if(hash(x,z,7)<.62){const o=.25+hash(x,z,8)*.8,u=x+nx*o,v=z+nz*o;if(free(u,v))tuft(u,v,.75)}
      }
    }
    for(let n=0;n<60;n++){   // 草地のむら: かたまって生える
      const x=x0+hash(i,j,100+n)*CELL,z=z0+hash(i,j,200+n)*CELL;
      if(lump(x,z,7,51)<.50||!grassy(x,z)||!streets.clear(x,z)||!free(x,z))continue;tuft(x,z,1);
    }
    return [T1,E1];
  }
  let ax=1e9,az=1e9,was=null,short=false;const M=new T.Matrix4();
  return (position,night)=>{
    const {x,z}=position;if(!short&&night===was&&Math.hypot(x-ax,z-az)<5)return;ax=x;az=z;was=night;short=false;
    const R=night?REACH.night:REACH.day,list=[];let made=0;
    for(let i=Math.floor((x-R)/CELL);i<=Math.floor((x+R)/CELL);i++)for(let j=Math.floor((z-R)/CELL);j<=Math.floor((z+R)/CELL);j++){
      const d=Math.hypot(Math.max(0,Math.abs((i+.5)*CELL-x)-CELL/2),Math.max(0,Math.abs((j+.5)*CELL-z)-CELL/2));if(d<R)list.push([d,i,j]);
    }
    list.sort((a,b)=>a[0]-b[0]);let n=0,m=0;const P=tufts.instanceMatrix.array,Q=edges.instanceMatrix.array;
    for(const [,i,j] of list){
      const k=id(i,j);let c=cells.get(k);if(!c){if(made++>=3){short=true;continue}c=grow(i,j);cells.set(k,c)}   // 1 コマに 3 ますまで
      for(const [a,y,b,u,v,h] of c[0]){const d=Math.hypot(a-x,b-z);if(d>R||n>=TUFTS)continue;const s=Math.min(1,.15+(R-d)/16),o=n++*16;P[o]=u*s;P[o+1]=0;P[o+2]=v*s;P[o+4]=0;P[o+5]=h*s;P[o+6]=0;P[o+8]=-v*s;P[o+9]=0;P[o+10]=u*s;P[o+12]=a;P[o+13]=y;P[o+14]=b;P[o+3]=P[o+7]=P[o+11]=0;P[o+15]=1}
      for(const [a,y,b,u,v,w,p,q,r] of c[1]){if(Math.hypot(a-x,b-z)>R||m>=EDGES)continue;const o=m++*16;Q[o]=u;Q[o+1]=v;Q[o+2]=w;Q[o+4]=0;Q[o+5]=1;Q[o+6]=0;Q[o+8]=p;Q[o+9]=q;Q[o+10]=r;Q[o+12]=a;Q[o+13]=y;Q[o+14]=b;Q[o+3]=Q[o+7]=Q[o+11]=0;Q[o+15]=1}
    }
    if(cells.size>900)cells.clear();
    tufts.count=n;edges.count=m;tufts.visible=n>0;edges.visible=m>0;tufts.instanceMatrix.needsUpdate=edges.instanceMatrix.needsUpdate=true;
  };
}
