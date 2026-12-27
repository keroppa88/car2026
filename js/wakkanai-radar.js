// 稚内分屯地のドームとタワー(利用者の線・航空写真・写真)。位置は航空写真と測量の建物を重ねて求めた。高さは写真の釣り合いから。
// 正確さよりも、不自然に見えないことを優先(利用者の指示)。座標は m、向きは街の座標のまま。
import * as T from '../lib/three.module.js';
export const radarPlot=[[-5980.75,-4033.75],[-6088.25,-4343.75],[-6281.25,-4625.25],[-6404.25,-4623.25],[-6509.75,-3988.5]];
// 構内の道(まわりを一周する道と、真ん中の道)
const ring=[[-6342.5,-4246.5],[-6354,-4262],[-6364,-4290],[-6372,-4313],[-6387,-4335.6],[-6402,-4358],[-6408,-4376],[-6406,-4396],[-6399.5,-4414],[-6391.9,-4433.4],[-6381.5,-4447],[-6362.3,-4459.9],[-6352.5,-4467.8],[-6345,-4479],[-6336.5,-4487],[-6323.5,-4495]];
const east=[[-6279,-4456.5],[-6269.7,-4454.5],[-6254.4,-4448.5],[-6238,-4428.4],[-6221.6,-4410.1],[-6205.7,-4390],[-6200.5,-4376],[-6200.8,-4360],[-6209,-4352],[-6234.8,-4351],[-6262,-4350.7],[-6292.9,-4350.5],[-6318,-4350],[-6341,-4349.6]];
const mid=[[-6292.9,-4350.5],[-6292.4,-4372],[-6291.6,-4396],[-6291.5,-4413]];
export const radarGround=[[-6293,-4346],[-6372,-4313],...ring.slice(4),[-6310,-4504],[-6279,-4499],...east.slice(0,9)];
// 舗装(明るさ, 四角形)
export const radarPaving=[
  [.6,[[-6341,-4351.5],[-6294.9,-4352.4],[-6294.4,-4377],[-6341,-4376]]],
  [.6,[[-6322.5,-4495.5],[-6317.5,-4479],[-6299.5,-4484.5],[-6310,-4502]]],
  [.6,[[-6342,-4452],[-6357,-4442],[-6360,-4457],[-6351,-4466]]],
  [.66,[[-6293.6,-4411],[-6319.5,-4410.5],[-6321,-4429.5],[-6291.5,-4432]]],
];
function curve(p){
  const out=[],at=i=>p[Math.max(0,Math.min(p.length-1,i))];
  for(let i=0;i<p.length-1;i++)for(let n=0;n<4;n++){
    const t=n/4,a=at(i-1),b=at(i),c=at(i+1),d=at(i+2);
    for(const k of [0,1])out.push(Math.round(5*(2*b[k]+(c[k]-a[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(3*b[k]-a[k]-3*c[k]+d[k])*t*t*t)));
  }
  return [...out,...p.at(-1).map(v=>Math.round(v*10))];
}
export function radarRoads(roads){
  const old=roads.find(r=>r[3]===-62637&&r[4]===-43724);
  if(old)old.splice(3,old.length,...curve(east));
  roads.push([40,0,'',...curve(ring)],[40,0,'',...curve(mid)]);
}
// 四角い家で代用していたドームや塔(0.1 m の座標)
export const radarHouses=new Set(['-63051,-43949','-62921,-44620','-63583,-43929','-63390,-44406','-63879,-43962','-62430,-43712','-62235,-43881','-62433,-44125','-62627,-44388','-62896,-44889',
  '-59420,-27683','-59640,-27589','-59186,-27869','-59151,-28057']);   // 下の行は山頂

// 大きなドーム: x, z, 半径
const domes=[[-6387.9,-4396.2,7.3],[-6339,-4440.6,7.8],[-6243.3,-4412.5,7.5],[-6223.5,-4388.1,7.4],[-6262.7,-4438.8,5.2]];
// 建物にのったドーム: x, z, 半径, 建物の幅, 奥行, 高さ, 向き
const topped=[[-6329.5,-4475,5.3,10.6,12.4,7.2,.55],[-6317.7,-4461,4,8.4,9,5.6,.55],[-6372,-4438,5.3,10.6,12.4,7.2,.46],[-6361,-4421.8,5.3,10.6,12,6.8,.46],[-6281.5,-4423,5.4,11,12,7,.12],[-6220.5,-4368,4.2,8.6,9.4,6,.05]];
// 渡り廊下(折れ線)
const halls=[
  [[-6347.5,-4338.8],[-6346.4,-4408.4],[-6331.7,-4422.9],[-6321.8,-4437.8],[-6270.6,-4438.8],[-6271.4,-4360.8],[-6225,-4361.4]],
  [[-6346.4,-4408.4],[-6369.3,-4407.5],[-6382.5,-4399.5]],
  [[-6321.8,-4437.8],[-6322.4,-4449],[-6319.5,-4457]],
  [[-6271.2,-4375.9],[-6249,-4375.9]],[[-6271,-4387],[-6229,-4387.4]],[[-6270.8,-4415.3],[-6249,-4414.5]],[[-6270.6,-4438.8],[-6266,-4438.8]],
  [[-6312.7,-4438],[-6312,-4447],[-6306.2,-4458.3],[-6295,-4479.5]],[[-6307,-4457],[-6301.9,-4453.1],[-6293,-4459.7]],
  [[-6346.6,-4393],[-6334,-4392]],[[-6367.9,-4407.6],[-6366,-4417]],[[-6326.8,-4430.4],[-6334.5,-4436]],
];
const walls=[[-6333.9,-4467.6,-6341,-4479.6],[-6376.8,-4430.4,-6382.8,-4442.6]];   // 建物の横の低い塀
const HALL=3.4;

export function radarBase(root,height){
  const P=[],N=[],C=[],M=new T.Matrix4(),NM=new T.Matrix3(),V=new T.Vector3(),tint=new T.Color(),part=new T.Color();
  let seed=77;const rnd=()=>(seed=Math.imul(16807,seed)>>>0)/4294967296;
  function add(geo,x,y,z,color,rx=0,ry=0,rz=0,vary=0){
    M.makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ')).setPosition(x,y,z);NM.getNormalMatrix(M);tint.set(color);
    const g=geo.index?geo.toNonIndexed():geo,p=g.attributes.position,n=g.attributes.normal;
    for(let i=0;i<p.count;i++){
      if(i%3===0)part.copy(tint).multiplyScalar(1+(rnd()-.5)*vary);
      V.fromBufferAttribute(p,i).applyMatrix4(M);P.push(V.x,V.y,V.z);V.fromBufferAttribute(n,i).applyMatrix3(NM).normalize();N.push(V.x,V.y,V.z);C.push(part.r,part.g,part.b);
    }
  }
  const box=(x,y,z,w,h,d,color,ry=0)=>add(new T.BoxGeometry(w,h,d),x,y,z,color,0,ry);
  const drum=(x,y,z,r,h,color,r2=r,n=36)=>add(new T.CylinderGeometry(r2,r,h,n),x,y+h/2,z,color);
  // 2 点をむすぶ棒
  const bar=(a,b,t,color)=>{const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],l=Math.hypot(dx,dz);add(new T.BoxGeometry(t,t,Math.hypot(l,dy)),(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,color,-Math.atan2(dy,l),Math.atan2(dx,dz))};
  const SHELL=0x94b3ad,TEAL=0x7a9c96,DEEP=0x5f807b,GREEN=0x6c887e,ROOF=0xabb5b0,STEEL=0x64807c,DARK=0x35423f,BASE=0x9a9b95;
  const solids=[],round=[];
  // 三角の板を組んだ丸いドーム。面の向きを少しだけ残して、つぎ目が見えるように
  function shell(x,y,z,r,low,color){
    const g=new T.IcosahedronGeometry(r,5),p=g.attributes.position,keep=[],nor=[],a=[0,1,2].map(()=>new T.Vector3()),f=new T.Vector3();
    for(let i=0;i<p.count;i+=3){
      a.forEach((v,k)=>v.fromBufferAttribute(p,i+k));if(a.every(v=>v.y<low))continue;
      f.copy(a[0]).add(a[1]).add(a[2]).normalize();
      for(const v of a){keep.push(v.x,v.y,v.z);const n=v.clone().normalize().lerp(f,.55).normalize();nor.push(n.x,n.y,n.z)}
    }
    const o=new T.BufferGeometry();o.setAttribute('position',new T.Float32BufferAttribute(keep,3));o.setAttribute('normal',new T.Float32BufferAttribute(nor,3));
    add(o,x,y,z,color,0,.4,0,.05);
  }
  const low=(x,z,r)=>Math.min(...[0,1,2,3,4,5,6,7].map(i=>height(x+Math.cos(i*.785)*r,z+Math.sin(i*.785)*r)));
  for(const [x,z,r] of domes){
    const y=height(x,z),b=low(x,z,r);
    drum(x,b-.5,z,r*.8,y-b+1.7,BASE);shell(x,y+r*.82,z,r,-r*.8,SHELL);round.push([x,z,r*.9]);
  }
  for(const [x,z,r,w,d,h,a] of topped){
    const y=height(x,z),b=low(x,z,w*.7)-.5,c=Math.cos(a),s=Math.sin(a),at=(u,v)=>[x+u*c+v*s,z-u*s+v*c];
    box(x,(b+y+h)/2,z,w,y+h-b,d,GREEN,a);box(x,y+h+.12,z,w+.7,.3,d+.7,ROOF,a);
    drum(x,y+h+.2,z,r*.86,.7,DEEP);shell(x,y+h+.7+r*.5,z,r,-r*.52,SHELL);
    // 屋上の手すり
    const e=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>at(i*(w/2+.2),j*(d/2+.2)));
    e.forEach((p,i)=>{const q=e[(i+1)%4];for(const k of [.7,1.2])bar([p[0],y+h+k,p[1]],[q[0],y+h+k,q[1]],.06,STEEL);for(let t=0;t<1;t+=.2)box(p[0]+(q[0]-p[0])*t,y+h+.7,p[1]+(q[1]-p[1])*t,.07,1.1,.07,STEEL)});
    // 扉と小窓
    const [p,q]=at(-w*.22,d/2+.02);box(p,y+1.15,q,1.7,2.5,.1,DARK,a);
    for(const v of [-.25,.25]){const [i,j]=at(w/2+.02,d*v);box(i,y+h*.66,j,.1,.9,1.3,DARK,a)}
    solids.push([x,z,w/2,d/2,c,s]);
  }
  // 渡り廊下: 屋根は地面の傾きにそって、折れ目どうしをつなぐ
  for(const line of halls)for(let i=1;i<line.length;i++){
    let [a,b]=line[i-1],[c,d]=line[i];const l=Math.hypot(c-a,d-b),ux=(c-a)/l,uz=(d-b)/l,ya=height(a,b)+HALL,yb=height(c,d)+HALL,ry=Math.atan2(ux,uz),tilt=-Math.atan2(yb-ya,l),mx=(a+c)/2,mz=(b+d)/2,my=(ya+yb)/2,long=Math.hypot(l,yb-ya);
    add(new T.BoxGeometry(2.9,5,long+2.9),mx,my-2.5,mz,GREEN,tilt,ry);
    add(new T.BoxGeometry(3.4,.22,long+3.4),mx,my+.1,mz,ROOF,tilt,ry);
    for(let t=4;t<l-3;t+=6)for(const f of [-1,1])box(a+ux*t-uz*f*1.46,ya+(yb-ya)*t/l-1.15,b+uz*t+ux*f*1.46,.08,.75,1.2,DARK,ry);
    solids.push([mx,mz,1.45,l/2+1.45,Math.cos(ry),Math.sin(ry)]);
  }
  for(const [a,b,c,d] of walls){const y=Math.min(height(a,b),height(c,d)),ry=Math.atan2(c-a,d-b),l=Math.hypot(c-a,d-b);box((a+c)/2,y+1,(b+d)/2,.4,3.4,l,0xc4c8c1,ry);solids.push([(a+c)/2,(b+d)/2,.2,l/2,Math.cos(ry),Math.sin(ry)])}
  // 鉄骨の塔に、円筒の頭
  function tower(x,z,half,deck,r,head){
    const y=height(x,z),b=low(x,z,half*1.4),n=Math.round(deck/5),s=[[-1,-1],[1,-1],[1,1],[-1,1]],q=(k,t)=>[x+s[k%4][0]*half*(1-.1*t),y+deck*t,z+s[k%4][1]*half*(1-.1*t)];
    for(let k=0;k<4;k++){
      const f=q(k,0);box(f[0],(b+y)/2,f[2],1.6,y-b+1.4,1.6,BASE);bar(f,q(k,1),.5,STEEL);
      for(let i=0;i<n;i++){bar(q(k,(i+1)/n),q(k+1,(i+1)/n),.24,STEEL);bar(q(k,i/n),q(k+1,(i+1)/n),.2,STEEL);bar(q(k+1,i/n),q(k,(i+1)/n),.2,STEEL)}
    }
    drum(x,b-.5,z,half*.42,deck+y-b+.6,TEAL,half*.42,20);   // 真ん中の筒
    const t=y+deck;
    drum(x,t-.5,z,r*1.32,.5,STEEL);for(const k of [.55,1.1])add(new T.TorusGeometry(r*1.3,.05,4,36),x,t+k,z,STEEL,Math.PI/2);
    for(let i=0;i<24;i++)box(x+Math.cos(i*.2618)*r*1.3,t+.5,z+Math.sin(i*.2618)*r*1.3,.08,1.1,.08,STEEL);
    drum(x,t,z,r,head*.48,TEAL);drum(x,t+head*.48,z,r*1.07,.45,DEEP);drum(x,t+head*.48+.45,z,r*.95,head*.52-.45,SHELL);drum(x,t+head-.05,z,r*1.02,.35,DEEP);
    drum(x,t+head+.3,z,r*1.02,r*.2,ROOF,r*.12);drum(x,t+head+.3+r*.2,z,.09,2.4,STEEL,.05,6);
    box(x,y+1.6,z,half*1.1,3.6,half*1.1,GREEN);
    solids.push([x,z,half*.55,half*.55,1,0]);for(let k=0;k<4;k++){const f=q(k,0);round.push([f[0],f[2],.8])}
  }
  tower(-6328,-4391.5,5.6,28,6,10);tower(-6243,-4371,5.6,21,7,8);
  // 段になった丸い塔。てっぺんに小さなドーム
  {
    const x=-6289.6,z=-4488.9,y=height(x,z),b=low(x,z,9);
    drum(x,b-.5,z,8.7,y-b+6,TEAL);drum(x,y+5.4,z,8.95,.4,ROOF);drum(x,y+5.8,z,5.9,4.6,TEAL);drum(x,y+10.3,z,6.15,.35,ROOF);drum(x,y+10.6,z,3.4,1.6,SHELL);drum(x,y+12.1,z,3.6,.25,DEEP);
    drum(x,y+12.3,z,2.2,1.3,SHELL);shell(x,y+13.6,z,2.45,-.6,TEAL);
    for(const [r,k] of [[8.7,6.7],[5.9,11.5]]){add(new T.TorusGeometry(r,.05,4,36),x,y+k,z,STEEL,Math.PI/2);for(let i=0;i<20;i++)box(x+Math.cos(i*.314)*r,y+k-.45,z+Math.sin(i*.314)*r,.07,.95,.07,STEEL)}
    round.push([x,z,8.8]);
  }
  // 廊下の先の四角い塔とアンテナ
  {
    const x=-6291,z=-4462.5,y=height(x,z);
    box(x,y+5.6,z,5.6,13.2,5.6,TEAL,.35);box(x,y+12.3,z,6,.35,6,ROOF,.35);
    box(x-1.4,y+15,z,.14,5.4,.14,STEEL);for(const s of [-1,1])bar([x+1.3,y+12.4,z],[x+1.3+s*1.3,y+14.6,z],.12,STEEL);bar([x-.2,y+14.6,z],[x+2.8,y+14.6,z],.1,STEEL);
    solids.push([x,z,2.8,2.8,Math.cos(.35),Math.sin(.35)]);
  }
  const flush=(name,side)=>{
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(P,3));geo.setAttribute('normal',new T.Float32BufferAttribute(N,3));geo.setAttribute('color',new T.Float32BufferAttribute(C,3));
    const mesh=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side}));mesh.name=name;root.add(mesh);P.length=N.length=C.length=0;
  };
  flush('稚内分屯地',T.FrontSide);
  // 山頂: 大きなドームと、緑の屋根の建物(地図の建物の場所)。パラボラ 2 基と鉄塔は写真を見て尾根に置いた
  const CREAM=0xc0bba6;
  {
    const x=-5942,z=-2768.3,r=10,y=Math.max(height(x,z),low(x,z,9)),b=low(x,z,13);
    drum(x,b-1,z,10.4,y-b+3.6,CREAM);drum(x,y+2.5,z,10.9,.35,ROOF);drum(x,y+2.8,z,8.6,1,DEEP);shell(x,y+3.4+r*.62,z,r,-r*.66,SHELL);drum(x,y+3.2+r*1.62,z,.08,2.2,STEEL,.05,6);
    add(new T.TorusGeometry(10.7,.05,4,40),x,y+3.9,z,STEEL,Math.PI/2);for(let i=0;i<30;i++)box(x+Math.cos(i*.2094)*10.7,y+3.35,z+Math.sin(i*.2094)*10.7,.07,1.1,.07,STEEL);
    round.push([x,z,10.5]);
  }
  for(const [x,z,w,d,a,h] of [[-5964,-2758.9,47.9,12.1,2.55,4.6],[-5918.6,-2786.9,34.7,24.9,-.59,4.2]]){
    const c=Math.cos(a),s=Math.sin(a),at=(u,v)=>[x+u*c+v*s,z-u*s+v*c],hs=[-1,0,1].flatMap(i=>[-1,0,1].map(j=>height(...at(i*w/2,j*d/2)))),y=Math.max(...hs),b=Math.min(...hs)-1;
    box(x,(b+y+h)/2,z,w,y+h-b,d,CREAM,a);
    const g=new T.ExtrudeGeometry(new T.Shape([[-d/2-.5,0],[d/2+.5,0],[0,d*.17]].map(p=>new T.Vector2(...p))),{depth:w+1,bevelEnabled:false});g.translate(0,0,-w/2-.5);add(g,x,y+h,z,TEAL,0,a+Math.PI/2);
    for(let u=-w/2+3;u<w/2-2;u+=4.5)for(const f of [-1,1]){const [i,j]=at(u,f*(d/2+.02));box(i,y+h*.6,j,1.8,1.1,.1,DARK,a)}
    solids.push([x,z,w/2,d/2,c,s]);
  }
  // パラボラ: 北(街と海のほう)を向く。前へ張り出した腕の先に受信部
  for(const [x,z,yaw] of [[-5990,-2706,Math.PI-.12],[-6026,-2676,Math.PI-.12]]){
    const R=9,y=height(x,z),b=low(x,z,7),c=Math.cos(yaw),s=Math.sin(yaw),mid=y+R+1.6,at=(u,h,v)=>[x+u*c+v*s,h,z-u*s+v*c],GREY=0x767c80;
    const prof=[];for(let i=0;i<=8;i++){const q=i/8*R;prof.push(new T.Vector2(q,q*q/(4*7)))}
    add(new T.LatheGeometry(prof,24),...at(0,mid,0),GREY,Math.PI/2-.06,yaw);
    const rim=R*R/28;
    for(let i=0;i<24;i++){const p=i*.2618,q=p+.2618;bar(at(Math.cos(p)*R,mid+Math.sin(p)*R,rim),at(Math.cos(q)*R,mid+Math.sin(q)*R,rim),.16,0x5d6366)}
    bar(at(0,mid-R*.97,rim-.2),at(0,mid-.6,8),.32,0x5d6366);bar(at(3.6,mid-.9,.5),at(0,mid-.6,8),.16,0xb4b8b8);
    add(new T.SphereGeometry(.85,14,10),...at(0,mid-.4,8.1),0xb59a58);
    // 裏の骨組み
    const foot=[[-5,-1.2],[5,-1.2],[-5,-8],[5,-8]].map(([u,v])=>{const p=at(u,0,v);p[1]=height(p[0],p[2])-.3;box(p[0],p[1]-.2,p[2],1.3,1.8,1.3,BASE);round.push([p[0],p[2],.8]);return p});
    const top=[[-5,3],[5,3]].map(([u,h])=>at(u,mid+h,.2)),low2=[[-5,-4],[5,-4]].map(([u,h])=>at(u,mid+h,.1));
    for(const k of [0,1]){bar(foot[k],top[k],.28,STEEL);bar(foot[k+2],top[k],.28,STEEL);bar(foot[k+2],low2[k],.2,STEEL);const m=[0,1,2].map(i=>(foot[k+2][i]+top[k][i])/2);bar(foot[k],m,.18,STEEL);bar(low2[k],m,.18,STEEL)}
    bar(top[0],top[1],.24,STEEL);bar(foot[2],top[1],.18,STEEL);bar(foot[3],top[0],.18,STEEL);bar(low2[0],low2[1],.24,STEEL);bar(foot[0],low2[1],.18,STEEL);bar(foot[1],low2[0],.18,STEEL);
    round.push([x,z,1]);
  }
  // 細い鉄塔 2 本
  for(const [x,z,h,half] of [[-6052,-2654,19,1.7],[-6074,-2640,22,.9]]){
    const y=height(x,z),n=Math.round(h/(half*2.2)),s=[[-1,-1],[1,-1],[1,1],[-1,1]],q=(k,t)=>[x+s[k%4][0]*half*(1-.65*t),y-.6+h*t,z+s[k%4][1]*half*(1-.65*t)];
    for(let k=0;k<4;k++){bar(q(k,0),q(k,1),.16,STEEL);for(let i=0;i<n;i++){bar(q(k,(i+1)/n),q(k+1,(i+1)/n),.09,STEEL);bar(i%2?q(k,i/n):q(k+1,i/n),i%2?q(k+1,(i+1)/n):q(k,(i+1)/n),.09,STEEL)}}
    if(half>1){drum(x,y+h-.7,z,1.9,.25,STEEL);for(let i=0;i<8;i++)box(x+Math.cos(i*.785)*1.8,y+h+.3,z+Math.sin(i*.785)*1.8,.14,2,.14,STEEL)}
    drum(x,y+h-.6,z,.05,2.6,STEEL,.03,6);round.push([x,z,half]);
  }
  flush('稚内分屯地の山頂',T.DoubleSide);   // 1 つにまとめる(背が高い物は遠くからも描かれる)
  return (x,z,r=0)=>{
    if(!(x>-6400-r&&x<-6200+r&&z>-4505-r&&z<-4330+r||x>-6080-r&&x<-5890+r&&z>-2815-r&&z<-2630+r))return false;
    return round.some(([a,b,d])=>Math.hypot(x-a,z-b)<d+r)||solids.some(([a,b,w,d,c,s])=>{const i=x-a,j=z-b;return Math.abs(i*c-j*s)<w+r&&Math.abs(i*s+j*c)<d+r});
  };
}
