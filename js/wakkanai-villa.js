// 大河原侯爵別邸の塀・門・守衛室(利用者の線、2026-12-29)。塀は白壁で下はグレー。門は水色の線の幅で、鉄の引き戸を開けてある。守衛室は平屋
import * as T from '../lib/three.module.js';
const RING=[[-5596.75,2312],[-5561.25,2367.75],[-5559,2474.75],[-5649.5,2524.25],[-5767.25,2489.5],[-5801.5,2426.75],[-5801,2280.25],[-5767,2253.75],[-5624,2283.25]];
const GATE=[[-5588.25,2324.5],[-5580.75,2337]];   // 北の柱、南の柱
const HUT={x:-5594.4,z:2322.9,w:6.1,d:5.9,vx:.537,vz:.8436};   // 正面(道の側)の向き
const TALL=2.5,THICK=.36,BASE=.85;

export function villa(root,height){
  const P=[],N=[],C=[],G=[],GN=[],M=new T.Matrix4(),NM=new T.Matrix3(),V=new T.Vector3(),tint=new T.Color(),solids=[],lamps=[];
  function push(geo,m,color,glass){NM.getNormalMatrix(m);tint.set(color);const g=geo.index?geo.toNonIndexed():geo,p=g.attributes.position,n=g.attributes.normal;for(let i=0;i<p.count;i++){V.fromBufferAttribute(p,i).applyMatrix4(m);(glass?G:P).push(V.x,V.y,V.z);V.fromBufferAttribute(n,i).applyMatrix3(NM).normalize();(glass?GN:N).push(V.x,V.y,V.z);if(!glass)C.push(tint.r,tint.g,tint.b)}}
  const box=(x,y,z,w,h,d,color,yaw=0,glass=false)=>{M.makeRotationY(yaw).setPosition(x,y,z);push(new T.BoxGeometry(w,h,d),M,color,glass)};
  const quad=(a,b,c,d,color)=>{tint.set(color);const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[d[0]-a[0],d[1]-a[1],d[2]-a[2]],n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n)||1;for(const q of [a,b,c,a,c,d]){P.push(...q);N.push(n[0]/l,n[1]/l,n[2]/l);C.push(tint.r,tint.g,tint.b)}};
  const WHITE=0xeeede8,GREY=0x8d9092,CAP=0x74787b;
  // 地面に沿う帯。lo・hi は地面からの高さ、t は厚み
  function band(a,b,lo,hi,t,color,top=false){
    const l=Math.hypot(b[0]-a[0],b[1]-a[1]),nx=(b[1]-a[1])/l*t/2,nz=-(b[0]-a[0])/l*t/2,ya=height(...a),yb=height(...b),p=(q,s,y)=>[q[0]+nx*s,y,q[1]+nz*s];
    quad(p(b,1,yb+lo),p(a,1,ya+lo),p(a,1,ya+hi),p(b,1,yb+hi),color);quad(p(a,-1,ya+lo),p(b,-1,yb+lo),p(b,-1,yb+hi),p(a,-1,ya+hi),color);
    if(top){quad(p(a,1,ya+hi),p(a,-1,ya+hi),p(b,-1,yb+hi),p(b,1,yb+hi),color);quad(p(a,-1,ya+lo),p(a,1,ya+lo),p(b,1,yb+lo),p(b,-1,yb+lo),color)}
  }
  function pillar(x,z,yaw,w,h){const y=height(x,z);box(x,y+BASE/2-.4,z,w+.05,BASE+.8,w+.05,GREY,yaw);box(x,y+(BASE+h)/2,z,w,h-BASE,w,WHITE,yaw);box(x,y+h+.07,z,w+.2,.14,w+.2,CAP,yaw);return y+h+.14}
  function wall(a,b){
    const l=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.round(l/2.5)),yaw=Math.atan2(-(b[1]-a[1]),b[0]-a[0]),at=i=>[a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n];
    for(let i=0;i<n;i++){const p=at(i),q=at(i+1);band(p,q,-.8,BASE,THICK+.06,GREY,true);band(p,q,BASE,TALL,THICK,WHITE);band(p,q,TALL,TALL+.14,THICK+.24,CAP,true)}
    const m=Math.max(1,Math.round(l/12.5));for(let i=0;i<=m;i++)pillar(a[0]+(b[0]-a[0])*i/m,a[1]+(b[1]-a[1])*i/m,yaw,.62,TALL+.22);
    solids.push([(a[0]+b[0])/2,(a[1]+b[1])/2,yaw,l/2,.3]);
  }
  RING.forEach((a,i)=>{const b=RING[(i+1)%RING.length];if(i===0){wall(a,GATE[0]);wall(GATE[1],b)}else wall(a,b)});
  // 門柱と灯り
  const dir=[GATE[1][0]-GATE[0][0],GATE[1][1]-GATE[0][1]],gl=Math.hypot(...dir),e=[dir[0]/gl,dir[1]/gl],inn=[-e[1],e[0]],gy=Math.atan2(-e[1],e[0]);   // inn = 敷地の内側へ
  const glow=new T.MeshLambertMaterial({color:0xf2ead2});lamps.push([glow,0xffe0a0,1]);
  for(const [x,z] of GATE){const y=pillar(x,z,gy,1.15,3.3);box(x,y+.08,z,.5,.16,.5,0x2c2e30,gy);const o=new T.Mesh(new T.BoxGeometry(.38,.55,.38),glow);o.position.set(x,y+.43,z);o.rotation.y=gy;root.add(o);box(x,y+.76,z,.56,.12,.56,0x2c2e30,gy);solids.push([x,z,gy,.6,.6])}
  // 表札
  const cv=document.createElement('canvas');cv.width=160;cv.height=640;{const c=cv.getContext('2d');c.fillStyle='#3a3d3f';c.fillRect(0,0,160,640);c.strokeStyle='#b9b2a0';c.lineWidth=6;c.strokeRect(9,9,142,622);c.fillStyle='#efe9d8';c.font='700 80px "Hiragino Mincho ProN","Noto Serif CJK JP","Yu Mincho",serif';c.textAlign='center';c.textBaseline='middle';[...'大河原侯爵別邸'].forEach((t,i)=>c.fillText(t,80,62+i*86))}
  const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;{const [x,z]=GATE[1],o=new T.Mesh(new T.PlaneGeometry(.44,1.76),new T.MeshLambertMaterial({map}));o.position.set(x-inn[0]*.59,height(x,z)+2.1,z-inn[1]*.59);o.rotation.y=Math.atan2(-inn[0],-inn[1]);root.add(o)}
  // 鉄の引き戸: 開けて、南の塀の内側に寄せてある。地面にレール
  {
    const s0=[GATE[1][0]+inn[0]*.75+e[0]*.9,GATE[1][1]+inn[1]*.75+e[1]*.9],L=gl-.4,at=t=>[s0[0]+e[0]*t,s0[1]+e[1]*t],IRON=0x232527,n=Math.round(L/.3),y=t=>height(...at(t));
    for(let i=0;i<=n;i++){const t=i*L/n,[x,z]=at(t),big=i%8===0;box(x,y(t)+1.2,z,big?.09:.035,big?2.35:2.1,big?.09:.035,IRON,gy)}
    for(let i=0;i<8;i++){const a=at(i*L/8),b=at((i+1)*L/8);for(const h of [.18,1.05,2.12])band(a,b,h,h+.07,.06,IRON,true)}
    const c=at(L/2);solids.push([c[0],c[1],gy,L/2,.12]);
    for(let i=0;i<8;i++){const p=t=>[GATE[0][0]+inn[0]*.75+e[0]*t,GATE[0][1]+inn[1]*.75+e[1]*t];band(p(i*gl/8),p((i+1)*gl/8),.03,.05,.12,0x55585a,true)}
  }
  // 守衛室
  {
    const {x,z,w,d,vx,vz}=HUT,yaw=Math.atan2(vx,vz),at=(u,v)=>[x+u*vz+v*vx,z-u*vx+v*vz],y0=Math.max(...[[-1,-1],[1,-1],[-1,1],[1,1]].map(([a,b])=>height(...at(a*w/2,b*d/2))));
    const b=(u,y,v,a,h,c,color,glass)=>{const [p,q]=at(u,v);box(p,y0+y,q,a,h,c,color,yaw,glass)};
    b(0,-.35,0,w+.06,2.3,d+.06,GREY);b(0,1.85,0,w,2.1,d,WHITE);b(0,3,0,w+.8,.24,d+.8,CAP);b(0,3.14,0,w+.5,.06,d+.5,0x9a9ea1);
    const F=0x3b3f42,win=(u,y,v,a,h,side)=>{if(side){b(v,y,u,.1,h+.14,a+.14,F);const n=Math.max(1,Math.round(a/1.1));for(let i=0;i<n;i++)b(v+Math.sign(v)*.03,y,u+a*((i+.5)/n-.5),.1,h,a/n-.07,0,true)}else{b(u,y,v,a+.14,h+.14,.1,F);const n=Math.max(1,Math.round(a/1.1));for(let i=0;i<n;i++)b(u+a*((i+.5)/n-.5),y,v+Math.sign(v)*.03,a/n-.07,h,.1,0,true)}};
    win(.95,1.75,d/2,3.3,1.25);b(-1.95,1.1,d/2+.02,1.05,2.15,.1,0x5c4a3b);b(-1.6,1.05,d/2+.1,.05,.16,.06,0xc9c4b2);b(-1.95,-.6,d/2+.5,1.5,1.2,1,0xa9aba9);   // 正面: 窓と戸
    for(const s of [-1,1])win(.3,1.75,s*w/2,2.6,1.25,true);win(0,2,-d/2,1.6,.7);
    const [p,q]=at(-1.95,d/2+.12),o=new T.Mesh(new T.BoxGeometry(.3,.16,.14),glow);o.position.set(p,y0+2.55,q);o.rotation.y=yaw;root.add(o);
    solids.push([x,z,yaw,w/2,d/2]);
  }
  const add=(p,n,c,mat,name)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));if(c)g.setAttribute('color',new T.Float32BufferAttribute(c,3));const o=new T.Mesh(g,mat);o.name=name;root.add(o)};
  add(P,N,C,new T.MeshLambertMaterial({vertexColors:true}),'侯爵別邸の塀');
  const pane=new T.MeshPhongMaterial({color:0x62747f,specular:0x8fa3b0,shininess:70});lamps.push([pane,0xf4d9a0,.6]);add(G,GN,null,pane,'守衛室の窓');
  let was=null;
  return {
    blocked(x,z,r=0){if(x<-5803-r||x>-5557+r||z<2252-r||z>2526+r)return false;return solids.some(([a,b,yaw,w,d])=>{const c=Math.cos(yaw),s=Math.sin(yaw),dx=x-a,dz=z-b;return Math.abs(dx*c-dz*s)<w+r&&Math.abs(dx*s+dz*c)<d+r})},
    update(on){if(on===was)return;was=on;for(const [m,color,k] of lamps){m.emissive.set(on?color:0);m.emissiveIntensity=on?k:0}},
  };
}
