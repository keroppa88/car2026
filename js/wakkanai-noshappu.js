// 稚内 ノシャップ岬(利用者の線と写真、2026-12-29): 土産物店、食堂、公園のイルカの像とトイレ、水族館、灯台。海になっていた岸壁のすみの埋め立て。
// 座標の決まり: 面(face)は「外から見て右が u、上が y、手前が v」
import * as T from '../lib/three.module.js';

// ---- 利用者の線 ----
export const SHOP=[[-6702,-5422.5],[-6704.25,-5365],[-6679.75,-5365],[-6676.75,-5420.25]];
export const DINER=[[-6675.5,-5399],[-6665.25,-5410],[-6646.75,-5395.5],[-6655.75,-5385.5]];
export const DOLPHIN=[[-6778.75,-5400.75],[-6760,-5398.75],[-6756,-5410.75],[-6771.75,-5410.5]];
export const TOILET=[[-6745,-5393],[-6726,-5389.25],[-6720,-5404],[-6738,-5410.25]];
export const AQUA=[[-6679,-5463.25],[-6659.75,-5449.5],[-6623.5,-5415.5],[-6589,-5458.25],[-6637.75,-5494.25],[-6657,-5504.5],[-6683.25,-5468]];
export const LIGHT=[[-6651.25,-5503.25],[-6638,-5490.75],[-6615.5,-5513.5],[-6633,-5524.25]];
export const PARK=[[-6792,-5393.5],[-6788.75,-5409.75],[-6727.75,-5425.25],[-6710.5,-5417.75],[-6719.25,-5379.25],[-6726.25,-5381]];
export const VAULT=[[-6605.75,-5486],[-6586.25,-5483.25],[-6573,-5511.25],[-6593.25,-5515]];
// 水族館の入口の前庭: 塀(赤い線)と青い屋根から、水族館の敷地まで
export const FORE=[[-6671.4,-5429.9],[-6640.6,-5405.6],[-6634.6,-5412.6],[-6623.9,-5415.9],[-6659.75,-5449.5],[-6661.2,-5442.6]];
// 塀の西の駐車場(写真)
export const SIDE=[[-6671.7,-5429.7],[-6690.9,-5444.4],[-6682.2,-5462.6],[-6679,-5463.25],[-6659.75,-5449.5],[-6661.2,-5442.6]];
const PLOTS=[SHOP,DINER,AQUA,LIGHT,PARK,VAULT,FORE,SIDE];
// 作り直すので外す、四角い代用の家
export const noshappuHouses=new Set(['-66888,-53938','-66583,-53977','-67306,-53983','-66576,-54721','-66255,-54564','-66545,-54538','-66096,-54725','-66346,-55062','-65906,-55018','-66633,-54336']);
export const noshappuPlaces=[['あきかわ屋',-6688.8,-5393.8,41.5,15.8,-1.51],['ノシャップ食堂',-6658.3,-5397.7,18.8,8.3,-2.48],['恵山泊漁港公園',-6752,-5402,60,24,0],
  ['ノシャップ寒流水族館',-6654,-5476,30,22,2.25],['稚内市青少年科学館',-6625.5,-5456.4,47.8,32.2,.69],['南極越冬隊資料展示コーナー',-6590.6,-5500.6,25,13,1.97],['稚内灯台',-6634,-5505,20,12,2.42]];
const within=(x,z,p)=>{let hit=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const [a,b]=p[i],[c,d]=p[j];if((b>z)!==(d>z)&&x<a+(c-a)*(z-b)/(d-b))hit=!hit}return hit};
// 木・駐車の車・電柱などを置かない所
export const noshappuPlot=(x,z)=>x>-6795&&x<-6570&&z>-5527&&z<-5362&&PLOTS.some(p=>within(x,z,p));

// 舗装: [色, 形]。あとに書いたものが上
const asphalt=0x6b6e72,lawn=0x7f9457,tile=0xc3bdb8,apron=0x8f9192;
export const noshappuPaving=[[asphalt,SHOP],[0x86857f,DINER],[asphalt,AQUA],[asphalt,FORE],[asphalt,SIDE],[0x7c7f80,LIGHT],[0x84857f,VAULT],[tile,PARK]];
// 芝: 公園の 3 か所と、科学館の前
export const noshappuLawns=[
  [[-6755.5,-5414.6],[-6745,-5417.4],[-6746,-5411.8]],
  [[-6737.6,-5419.9],[-6727.4,-5422.6],[-6713.4,-5416.4],[-6716.4,-5403.4],[-6721,-5408],[-6733,-5412.6]],
  [[-6717.4,-5399.4],[-6721.4,-5382],[-6727,-5383.2],[-6725.6,-5389.4],[-6720.6,-5397.4]],
  [[-6659,-5449.9],[-6624,-5416.9],[-6628.4,-5422.6],[-6655,-5447.2]].map(([x,z],i)=>i>1?[x+2.4,z-2.9]:[x+.5,z-.6]),
];

// 海になっていた岸壁のすみ(赤い線)を陸にする。岸壁の線の角を、防波堤の内側まで動かす
export function fillQuay(quay){
  const old=quay.edge[93],end=quay.edge[94];if(!old||Math.hypot(old[0]+6790.168,old[1]+5402.761)>.1||Math.hypot(end[0]+6781,end[1]+5368)>.1)return;
  const corner=[-6791.88,-5370.2],tri=[...old,...end,...corner];
  quay.edge=quay.edge.slice();quay.water=quay.water.slice();quay.edge[93]=corner;quay.water[93]=corner;
  quay.land=[...quay.land,...tri];
}

// 塀の西の池(写真では駐車場)をなくす。h = 地面の高さ
export function drainPond(water,h){
  const box=(x,z)=>x>-6690&&x<-6620&&z>-5480&&z<-5420,node=k=>[(k%1201-600)*16,(Math.floor(k/1201)-400)*16],cells=[],levels=[];
  Array.from(water.cells).forEach((k,i)=>{if(box(...node(k)))h[k]=1.8;else{cells.push(k);levels.push(water.levels[i])}});
  water.cells=cells;water.levels=levels;water.banks=water.banks.filter(([k])=>{const [x,z]=node(k);return !box(x+8,z+8)});
  for(const t of water.tiles){
    const [x,z,xy,f]=t;if(x>-6600||x<-7800||z>-5400||z<-6600)continue;const keep=[];
    for(let i=0;i<f.length;i+=3){let u=0,v=0;for(let j=0;j<3;j++){u+=xy[2*f[i+j]]/300;v+=xy[2*f[i+j]+1]/300}if(!box(x+u,z+v))keep.push(f[i],f[i+1],f[i+2])}
    if(keep.length<f.length)t[3]=keep;
  }
}
// 前からある駐車場のうち、新しい敷地と重なる 3 つは、重ならない所だけにする
const RELOT={"-6743.7,-5361.8":[[[-6743.7,-5361.8],[-6717.5,-5355.4],[-6714.9,-5384.0],[-6717.97,-5384.8],[-6719.23,-5379.23],[-6726.4,-5380.88],[-6737.72,-5383.05]]],"-6630,-5520.4":[[[-6603.3,-5524.0],[-6614.2,-5526.7],[-6623.3,-5526.1],[-6628.61,-5521.58],[-6615.47,-5513.5],[-6620.09,-5508.83],[-6619.8,-5508.5],[-6623.19,-5505.7],[-6625.18,-5503.68],[-6626.8,-5499.1],[-6604.12,-5489.83],[-6593.26,-5515.02],[-6593.25,-5515.02],[-6591.6,-5519.2]]],"-6706.8,-5368.3":[[[-6706.8,-5368.3],[-6707.3,-5340.4],[-6701.9,-5325.8],[-6678.4,-5325.3],[-6676.4,-5367.1],[-6679.61,-5367.23],[-6679.73,-5364.98],[-6704.27,-5364.98],[-6704.14,-5368.2]]]};
export const noshappuLots=lots=>lots.flatMap(l=>RELOT[l[0].join(',')]||[l]);

function canvas(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const m=new T.CanvasTexture(c);m.colorSpace=T.SRGBColorSpace;m.anisotropy=8;return m}
const SANS='"Hiragino Sans","Noto Sans CJK JP","Noto Sans JP","Yu Gothic",Meiryo,sans-serif';
function text(c,s,x,y,size,color,{weight=800,wide=0,align='center',vertical=false,edge}={}){
  c.font=`${weight} ${size}px ${SANS}`;c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;
  const put=(t,a,b)=>{if(edge){c.lineJoin='round';c.lineWidth=size*.16;c.strokeStyle=edge;c.strokeText(t,a,b)}c.fillText(t,a,b)};
  if(vertical)[...s].forEach((t,i)=>put(t==='ー'?'丨':t,x,y+i*size*1.04));
  else if(wide)c.fillText(s,x,y,wide);else put(s,x,y);
}

export function noshappu(root,height){
  const all=new T.Group();all.name='ノシャップ岬';root.add(all);
  const solids=[],lamps=[];   // 当たり判定 [x, z, 右向き, 半幅, 半奥行]、夜に光る材質
  const base=pts=>Math.max(...pts.map(([x,z])=>height(x,z)));
  // ---- 1 棟ぶんの形をためる入れ物 ----
  function maker(name){
    const P=[],N=[],C=[],M=new T.Matrix4(),NM=new T.Matrix3(),V=new T.Vector3(),tint=new T.Color(),glass=[];
    function push(geo,m,color,out){
      NM.getNormalMatrix(m);tint.set(color);const g=geo.index?geo.toNonIndexed():geo,p=g.attributes.position,n=g.attributes.normal,[a,b,c]=out||[P,N,C];
      for(let i=0;i<p.count;i++){V.fromBufferAttribute(p,i).applyMatrix4(m);a.push(V.x,V.y,V.z);V.fromBufferAttribute(n,i).applyMatrix3(NM).normalize();b.push(V.x,V.y,V.z);c.push(tint.r,tint.g,tint.b)}
    }
    // 面: 世界の点 (x, z) と、外向きの向き (vx, vz)
    function face(x,z,vx,vz,y0){
      const l=Math.hypot(vx,vz),yaw=Math.atan2(vx/l,vz/l),F=new T.Matrix4().makeRotationY(yaw).setPosition(x,y0,z),L=new T.Matrix4();
      const at=(u,v)=>[x+u*vz/l+v*vx/l,z-u*vx/l+v*vz/l];
      const f={yaw,at,y0,
        geo(g,u,y,v,color,rx=0,ry=0,rz=0){L.makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ')).setPosition(u,y,v);push(g,M.multiplyMatrices(F,L),color)},
        box(u,y,v,w,h,d,color,rx,ry,rz){f.geo(new T.BoxGeometry(w,h,d),u,y,v,color,rx,ry,rz)},   // y は中心
        wall(u,y,v,w,h,d,color){f.box(u,y+h/2,v,w,h,d,color)},                                   // y は下
        window(u,y,v,w,h,cols=1,rows=1,frame=0xc9ccce,lit=false){   // y は下。枠とガラス
          f.box(u,y+h/2,v+.03,w+.12,h+.12,.1,frame);
          for(let i=0;i<cols;i++)for(let j=0;j<rows;j++)glass.push([f,u+w*((i+.5)/cols-.5),y+h*((j+.5)/rows),v+.1,w/cols-.09,h/rows-.09,lit]);
        },
        sign(map,u,y,v,w,h,{glow=0,clear=false,double=false,rx=0}={}){   // 絵の板。y は中心
          const m=new T.MeshLambertMaterial({map,transparent:clear,alphaTest:clear?.35:0,side:double?T.DoubleSide:T.FrontSide});if(glow){m.emissiveMap=map;lamps.push([m,0xffffff,glow])}
          const o=new T.Mesh(new T.PlaneGeometry(w,h),m),[a,b]=at(u,v);o.position.set(a,y0+y,b);o.rotation.set(rx,yaw,0,'YXZ');all.add(o);return o;
        },
        block(u,v,w,d){const [a,b]=at(u,v);solids.push([a,b,yaw,w/2,d/2])},
        turn(u,v,du,dv){const [a,b]=at(u,v);return face(a,b,(du*vz+dv*vx)/l,(-du*vx+dv*vz)/l,y0)},   // 面の中の点から、別の向きの面
      };
      return f;
    }
    function mesh(p,n,c,mat,label){if(!p.length)return;const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));if(c)g.setAttribute('color',new T.Float32BufferAttribute(c,3));const o=new T.Mesh(g,mat);o.name=label;all.add(o);return o}
    function finish(mat){
      mesh(P,N,C,mat||new T.MeshLambertMaterial({vertexColors:true}),name);
      for(const on of [false,true]){
        const a=[],b=[],c=[];for(const [f,u,y,v,w,h,lit] of glass){if(lit!==on)continue;const L=new T.Matrix4().makeRotationY(f.yaw),[x,z]=f.at(u,v);L.setPosition(x,f.y0+y,z);push(new T.PlaneGeometry(w,h),L,(Math.round(u*7+y*3)&3)?0x54687a:0x6d8496,[a,b,c])}
        const m=new T.MeshPhongMaterial({vertexColors:true,shininess:70,specular:0x8fa3b0});if(on)lamps.push([m,0xf2d9a0,.55]);mesh(a,b,c,m,name+' ガラス');
      }
    }
    return {face,finish};
  }

  // ================= あきかわ屋 =================
  {
    const k=maker('あきかわ屋'),c=[-6688.8,-5393.8],y0=base(SHOP),dir=[Math.cos(-1.51),Math.sin(-1.51)];   // dir = 北向き
    const PINK=0xd9a9b8,DEEP=0xc793a5,GREY=0x8e9aa6,ROOF=0x8b8d90,TRIM=0xb98a99,PILLAR=0xdfb2c0,STEEL=0xb9bfc4;
    // 西の面(駐車場の側)。u は右 = 南。建物の中心から 7.9 m
    const wx=dir[1],wz=-dir[0];   // 北を向いて左 = 西
    const W=k.face(c[0],c[1],wx,wz,y0);
    W.block(0,0,41.5,15.8);
    W.wall(0,-1,0,41.5,5,15.8,PINK);W.wall(0,-1,0,41.56,1.45,15.86,GREY);W.wall(0,4,0,41.7,.12,16,TRIM);
    W.wall(1,4.1,-2.15,36.6,3.9,11.5,PINK);W.wall(1,8,-2.15,36.8,.14,11.7,TRIM);W.wall(1,8.05,-2.15,36,.12,10.9,ROOF);
    W.wall(-17.4,4.1,-4.6,6.7,5.1,6.6,PINK);W.wall(-17.4,9.2,-4.6,6.9,.14,6.8,TRIM);
    // 1 階: 小窓、4 枚折りの門が 3 つ、白い壁、窓 5 つ。柱の出っぱり
    const pil=[-20.4,-17.9,-11.4,-4.6,2.2,5.4,8.8,12.6,16.4,20.4];for(const u of pil)W.wall(u,-.4,7.98,.55,4.4,.35,PILLAR);
    W.window(-19.15,.75,7.92,1.7,2.4,1,1,0x9aa3aa,true);
    for(const u of [-14.65,-8,-1.2]){W.window(u,.1,7.92,5.5,3,8,1,STEEL,true);W.box(u,3.25,8,5.7,.32,.2,0x9aa0a5);for(let i=-3;i<=3;i++)W.box(u+i*.69,1.6,8.06,.09,3,.06,STEEL);W.box(u,1.05,8.06,5.5,.09,.06,STEEL)}
    W.wall(3.8,.3,7.94,2.6,3,.08,0xe0b8c5);
    for(const [u,w] of [[7.1,2.6],[10.7,3],[14.5,3],[18.4,3.2]])W.window(u,.85,7.92,w,2.05,2,1,0x9aa3aa,true);
    // 2 階: 柱と窓 7 つ
    for(let i=0;i<=7;i++)W.wall(-17+i*5.15,4.1,3.66,.5,3.95,.22,PILLAR);
    for(let i=0;i<7;i++)W.window(-14.4+i*5.15,4.75,3.6,4.2,2,2,1,0xa9b0b5);
    const name=(s,color,sub)=>canvas(1024,220,(g)=>{text(g,s,512,sub?92:110,150,color,{weight:900});if(sub)text(g,sub,560,196,36,'#a33a4a',{weight:700})});
    W.sign(name('あきかわ屋','#27408f','AKIKAWA'),-13.9,7.42,3.84,4.4,.95,{clear:true,glow:.5});
    W.sign(name('シピリカ','#27408f'),1.05,7.38,3.84,3.2,.69,{clear:true,glow:.5});
    // 北の面(入口)。u は右 = 西
    const N=W.turn(-20.75,0,-1,0);
    N.wall(-4.65,4.1,.02,.3,.1,.1,PINK);
    const poster=(big,small,a,b,art)=>canvas(256,680,(g,w,h)=>{const q=g.createLinearGradient(0,0,0,h);q.addColorStop(0,a);q.addColorStop(1,b);g.fillStyle=q;g.fillRect(0,0,w,h);art(g);text(g,big,184,70,92,'#fff',{weight:900,vertical:true,edge:'rgba(40,10,10,.55)'});text(g,small,70,300,84,'#fff',{weight:900,vertical:true,edge:'rgba(40,10,10,.55)'})});
    const blob=(g,color,list)=>{g.fillStyle=color;for(const [x,y,r,e=1,t=0] of list){g.beginPath();g.ellipse(x,y,r,r*e,t,0,7);g.fill()}};
    const art=[
      g=>{blob(g,'#c9502c',[[120,560,86,.6],[60,500,22,.5,.6],[180,500,22,.5,-.6]]);g.strokeStyle='#d8653a';g.lineWidth=20;g.lineCap='round';for(const s of [-1,1])for(let i=0;i<4;i++){g.beginPath();g.moveTo(120+s*60,550+i*16);g.lineTo(120+s*(108-i*4),510+i*34);g.stroke()}},
      g=>{blob(g,'#d23a2a',[[90,540,66,.34,-.5],[160,570,70,.34,-.5],[120,610,66,.34,-.5]]);blob(g,'#ef8a72',[[80,528,40,.2,-.5],[150,556,42,.2,-.5]])},
      g=>{blob(g,'#e8a06a',[[128,540,104,.34,.2]]);blob(g,'#f3c69c',[[120,528,72,.16,.2]]);blob(g,'#f08a2c',Array.from({length:26},(_,i)=>[40+(i*53)%180,604+(i*37)%56,13]))}];
    [['毛がに','たらばがに','#23406e','#7d2a22'],['明太子','たらこ','#8e1f22','#4d1216'],['鮭帆立','いくら','#1d2b3d','#5a3a20']].forEach(([a,b,p,q],i)=>N.sign(poster(a,b,p,q,art[i]),-6.95+i*2,6.55,.07,1.45,3.85,{glow:.35}));
    for(const [u,w] of [[-7,.7],[-5.6,.55],[-4.2,.65],[-3,.7]])N.window(u,2.3,.04,w,u>-6?1.5:.7,1,1,0xb9a5ad);
    N.box(-3.6,.95,.45,1.2,1.9,.75,0xb0282c);N.box(-3.6,1.25,.84,1,.95,.04,0xe9e6dc);N.box(-3.6,.5,.84,.8,.3,.04,0x3a3f45);lampsBox(N,-3.6,1.25,.87,.94,.88);   // 赤い自動販売機
    N.window(-.7,.1,.04,3.1,2.7,4,1,STEEL,true);N.window(4.5,.1,.04,4.6,2.8,8,1,STEEL,true);for(let i=-3;i<=3;i++)N.box(4.5+i*.575,1.5,.16,.09,2.8,.06,STEEL);
    N.wall(1.65,-.2,.06,.55,4.2,.3,PILLAR);N.wall(7.6,-.2,.06,.6,4.2,.3,PILLAR);
    N.box(1.2,3.52,.12,6.6,.8,.16,0xd3a0b1);N.sign(name('あきかわ屋','#27408f'),.6,3.52,.22,3.6,.77,{clear:true,glow:.6});
    const back=N.turn(0,-3.5,0,1);back.window(.3,4.7,.06,5.3,2.25,4,1,0xd6dade,true);
    // 東(食堂の側)と南: 窓の少ない壁
    const E=W.turn(0,-7.9,0,-1);E.window(9.5,4.6,.02,2.6,2.6,2,2,0xb9a5ad);E.window(15,1.6,.02,1.6,.8,2,1,0xb9a5ad);E.window(15,5.4,.02,1.6,.8,2,1,0xb9a5ad);E.window(-3,5.2,.02,2,1,2,1,0xb9a5ad);E.window(-12,5.2,.02,2,1,2,1,0xb9a5ad);
    E.wall(6.6,-.2,.05,1.5,2.4,.1,0x9b9fa4);E.wall(-8,-.2,.05,3,2.7,.1,0xa6abaf);for(let i=0;i<10;i++)E.box(-8,.1+i*.25,.12,3,.03,.03,0x8b9095);
    const S=W.turn(20.75,0,1,0);S.window(-4,.9,.02,3,1.8,3,1,0xa9b0b5);S.window(3,5,.02,3.4,1.8,3,1,0xa9b0b5);S.wall(5.4,-.2,.05,1.2,2.3,.1,0x9b9fa4);
    for(const [u,v,w,d] of [[-4,-4,2.4,1.6],[8,-3,1.6,1.6],[13,-5,3,1.2]])W.wall(u,8.1,v,w,1,d,0xa9adb0);W.wall(16,8.1,-1,.18,3.4,.18,0x4a4d52);W.wall(16,9.4,-1,.7,1.4,.12,0x4a4d52);
    k.finish();
    // のぼり
    const flag=(s,bg,fg,cone)=>canvas(192,640,(g,w,h)=>{g.fillStyle=bg;g.fillRect(0,0,w,h);if(cone){text(g,'ソフト',96,70,52,'#fff',{weight:900});text(g,'クリーム',96,132,42,'#fff',{weight:900});g.fillStyle='#e2a03a';g.beginPath();g.moveTo(52,400);g.lineTo(140,400);g.lineTo(96,590);g.fill();blob(g,'#fffaf0',[[96,384,56,.42],[96,342,44,.42],[96,304,31,.45],[98,268,16,.9]])}else text(g,s,96,130,130,fg,{weight:900,vertical:true})});
    const y1=y0;
    for(const [u,v,m] of [[-1.5,8.2,flag('','#c9262c','#fff',true)],[6.6,8.8,flag('営業中','#d22a2a','#fff')],[-24.5+17,8.4,flag('営業中','#d22a2a','#fff')]]){const o=N.sign(m,u+.42,1.85,v,.8,2.6,{double:true});o.rotation.y+=.35;const [a,b]=N.at(u,v),p=new T.Mesh(new T.CylinderGeometry(.03,.03,3.4,6),new T.MeshLambertMaterial({color:0xd8d8d4}));p.position.set(a,y1+1.7,b);all.add(p)}
  }
  function lampsBox(f,u,y,v,w,h){const m=new T.MeshLambertMaterial({color:0xe9e6dc});lamps.push([m,0xfff4dc,.9]);const o=new T.Mesh(new T.PlaneGeometry(w,h),m),[a,b]=f.at(u,v);o.position.set(a,f.y0+y,b);o.rotation.y=f.yaw;all.add(o)}

  // ================= ノシャップ食堂 =================
  {
    const k=maker('ノシャップ食堂'),c=[-6658.3,-5397.7],y0=base(DINER),F=k.face(c[0],c[1],.6143,-.7891,y0),w=18.8,d=8.3,h=4.35,WALL=0xd9d9d2;
    F.block(0,0,w,d);
    // 前が高い片流れの屋根
    const side=new T.ExtrudeGeometry(new T.Shape([[-d/2,-1],[d/2,-1],[d/2,h],[-d/2,h-1.05]].map(p=>new T.Vector2(...p))),{depth:w,bevelEnabled:false});
    F.geo(side,w/2,0,0,WALL,0,-Math.PI/2);
    const tilt=Math.atan2(1.05,d);F.box(0,h-.42,0,w+.7,.16,d+1.1,0x5b6068,-tilt);F.box(0,h+.06,d/2+.52,w+.72,.3,.08,0x4a4e57);
    for(const s of [-1,1])F.box(s*(w/2+.33),h-.45,0,.06,.3,d+1.1,0x8d8f8c,-tilt);
    // 正面の絵: 白い下見板、看板、丼、お品書き、窓と戸
    const front=canvas(2048,470,(g,W,H)=>{
      const m=W/w,Y=y=>H-y*H/h,R=(x,y,a,b,color)=>{g.fillStyle=color;g.fillRect(x*m,Y(y+b),a*m,b*H/h)};
      g.fillStyle='#dcdcd5';g.fillRect(0,0,W,H);
      for(let y=0;y<H;y+=17){g.fillStyle='rgba(90,92,90,.34)';g.fillRect(0,y,W,2)}
      let s=7;const rnd=()=>(s=s*16807%2147483647)/2147483647;for(let i=0;i<520;i++){g.fillStyle=`rgba(${rnd()<.6?'120,112,98':'246,246,242'},${.05+rnd()*.16})`;g.fillRect(rnd()*W,rnd()*H,6+rnd()*70,2+rnd()*9)}
      for(let i=0;i<40;i++){const x=rnd()*W,q=g.createLinearGradient(0,H-120*rnd()-40,0,H);q.addColorStop(0,'rgba(110,98,80,0)');q.addColorStop(1,'rgba(110,98,80,.35)');g.fillStyle=q;g.fillRect(x,H-170,20+rnd()*60,170)}
      const pane=(x,y,a,b,n)=>{R(x-.06,y-.06,a+.12,b+.12,'#9aa0a3');for(let i=0;i<n;i++){const q=g.createLinearGradient(0,Y(y+b),0,Y(y));q.addColorStop(0,'#3a464e');q.addColorStop(1,'#69767c');g.fillStyle=q;g.fillRect((x+i*a/n+.05)*m,Y(y+b-.05),(a/n-.1)*m,(b-.1)*H/h)}};
      R(.2,0,3.4,2.35,'#a99d90');R(.2,2.35,3.4,.62,'#b9bbb6');for(const x of [1.15,2.35])R(x,0,.05,2.35,'#857a6e');   // 板でふさいだ所
      pane(3.8,.12,2.5,2.25,2);R(3.8,1,2.5,.07,'#9aa0a3');
      pane(9.3,1.05,2.1,1.35,2);pane(11.55,.12,1.9,2.25,2);pane(13.7,1.1,3.9,1.25,4);
      R(6.6,.3,5,.09,'#7f7a70');R(6.6,.62,5,.16,'#8b8478');for(const x of [6.9,8.4,9.9,11.3])R(x,0,.08,.32,'#6b665d');R(7,.7,1.5,.36,'#b49a78');R(9.3,.72,1.6,.42,'#d8d6cf');   // 長いす
      // 丼 2 つ
      const bowl=(x,y,r,rim,top,dots)=>{const X=x*m,Q=Y(y),k=r*m;g.fillStyle='#6b78a6';g.beginPath();g.ellipse(X,Q+k*.22,k,k*.86,0,0,Math.PI);g.fill();g.fillStyle=rim;g.beginPath();g.ellipse(X,Q,k*1.04,k*.66,0,0,7);g.fill();g.fillStyle=top;g.beginPath();g.ellipse(X,Q,k*.9,k*.54,0,0,7);g.fill();for(let i=0;i<70;i++){const a=rnd()*7,b=Math.sqrt(rnd())*.82;g.fillStyle=dots[i%dots.length];g.beginPath();g.ellipse(X+Math.cos(a)*b*k,Q+Math.sin(a)*b*k*.58,k*.075,k*.06,a,0,7);g.fill()}g.fillStyle='#26332b';for(let i=0;i<7;i++)g.fillRect(X-k*.16+i*k*.045,Q-k*.12+(i%3)*4,3,k*.2)};
      bowl(4.75,3.35,.86,'#8f9cc4','#e79a35',['#f0ae4a','#d98322','#f4c069']);bowl(6.05,2.62,.82,'#8f9cc4','#b9282d',['#d9403c','#a01d24','#ec6a5a']);
      text(g,'ノシャップ食堂',11.35*m,Y(3.62),112,'#2a5f9e',{weight:900,wide:7.2*m});
      // お品書き
      R(7.35,2.52,6.7,.62,'#c77f86');['日本酒','ビール','コーヒー','カレー','おにぎり','いか刺し','そば','ラーメン','塩ラーメン','みそ汁','うに丼','いくら丼','かに丼','たこ','定食'].forEach((t,i)=>{const x=7.42+i*.436;R(x,2.56,.4,.54,'#f3efe6');const z=Math.min(17,58/[...t].length);text(g,t,(x+.2)*m,Y(3.05)+z*.4,z,['#303a6a','#b5313a','#2f7a55','#3a3a3a'][i%4],{weight:800,vertical:true})});
      R(14.6,2.6,1.75,.92,'#d6a32c');['ラーメン','うに丼','いくら丼'].forEach((t,i)=>text(g,t,15.47*m,Y(3.37)+i*31,27,'#7a1f1a',{weight:900}));
    });
    F.sign(front,0,h/2,d/2+.03,w,h);
    // 横と裏
    const L=F.turn(-w/2,0,-1,0),Rr=F.turn(w/2,0,1,0),B=F.turn(0,-d/2,0,-1);
    Rr.window(1.2,1.1,.02,2.2,1.2,2,1,0x9aa0a3);L.window(-1,1.2,.02,1.6,1,2,1,0x9aa0a3);for(const u of [-6,-1,5])B.window(u,1.2,.02,1.7,1,2,1,0x9aa0a3);B.wall(8,-.2,.04,1,2.2,.08,0x8c9093);
    for(const [f,l] of [[L,d],[Rr,d],[B,w]])for(let y=.35;y<3.2;y+=.32)f.box(0,y,.012,l,.025,.02,0xb4b5ae);
    F.wall(-7,h-.4,-1.6,.5,1.3,.5,0x9c9a93);
    k.finish();
  }

  // ================= 公園のトイレ =================
  {
    const k=maker('公園のトイレ'),c=[-6731.6,-5399.2],y0=base(TOILET),F=k.face(c[0],c[1],-.9320,-.3625,y0),w=11.8,d=11.5,BRICK=0x6f4a3b,LINE=0x5a3a2e,DARK=0x3d3a39;
    F.block(0,0,w,d);
    // れんが色の壁。海の側に入口 3 つ
    for(const [u,a] of [[-4.75,2.3],[0,1.8],[4.75,2.3]])F.wall(u,-1,d/2-.2,a,4.1,.4,BRICK);
    F.wall(0,-1,-.6,w,4.1,d-1.2,BRICK);F.wall(0,2.5,d/2-.2,w,.6,.4,BRICK);
    for(let y=.2;y<3.1;y+=.3)F.box(0,y,-.6,w+.03,.025,d-1.17,LINE);
    for(const u of [-2.25,2.25])F.wall(u,0,d/2-1.19,2.4,2.5,.05,0x2c2a2a);
    F.wall(0,3.1,0,w+1.7,.5,d+1.7,0x55504d);F.wall(0,3.6,0,w+1.4,.06,d+1.4,0x7b7673);F.wall(0,3.02,0,w+1.5,.1,d+1.5,0xcfc9bf);
    F.geo(new T.CylinderGeometry(2.5,2.9,.5,4,1),0,3.9,0,0x6b6f70,0,Math.PI/4);F.geo(new T.ConeGeometry(2.45,1.7,4),0,5,0,0x5f8f8a,0,Math.PI/4);F.geo(new T.ConeGeometry(.25,.5,4),0,5.9,0,DARK,0,Math.PI/4);
    for(let i=0;i<4;i++){const f=F.turn(0,0,Math.sin(i*Math.PI/2),Math.cos(i*Math.PI/2));f.box(0,4.98,.9,.06,2.15,.05,0xd5dcda,-.79)}
    const icon=(bg,kind)=>canvas(128,128,g=>{g.fillStyle=bg;g.fillRect(0,0,128,128);g.fillStyle='#fff';g.beginPath();g.arc(64,28,13,0,7);g.fill();g.beginPath();if(kind){g.moveTo(64,44);g.lineTo(94,92);g.lineTo(34,92);g.fill();g.fillRect(50,90,10,26);g.fillRect(68,90,10,26)}else{g.fillRect(46,46,36,40);g.fillRect(48,84,13,32);g.fillRect(67,84,13,32)}});
    F.sign(icon('#2d62a8',0),-3.75,1.7,d/2+.02,.55,.55,{glow:.6});F.sign(icon('#c23a4a',1),.62,1.7,d/2+.02,.55,.55,{glow:.6});
    for(const s of [-1,1]){const f=F.turn(s*w/2,0,s,0);for(const u of [-2.8,0,2.8])f.window(u,2.1,-.02,1.7,.6,2,1,0x8b8682,true)}
    const B=F.turn(0,-d/2,0,-1);for(const u of [-3,3])B.window(u,2.1,-.03,2,.6,2,1,0x8b8682,true);
    k.finish();
  }

  // ================= イルカの像と広場 =================
  const statue=[-6766.8,-5405.2];
  {
    const [x,z]=statue,y0=base(DOLPHIN),k=maker('イルカの像の台'),F=k.face(x,z,.97,.25,y0);
    F.geo(new T.CylinderGeometry(4.1,4.15,.95,48),0,.3,0,0x6f7672);F.geo(new T.CylinderGeometry(4.0,4.1,.04,48),0,.79,0,0x868d88);
    // 白い台: 右へ行くほど高い
    const plinth=new T.CylinderGeometry(2.75,2.75,.6,48),q=plinth.attributes.position;for(let i=0;i<q.count;i++)if(q.getY(i)>0)q.setY(i,.3+.16*q.getX(i)/2.75);plinth.computeVertexNormals();F.geo(plinth,.1,1.1,0,0xe6e4de);
    solids.push([x,z,0,3.4,3.4]);
    for(const [u,v,r] of [[-1.35,1.55,.4],[.9,1.75,.38]]){F.geo(new T.SphereGeometry(1,14,8).scale(r,.1,.17),u,1.42+u*.05,v,0x4f8791,0,.2)}
    // 公園の柵(海の側): 黒い格子とれんが色の柱
    const line=[[-6771.4,-5389.6],[-6791.2,-5393.9],[-6788.1,-5409.2],[-6740.2,-5421.4]];
    for(let i=1;i<line.length;i++){const [a,b]=line[i-1],[c,d]=line[i],l=Math.hypot(c-a,d-b),g=k.face((a+c)/2,(b+d)/2,d-b,-(c-a),0),n=Math.round(l/2.4);
      const yy=u=>{const [p,r]=g.at(u,0);return height(p,r)};
      for(let j=0;j<=n;j++){const u=(j/n-.5)*l;g.wall(u,yy(u)-.2,0,.07,1.35,.07,0x26282b);if(j%8===0)g.wall(u,yy(u)-.2,0,.42,1.5,.42,0x7d5445)}
      for(let j=0;j<n;j++){const u=((j+.5)/n-.5)*l,y=yy(u);for(const h of [.18,1.1])g.box(u,y+h,0,l/n,.05,.05,0x26282b);for(let m=0;m<12;m++)g.box(u+((m+.5)/12-.5)*l/n,y+.64,0,.025,.9,.025,0x2c2e31)}
      const e=g.at(0,0);solids.push([e[0],e[1],g.yaw,l/2,.12]);
      g.wall(0,height(...g.at(0,0))-.3,.75,l-1.2,.42,.5,0xb7b4ab);   // 低い段
    }
    // 木の道しるべ
    const P=k.face(-6783.5,-5406,.9,.45,height(-6783.5,-5406));P.wall(0,-.2,0,.16,2.7,.16,0x4a3a2c);P.box(0,2.05,.1,1.5,.5,.08,0x4a3a2c);P.box(0,2.42,.05,1.7,.09,.2,0x3d2f24);P.sign(canvas(512,170,g=>{g.fillStyle='#4a3828';g.fillRect(0,0,512,170);text(g,'ノシャップ岬',256,88,78,'#efe6d2',{weight:800})}),0,2.05,.15,1.42,.46);
    // 白いベンチ
    for(const [u,v,t] of [[-6779.6,-5398.4,.3],[-6758,-5412.6,-.24]]){const b=k.face(u,v,Math.sin(t+1.3),Math.cos(t+1.3),height(u,v));b.wall(0,-.1,0,2.2,.55,.6,0xd6d4cc);solids.push([u,v,b.yaw,1.1,.3])}
    k.finish();
    // 銀色のイルカと、三日月の時計の輪
    const m=new T.Group();m.position.set(x,y0,z);m.rotation.y=Math.atan2(.97,.25);all.add(m);
    const silver=new T.MeshPhongMaterial({color:0xaeb4ba,specular:0xffffff,shininess:46}),steel=new T.MeshPhongMaterial({color:0xc7cbcf,specular:0xffffff,shininess:80});
    const path=new T.CatmullRomCurve3([[-1.75,1.75],[-1.15,1.5],[-.35,1.62],[.55,1.95],[1.2,2.65],[1.38,3.45],[1.1,4.15],[.55,4.6],[.02,4.72],[-.42,4.72]].map(([a,b])=>new T.Vector3(a,b,0)));
    const R=[.07,.17,.36,.55,.66,.66,.56,.46,.2,.05],S=60,O=18,p=[],id=[];
    for(let i=0;i<=S;i++){const t=i/S,c=path.getPoint(t),d=path.getTangent(t),nx=-d.y,ny=d.x,f=t*(R.length-1),j=Math.min(R.length-2,Math.floor(f)),s=f-j,g=s*s*(3-2*s),r=R[j]+(R[j+1]-R[j])*g;for(let o=0;o<O;o++){const a=o/O*Math.PI*2,u=Math.cos(a)*r,v=Math.sin(a)*r*.92;p.push(c.x+nx*u,c.y+ny*u,v)}}
    for(let i=0;i<S;i++)for(let o=0;o<O;o++){const a=i*O+o,b=i*O+(o+1)%O;id.push(a,b,a+O,b,b+O,a+O)}
    const body=new T.BufferGeometry();body.setAttribute('position',new T.Float32BufferAttribute(p,3));body.setIndex(id);body.computeVertexNormals();silver.side=T.DoubleSide;m.add(new T.Mesh(body,silver));
    const fin=(pts,depth,x,y,z,rx,ry,rz)=>{const s=new T.Shape();s.moveTo(...pts[0]);s.quadraticCurveTo(...pts[1],...pts[2]);s.quadraticCurveTo(...pts[3],...pts[0]);const g=new T.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelSize:.03,bevelThickness:.03,bevelSegments:2,curveSegments:10}).translate(0,0,-depth/2),o=new T.Mesh(g,silver);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);m.add(o)};
    fin([[0,.35],[.62,.3],[.95,-.42],[.35,-.25]],.07,1.72,3.35,0,0,0,-.35);                          // 背びれ
    for(const s of [-1,1])fin([[-.2,.1],[-.2,-.65],[-.72,-1.05],[.12,-.85]],.06,.62,3.75,s*.5,s*-.5,0,.15);   // 胸びれ
    for(const s of [-1,1])fin([[.12,0],[-.25,.55],[-.78,.72],[-.42,.12]],.06,-1.62,1.72,0,s*1.15,0,.25);      // 尾びれ
    for(const s of [-1,1]){const e=new T.Mesh(new T.SphereGeometry(.05,8,6),new T.MeshLambertMaterial({color:0x2b2d30}));e.position.set(.28,4.72,s*.36);m.add(e)}
    // 三日月: 外の輪(中心 0.25, 3.35、半径 2.15)と、少しずれた内の輪を細い棒でつなぐ
    const arc=(cx,cy,r,a,b,t)=>{const c=new T.CatmullRomCurve3(Array.from({length:40},(_,i)=>{const w=a+(b-a)*i/39;return new T.Vector3(cx+r*Math.cos(w),cy+r*Math.sin(w),-.62)}));m.add(new T.Mesh(new T.TubeGeometry(c,60,t,7),steel));return c};
    const A=arc(.25,3.5,2.15,2.25,-2.5,.055),B=arc(.0,3.52,1.86,2.1,-2.32,.045);
    for(let i=1;i<26;i++){const a=A.getPoint(i/26),b=B.getPoint((i+(i%2?.5:-.5))/26),d=b.clone().sub(a),o=new T.Mesh(new T.CylinderGeometry(.018,.018,d.length(),5),steel);o.position.copy(a).addScaledVector(d,.5);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());m.add(o)}
    const dial=canvas(256,256,g=>{g.fillStyle='#eceae4';g.beginPath();g.arc(128,128,126,0,7);g.fill();g.lineWidth=8;g.strokeStyle='#8f9396';g.stroke();for(let i=1;i<=12;i++){const a=i*Math.PI/6;text(g,['Ⅰ','Ⅱ','Ⅲ','Ⅳ','Ⅴ','Ⅵ','Ⅶ','Ⅷ','Ⅸ','Ⅹ','Ⅺ','Ⅻ'][i-1],128+98*Math.sin(a),128-98*Math.cos(a),26,'#2a2c2e',{weight:700})}g.strokeStyle='#1c1d1f';g.lineCap='round';for(const [a,l,w] of [[-.16,56,9],[1.35,88,6]]){g.lineWidth=w;g.beginPath();g.moveTo(128,128);g.lineTo(128+l*Math.sin(a),128-l*Math.cos(a));g.stroke()}});
    const clock=new T.Mesh(new T.CylinderGeometry(.53,.53,.16,28).rotateX(Math.PI/2),steel);clock.position.set(-1.12,5.0,-.62);m.add(clock);const dm=new T.MeshLambertMaterial({map:dial,emissiveMap:dial});lamps.push([dm,0xffffff,.7]);
    for(const s of [0,1]){const o=new T.Mesh(new T.CircleGeometry(.49,28),dm);o.position.set(-1.12,5.0,-.62+(s?-.09:.09));o.rotation.y=s*Math.PI;m.add(o)}
    // 広場の丸い模様: 青みのある灰色のタイルに、うず巻きの薄い桃色の帯。公園の線の中だけ
    const RAD=15,floor=canvas(1024,1024,g=>{const c=512,q=512/RAD;g.fillStyle='#b9c1c8';g.fillRect(0,0,1024,1024);g.strokeStyle='rgba(120,130,140,.35)';g.lineWidth=1;for(let i=0;i<1024;i+=9){g.beginPath();g.moveTo(i,0);g.lineTo(i,1024);g.moveTo(0,i);g.lineTo(1024,i);g.stroke()}
      g.strokeStyle='#d3b09d';g.lineWidth=q*.95;for(let i=0;i<12;i++){g.beginPath();for(let j=0;j<=40;j++){const r=(5.4+j/40*11)*q,a=i*Math.PI/6+j/40*.95;g.lineTo(c+r*Math.cos(a),c+r*Math.sin(a))}g.stroke()}
      for(const [r,w,color] of [[4.7,.9,'#a5625a'],[5.35,.45,'#8d918e'],[10.2,.5,'#cdb3a4'],[14.6,.6,'#a9aba8']]){g.strokeStyle=color;g.lineWidth=w*q;g.beginPath();g.arc(c,c,r*q,0,7);g.stroke()}
      const e=.25;for(const [s,i] of [['N',0],['E',1],['S',2],['W',3]]){const a=i*Math.PI/2;g.save();g.translate(c+4.7*q*Math.sin(a),c-4.7*q*Math.cos(a));text(g,s,0,0,.7*q,'#5c2f2b',{weight:800});g.restore()}});
    // 円を、公園の線で切る
    let ring=Array.from({length:72},(_,i)=>[x+RAD*Math.cos(i*Math.PI/36),z+RAD*Math.sin(i*Math.PI/36)]);const area=PARK.reduce((s,[a,b],i)=>{const [c,d]=PARK[(i+1)%PARK.length];return s+a*d-c*b},0);
    PARK.forEach(([a,b],i)=>{const [c,d]=PARK[(i+1)%PARK.length],side=([u,v])=>((c-a)*(v-b)-(d-b)*(u-a))*Math.sign(area),next=[];ring.forEach((p,j)=>{const q=ring[(j+1)%ring.length],m=side(p),n=side(q);if(m>=0)next.push(p);if(m*n<0){const t=m/(m-n);next.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])])}});ring=next});
    const fp=[],uv=[],put=([a,b])=>{fp.push(a,height(a,b)+.045,b);uv.push(.5+(a-x)/(2*RAD),.5-(b-z)/(2*RAD))};
    for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length];for(let j=0;j<5;j++){const s=j/5,e=(j+1)/5,l=(p,t)=>[x+(p[0]-x)*t,z+(p[1]-z)*t];put(l(a,s));put(l(b,e));put(l(a,e));if(j){put(l(a,s));put(l(b,s));put(l(b,e))}}}
    const fg=new T.BufferGeometry();fg.setAttribute('position',new T.Float32BufferAttribute(fp,3));fg.setAttribute('uv',new T.Float32BufferAttribute(uv,2));fg.setAttribute('normal',new T.Float32BufferAttribute(fp.map((_,i)=>i%3===1?1:0),3));
    const fl=new T.Mesh(fg,new T.MeshLambertMaterial({map:floor,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));fl.name='公園の広場';all.add(fl);
  }

  // ================= 水族館と科学館 =================
  {
    const y0=base(AQUA),k=maker('ノシャップ寒流水族館'),WHITE=0xdfe3e2,NAVY=0x22365e,BLUE=0x2f7fd0,ROOF=0xb4b8ba,PALE=0xa9cddd,DECK=0x9aa5ab;
    // 灯台の側の丸い水族館: 白い円筒に紺と青の帯、上に小さい輪
    const d=[-6650.2,-5484.4],D=k.face(d[0],d[1],-.9018,-.4322,y0);solids.push([d[0],d[1],D.yaw,9.3,9.3]);
    D.geo(new T.CylinderGeometry(10.2,10.2,8.2,56),0,3.1,0,WHITE);D.geo(new T.CylinderGeometry(10.26,10.26,.75,56,1,true),0,6.35,0,NAVY);D.geo(new T.CylinderGeometry(10.26,10.26,.4,56,1,true),0,5.45,0,BLUE);
    D.geo(new T.CylinderGeometry(9.6,10.3,.35,56),0,7.35,0,ROOF);D.geo(new T.CylinderGeometry(4.6,4.6,1.1,40),0,8,0,0xd8d8cf);D.geo(new T.CylinderGeometry(4.75,4.75,.18,40),0,8.6,0,0x4d5963);
    // 南へつづく白い棟
    const B=k.face(-6656.6,-5471.2,-.9018,-.4322,y0);   // u は右 = 南
    B.block(0,0,15,14.5);B.wall(0,-1,0,15,7.2,14.5,0xd3dfe6);B.wall(0,6.2,0,15.3,.2,14.8,ROOF);B.wall(0,5.1,0,15.08,1,14.58,0x23344e);B.wall(0,4.55,0,15.06,.32,14.56,BLUE);B.wall(4,-.5,8.4,11,3.6,2.6,0xd9e3e8);B.wall(4,3.1,8.4,11.2,.14,2.8,ROOF);B.box(-2.5,4,7.5,1.1,.7,.5,0xc9b98a);
    B.window(-5,1.6,7.26,2.2,1,2,1,0x9fb0b8);B.wall(1.2,-.1,9.72,1,2.1,.06,0x8fa0aa);
    // 科学館: 1 階は白、2 階は水色。屋上に天体観測のドーム
    const A=k.face(-6625.5,-5456.4,-.6365,.7713,y0),w=47.8,dd=32.2,f=dd/2;A.block(0,0,w,dd);   // u は右 = 東
    A.wall(0,-1,0,w,5.3,dd,WHITE);A.wall(0,4.3,0,w+.3,.3,dd+.3,PALE);A.wall(6,4.6,-1.5,w-12,4.1,dd-3,PALE);A.wall(6,8.7,-1.5,w-11.7,.25,dd-2.7,0xd3dfe3);A.wall(6,8.9,-1.5,w-13,.06,dd-4,DECK);
    for(const u of [-20,-15.6,-11.2,11.5,16,20.5])A.window(u,1.1,f+.01,3.6,1.9,4,1,0xb9c6cb,true);
    A.window(0,.1,f+.01,13.5,2.9,9,1,0xb9c6cb,true);A.box(0,3.35,f+1,15,.3,2.4,PALE);for(const u of [-7,7])A.wall(u,0,f+2,.25,3.2,.25,0xd7dcde);
    for(let i=0;i<8;i++)A.window(-9+i*4.3,5.5,f-1.5+.52-.5,3.3,1.8,3,1,0xc4d3d9,i%3===0);
    A.wall(10,8.9,-4,14,2.4,11,PALE);A.wall(10,11.3,-4,14.3,.2,11.3,0xd3dfe3);
    A.geo(new T.CylinderGeometry(4.3,4.3,1.5,40),10,12,-4,0xe3e7e8);A.geo(new T.SphereGeometry(4.2,40,18,0,Math.PI*2,0,Math.PI/2),10,12.7,-4,0xf1f3f2);A.box(10,14.9,-.45,.9,3.9,.5,0xd2d8da,-.72);
    A.wall(-3,8.9,-8,5,1.6,4,0xc4ccd0);A.wall(1,8.9,2,.12,4.5,.12,0x5a6167);
    const right=A.turn(w/2,0,1,0),rear=A.turn(0,-f,0,-1);for(const u of [-10,-3.5,3.5,10])right.window(u,1.1,.01,3.2,1.7,3,1,0xb9c6cb);for(const u of [-18,-11,-4,3,10,17])rear.window(u,1.3,.01,2.6,1.3,2,1,0xb9c6cb);
    // 入口と塀(利用者の線): 道ぞいに、左から 塀・青い屋根の切符売り場。e = 道ぞいの右、内側へは n
    const O=[-6671.4,-5429.9],e=[.7857,.6186],n=[.6186,-.7857],way=(t,p)=>[O[0]+t*e[0]+p*n[0],O[1]+t*e[1]+p*n[1]],g=way(33.1,4.2),K=k.face(g[0],g[1],-n[0],-n[1],y0);
    K.block(-3.4,-.2,5,5.4);K.wall(-3.4,-.5,-.2,5,3.4,5.4,WHITE);K.wall(0,2.9,0,12,.18,8.1,0xd6dde0);K.wall(0,3.02,0,12.2,.42,8.3,0x1f66b0);K.wall(0,3.4,0,11.8,.05,7.9,0x5b87b4);
    for(const u of [.4,5.6])for(const v of [-3.6,3.6])K.wall(u,-.2,v,.14,3.2,.14,0x2b6cb8);
    K.window(-2.1,1.1,2.51,1.6,1.1,2,1,0x9fb0b8,true);K.window(-4.7,1.1,2.51,1.2,1.1,1,1,0x9fb0b8,true);{const f=K.turn(-.9,-.2,1,0);f.window(0,1.1,.01,2.4,1.1,2,1,0x9fb0b8,true)}
    K.wall(3,-.1,-3.6,4.6,1.15,.06,0x2b6cb8);
    const board=canvas(1024,150,(c,W,H)=>{c.fillStyle='#e9f1f5';c.fillRect(0,0,W,H);text(c,'ノシャップ寒流水族館',512,78,82,'#1f5fa6',{weight:900})});K.sign(board,0,3.95,4.0,8.6,1.15,{glow:.6});K.box(0,3.95,3.94,8.8,1.25,.08,0x2b6cb8);
    // 青いくいと柵
    for(let i=0;i<6;i++){const q=way(39.8+(i%3)*1.5,1.6+Math.floor(i/3)*2.4);const s=k.face(q[0],q[1],1,0,y0);s.geo(new T.CylinderGeometry(.06,.06,1.1,8),0,.45,0,0x2b6cb8)}
    // 塀(写真): 白い壁を、斜めの控え壁で 3 つに区切る。切り抜きの絵、下は青い波。赤いふちの花壇にピンクの花
    const len=26.8,TOP=3.3,SHELL=0xdde5e4,wall=way(len/2+.1,1.45),M=k.face(wall[0],wall[1],-n[0],-n[1],y0);M.block(0,0,len,.3);M.wall(0,-.5,-.02,len,TOP+.5,.26,SHELL);
    const cuts=[-len/2,-1.9,5.1,len/2-.05];
    for(const u of [-1.9,5.1,len/2-.12])M.geo(new T.ExtrudeGeometry(new T.Shape([[0,-.3],[1,-.3],[.12,TOP],[0,TOP]].map(q=>new T.Vector2(...q))),{depth:.26,bevelEnabled:false}),u+.13,0,.1,SHELL,0,-Math.PI/2);
    const mural=canvas(2680,330,(c,W,H)=>{
      c.fillStyle='#dfe7e6';c.fillRect(0,0,W,H);for(let i=0;i<60;i++){c.fillStyle='rgba(120,130,128,.05)';c.fillRect((i*197)%W,(i*83)%H,60+i%50,3)}
      const X=u=>(u+len/2)*100;
      for(let p=0;p<3;p++){const a=X(cuts[p])+(p?16:0),b=X(cuts[p+1])-14;c.fillStyle='#2f8fe0';c.beginPath();c.moveTo(a,H);c.lineTo(a,H-58);for(let x=a;x<b;x+=22){const e=Math.min(b,x+22);c.quadraticCurveTo((x+e)/2,H-92,e,H-62)}c.lineTo(b,H);c.fill()}
      const cut=(color,draw)=>{c.save();c.fillStyle=color;c.strokeStyle='rgba(35,45,60,.75)';c.lineWidth=4;c.lineJoin=c.lineCap='round';draw();c.restore()},eye=(x,y,r)=>{c.fillStyle='#fff';c.beginPath();c.arc(x,y,r,0,7);c.fill();c.fillStyle='#1d2026';c.beginPath();c.arc(x-r*.2,y+r*.1,r*.55,0,7);c.fill()};
      const fish=(x,y,s,a,b,flip=1)=>{c.save();c.translate(x,y);c.scale(s*flip,s);cut(a,()=>{c.beginPath();c.moveTo(-60,2);c.quadraticCurveTo(-20,-40,38,-8);c.lineTo(72,-32);c.lineTo(64,0);c.lineTo(74,30);c.lineTo(38,10);c.quadraticCurveTo(-18,40,-60,2);c.fill();c.stroke()});c.strokeStyle=b;c.lineWidth=7;for(const u of [-22,0,20]){c.beginPath();c.moveTo(u,-19);c.quadraticCurveTo(u+7,0,u,20);c.stroke()}eye(-40,-4,7);c.restore()};
      const round=(x,y,r,a)=>{cut(a,()=>{c.beginPath();c.moveTo(x+r*.8,y);c.lineTo(x+r*1.5,y-r*.55);c.lineTo(x+r*1.4,y+r*.5);c.closePath();c.fill();c.stroke();c.beginPath();c.ellipse(x,y,r,r*.82,0,0,7);c.fill();c.stroke();c.beginPath();c.moveTo(x-r*.3,y-r*.8);c.lineTo(x,y-r*1.2);c.lineTo(x+r*.35,y-r*.72);c.fill();c.stroke()});eye(x-r*.38,y-r*.12,r*.27)};
      const letters=(t,x,y,size,step,colors)=>[...t].forEach((q,i)=>text(c,q,x+i*step,y+((i*7)%3-1)*5,size,colors[i%colors.length],{weight:900,edge:'rgba(255,255,255,.85)'}));
      // 左: 日の入りの板、魚、サメ、丸い魚たち、タコ
      c.fillStyle='#3a3f46';c.fillRect(262,52,262,150);c.fillStyle='#f6f6f2';c.fillRect(270,60,246,134);text(c,'ノシャップ岬',393,84,30,'#22262c',{weight:800});text(c,'本日の日の入りは',393,122,27,'#22262c',{weight:800});c.fillStyle='#2a2d31';c.fillRect(300,142,118,42);text(c,'15:52',359,164,36,'#f0c24a',{weight:800});text(c,'です',462,166,26,'#22262c',{weight:800});
      fish(170,236,1.25,'#f2a21f','#8a5312');
      cut('#3f86c9',()=>{c.beginPath();c.moveTo(318,240);c.quadraticCurveTo(360,212,430,228);c.lineTo(470,208);c.lineTo(456,236);c.lineTo(474,258);c.lineTo(430,244);c.quadraticCurveTo(360,262,318,240);c.fill();c.stroke();c.beginPath();c.moveTo(376,222);c.lineTo(396,196);c.lineTo(404,224);c.fill();c.stroke()});eye(340,236,5);
      round(660,84,30,'#f2c12b');round(770,112,32,'#e4632f');round(880,86,31,'#2f86cf');letters('クリオネ',690,166,28,44,['#d0506e','#3a6fc0','#3f9a58']);
      cut('#cf2f3a',()=>{c.beginPath();c.ellipse(820,212,36,30,0,0,7);c.fill();c.stroke();c.strokeStyle='#cf2f3a';c.lineWidth=13;for(let i=0;i<6;i++){const d=(i-2.5);c.beginPath();c.moveTo(820+d*11,232);c.quadraticCurveTo(820+d*24,246+Math.abs(d)*3,820+d*30,226+((i%2)*34));c.stroke()}});eye(808,206,7);eye(832,206,7);
      // 中: ノシャップ、アザラシ、ペンギン
      letters('ノシャップ',1195,92,104,106,['#3b8fd6','#e9a11f','#58b04a','#e56a35','#e05a92']);
      cut('#57b52f',()=>{c.beginPath();c.moveTo(1240,206);c.quadraticCurveTo(1280,186,1330,206);c.quadraticCurveTo(1374,216,1396,204);c.lineTo(1392,232);c.quadraticCurveTo(1330,250,1290,236);c.lineTo(1270,250);c.lineTo(1268,230);c.quadraticCurveTo(1240,226,1240,206);c.fill();c.stroke()});eye(1262,208,5);
      cut('#20262e',()=>{c.beginPath();c.ellipse(1590,212,30,48,0,0,7);c.fill();c.beginPath();c.arc(1590,160,20,0,7);c.fill();c.beginPath();c.moveTo(1562,190);c.lineTo(1534,236);c.lineTo(1566,222);c.fill();c.beginPath();c.moveTo(1618,190);c.lineTo(1646,236);c.lineTo(1614,222);c.fill()});c.fillStyle='#f3f4f0';c.beginPath();c.ellipse(1590,220,18,36,0,0,7);c.fill();c.fillStyle='#e9a11f';c.beginPath();c.moveTo(1574,158);c.lineTo(1552,166);c.lineTo(1576,168);c.fill();eye(1584,155,4);
      // 右: 寒流水族館 入口、カニ
      letters('寒流水族館',1948,88,112,130,['#2c4f94','#e9a11f','#58b04a','#7cbf35','#a8b82e']);text(c,'入口',2020,206,92,'#22262c',{weight:900});c.fillStyle='#22262c';c.fillRect(2126,200,64,11);
      cut('#df2f36',()=>{const x=2330,y=208;c.beginPath();c.ellipse(x,y,48,32,0,0,7);c.fill();c.stroke();c.strokeStyle='#df2f36';c.lineWidth=12;for(const s of [-1,1]){for(let i=0;i<3;i++){c.beginPath();c.moveTo(x+s*38,y+i*10-4);c.lineTo(x+s*76,y+i*22-12);c.stroke()}c.beginPath();c.moveTo(x+s*30,y-22);c.lineTo(x+s*56,y-48);c.stroke();c.beginPath();c.arc(x+s*60,y-56,15,0,7);c.fill()}});eye(2316,200,6);eye(2344,200,6);
    });
    M.sign(mural,0,TOP/2,.125,len,TOP);
    M.wall(0,-.4,.72,len+.4,.72,1.26,0xa8332c);M.wall(0,.3,.68,len,.06,1.06,0x57452f);
    // 花: 低くこんもりしたピンクの株
    let s=11;const rnd=()=>(s=s*16807%2147483647)/2147483647;for(let i=0;i<330;i++){const u=(rnd()-.5)*(len-.4);if([-1.9,5.1].some(q=>Math.abs(u-q)<.3))continue;M.geo(new T.SphereGeometry(.13+rnd()*.09,6,4),u,.4+rnd()*.06,.7+(rnd()-.5)*.85,[0xe05c9c,0xd1478a,0xea7fb2,0xd86aa4,0xb03c78,0x7f8f4c][i%6])}
    // 塀の左のはし: 赤い線にそって奥へ折れる壁。奥へ行くほど低い。車いすの印
    {const c=way(2.55,8.75),l=14.6,H=k.face(c[0],c[1],-e[0],-e[1],y0);H.block(0,0,l,4.9);
      H.geo(new T.ExtrudeGeometry(new T.Shape([[-l/2,-.6],[l/2,-.6],[l/2,TOP],[-l/2,TOP-1]].map(q=>new T.Vector2(...q))),{depth:4.9,bevelEnabled:false}),0,0,-2.45,SHELL);
      H.sign(canvas(128,128,g=>{g.fillStyle='#1f5fd0';g.fillRect(0,0,128,128);g.strokeStyle='#fff';g.lineWidth=9;g.lineCap='round';g.lineJoin='round';g.fillStyle='#fff';g.beginPath();g.arc(56,22,9,0,7);g.fill();g.beginPath();g.moveTo(56,38);g.lineTo(58,70);g.lineTo(84,70);g.lineTo(98,100);g.stroke();g.beginPath();g.moveTo(58,52);g.lineTo(80,52);g.stroke();g.beginPath();g.arc(62,82,27,-.3+Math.PI*.95,Math.PI*2.18,true);g.stroke()}),.4,1.45,2.47,.75,.75)}
    // 駐車の白線と、路面の車いすの印。壁のわきから西へ
    {
      const flat=(a,p,w,d,mat)=>{const [u,v]=way(a,p),q=new T.PlaneGeometry(w,d,Math.ceil(w),Math.ceil(d)).rotateX(-Math.PI/2).rotateY(Math.atan2(-n[0],-n[1])),r=q.attributes.position;for(let i=0;i<r.count;i++){const x=r.getX(i)+u,z=r.getZ(i)+v;r.setXYZ(i,x,height(x,z)+.045,z)}const o=new T.Mesh(q,mat);o.name='駐車の線';all.add(o)};
      const white=new T.MeshLambertMaterial({color:0xe4e4de,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),chair=new T.MeshLambertMaterial({transparent:true,alphaTest:.4,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,map:canvas(128,128,g=>{g.strokeStyle=g.fillStyle='#e8e8e2';g.lineWidth=9;g.lineCap=g.lineJoin='round';g.beginPath();g.arc(56,20,9,0,7);g.fill();g.beginPath();g.moveTo(56,36);g.lineTo(58,68);g.lineTo(86,68);g.lineTo(100,102);g.stroke();g.beginPath();g.arc(62,82,28,-.3+Math.PI*.95,Math.PI*2.18,true);g.stroke()})});
      for(let i=0;i<6;i++)flat(-3.3,2.2+(i<3?i*3.3:6.6+(i-2)*2.6),5,.14,white);
      for(const p of [3.85,7.15])flat(-3.2,p,2,2,chair);
    }
    // 入口の横の案内板 2 枚
    {const q=way(27.6,1.2),A2=k.face(q[0],q[1],-n[0],-n[1],y0);A2.box(0,1.35,.2,1.7,1.9,.08,0x55606a);A2.sign(canvas(340,380,c=>{c.fillStyle='#e8f2f4';c.fillRect(0,0,340,380);c.fillStyle='#4f9a4a';c.fillRect(0,0,340,170);c.fillStyle='#e9c04a';c.beginPath();c.ellipse(170,96,96,40,0,0,7);c.fill();text(c,'営業のご案内',170,210,40,'#c23a52',{weight:900});for(let i=0;i<4;i++){c.fillStyle='#8a98a0';c.fillRect(34,248+i*30,272-(i%2)*70,10)}}),0,1.35,.25,1.6,1.8)}
    // 科学館の前の芝: 赤いふち、案内板、のぼり
    const lawnRing=noshappuLawns[3];lawnRing.forEach(([a,b],i)=>{const [c,e]=lawnRing[(i+1)%4],l=Math.hypot(c-a,e-b),r=k.face((a+c)/2,(b+e)/2,e-b,-(c-a),y0);r.wall(0,-.3,0,l+.2,.5,.2,0x9c5148)});
    const at=[(lawnRing[0][0]*.14+lawnRing[1][0]*.86)*.5+(lawnRing[3][0]*.14+lawnRing[2][0]*.86)*.5,(lawnRing[0][1]*.14+lawnRing[1][1]*.86)*.5+(lawnRing[3][1]*.14+lawnRing[2][1]*.86)*.5],G=k.face(at[0],at[1],-.6865,.7271,y0);
    for(const u of [-2.2,2.2])G.wall(u,-.3,0,.22,2,.22,0xa9a49a);G.wall(0,1.2,0,6,2.2,.14,0x2f6ea8);G.block(0,0,6,.3);
    G.sign(canvas(1024,376,(c,W,H)=>{c.fillStyle='#1d5f9e';c.fillRect(0,0,W,H);c.fillStyle='#0d2036';c.fillRect(24,92,310,260);c.fillStyle='#2b6f8a';c.fillRect(356,92,310,260);c.fillStyle='#86b9d8';c.fillRect(688,92,310,260);text(c,'稚内市青少年科学館',512,48,60,'#fff',{weight:900});for(let i=0;i<60;i++){c.fillStyle='rgba(255,255,255,.8)';c.fillRect(30+(i*71)%298,98+(i*47)%246,2,2)}c.fillStyle='#e7d9a4';c.beginPath();c.arc(180,220,44,0,7);c.fill();blobby(c,'#f0a63a',[[450,190,40,.5],[560,270,46,.5]]);c.fillStyle='#fff';c.beginPath();c.arc(842,260,72,Math.PI,0);c.fill();c.fillRect(770,258,144,50)}),0,2.3,.08,5.8,2.12,{glow:.3});
    const N=G.turn(-5.4,1.2,0,1);N.geo(new T.CylinderGeometry(.03,.03,3.3,6),-.38,1.5,0,0xd8d8d4);N.sign(canvas(160,560,(c,W,H)=>{c.fillStyle='#3c3f9a';c.fillRect(0,0,W,H);text(c,'水族館',80,110,118,'#f2c23c',{weight:900,vertical:true})}),0,1.75,0,.72,2.5,{double:true});
    k.finish();
  }
  function blobby(c,color,list){c.fillStyle=color;for(const [x,y,r,e] of list){c.beginPath();c.ellipse(x,y,r,r*e,0,0,7);c.fill()}}

  // ================= 稚内灯台 =================
  {
    const p=[-6637.4,-5501.2],y0=base([p,[-6630,-5508]]),RED=0xb3262e,WHITE=0xe9e8e4,k=maker('稚内灯台の付属舎');
    // 付属の白い平屋: 塔の東どなり
    const ax=[.7513,-.66],c=[p[0]+ax[0]*9.6,p[1]+ax[1]*9.6],H=k.face(c[0],c[1],-ax[1],ax[0],y0),w=14.5,d=8.4,h=3.9;H.block(0,0,w,d);
    const gable=new T.ExtrudeGeometry(new T.Shape([[-d/2,-1],[d/2,-1],[d/2,h],[0,h+1.05],[-d/2,h]].map(q=>new T.Vector2(...q))),{depth:w,bevelEnabled:false});H.geo(gable,w/2,0,0,0xe2e2de,0,-Math.PI/2);
    const sl=Math.atan2(1.05,d/2),ln=Math.hypot(1.05,d/2)+.4;for(const s of [-1,1])H.box(0,h+.56,s*(d/4+.05),w+.6,.16,ln,0x8b8f92,s*sl);for(const s of [-1,1])H.box(0,h-.05,s*(d/2+.32),w+.6,.28,.08,0x7d8184);
    H.wall(-4.5,h+.6,0,1.1,1.3,1.1,0x8f9296);H.wall(1.5,h+.9,1,.07,2.6,.07,0x5a5e62);
    for(const s of [1,-1]){const f=H.turn(0,s*d/2,0,s);for(const u of [-4.6,0,4.6])f.window(u,1.2,.02,1.5,1.1,2,1,0x9aa0a3);f.wall(2.4,-.1,.04,1,2.2,.08,0x8e9498)}
    k.finish();
    // 塔: 下から 42.7 m。赤と白の帯、途中に回廊、てっぺんに丸い灯室
    const t=maker('稚内灯台'),L=t.face(p[0],p[1],-.64,.77,y0),r=y=>3.15-1.35*y/39,bands=[[-1,6.4,WHITE],[6.4,11.4,RED],[11.4,16.2,WHITE],[16.2,20.8,RED],[20.8,23.2,WHITE],[23.2,26.4,RED],[26.4,29.4,WHITE],[29.4,32,RED],[32,34.4,WHITE],[34.4,36.4,RED],[36.4,38.6,WHITE]];
    for(const [a,b,color] of bands)L.geo(new T.CylinderGeometry(r(b),r(a),b-a,36,1,true),0,(a+b)/2,0,color);
    L.geo(new T.CylinderGeometry(4.25,2.7,1.5,36),0,20.9,0,WHITE);L.geo(new T.CylinderGeometry(4.3,4.3,.45,36),0,21.85,0,WHITE);
    for(let i=0;i<24;i++){const a=i*Math.PI/12;L.geo(new T.CylinderGeometry(.035,.035,1.1,5),4.1*Math.cos(a),22.6,4.1*Math.sin(a),0xc3c7c9)}for(const y of [22.55,23.1])L.geo(new T.TorusGeometry(4.1,.035,5,40),0,y,0,0xc3c7c9,Math.PI/2);
    L.geo(new T.CylinderGeometry(2.7,1.85,.9,36),0,38.7,0,WHITE);L.geo(new T.CylinderGeometry(2.75,2.75,.2,36),0,39.2,0,0xd0cfca);L.geo(new T.SphereGeometry(2.35,32,14,0,Math.PI*2,0,Math.PI/2),0,41.1,0,WHITE);L.geo(new T.CylinderGeometry(.12,.12,1.2,6),0,43.7,0,0x7c8084);
    L.wall(0,-.2,3.05,1.2,2.4,.3,0x6d5c49);
    t.finish();solids.push([p[0],p[1],0,2.8,2.8]);
    const lens=new T.MeshPhongMaterial({color:0x8fa6b0,specular:0xffffff,shininess:90});lamps.push([lens,0xfff0c0,1]);const o=new T.Mesh(new T.CylinderGeometry(2.3,2.3,1.9,28,1,true),lens);o.position.set(p[0],y0+40.2,p[1]);all.add(o);
  }

  // ================= 青少年科学館 南極越冬隊資料展示コーナー =================
  {   // 白い壁に、水色のかまぼこ屋根
    const k=maker('南極越冬隊資料展示コーナー'),ax=[-.389,.921],y0=base(VAULT),F=k.face(-6590.2,-5499.6,-ax[1],ax[0],y0),w=24,d=12.6,h=2.6,R=d/2,WHITE=0xe6e8e6,SKY=0x9fd0e0,RIB=0x86bccf,rise=4.3;   // u は建物の長い向き、v は灯台の側
    F.block(0,0,w,d);F.wall(0,-1,0,w,h+1,d,WHITE);F.wall(0,-1,0,w+.04,1.35,d+.04,0xb7babb);
    const arch=[];for(let i=0;i<=28;i++){const a=Math.PI*i/28;arch.push([R*Math.cos(a),h+rise*Math.sin(a)])}
    F.geo(new T.ExtrudeGeometry(new T.Shape(arch.map(q=>new T.Vector2(...q))),{depth:w-.1,bevelEnabled:false}),(w-.1)/2,0,0,WHITE,0,-Math.PI/2);
    const skin=(l,t,off,color)=>{const p=[...arch.map(([a,b])=>[a*(1+(t+off)/R),h+(b-h)*(1+(t+off)/rise)-(b===h?.15:0)]),...arch.slice().reverse().map(([a,b])=>[a*(1+off/R),h+(b-h)*(1+off/rise)-(b===h?.15:0)])];return [new T.ExtrudeGeometry(new T.Shape(p.map(q=>new T.Vector2(...q))),{depth:l,bevelEnabled:false}),color]};
    {const [g,c]=skin(w+.7,.14,.02,SKY);F.geo(g,(w+.7)/2,0,0,c,0,-Math.PI/2)}
    for(let i=0;i<=30;i++){const [g,c]=skin(.07,.06,.15,RIB);F.geo(g,-w/2-.3+i*(w+.6)/30+.035,0,0,c,0,-Math.PI/2)}
    for(const s of [1,-1]){const f=F.turn(0,s*d/2,0,s);for(const u of [-9,-4.5,0,4.5,9])f.window(u,1,.02,2,1.1,2,1,0xaeb8bc)}
    const S=F.turn(w/2,0,1,0),B=F.turn(-w/2,0,-1,0);
    S.window(0,.05,.03,3,2.35,4,1,0xb4bec2,true);S.box(0,2.62,.7,4,.16,1.4,SKY);for(const u of [-3.9,3.9])S.window(u,1,.02,1.5,1.2,2,1,0xaeb8bc,true);
    S.sign(canvas(1024,230,(c,W,H)=>{c.fillStyle='#f4f6f6';c.fillRect(0,0,W,H);c.strokeStyle='#2f7fb0';c.lineWidth=10;c.strokeRect(5,5,W-10,H-10);text(c,'稚内市青少年科学館',512,70,54,'#1f4f86',{weight:800});text(c,'南極越冬隊資料展示コーナー',512,154,68,'#1f4f86',{weight:900})}),0,4.3,.04,6.6,1.48,{glow:.5});
    B.wall(0,-.2,.04,2.8,2.7,.08,0x9aa5aa);B.window(0,4,.02,1.6,1,2,1,0xaeb8bc);
    k.finish();
  }

  // 芝: 細かい葉のむらを描いた面。2 m ごとに地面へ沿わせる
  {
    let s=5;const rnd=()=>(s=s*16807%2147483647)/2147483647,map=canvas(256,256,g=>{g.fillStyle='#8b9a5c';g.fillRect(0,0,256,256);for(let i=0;i<5200;i++){g.fillStyle=['rgba(112,130,66,.5)','rgba(160,166,104,.45)','rgba(126,142,76,.5)'][i%3];g.fillRect(rnd()*256,rnd()*256,1+rnd()*2,2+rnd()*4)}});map.wrapS=map.wrapT=T.RepeatWrapping;
    const p=[],uv=[],put=([x,z])=>{p.push(x,height(x,z)+.12,z);uv.push(x/5,z/5)};
    for(const poly of noshappuLawns)for(const f of T.ShapeUtils.triangulateShape(poly.map(q=>new T.Vector2(...q)),[])){let [a,b,c]=f.map(i=>poly[i]);if((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])>0)[b,c]=[c,b];const n=Math.ceil(Math.max(Math.hypot(b[0]-a[0],b[1]-a[1]),Math.hypot(c[0]-a[0],c[1]-a[1]),Math.hypot(c[0]-b[0],c[1]-b[1]))/2),at=(i,j)=>[a[0]+(b[0]-a[0])*i/n+(c[0]-a[0])*j/n,a[1]+(b[1]-a[1])*i/n+(c[1]-a[1])*j/n];for(let i=0;i<n;i++)for(let j=0;j<n-i;j++){[at(i,j),at(i+1,j),at(i,j+1)].forEach(put);if(i+j<n-1)[at(i+1,j),at(i+1,j+1),at(i,j+1)].forEach(put)}}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('normal',new T.Float32BufferAttribute(p.map((_,i)=>i%3===1?1:0),3));
    const o=new T.Mesh(g,new T.MeshLambertMaterial({map,side:T.DoubleSide}));o.name='公園の芝';all.add(o);
  }

  let was=null;
  return {
    blocked(x,z,r=0){
      if(x<-6800||x>-6565||z<-5535||z>-5355)return false;
      return solids.some(([a,b,yaw,w,d])=>{const dx=x-a,dz=z-b;if(Math.abs(dx)>w+d+r||Math.abs(dz)>w+d+r)return false;const c=Math.cos(yaw),s=Math.sin(yaw);return Math.abs(dx*c-dz*s)<w+r&&Math.abs(dx*s+dz*c)<d+r});
    },
    update(on){if(on===was)return;was=on;for(const [m,color,k] of lamps){m.emissive.set(on?color:0);m.emissiveIntensity=on?k:0;m.needsUpdate=false}},
  };
}
