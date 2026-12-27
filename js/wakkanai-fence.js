// 稚内分屯地を囲む金網と門(利用者の赤い線 3 本と、水色の「門」2 か所)。
// 線の端どうしが少し離れていた所はつなぎ、道の上を通っていた所は道のわきへ寄せる。門のない所で道を横切る時は、道の幅だけあける。
import * as T from '../lib/three.module.js';
const lines=[
  [[-6210.75,-4516],[-6188.75,-4453.5],[-6143.75,-4369],[-6134.75,-4360.75],[-6109.25,-4362.75],[-6096,-4354.75],[-6057,-4230.25],[-6057,-4197],[-6189.5,-4009.25],[-6297.75,-3843.5],[-6301,-3825.75],[-6286.75,-3810.25],[-6278,-3804.25],[-6098.75,-3765],[-6077.5,-3755],[-6059.5,-3738.5],[-6044,-3719],[-6025.75,-3692.25],[-5829.75,-3181.25],[-5825.25,-3138.25],[-5833.25,-3098.5],[-5836.25,-3087],[-5782,-2922.5],[-5781.25,-2893.25],[-5792,-2838],[-5849.75,-2652.25],[-5862.25,-2584],[-5870.75,-2572.25],[-5884.75,-2564.75],[-5902.5,-2566.75],[-5934.5,-2579.25],
    [-5945,-2572.9],[-5982.25,-2581.25],[-6001,-2600.8],   // 南の門: 水色の線の北の辺を通す
    [-6057.75,-2619.25],[-6107,-2650.5],[-6117.5,-2678.25],[-6118,-2733.75],[-6087,-2854.75],[-5963.5,-3218],[-5961.25,-3238],[-5965.75,-3263.25],[-6047,-3454],[-6056.75,-3467.75],[-6083.5,-3482.25],[-6113.75,-3493],[-6192,-3510.75],[-6266.5,-3502.75],[-6331.75,-3506.75]],
  [[-6331.75,-3506.75],[-6354,-3483],[-6437,-3502.75],[-6455.25,-3518],[-6464.5,-3637],[-6452.5,-3746],[-6464.5,-3898],[-6462,-4148],[-6442.5,-4173],[-6364.75,-4196.75],[-6332,-4184],[-6319.25,-4176]],
  [[-6331.75,-3506.75],[-6326.25,-3514],[-6481.25,-3527.75],[-6528.5,-3623.75],[-6517,-3784.25],[-6479.25,-4040.5],[-6423.5,-4491.5],[-6319.5,-4556.25],[-6245.25,-4581.5],[-6194.25,-4520.75],[-6158.25,-4427]],
  [[-6210.75,-4516],[-6194.25,-4520.75]],
];
// 門: 道のまん中, 金網の向き(東へ), あける幅の半分, 番所の場所と向き
const gates=[
  {x:-6123.6,z:-4361.6,to:[25.5,-2],half:5.2,hut:[-6114.8,-4356.6]},
  {x:-5953.2,z:-2574.7,to:[37.25,8.35],half:5.2,hut:[-5964.5,-2570.6]},
];
export const gatePaving=[
  [.72,[[-6118.6,-4362],[-6114.6,-4362.3],[-6111.25,-4350.75],[-6119,-4349.8]]],
  [.72,[[-5982.25,-2581.25],[-5957.6,-2575.7],[-5962.3,-2556.6],[-5987.25,-2563.25]]],
];
const H=2.2,STEP=2.5,ARM=.38;   // 網の高さ, 柱の間, 上の曲がった部分

export function baseFence(root,height,roads){
  // 道からの近さ: 道の区間を 32 m のますに分けておく
  const near=new Map(),id=(x,z)=>Math.floor(x/32)*4096+Math.floor(z/32),put=(m,k,v)=>{if(!m.has(k))m.set(k,[]);m.get(k).push(v)};
  const toSeg=([a,b,c,d],x,z)=>{const u=c-a,v=d-b,t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v||1)));return [Math.hypot(x-a-u*t,z-b-v*t),a+u*t,b+v*t]};
  const spread=(m,s,pad,v)=>{for(let i=Math.floor((Math.min(s[0],s[2])-pad)/32);i<=Math.floor((Math.max(s[0],s[2])+pad)/32);i++)for(let j=Math.floor((Math.min(s[1],s[3])-pad)/32);j<=Math.floor((Math.max(s[1],s[3])+pad)/32);j++)put(m,i*4096+j,v)};
  for(const r of roads)for(let i=3;i+3<r.length;i+=2){
    const s=[r[i]/10,r[i+1]/10,r[i+2]/10,r[i+3]/10];if(Math.max(s[0],s[2])<-6600||Math.min(s[0],s[2])>-5700||Math.max(s[1],s[3])<-4650||Math.min(s[1],s[3])>-2500)continue;
    spread(near,s,8,[...s,r[0]/20+2.05]);
  }
  // [道のきわまでの距離(負なら道の中), 道のまん中 x, z, 道の半分の幅]
  const road=(x,z)=>{let best=[99];for(const s of near.get(id(x,z))||[]){const [d,a,b]=toSeg(s,x,z);if(d-s[4]<best[0])best=[d-s[4],a,b,s[4]]}return best};
  // 三つめの線の終わり: 道の上にかかる所を、西のわきへ寄せる
  {
    const l=lines[2],[a,b]=l.at(-2),[c,d]=l.at(-1),out=[];
    for(let i=0;i<=16;i++){let x=a+(c-a)*i/16,z=b+(d-b)*i/16;const [gap,u,v,w]=road(x,z);if(gap<1.1){const e=road(x-9,z+3),dx=x-9-u,dz=z+3-v,k=(w+1.1)/Math.hypot(dx,dz);x=u+dx*k;z=v+dz*k}out.push([x,z])}
    l.splice(-2,2,...out);
  }
  const loop=[...lines[0],...lines[2].slice(1)],inLoop=(x,z)=>{let c=false;for(let i=0,j=loop.length-1;i<loop.length;j=i++){const [a,b]=loop[i],[u,v]=loop[j];if((b>z)!==(v>z)&&x<(u-a)*(z-b)/(v-b)+a)c=!c}return c};

  const tiles=new Map(),tile=(x,z)=>{const k=Math.floor(x/160)+','+Math.floor(z/160);if(!tiles.has(k))tiles.set(k,{net:[[],[],[]],wire:[[],[],[]],post:[[],[],[]]});return tiles.get(k)};
  const quad=([P,N,U],q,uv)=>{for(const i of [0,1,2,0,2,3]){P.push(...q[i]);N.push(0,1,0);U.push(...uv[i])}},flat=[[0,0],[0,0],[0,0],[0,0]];
  const solid=new Map();
  function post(x,z,dx,dz,ox,oz,arm=true){
    const y=height(x,z),p=tile(x,z).post,w=.035;
    for(const [ex,ez] of [[dx,dz],[ox,oz]])quad(p,[[x-ex*w,y-.4,z-ez*w],[x+ex*w,y-.4,z+ez*w],[x+ex*w,y+H+.03,z+ez*w],[x-ex*w,y+H+.03,z-ez*w]],flat);
    if(arm)for(const [ex,ey,ez] of [[dx*w,0,dz*w],[0,w,0]])quad(p,[[x-ex,y+H-ey,z-ez],[x+ex,y+H+ey,z+ez],[x+ox*ARM+ex,y+H+ARM+ey,z+oz*ARM+ez],[x+ox*ARM-ex,y+H+ARM-ey,z+oz*ARM-ez]],flat);
  }
  let walked=0,total=0;
  function run(a,b){
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<.3)return;
    const dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len,mx=(a[0]+b[0])/2,mz=(a[1]+b[1])/2,f=inLoop(mx-dz*2,mz+dx*2)?-1:1,ox=-dz*f,oz=dx*f,n=Math.max(1,Math.round(len/STEP));   // o: 外側
    for(let i=0;i<n;i++){
      const x=a[0]+dx*len*i/n,z=a[1]+dz*len*i/n,u=a[0]+dx*len*(i+1)/n,v=a[1]+dz*len*(i+1)/n,y=height(x,z),w=height(u,v),t=tile((x+u)/2,(z+v)/2),s0=walked/.28,s1=(walked+len/n)/.28;walked+=len/n;
      quad(t.net,[[x,y-.03,z],[u,w-.03,v],[u,w+H,v],[x,y+H,z]],[[s0,0],[s1,0],[s1,H/.28],[s0,H/.28]]);
      quad(t.wire,[[x,y+H,z],[u,w+H,v],[u+ox*ARM,w+H+ARM,v+oz*ARM],[x+ox*ARM,y+H+ARM,z+oz*ARM]],[[s0,0],[s1,0],[s1,1],[s0,1]]);
      for(const h of [.04,H])quad(t.post,[[x,y+h-.022,z],[u,w+h-.022,v],[u,w+h+.022,v],[x,y+h+.022,z]],flat);
      post(x,z,dx,dz,ox,oz);
    }
    post(...b,dx,dz,ox,oz);total+=len;
    const s=[...a,...b];spread(solid,s,3,s);
  }
  // 門と道の幅だけをあけながら、線をたどる
  const open=(x,z)=>gates.some(g=>Math.hypot(x-g.x,z-g.z)<g.half+.3)||road(x,z)[0]<.4;
  for(const l of lines)for(let i=1;i<l.length;i++){
    const [a,b]=l[i-1],[c,d]=l[i],len=Math.hypot(c-a,d-b),n=Math.max(1,Math.ceil(len/.4)),at=k=>[a+(c-a)*k/n,b+(d-b)*k/n];let from=-1;
    for(let k=0;k<=n;k++){const shut=!open(...at(k));if(shut&&from<0)from=k;if(from>=0&&(!shut||k===n)){run(at(from),at(shut?k:k-1));from=-1}}
  }
  // 絵: ひし形の網と、有刺鉄線 3 本
  const picture=(n,paint)=>{const c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d');g.fillStyle='rgba(95,105,103,.004)';g.fillRect(0,0,n,n);paint(g,n);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=T.RepeatWrapping;t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t};
  const mesh=picture(256,(g,n)=>{g.strokeStyle='#5f6967';g.lineWidth=5.5;for(let i=-4;i<=8;i++){const x=i*n/4;g.beginPath();g.moveTo(x,0);g.lineTo(x+n,n);g.moveTo(x+n,0);g.lineTo(x,n);g.stroke()}});
  const barbs=picture(128,(g,n)=>{g.strokeStyle='#626b6a';g.lineWidth=4;for(const y of [6,62,116]){g.beginPath();g.moveTo(0,y);g.lineTo(n,y);g.moveTo(58,y-7);g.lineTo(70,y+7);g.moveTo(70,y-7);g.lineTo(58,y+7);g.stroke()}});
  const see=map=>new T.MeshLambertMaterial({map,transparent:true,depthWrite:false,side:T.DoubleSide});
  const mats={net:see(mesh),wire:see(barbs),post:new T.MeshLambertMaterial({color:0x9aa2a2,side:T.DoubleSide})},far={net:260,wire:130,post:380};
  for(const m of [mats.net,mats.wire])m.forceSinglePass=true;
  for(const t of tiles.values())for(const k in t){
    const [P,N,U]=t[k];if(!P.length)continue;const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));
    const m=new T.Mesh(g,mats[k]);m.name='分屯地の金網 '+k;m.userData.reach=far[k];m.matrixAutoUpdate=false;root.add(m);
  }
  document.body.dataset.wakkanaiFence=total.toFixed(0);

  // ---- 門 ---- コンクリートの柱、わきへ引いた鉄の引き戸、番所
  const P=[],N=[],C=[],M=new T.Matrix4(),V=new T.Vector3(),tint=new T.Color(),things=[];
  const box=(x,y,z,w,h,d,color,ry)=>{
    M.makeRotationY(ry).setPosition(x,y,z);tint.set(color);const g=new T.BoxGeometry(w,h,d).toNonIndexed(),p=g.attributes.position,n=g.attributes.normal;
    for(let i=0;i<p.count;i++){V.fromBufferAttribute(p,i).applyMatrix4(M);P.push(V.x,V.y,V.z);V.fromBufferAttribute(n,i).transformDirection(M);N.push(V.x,V.y,V.z);C.push(tint.r,tint.g,tint.b)}
  };
  const cv=document.createElement('canvas');cv.width=128;cv.height=512;const c=cv.getContext('2d');c.fillStyle='#d8d6cc';c.fillRect(0,0,128,512);c.strokeStyle='#55524a';c.lineWidth=5;c.strokeRect(5,5,118,502);c.fillStyle='#1b1a18';c.font='900 84px serif';c.textAlign='center';c.textBaseline='middle';[...'稚内分屯地'].forEach((s,i)=>c.fillText(s,64,64+i*96));
  const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;const plate=new T.MeshLambertMaterial({map});
  for(const [gi,g] of gates.entries()){
    const l=Math.hypot(...g.to),ex=g.to[0]/l,ez=g.to[1]/l,ry=-Math.atan2(ez,ex),out=gi?1:-1,nx=-ez*out,nz=ex*out,at=(u,v)=>[g.x+ex*u+nx*v,g.z+ez*u+nz*v];   // v: 外側へ
    for(const s of [-1,1]){
      const [x,z]=at(s*g.half,0),y=height(x,z);box(x,y+1,z,.75,3.2,.75,0xb4b1a6,ry);box(x,y+2.66,z,.92,.14,.92,0xc6c3b8,ry);things.push([x,z,.4,.4,ex,ez]);
      if(s>0){const o=new T.Mesh(new T.PlaneGeometry(.42,1.6),plate);o.position.set(x+nx*.385,y+1.5,z+nz*.385);o.rotation.y=Math.atan2(nx,nz);o.name='分屯地の門の表札';root.add(o)}
    }
    // 引き戸: あけたまま、西がわの金網の内側に寄せてある
    const W=g.half*2-1,[a,b]=at(-g.half-W/2-.5,-.55),ya=height(...at(-g.half-W-.5,-.55)),yb=height(...at(-g.half-.5,-.55)),y=Math.max(ya,yb)+.12;
    for(const h of [.05,.95,1.85])box(a,y+h,b,W,.08,.07,0x7f8c8a,ry);
    for(let k=0;k<=W/.28;k++){const u=k*.28-W/2;box(a+ex*u,y+.95,b+ez*u,.035,1.8,.035,0x8d9997,ry)}
    for(const u of [-W/2,0,W/2])box(a+ex*u,y+.9,b+ez*u,.09,2,.08,0x74817f,ry);
    things.push([a,b,W/2,.15,ex,ez]);
    // 番所
    const [hx,hz]=g.hut,s=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>height(hx+ex*i*1.7-ez*j*1.5,hz+ez*i*1.7+ex*j*1.5)),hy=Math.max(...s),lo=Math.min(...s)-.4;
    box(hx,(hy+.12+lo)/2,hz,3.7,hy+.12-lo,3.3,0x9b9a94,ry);box(hx,hy+1.35,hz,3.2,2.5,2.8,0xc3c1b2,ry);box(hx,hy+2.7,hz,3.9,.2,3.5,0x6f918a,ry);
    for(const f of [-1,1]){box(hx+ex*f*1.61,hy+1.65,hz+ez*f*1.61,.04,1,1.7,0x43525a,ry);box(hx-ez*f*1.41,hy+1.65,hz+ex*f*1.41,1.9,1,.04,0x43525a,ry)}
    things.push([hx,hz,1.85,1.65,ex,ez]);
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(P,3));geo.setAttribute('normal',new T.Float32BufferAttribute(N,3));geo.setAttribute('color',new T.Float32BufferAttribute(C,3));
  const half=geo.attributes.position.count;   // 門 2 か所は離れているので、別々のメッシュに分ける
  const cut=(()=>{for(let i=0;i<half;i++)if(P[i*3+2]>-3500)return i;return half})();
  for(const [from,count,name] of [[0,cut,'北'],[cut,half-cut,'南']]){
    const g=new T.BufferGeometry();for(const k of ['position','normal','color'])g.setAttribute(k,new T.BufferAttribute(geo.attributes[k].array.slice(from*3,(from+count)*3),3));
    const m=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true}));m.name='分屯地の門 '+name;m.userData.reach=700;root.add(m);
  }
  return (x,z,r=0)=>{
    if(x<-6535||x>-5775||z<-4590||z>-2550)return false;
    for(const s of solid.get(id(x,z))||[])if(toSeg(s,x,z)[0]<.12+r)return true;
    return things.some(([a,b,w,d,c,s])=>{const i=x-a,j=z-b;return Math.abs(i*c+j*s)<w+r&&Math.abs(j*c-i*s)<d+r});
  };
}
