// 稚内空港(利用者の写真と衛星写真)。建物の位置は地図、形は写真からの近似。
// 座標: 原点はターミナルの中心。u = 道路から見て右(東)、v = 道路・駐車場のほう(−v が滑走路)、y = 上。
import * as T from '../lib/three.module.js';
const O={x:5277.7,z:49.9,yaw:.3681},co=Math.cos(O.yaw),si=Math.sin(O.yaw);
const at=(u,v)=>[O.x+u*co+v*si,O.z-u*si+v*co];
const ring=list=>list.map(p=>at(...p));
export const airportPlaces=[['稚内空港',...at(5,0),76,40,O.yaw],['稚内空港',...at(110,-5),145,28,O.yaw]];
// 作り直すので消す四角い家: ターミナル・貨物・管制塔・赤い屋根の棟・小屋・回廊
export const airportHouses=new Set(['52777,499','52137,647','53506,129','54122,-61','54274,60','53246,371','53202,772']);
// 舗装 [色, 形]: 建物のまわり・エプロンのまわり・エプロンのコンクリート・誘導路・歩道(赤茶)
const TAR=0x6d7074,DARK=0x64676b,SLAB=0xa9a79f,WALK=0x7c5a52;
export const airportPaving=[
  [TAR,ring([[-96,-25.6],[184,-25.6],[184,14],[-96,14]])],[TAR,ring([[-74,14],[-34,14],[-34,25],[-68,24.4]])],[TAR,ring([[-34,22.2],[78,22.2],[78,27.3],[-34,25]])],[TAR,ring([[78,14],[91,14],[91,27.6],[78,27.3]])],
  [DARK,ring([[-95,-164],[125,-164],[125,-117],[-95,-117]])],[DARK,ring([[-95,-117],[-86,-117],[-86,-48],[-95,-48]])],
  [DARK,ring([[114,-117],[125,-117],[125,-48],[114,-48]])],[DARK,ring([[-95,-48],[125,-48],[125,-33.5],[-95,-33.5]])],
  [DARK,ring([[-19,-355],[5,-355],[5,-164],[-19,-164]])],
  [DARK,ring([[-19,-164],[-19,-196],[-50,-164]])],[DARK,ring([[5,-164],[36,-164],[5,-196]])],
  [DARK,ring([[-50,-355],[-19,-355],[-19,-322]])],[DARK,ring([[5,-322],[5,-355],[36,-355]])],
];
export const airportSlab=[[SLAB,ring([[-86,-117],[114,-117],[114,-48],[-86,-48]])],[WALK,ring([[-34,14],[78,14],[78,22.2],[-34,22.2]])]];

export function airport(root,height){
  const group=new T.Group();group.name='稚内空港';
  const base=height(O.x,O.z);group.position.set(O.x,base,O.z);group.rotation.y=O.yaw;root.add(group);
  const ground=(u,v)=>height(...at(u,v))-base;
  const lists={},tint=new T.Color(),V=new T.Vector3(),M=new T.Matrix4(),NM=new T.Matrix3(),solid=[];
  let lvl=0;
  function add(name,geo,u,y,v,color,{ry=0,rx=0}={}){
    M.makeRotationFromEuler(new T.Euler(rx,ry,0,'YXZ')).setPosition(u,y+lvl,v);NM.getNormalMatrix(M);tint.set(color);
    const g=geo.index?geo.toNonIndexed():geo,p=g.attributes.position,o=g.attributes.normal,l=lists[name]??={p:[],n:[],c:[]};
    for(let i=0;i<p.count;i++){
      V.fromBufferAttribute(p,i).applyMatrix4(M);l.p.push(V.x,V.y,V.z);
      V.fromBufferAttribute(o,i).applyMatrix3(NM).normalize();l.n.push(V.x,V.y,V.z);l.c.push(tint.r,tint.g,tint.b);
    }
  }
  // 箱: 左右・下上・前後の端で書く。hit: 当たり判定
  const box=(name,u0,u1,y0,y1,v0,v1,color,o={})=>{
    add(name,new T.BoxGeometry(u1-u0,y1-y0,v1-v0),(u0+u1)/2,(y0+y1)/2,(v0+v1)/2,color,o);if(o.hit)solid.push([u0,u1,v0,v1]);
  };
  const shape=(name,pts,v0,v1,color)=>add(name,new T.ExtrudeGeometry(new T.Shape(pts.map(p=>new T.Vector2(...p))),{depth:v1-v0,bevelEnabled:false}),0,0,v0,color);
  const MINT=0xa6d2ca,GREEN=0x80c2b8,ROOF=0x4fa898,WHITE=0xeeeeea,FRAME=0xdfe5e2,GREY=0xb9bec0,STEEL=0x9aa2a6,BLACK=0x2b2d30;
  // 窓の帯: 正面(v 一定)または側面(u 一定)。奥のガラスと手前の桟
  function band(a0,a1,y0,y1,w,{side=0,face=1,step=1.6,rows=2,glass='glass',frame=FRAME}={}){
    const put=(name,p0,p1,q0,q1,d,color)=>side?box(name,w+Math.min(0,face*d),w+Math.max(0,face*d),q0,q1,p0,p1,color):box(name,p0,p1,q0,q1,w+Math.min(0,face*d),w+Math.max(0,face*d),color);
    put(glass,a0,a1,y0,y1,.05,0xffffff);
    const n=Math.max(1,Math.round((a1-a0)/step));
    for(let i=0;i<=n;i++){const x=a0+(a1-a0)*i/n;put('paint',x-.05,x+.05,y0,y1,.12,frame)}
    for(let j=0;j<=rows;j++){const y=y0+(y1-y0)*j/rows;put('paint',a0,a1,y-.05,y+.05,.12,frame)}
  }

  // ---- ターミナル: 薄い緑の2階建て ----
  box('paint',-33,33,-1,10,-14,14,MINT,{hit:true});box('paint',-33,33,10,10.06,-14,14,ROOF);
  for(const [a,b,c,d] of [[-33.1,33.1,13.7,14.1],[-33.1,33.1,-14.1,-13.7],[-33.1,-32.7,-14.1,14.1],[32.7,33.1,-14.1,14.1]])box('paint',a,b,9.9,10.5,c,d,MINT);
  box('paint',-33.12,33.12,4.45,4.6,-14.12,14.12,GREEN);
  band(-32.9,33,5,7.7,14);band(5,13.9,5,7.7,-33,{side:1,face:-1});band(-33,33,5,7.4,-14,{face:-1});
  for(const u of [-29,-22.6,-16.2])band(u-2.6,u+2.6,.9,3.2,14,{step:1.7});
  band(-12,30,.1,3.5,14,{step:2.1,rows:1,glass:'lobby',frame:0xa9b2b2});
  for(const u of [-6,12,25])box('paint',u-2.4,u+2.4,3.1,3.5,14,15.6,GREY),band(u-2.3,u+2.3,.05,3.1,15.4,{step:1.15,rows:1,glass:'lobby',frame:0xa9b2b2});
  box('paint',-33.15,-33,0,2.6,-3.2,-1.2,0x8f8a96);band(-9,-7.4,5.2,6.6,-33,{side:1,face:-1,rows:1});
  box('paint',-18,-10,10,11.4,-6,2,WHITE);box('paint',-28,-22,10,11,-8,-2,GREY);
  // 屋上の展望階と、東のはしの丸いガラスの階段室
  box('paint',12,33,10,15.2,-5,4,GREEN);box('paint',11.8,33,15.2,15.5,-5.2,4.2,MINT);
  band(12.2,33,12,14.2,4,{step:1.5,rows:1});band(-4.8,3.8,12,14.2,12,{side:1,face:-1,rows:1});
  add('glass',new T.CylinderGeometry(4.4,4.4,15.2,24,1,true,0,Math.PI),33,7.6,-.5,0xffffff);
  for(let i=0;i<=8;i++){const a=i*Math.PI/8;box('paint',33+Math.sin(a)*4.45-.06,33+Math.sin(a)*4.45+.06,0,15.2,-.5+Math.cos(a)*4.45-.06,-.5+Math.cos(a)*4.45+.06,FRAME)}
  for(const y of [.2,3.8,7.6,11.4,15.35])add('paint',new T.CylinderGeometry(4.6,4.6,.35,24,1,false,0,Math.PI),33,y,-.5,y>15?MINT:GREEN);
  solid.push([33,37.6,-5,4]);
  // 看板の文字
  const cv=document.createElement('canvas');cv.width=512;cv.height=128;const ctx=cv.getContext('2d');ctx.fillStyle='#c9352c';ctx.font='900 112px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('稚内空港',256,68,500);
  const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;const name=new T.Mesh(new T.PlaneGeometry(7.6,1.9),new T.MeshLambertMaterial({map,transparent:true}));name.position.set(18,16.6,4.05);group.add(name);
  box('paint',13.8,22.2,15.5,15.7,3.9,4.1,STEEL);

  // ---- 波形の屋根(緑: 玄関前、銀: その東) ----
  function waves(u0,n,w,v0,v1,colors){
    const [roof,under,post]=colors,K=14,wave=t=>4.75+.95*Math.sin(Math.PI*t)**.8;
    for(let b=0;b<n;b++){
      const a=u0+b*w,up=[],low=[];
      for(let i=0;i<=K;i++){const t=i/K;up.push([a+w*t,wave(t)+.34]);low.push([a+w*(1-t),wave(1-t)])}
      shape('paint',[...low,...up],v0,v1,under);
      shape('paint',[...up,...up.slice().reverse().map(([x,y])=>[x,y+.06])],v0-.05,v1+.05,roof);
    }
    for(let b=0;b<=n;b++){   // 柱: 上へ向かって広がる
      const c=u0+b*w,p=[];const l=b?1:0,r=b<n?1:0;
      for(let i=0;i<=10;i++){const t=i/10;p.push([c+.55+r*t*t*t*w*.36,.0+(2.3+2.75*t)*(i?1:0)])}
      for(let i=10;i>=0;i--){const t=i/10;p.push([c-.55-l*t*t*t*w*.36,.0+(2.3+2.75*t)*(i?1:0)])}
      if(post===null)box('paint',c-.3,c+.3,-.5,4.9,v1-1.5,v1-.9,MINT),box('paint',c-.3,c+.3,-.5,4.9,v0+.3,v0+.9,MINT);
      else shape('paint',p,v1-2.9,v1-1.5,post);
      solid.push([c-.6,c+.6,v1-2.9,v1-.9]);
    }
  }
  lvl=.05;waves(-12.5,8,5.5,14,20.8,[ROOF,GREEN,GREEN]);
  lvl=ground(55,16)+.02;waves(32.6,8,5.5,13,19.4,[0xdfe3e4,0xd3d8d9,null]);
  for(let i=0;i<16;i++)box('paint',33+i*2.75,33.1+i*2.75,.2,3.2,13.2,13.35,STEEL);for(const y of [.6,1.7,2.9])box('paint',33,76,y,y+.06,13.2,13.3,STEEL);

  // ---- 道路をまたぐ屋根と、駐車場の前の回廊 ----
  lvl=ground(22,30);
  box('paint',16.5,27.5,6.1,7,19.5,36.5,WHITE);box('paint',16.3,27.7,6.95,7.6,19.3,36.7,GREY);
  for(const u of [17.6,26.4])for(const v of [23,35.6]){box('paint',u-.35,u+.35,-.6,6.2,v-.35,v+.35,GREY);solid.push([u-.4,u+.4,v-.4,v+.4])}
  box('paint',9.5,35,3.7,5,36.7,46.5,WHITE);box('paint',9.3,35.2,4.9,5.25,36.5,46.7,GREY);
  for(const u of [10.5,17.5,27,34])for(const v of [37.4,45.8])box('paint',u-.3,u+.3,-.6,3.8,v-.3,v+.3,GREY,{hit:true});
  for(const [a,b] of [[-22.5,9.2],[35.3,82]]){
    const pts=[];for(let i=0;i<=10;i++){const t=i/10;pts.push([36.6+t*9.6,2.95+2.1*Math.sin(Math.PI*(.12+t*.52))])}
    const g=new T.ExtrudeGeometry(new T.Shape([...pts,...pts.slice().reverse().map(([x,y])=>[x,y+.28])].map(p=>new T.Vector2(...p))),{depth:b-a,bevelEnabled:false});
    add('paint',g,b,0,0,0xaeb6bb,{ry:-Math.PI/2});   // 断面(v,y)を u 方向へ
    box('paint',a,b,-.6,.75,37.1,37.45,0xa8a8a2,{hit:true});box('mesh',a,b,.75,3.5,37.2,37.32,0xe6e9e8);
    for(let u=a+1;u<b;u+=5.4)box('paint',u-.2,u+.2,-.6,4.6,41.8,42.2,GREY,{hit:true});
  }

  // ---- 貨物の建物・小屋 ----
  lvl=ground(-65,-9);box('paint',-82.6,-47.4,-1,7.6,-20.7,2.3,0xe2e3df,{hit:true});box('paint',-82.9,-47.1,7.6,7.85,-21,2.6,0x9fa5a8);
  for(let i=0;i<5;i++)box('paint',-80.4+i*6.6,-75.6+i*6.6,0,4.2,2.3,2.42,0xaab2b5);band(-80,-50,5,6.2,2.3,{step:3,rows:1});
  lvl=ground(48,5);box('paint',42.9,53.9,-.6,2.9,3,6.8,WHITE,{hit:true});

  // ---- 管制塔のある白い建物 ----
  lvl=ground(81,-8);
  box('paint',57.2,105.4,-1,8.4,-18.4,1.8,WHITE,{hit:true});box('paint',57.1,105.5,8.4,8.9,-18.5,1.9,0xe2e2dd);
  for(let u=63;u<104;u+=5.6)band(u-1.1,u+1.1,5.2,6.9,1.8,{step:1.1,rows:1});
  for(const u of [76,84,92,100])band(u-1.1,u+1.1,1.1,2.8,1.8,{step:1.1,rows:1});
  box('paint',60,66.5,0,3.3,1.8,3.6,BLACK);band(60.4,66.1,.1,2.7,3.6,{step:1.4,rows:1,glass:'lobby'});box('paint',69,73.5,0,3,1.8,1.92,0xc9cccb);
  for(let u=-17;u<0;u+=5)band(u,u+2,5.2,6.9,57.2,{side:1,face:-1,step:1,rows:1});
  for(let u=64;u<104;u+=6)band(u-1.2,u+1.2,5,6.8,-18.4,{face:-1,step:1.2,rows:1});
  const tu=65.5,tv=-11.5,oct=(name,r0,r1,y0,y1,color)=>add(name,new T.CylinderGeometry(r1,r0,y1-y0,8,1,false,Math.PI/8),tu,(y0+y1)/2,tv,color);
  box('paint',tu-3.7,tu+3.7,8.4,15.4,tv-3.7,tv+3.7,WHITE);box('paint',tu+3.7,tu+13,8.4,11.6,tv-3.5,tv+3.5,WHITE);
  oct('paint',4.2,6.3,14.6,16.4,WHITE);oct('paint',6.5,6.5,16.4,16.7,WHITE);oct('paint',5,5.1,16.7,17.6,BLACK);oct('cabin',5.1,5.8,17.6,20,0xffffff);oct('paint',6.1,6.1,20,21.5,BLACK);
  for(let i=0;i<8;i++){const a=i*Math.PI/4;add('paint',new T.BoxGeometry(.22,2.5,.22),tu+Math.sin(a+Math.PI/8)*5.45,18.8,tv+Math.cos(a+Math.PI/8)*5.45,BLACK,{ry:a+Math.PI/8});
    add('paint',new T.BoxGeometry(4.9,.06,.06),tu+Math.sin(a)*5.95,17.7,tv+Math.cos(a)*5.95,STEEL,{ry:a});}
  for(const [x,z,h] of [[-3,-2,3],[-1,2.5,2.2],[1.5,-1,3.8],[3,2,2.6],[0,0,1.6]])box('paint',tu+x-.05,tu+x+.05,21.5,21.5+h,tv+z-.05,tv+z+.05,STEEL);
  // アンテナの鉄塔
  for(const f of [-1,1])for(const k of [-1,1])box('paint',109.4+f*.9,109.6+f*.9,-.5,17,-15.1+k*.9,-14.9+k*.9,STEEL);
  for(const y of [4,8,12])box('paint',108.4,110.6,y,y+.12,-16,-14,STEEL);box('paint',107.3,111.7,16.8,17.1,-17.2,-12.8,GREY);for(let i=0;i<6;i++)box('paint',107.6+i*.75,107.68+i*.75,17.1,19.4,-15.6+i%2,-15.52+i%2,STEEL);
  solid.push([108.4,110.6,-16,-14]);

  // ---- 赤い屋根の棟 ----
  lvl=ground(145,-4);
  const gable=(a,b,v0,v1,h,rise,color)=>{const m=(v0+v1)/2;box('paint',a,b,-1,h,v0,v1,WHITE,{hit:true});
    const g=new T.ExtrudeGeometry(new T.Shape([[v0-.5,h-.05],[m,h+rise],[v1+.5,h-.05],[v1+.5,h+.2],[m,h+rise+.28],[v0-.5,h+.2]].map(p=>new T.Vector2(...p))),{depth:b-a+.8,bevelEnabled:false});add('paint',g,b+.4,0,0,color,{ry:-Math.PI/2});
    const w=new T.ExtrudeGeometry(new T.Shape([[v0,h-.1],[v1,h-.1],[m,h+rise]].map(p=>new T.Vector2(...p))),{depth:b-a,bevelEnabled:false});add('paint',w,b,0,0,WHITE,{ry:-Math.PI/2});};
  gable(109.6,181.8,-16.8,9.2,6.6,1.9,0x8d4a45);gable(152.6,158.4,7.2,18.6,3.8,1,0x8d4a45);
  for(let u=114;u<180;u+=7.2)band(u-1.2,u+1.2,3.6,5.2,9.2,{step:1.2,rows:1});box('paint',118,130,1.2,3.9,9.2,10.2,0xdcdcd6);
  for(let i=0;i<6;i++)box('paint',113+i*11.4,120+i*11.4,0,4.6,-16.92,-16.8,0xb4bbbd);   // 滑走路側の車庫

  // ---- 搭乗橋: 2 階から場内の道をまたいで駐機場へ ----
  lvl=ground(0,-40);
  const tube=(u0,u1,v0,v1)=>{box('paint',u0,u1,4.6,7.4,v0,v1,MINT);box('paint',u0-.15,u1+.15,7.4,7.65,v0-.15,v1+.15,ROOF);const wide=u1-u0>v1-v0;
    if(wide)for(const f of [-1,1])band(u0+.5,u1-.5,5.4,6.6,f>0?v1:v0,{face:f,rows:1});else for(const f of [-1,1])band(v0+.5,v1-.5,5.4,6.6,f>0?u1:u0,{side:1,face:f,rows:1})};
  tube(-31,-27.4,-40.6,-14);tube(-40,-27.4,-45.6,-40.6);box('paint',-39.4,-28,-.6,4.6,-45,-41.2,WHITE,{hit:true});
  tube(12.8,16.6,-37,-14);tube(12.8,30,-41.6,-37);box('paint',25,29.4,-.6,4.6,-41,-37.6,WHITE,{hit:true});box('paint',13.2,14.4,-.6,4.6,-41,-37.6,GREY,{hit:true});
  const jet={a:[14.8,-41],b:[5.4,-61.5]},jl=Math.hypot(jet.b[0]-jet.a[0],jet.b[1]-jet.a[1]),jr=Math.atan2(jet.b[0]-jet.a[0],jet.b[1]-jet.a[1]);
  add('paint',new T.BoxGeometry(2.7,2.7,jl),(jet.a[0]+jet.b[0])/2,5.3,(jet.a[1]+jet.b[1])/2,WHITE,{ry:jr,rx:.03});add('paint',new T.BoxGeometry(2.78,.5,jl-1),(jet.a[0]+jet.b[0])/2,5.4,(jet.a[1]+jet.b[1])/2,0x7f9dae,{ry:jr,rx:.03});
  add('paint',new T.CylinderGeometry(2.1,2.1,3,14),jet.b[0],4.9,jet.b[1],GREY);box('paint',7.2,7.8,-.4,3.8,-57.6,-57,STEEL);box('paint',6,9,0,.9,-57.9,-56.7,BLACK,{hit:true});

  // ---- 駐機中の飛行機(実在の会社の塗装ではない) ----
  lvl=ground(1,-78);
  const pu=1.2,nose=-59,R=1.95,cy=3.55;
  {const rings=[[-4,R,0],[-25,R,0],[-28,1.72,.2],[-31,1.22,.58],[-33.5,.68,.92],[-35,.35,1.12]],pos=[],idx=[],n=20;   // 胴体の筒。後ろは上へしぼる
    for(const [z,q,up] of rings)for(let k=0;k<=n;k++){const a=k/n*Math.PI*2;pos.push(Math.sin(a)*q,up+Math.cos(a)*q,z)}
    for(let i=0;i<rings.length-1;i++)for(let k=0;k<n;k++){const a=i*(n+1)+k,b=a+n+1;idx.push(a,b,a+1,a+1,b,b+1)}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();add('plane',g,pu,cy,nose,0xf4f5f5);}
  add('plane',new T.SphereGeometry(1,20,12).scale(R,R,4),pu,cy,nose-4,0xf4f5f5);add('plane',new T.SphereGeometry(.36,10,8),pu,cy+1.15,nose-35,0xd5d8da);
  const flat=(pts,t,y,color,o)=>{const g=new T.ExtrudeGeometry(new T.Shape(pts.map(p=>new T.Vector2(...p))),{depth:t,bevelEnabled:false});g.rotateX(Math.PI/2);add('plane',g,pu,y,nose,color,o)};
  for(const f of [-1,1]){
    const P=(l)=>f>0?l:l.map(([x,z])=>[-x,z]).reverse();
    flat(P([[1,-13],[17,-20.6],[17,-22],[6,-20],[1,-20]]),.32,cy-.85,0xd9dcde);flat(P([[.4,-29.5],[6.2,-33.2],[6.2,-34.4],[.4,-33]]),.2,cy+1.1,0xd9dcde);
    add('plane',new T.CylinderGeometry(1.02,.85,3.7,16).rotateX(-Math.PI/2),pu+f*5.6,cy-1.75,nose-14.6,0xe9ebec);add('plane',new T.CylinderGeometry(.86,.86,.1,16).rotateX(-Math.PI/2),pu+f*5.6,cy-1.75,nose-12.74,BLACK);
    for(let i=0;i<24;i++)box('plane',pu+f*(R-.02)-.03,pu+f*(R-.02)+.03,cy+.25,cy+.62,nose-6.6-i*.82,nose-6.3-i*.82,0x36424c);
    box('plane',pu+f*2.7-.2,pu+f*2.7+.2,0,2.6,nose-17.6,nose-17.2,STEEL);add('plane',new T.CylinderGeometry(.55,.55,.7,14).rotateZ(Math.PI/2),pu+f*2.7,.55,nose-17.4,BLACK);
    box('plane',pu+f*.62-.55,pu+f*.62+.5,cy+.55,cy+1.05,nose-1.9,nose-1.5,0x222a31);
  }
  {const g=new T.ExtrudeGeometry(new T.Shape([[-27.4,cy+1.6],[-33.4,cy+8.2],[-35.4,cy+8.2],[-34.2,cy+1.4]].map(p=>new T.Vector2(...p))),{depth:.3,bevelEnabled:false});add('plane',g,pu+.15,0,nose,0x4c8fb0,{ry:-Math.PI/2})}
  box('plane',pu-.12,pu+.12,0,2,nose-4.6,nose-4.3,STEEL);add('plane',new T.CylinderGeometry(.38,.38,.6,12).rotateZ(Math.PI/2),pu,.38,nose-4.4,BLACK);
  solid.push([pu-2,pu+2,nose-35,nose],[pu-17,pu+17,nose-22,nose-13]);

  // ---- 外灯 ----
  for(const [u,v] of [[-60,20.5],[-36,24.8],[46,23.6],[80,23.6],[102,40],[-50,47],[-48,92],[20,96],[70,96],[108,92],[-90,-36],[-40,-36],[40,-36],[90,-36]]){lvl=ground(u,v);const h=v<0?16:11;box('paint',u-.1,u+.1,-.5,h,v-.1,v+.1,STEEL);box('paint',u-1.1,u+1.1,h,h+.16,v-.16,v+.16,GREY);solid.push([u-.2,u+.2,v-.2,v+.2])}

  // ---- 地面の線(誘導線の黄色、エプロンの白、滑走路の標識) ----
  const line={p:[],n:[],c:[]},YEL=0xd9b21f,WHT=0xe8e8e4;
  function stripe(pts,w,color){
    tint.set(color);
    for(let i=1;i<pts.length;i++){const [a,b]=pts[i-1],[c,d]=pts[i],l=Math.hypot(c-a,d-b),n=Math.ceil(l/4),x=-(d-b)/l*w/2,z=(c-a)/l*w/2;
      const q=(t,f)=>{const u=a+(c-a)*t+x*f,v=b+(d-b)*t+z*f;return [u,ground(u,v)+.055,v]};
      for(let k=0;k<n;k++){const s=k/n,t=(k+1)/n;for(const p of [q(s,-1),q(s,1),q(t,1),q(s,-1),q(t,1),q(t,-1)]){line.p.push(...p);line.n.push(0,1,0);line.c.push(tint.r,tint.g,tint.b)}}}
  }
  const arc=(u,v,r,a,b,n=14)=>Array.from({length:n+1},(_,i)=>{const t=a+(b-a)*i/n;return [u+Math.cos(t)*r,v+Math.sin(t)*r]}),H=Math.PI/2;
  stripe([[-7,-354],[-7,-166],[-6,-156],[-3,-148],[pu-.6,-138],[pu,-128],[pu,-58]],.3,YEL);
  stripe([[-7,-196],...arc(-29,-172,22,0,H).slice(1),[-60,-150]].map(([u,v])=>[u,v]),.3,YEL);stripe([[-60,-150],[-60,-58]],.3,YEL);
  stripe([[-7,-172],...arc(21,-172,28,Math.PI,H).slice(1),[50,-144],...arc(50,-124,20,-H,0).slice(1).map(([u,v])=>[u,v]),[70,-58]],.3,YEL);
  stripe([[-86,-48],[114,-48],[114,-156],[-86,-156],[-86,-48]],.25,WHT);
  for(const u of [-60,pu,70])stripe([[u-5,-58],[u+5,-58]],.5,YEL);
  for(let i=0;i<14;i++)stripe([[-86,-28.8-4.6],[-86+(i+1)*14.2,-28.8-4.6]].slice(0,i?0:2),.2,WHT);
  // 歩道の点字ブロック
  stripe([[-34,19.6+2],[78,21.6]],.32,0xd0a93a);
  // 滑走路のはし: しま模様と、両はしの線・接地帯
  const RV=-376.9;
  for(const [end,dir] of [[-623,1],[1692,-1]]){
    for(const f of [-1,1])for(let i=0;i<6;i++)stripe([[end+dir*8,RV+f*(3+i*3.2)],[end+dir*38,RV+f*(3+i*3.2)]],1.7,WHT);
    for(const f of [-1,1]){stripe([[end+dir*300,RV+f*8],[end+dir*345,RV+f*8]],6,WHT);for(const k of [150,450])for(let i=0;i<3;i++)stripe([[end+dir*k,RV+f*(6+i*3)],[end+dir*(k+22),RV+f*(6+i*3)]],1.6,WHT)}
  }
  const lg=new T.BufferGeometry();lg.setAttribute('position',new T.Float32BufferAttribute(line.p,3));lg.setAttribute('normal',new T.Float32BufferAttribute(line.n,3));lg.setAttribute('color',new T.Float32BufferAttribute(line.c,3));
  const marks=new T.Mesh(lg,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4}));group.add(marks);

  // ---- 材質 ----
  const lattice=document.createElement('canvas');lattice.width=lattice.height=64;{const c=lattice.getContext('2d');c.strokeStyle='#fff';c.lineWidth=7;for(const f of [0,1]){c.beginPath();for(let k=-64;k<=64;k+=32){f?(c.moveTo(k,0),c.lineTo(k+64,64)):(c.moveTo(k+64,0),c.lineTo(k,64))}c.stroke()}}
  const lobby=new T.MeshLambertMaterial({color:0x55656a}),glass=new T.MeshLambertMaterial({color:0x5d8791}),cabin=new T.MeshLambertMaterial({color:0x3d4a50});
  const mats={paint:new T.MeshLambertMaterial({vertexColors:true}),plane:new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),glass,lobby,cabin,
    mesh:new T.MeshLambertMaterial({color:0xe9ecec,transparent:true,opacity:.82,depthWrite:false})};
  let tris=0;
  for(const k in lists){const l=lists[k],g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(l.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(l.n,3));
    if(mats[k].vertexColors)g.setAttribute('color',new T.Float32BufferAttribute(l.c,3));const m=new T.Mesh(g,mats[k]);m.name='稚内空港 '+k;group.add(m);tris+=l.p.length/9}
  document.body.dataset.airport=String(tris);
  let dark=null;
  return {
    blocked(x,z,r=0){
      const a=x-O.x,b=z-O.z,u=a*co-b*si,v=a*si+b*co;
      if(u< -100-r||u>190+r||v< -100-r||v>100+r)return false;
      return solid.some(([p,q,s,t])=>u>p-r&&u<q+r&&v>s-r&&v<t+r);
    },
    update(night){if(night===dark)return;dark=night;lobby.emissive.setHex(night?0xffdfa6:0);lobby.color.setHex(night?0x33302a:0x55656a);glass.emissive.setHex(night?0x3a4a44:0);cabin.emissive.setHex(night?0x20302a:0)},
  };
}
