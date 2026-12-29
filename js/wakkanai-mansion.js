// 大河原侯爵別邸(架空の洋館。利用者の写真を参考に設計)。はじめ稚内公園の近くに建て、丘の上(水色の線)へ丸ごと移し、駐車場のある正面を西の海へ向けた。
// 建物の座標は u = 正面から見て右(南)、y = 上、v = 正面(西)へ。原点は敷地の正面の辺の真ん中。
import * as T from '../lib/three.module.js';
export const mansionPlot=[[-5692.75,2435.25],[-5684.75,2357.25],[-5709.25,2353.75],[-5719,2436.75]];
// 駐車場
export const mansionParking=[[-5720,2439.5],[-5724.25,2439],[-5741.75,2438.5],[-5730.75,2351.5],[-5712.2,2352.8]];
export const mansionLawn=[[-5713.2,2436],[-5718.8,2436.6],[-5709.1,2354],[-5703.5,2354.6]];
const site={x:-5714.1,z:2395.25,yaw:1.4538+Math.PI},GROUND=91;
export const mansionPlace=['大河原侯爵別邸',-5701.7,2395.6,79,25,1.4538];

// 尾根の上をならす: 屋敷は水平な台地、駐車場は海のほうへわずかに下る。まわりへは 85 m かけて自然の斜面につなぐ。
// 海側は、尾根の出っぱりを削るだけで盛らない(正面から海が見えるように)
export function gradeMansion(h){
  for(let j=134;j<=160;j++)for(let i=-363;i<=-348;i++){
    const x=i*16,z=j*16,k=i+600+(j+400)*1201;
    const flat=GROUND-Math.max(0,-5722-x)*.03,sea=x<-5742&&h[k]<flat;
    const d=Math.hypot(Math.max(-5742-x,0,x+5689),Math.max(2352-z,0,z-2440)),t=Math.min(1,Math.max(0,(d-(sea?4:11))/(sea?30:85))),w=1-t*t*(3-2*t);
    h[k]+=(flat-h[k])*w;
  }
}
// もとの場所: 道の行き止まりの先は草地に戻す。移った先: 行き止まりだった道を駐車場の入口まで延ばす
export function endMansionRoad(roads){
  const old=roads.find(r=>r.at(-2)===-46387&&r.at(-1)===-12869);
  if(old){while(old.length>7&&old.at(-1)>-13740)old.length-=2;old.push(-46304,-13712);}
  const lane=roads.find(r=>r[3]===-56016&&r[4]===23418);
  if(lane){
    // 屋敷の北を回って、駐車場の北のはしへ。点をなめらかにつなぐ
    const p=[[-5601.6,2341.8],[-5618,2347],[-5636,2346],[-5656,2338],[-5676,2329.5],[-5696,2327],[-5711,2331],[-5720,2341],[-5721.7,2353]],add=[],at=i=>p[Math.max(0,Math.min(p.length-1,i))];
    for(let i=p.length-2;i>=0;i--)for(let n=4;n>0;n--){
      const t=n/4,a=i?at(i-1):[-5585,2331],b=at(i),c=at(i+1),d=at(i+2);
      for(const k of [0,1])add.push(Math.round(5*(2*b[k]+(c[k]-a[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(3*b[k]-a[k]-3*c[k]+d[k])*t*t*t)));
    }
    lane.splice(3,0,...add);
  }
}
// いっしょに移す小さい家 2 軒 [もとの x, z](0.1 m)
export function moveMansionHouses(houses){
  for(const o of houses)if((o[0]===-46481&&o[1]===-12483)||(o[0]===-47252&&o[1]===-13510)){o[0]=-103530-o[0];o[1]=10680-o[1]}
}

function tile(size,paint){
  const c=document.createElement('canvas');c.width=c.height=size;paint(c.getContext('2d'),size);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;return t;
}
let seed=11;const rnd=()=>(seed=Math.imul(16807,seed)>>>0)/4294967296;

export function mansion(root,height){
  const group=new T.Group();group.name='大河原侯爵別邸';
  const base=GROUND+.02;group.position.set(site.x,base,site.z);group.rotation.y=site.yaw;root.add(group);
  const lists={},put=(name,p,q,n,c)=>{const l=lists[name]??={p:[],u:[],n:[],c:[]};l.p.push(...p);l.u.push(...q);l.n.push(...n);l.c.push(...c)};
  const tint=new T.Color(),A=new T.Vector3(),B=new T.Vector3(),C=new T.Vector3(),N=new T.Vector3(),M=new T.Matrix4(),NM=new T.Matrix3();
  // smooth: 丸い面はなめらかに。scale: 壁や瓦の絵 1 枚の大きさ(m)
  function add(name,geo,x,y,z,{ry=0,color=0xffffff,smooth=false,scale=2.4}={}){
    M.makeRotationY(ry).setPosition(x,y,z);NM.getNormalMatrix(M);tint.set(color);
    const g=geo.index?geo.toNonIndexed():geo,p=g.attributes.position,o=g.attributes.normal;
    for(let i=0;i<p.count;i+=3){
      const t=[A,B,C];t.forEach((v,k)=>v.fromBufferAttribute(p,i+k).applyMatrix4(M));
      N.subVectors(C,B).cross(new T.Vector3().subVectors(A,B));if(N.lengthSq()<1e-10)continue;N.normalize();
      const flat=Math.abs(N.y)>.9,l=Math.hypot(N.x,N.z)||1;
      t.forEach((v,k)=>{
        const n=smooth?new T.Vector3().fromBufferAttribute(o,i+k).applyMatrix3(NM).normalize():N;
        const slope=l<.98&&!flat?1/l:1;
        put(name,[v.x,v.y,v.z],flat?[v.x/scale,v.z/scale]:[(v.x*N.z-v.z*N.x)/l/scale,v.y*slope/scale],[n.x,n.y,n.z],[tint.r,tint.g,tint.b]);
      });
    }
  }
  const box=(name,x,y,z,w,h,d,o)=>add(name,new T.BoxGeometry(w,h,d),x,y,z,o);
  const drum=(name,x,z,r,y0,y1,sides,o={})=>add(name,new T.CylinderGeometry(o.top??r,r,y1-y0,sides,1,o.open??false,o.turn??0),x,(y0+y1)/2,z,o);
  const tri=(name,pts,o={})=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts.flat(),3));g.computeVertexNormals();add(name,g,0,0,0,o)};
  const quad=(name,a,b,c,d,o)=>tri(name,[a,b,c,a,c,d],o);
  const CREAM=0xe2d6bb,SHADE=0xb7a98a,FRAME=0xf3efe4,DARK=0x3c352e,DOME=0x8b8172,RIB=0x6c6457,BRICK=0x8a5a47;

  // 寄棟の屋根
  function hip(x0,x1,z0,z1,eave,ridge,along){
    const run=(along==='x'?z1-z0:x1-x0)/2,k=run*.92;
    const a=along==='x'?[x0+k,ridge,(z0+z1)/2]:[(x0+x1)/2,ridge,z0+k],b=along==='x'?[x1-k,ridge,(z0+z1)/2]:[(x0+x1)/2,ridge,z1-k];
    const p=[[x0,eave,z1],[x1,eave,z1],[x1,eave,z0],[x0,eave,z0]],o={scale:1.9};
    if(along==='x'){quad('roof',p[0],p[1],b,a,o);quad('roof',p[2],p[3],a,b,o);tri('roof',[p[1],p[2],b],o);tri('roof',[p[3],p[0],a],o)}
    else{tri('roof',[p[0],p[1],b],o);tri('roof',[p[2],p[3],a],o);quad('roof',p[1],p[2],a,b,o);quad('roof',p[3],p[0],b,a,o)}
    const l=Math.hypot(b[0]-a[0],b[2]-a[2]);box('trim',(a[0]+b[0])/2,ridge+.05,(a[2]+b[2])/2,along==='x'?l:.35,.28,along==='x'?.35:l,{color:RIB});
  }
  // 窓: 白い枠・ガラス・桟・下枠。ry は窓の向き
  let count=0;
  function win(x,y,z,w,h,{ry=0,cols=2,rows=3,arch=false}={}){
    const c=Math.cos(ry),s=Math.sin(ry),at=(u,d)=>[x+u*c+d*s,z-u*s+d*c],part=(name,u,yy,d,W,H,D,o={})=>{const [a,b]=at(u,d);box(name,a,yy,b,W,H,D,{ry,...o})};
    part('trim',0,y,.08,w+.36,h+.36,.2,{color:CREAM});
    part('trim',0,y,.16,w+.1,h+.1,.12,{color:FRAME});
    if(arch){const [a,b]=at(0,.08);add('trim',new T.CylinderGeometry(w/2+.18,w/2+.18,.2,14,1,false,Math.PI/2,Math.PI).rotateX(Math.PI/2),a,y+h/2,b,{ry,color:CREAM})}
    const lit=[2,5,6,11,17,19,26,31,38,44,53].includes(count++%57)?'lit':'glass';
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++)
      part(lit,w*((i+.5)/cols-.5),y+h*((j+.5)/rows-.5),.215,w/cols-.09,h/rows-.09,.03);
    part('trim',0,y-h/2-.22,.2,w+.6,.16,.42,{color:CREAM});
  }
  const hood=(x,y,z,w,ry=0)=>box('trim',x+.2*Math.sin(ry),y,z+.2*Math.cos(ry),w,.18,.5,{ry,color:CREAM});

  // ---- 本体: 2 階建ての石の壁 ----
  box('stone',0,4.1,-15,72,10.2,18);box('trim',0,-.6,-15,72.7,2.9,18.7,{color:SHADE});
  box('trim',0,5.05,-15,72.35,.3,18.35,{color:CREAM});box('trim',0,9.2,-15,73,.5,19,{color:CREAM});box('trim',0,8.8,-15,72.5,.3,18.5,{color:SHADE});
  hip(-36.9,36.9,-24.9,-5.1,9.45,15.8,'x');
  // 右へ張り出した棟
  box('stone',29.5,4.3,-9.6,17,10.6,16);box('trim',29.5,-.6,-9.6,17.7,2.9,16.7,{color:SHADE});
  box('trim',29.5,5.05,-9.6,17.35,.3,16.35,{color:CREAM});box('trim',29.5,9.75,-9.6,18,.5,17,{color:CREAM});
  hip(20.5,38.5,-19,-1.1,10,16.6,'z');
  // 左の八角の塔
  const tower=(x,z,r,sides,bands,top,turn)=>{
    drum('stone',x,z,r,-1.5,top,sides,{turn});drum('trim',x,z,r+.35,-2,.85,sides,{turn,color:SHADE});
    for(const y of bands){drum('trim',x,z,r+.28,y-.16,y+.16,sides,{turn,color:CREAM});}
    drum('trim',x,z,r+.35,top-.1,top+.25,sides,{turn,color:CREAM});drum('trim',x,z,r+.7,top+.25,top+.6,sides,{turn,color:CREAM});
  };
  const dome=(x,z,r,y,h,ribs)=>{
    add('dome',new T.SphereGeometry(1,32,12,0,Math.PI*2,0,Math.PI/2).scale(r,h,r),x,y,z,{smooth:true,color:DOME});
    for(let i=0;i<ribs;i++){const a=(i+.5)*Math.PI*2/ribs;for(let k=0;k<7;k++){
      const p=k/7*Math.PI/2,q=(k+1)/7*Math.PI/2,r0=Math.cos(p)*r,r1=Math.cos(q)*r,y0=Math.sin(p)*h,y1=Math.sin(q)*h;
      const g=new T.BoxGeometry(.16,Math.hypot(r1-r0,y1-y0)+.05,.14).rotateX(-Math.atan2(r0-r1,y1-y0));
      add('dome',g,x+Math.sin(a)*(r0+r1)/2,y+(y0+y1)/2,z+Math.cos(a)*(r0+r1)/2,{ry:a,color:RIB});}}
  };
  const ax=-35.3,az=-6.3,at8=Math.PI/8;
  tower(ax,az,5.5,8,[5.05,9.35,10.1],14.4,at8);
  dome(ax,az,5.5,15,5.2,8);drum('dome',ax,az,.5,19.9,21,10,{color:RIB,top:.3});drum('dome',ax,az,.09,21,25.2,6,{color:DARK});add('dome',new T.SphereGeometry(.32,10,8),ax,22.3,az,{color:RIB,smooth:true});
  const facet=(5.5*Math.cos(at8));
  for(let k=-3;k<=3;k++){const a=k*Math.PI/4,x=ax+Math.sin(a)*facet,z=az+Math.cos(a)*facet;
    if(k>-4&&k<2){win(x,2.75,z,1.7,2.6,{ry:a});win(x,7.2,z,1.6,2.2,{ry:a});}
    win(x,12,z,1.9,2.3,{ry:a,arch:true,rows:2});hood(x,10.55,z,3.2,a);}
  // 中央右の大きな丸い塔
  const bx=8,bz=-7.7,R=6.7;
  tower(bx,bz,R,24,[5.05,9.35,10.2],15.6,0);
  drum('stone',bx,bz,6.1,15.6,19.6,24);drum('trim',bx,bz,6.4,18.9,19.2,24,{color:CREAM});drum('trim',bx,bz,6.85,19.5,19.95,24,{color:CREAM});
  dome(bx,bz,6.4,19.9,5.6,16);
  drum('stone',bx,bz,1.5,25.2,27.6,12);drum('trim',bx,bz,1.85,27.5,27.85,12,{color:CREAM});add('dome',new T.SphereGeometry(1,20,8,0,Math.PI*2,0,Math.PI/2).scale(1.7,1.7,1.7),bx,27.8,bz,{smooth:true,color:DOME});
  drum('dome',bx,bz,.1,29.3,32.6,6,{color:DARK});add('dome',new T.SphereGeometry(.36,10,8),bx,30.4,bz,{color:RIB,smooth:true});
  for(let k=0;k<6;k++){const a=k*Math.PI/3+.3;win(bx+Math.sin(a)*1.45,26.4,bz+Math.cos(a)*1.45,.5,1.2,{ry:a,cols:1,rows:2})}
  for(let k=-2;k<=2;k++){const a=k*.5,q=[bx+Math.sin(a)*(R-.03),bz+Math.cos(a)*(R-.03)];win(q[0],2.75,q[1],1.75,2.7,{ry:a});win(q[0],7.25,q[1],1.7,2.3,{ry:a});}
  for(let k=0;k<12;k++){const a=k*Math.PI/6;   // 上の階のアーチ窓と柱、いちばん上の小窓
    win(bx+Math.sin(a)*(R-.03),12.6,bz+Math.cos(a)*(R-.03),1.35,2.5,{ry:a,arch:true});
    const c=a+Math.PI/12;drum('trim',bx+Math.sin(c)*(R+.12),bz+Math.cos(c)*(R+.12),.2,10.35,15.5,8,{color:CREAM});
    win(bx+Math.sin(a)*6.07,17.2,bz+Math.cos(a)*6.07,.95,1.5,{ry:a,arch:true,rows:2});}
  // 右奥の小さい塔
  tower(33.5,-20.6,3,12,[9.35],15,0);drum('dome',33.5,-20.6,3.8,15.5,18.2,12,{top:1.5,color:DOME});drum('dome',33.5,-20.6,1.5,18.2,21.5,12,{top:.06,color:DOME});drum('dome',33.5,-20.6,.07,21.3,23.4,6,{color:DARK});
  for(let k=0;k<8;k++){const a=k*Math.PI/4;win(33.5+Math.sin(a)*2.95,12.6,-20.6+Math.cos(a)*2.95,.9,2,{ry:a,arch:true,cols:1})}

  // ---- 窓 ----
  for(const u of [-26.6,-22.4,-18.2,-2.2]){win(u,2.75,-6,2,2.8);win(u,7.2,-6,2,2.3);hood(u,4.5,-6,2.9)}
  for(const u of [-15.4,-12,-8.6])win(u,7.2,-6,1.8,2.3);
  win(17.8,2.75,-6,2.2,2.8);win(17.8,7.2,-6,2.2,2.3);
  for(const u of [24.4,29.5,34.6]){win(u,2.75,-1.6,3.1,2.8,{cols:3});win(u,7.35,-1.6,3.1,2.4,{cols:3});hood(u,4.5,-1.6,4)}
  for(const v of [-4.5,-9,-13.5]){win(38,2.75,v,1.9,2.7,{ry:Math.PI/2});win(38,7.3,v,1.9,2.3,{ry:Math.PI/2})}
  for(const v of [-14.5,-18.2,-21.9]){win(-36,2.75,v,1.9,2.7,{ry:-Math.PI/2});win(-36,7.2,v,1.9,2.3,{ry:-Math.PI/2})}
  for(let u=-32;u<29;u+=5.1){win(u,3.6,-24,1.9,2.1,{ry:Math.PI,rows:2});win(u,7.2,-24,1.9,2.3,{ry:Math.PI})}
  // 屋根窓と煙突
  for(const [u,f] of [[-26,1],[-19.5,1],[-13,1],[-4,1],[17.5,1],[-28,-1],[-14,-1],[0,-1],[14,-1]]){
    const v=-15+f*7.3,ry=f>0?0:Math.PI;box('stone',u,11.7,v-f*1.4,1.9,2.4,2.8);win(u,11.9,v,1.1,1.4,{ry,rows:2});
    const p=(x,y,d)=>[u+x,y,v-f*d];const o={scale:1.9};
    if(f>0){quad('roof',p(-1.3,12.7,-.3),p(0,13.9,-.3),p(0,13.9,4),p(-1.3,12.7,4),o);quad('roof',p(0,13.9,-.3),p(1.3,12.7,-.3),p(1.3,12.7,4),p(0,13.9,4),o)}
    else{quad('roof',p(1.3,12.7,-.3),p(0,13.9,-.3),p(0,13.9,4),p(1.3,12.7,4),o);quad('roof',p(0,13.9,-.3),p(-1.3,12.7,-.3),p(-1.3,12.7,4),p(0,13.9,4),o)}
    tri('stone',f>0?[p(-1,12.6,0),p(1,12.6,0),p(0,13.75,0)]:[p(1,12.6,0),p(-1,12.6,0),p(0,13.75,0)]);
  }
  for(const [u,v] of [[-23,-15],[-7,-15.6],[18.5,-16],[29.5,-14]]){
    box('trim',u,15.6,v,1.5,5.6,2.6,{color:BRICK});box('trim',u,18.5,v,1.9,.35,3,{color:SHADE});
    for(const k of [-.75,0,.75])drum('trim',u,v+k,.27,18.6,19.5,8,{color:0x9c6b52});
  }
  // ---- 玄関: 4 本柱の車寄せと階段 ----
  const px=-12;
  box('trim',px,.25,-4.1,11,1.3,4.6,{color:SHADE});for(let i=0;i<5;i++)box('trim',px,.02+.16*(4-i)-.1,-1.75+i*.33,8.4+i*.35,.5,.36,{color:0xcfc4aa});
  for(const u of [-4.6,-1.6,1.6,4.6]){drum('trim',px+u,-2.4,.36,.9,4.7,14,{color:FRAME,smooth:true,top:.31});box('trim',px+u,1,-2.4,.95,.3,.95,{color:CREAM});box('trim',px+u,4.75,-2.4,.95,.3,.95,{color:CREAM})}
  box('trim',px,5.2,-4,10.9,.7,4.4,{color:CREAM});box('trim',px,5.6,-4,11.4,.2,4.8,{color:SHADE});
  for(let u=-5.2;u<=5.3;u+=.52)box('trim',px+u,6.05,-1.9,.15,.7,.15,{color:FRAME});box('trim',px,6.45,-1.9,11,.14,.3,{color:CREAM});
  for(const f of [-1,1]){for(let v=-5.5;v<-2;v+=.52)box('trim',px+f*5.4,6.05,v,.15,.7,.15,{color:FRAME});box('trim',px+f*5.4,6.45,-3.8,.3,.14,4,{color:CREAM})}
  box('trim',px,2.75,-5.95,3.2,3.7,.25,{color:FRAME});for(const f of [-1,1]){box('trim',px+f*.7,2.4,-5.8,1.3,2.9,.1,{color:0x4a2c1c});box('lit',px+f*.7,2.95,-5.74,.8,1.3,.04)}
  box('lit',px,4.2,-5.8,2.7,.55,.06);for(const u of [-3.6,3.6])win(px+u,2.75,-6,1.4,2.7);
  for(const u of [-1.6,1.6])box('lit',px+u,3.6,-1.95,.26,.42,.26);

  // ---- 蔦: 窓より奥、壁のすぐ手前に貼る [まん中 u, v, 幅, 高さ, 向き, 左右逆] ----
  const F=0,Rt=Math.PI/2,L=-Math.PI/2,Bk=Math.PI,ivy=[
    [-24.6,-6,12.6,10.6,F,0],[-20.4,-6,9,9,F,1],[-3.2,-6,8.2,10.4,F,1],[18,-6,6.6,10.6,F,0],
    [25.6,-1.6,9.4,10.8,F,1],[33.2,-1.6,9.6,11,F,0],[29.6,-1.6,9,9.4,F,1],
    [38,-6,9.6,11.4,Rt,0],[38,-12,10.4,12.6,Rt,1],[36,-21,6,10,Rt,0],
    [-36,-16.5,9.6,10.6,L,0],[-36,-20.6,7,8.6,L,1],[-30,-24,12,10.4,Bk,0],[-19,-24,13,8.4,Bk,1],[-5,-24,12,11,Bk,0],[9,-24,13,9.2,Bk,1],[22,-24,12,11.2,Bk,0]];
  const strip=(points,w,h,flip)=>{   // points: 壁に沿った [x,z,割合]
    for(let i=1;i<points.length;i++){const [a,b,s]=points[i-1],[c,d,t]=points[i],n=new T.Vector3(-(d-b),0,c-a).normalize(),S=flip?1-s:s,U=flip?1-t:t,y=-.4;
      put('ivy',[a,y,b,c,y,d,c,y+h,d,a,y,b,c,y+h,d,a,y+h,b],[S,0,U,0,U,1,S,0,U,1,S,1],Array(6).fill([n.x,n.y,n.z]).flat(),Array(18).fill(1))}
  };
  for(const [u,v,w,h,ry,flip] of ivy){const c=Math.cos(ry),s=Math.sin(ry),o=.07+.01*flip;strip([[u-w/2*c+o*s,v+w/2*s+o*c,0],[u+w/2*c+o*s,v-w/2*s+o*c,1]],w,h,flip)}
  const wrap=(x,z,r,from,to,n,h,flip)=>strip(Array.from({length:n+1},(_,i)=>{const a=from+(to-from)*i/n;return [x+Math.sin(a)*r,z+Math.cos(a)*r,i/n]}),0,h,flip);
  wrap(ax,az,5.62,-5*at8,-at8,2,10,0);wrap(ax,az,5.62,-at8,at8,1,7.4,1);wrap(ax,az,5.63,at8,3*at8,1,9.6,0);wrap(bx,bz,6.79,-Math.PI/2.2,-.05,6,8.4,1);wrap(bx,bz,6.8,.25,Math.PI/2.2,6,11.4,0);

  // ---- 材質 ----
  const stone=tile(256,(c,n)=>{c.fillStyle='#cbbd9e';c.fillRect(0,0,n,n);for(let j=0;j<6;j++)for(let i=-1;i<4;i++){const w=n/3,h=n/6,v=Math.round((rnd()-.5)*20);c.fillStyle=`rgb(${203+v},${189+v},${158+v})`;c.fillRect(i*w+(j%2)*w/2+1,j*h+1,w-2,h-2);if(i===-1&&j%2){c.fillRect((i+3)*w+w/2+1,j*h+1,w-2,h-2)}}});
  const slate=tile(256,(c,n)=>{c.fillStyle='#5b5149';c.fillRect(0,0,n,n);for(let j=0;j<8;j++)for(let i=0;i<9;i++){const w=n/8,h=n/8,v=Math.round((rnd()-.5)*22);c.fillStyle=`rgb(${120+v},${108+v},${96+v})`;c.fillRect(i*w-(j%2)*w/2+1,j*h,w-2,h-3)}});
  const lit=new T.MeshLambertMaterial({color:0x7a7f80}),mats={
    stone:new T.MeshLambertMaterial({map:stone}),roof:new T.MeshLambertMaterial({map:slate,side:T.DoubleSide}),
    trim:new T.MeshLambertMaterial({vertexColors:true}),dome:new T.MeshLambertMaterial({vertexColors:true}),
    glass:new T.MeshLambertMaterial({color:0x4d5f6b}),lit,
    ivy:new T.MeshLambertMaterial({color:0xb4c2ac,transparent:true,depthWrite:false,alphaTest:.01,side:T.DoubleSide,visible:false}),
  };
  new T.TextureLoader().load(new URL('../picture/wakkanai/ivy.webp?v=3',import.meta.url).href,t=>{t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;mats.ivy.map=t;mats.ivy.visible=true;mats.ivy.needsUpdate=true});
  for(const name in lists){
    const l=lists[name],g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(l.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(l.n,3));
    if(mats[name].map||name==='ivy')g.setAttribute('uv',new T.Float32BufferAttribute(l.u,2));
    if(mats[name].vertexColors)g.setAttribute('color',new T.Float32BufferAttribute(l.c,3));
    const m=new T.Mesh(g,mats[name]);m.name='大河原侯爵別邸 '+name;group.add(m);
  }
  document.body.dataset.mansion=Object.entries(lists).map(([k,l])=>k+l.p.length/9).join(' ');

  const c=Math.cos(site.yaw),s=Math.sin(site.yaw),solid=[[0,-15,36.4,9.4],[29.5,-9.6,8.8,8.4],[px,-3.4,5.6,3]],round=[[ax,az,5.8],[bx,bz,7],[33.5,-20.6,3.3]];
  let dark=null;
  return {
    blocked(x,z,r=0){
      if(x< -5725-r||x> -5678+r||z<2348-r||z>2443+r)return false;
      const dx=x-site.x,dz=z-site.z,u=dx*c-dz*s,v=dx*s+dz*c;
      return solid.some(([a,b,w,d])=>Math.abs(u-a)<w+r&&Math.abs(v-b)<d+r)||round.some(([a,b,d])=>Math.hypot(u-a,v-b)<d+r);
    },
    update(night){if(night===dark)return;dark=night;lit.emissive.setHex(night?0xffb45a:0);lit.color.setHex(night?0x2a2016:0x56666f)},
  };
}
