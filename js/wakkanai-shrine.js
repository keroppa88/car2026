// 坂ノ下神社(利用者の写真と線): 赤い線の敷地に、板張りに赤い屋根の小さな社殿。水色の線の真ん中に、丸太のような灰色の鳥居。まわりはササ。
// 座標: u = 正面から見て右(南)、y = 上、v = 正面(西の鳥居のほう)
import * as T from '../lib/three.module.js';
export const shrinePlot=[[-5752.25,2600.75],[-5800.25,2612.25],[-5789,2650.25],[-5742.75,2634]];
const O={x:-5773.3,z:2621.2,yaw:-1.2703},co=Math.cos(O.yaw),si=Math.sin(O.yaw),GATE=19.4;
// 社殿は 3 畳ほど(利用者の話): 下の形を、間口と高さ .52 倍・奥行 .38 倍にする → 3.2 × 1.8 m。鳥居は .65 倍
const K=[.52,.52,.38],G=.65;
export const shrinePlace=['坂ノ下神社',O.x-9*.955,O.z+9*.296,5,24,O.yaw];
const local=(x,z)=>{const a=x-O.x,b=z-O.z;return [a*co-b*si,a*si+b*co]};
// ササを生やさない所: 社殿のまわりと、鳥居からの参道
export const shrineClear=(x,z)=>{const [u,v]=local(x,z);return Math.abs(u)<2.5&&v>-1.9&&v<2.6||Math.abs(u)<1.7+.25*Math.sin(v*.7)&&v>0&&v<GATE+7||Math.abs(v-GATE)<.7&&Math.abs(u)<2.1};

export function shrine(root,height){
  const g0=new T.Group();g0.name='坂ノ下神社';const at=(u,v)=>height(O.x+u*co+v*si,O.z-u*si+v*co);
  const base=Math.max(...[[-1.6,-1],[1.6,-1],[-1.6,1],[1.6,1]].map(p=>at(...p)));
  g0.position.set(O.x,base,O.z);g0.rotation.y=O.yaw;root.add(g0);
  const P=[],N=[],C=[],M=new T.Matrix4(),NM=new T.Matrix3(),V=new T.Vector3(),tint=new T.Color();
  function add(geo,u,y,v,color,rx=0,ry=0,rz=0){
    M.makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ')).setPosition(u,y,v);NM.getNormalMatrix(M);tint.set(color);
    const g=geo.index?geo.toNonIndexed():geo,p=g.attributes.position,n=g.attributes.normal;
    for(let i=0;i<p.count;i++){V.fromBufferAttribute(p,i).applyMatrix4(M);P.push(V.x,V.y,V.z);V.fromBufferAttribute(n,i).applyMatrix3(NM).normalize();N.push(V.x,V.y,V.z);C.push(tint.r,tint.g,tint.b)}
  }
  const box=(u,y,v,w,h,d,color,rx,ry,rz)=>add(new T.BoxGeometry(w,h,d),u,y,v,color,rx,ry,rz);
  const WOOD=0xa19c92,SEAM=0x77726a,RED=0x86292b,LINE=0x642325,BOARD=0xc9c5bb,DARK=0x55504a;
  // 社殿: ブロックの土台、横板の壁
  const w=6.2,d=4.8,h=3.25;
  box(0,-.55,0,w+.12,1.7,d+.12,0x9b9a94);
  const wall=new T.ExtrudeGeometry(new T.Shape([[-d/2,.3],[d/2,.3],[d/2,h],[0,5.95],[-d/2,h]].map(p=>new T.Vector2(...p))),{depth:w,bevelEnabled:false});
  add(wall,w/2,0,0,WOOD,0,-Math.PI/2);
  for(let y=.48;y<h;y+=.19){for(const f of [-1,1]){box(0,y,f*(d/2+.004),w+.02,.022,.02,SEAM);box(f*(w/2+.004),y,0,.02,.022,d+.02,SEAM)}}
  for(let y=h;y<5.7;y+=.19){const l=d*(5.95-y)/(5.95-h);for(const f of [-1,1])box(f*(w/2+.004),y,0,.02,.022,l,SEAM)}
  for(const a of [-1,1])for(const b of [-1,1])box(a*w/2,1.75,b*d/2,.16,3,.16,DARK);
  // 赤い屋根: 棟は正面と平行、横に走る継ぎ目
  const slope=Math.atan2(6.12-h+.42,d/2+.62),len=Math.hypot(6.12-h+.42,d/2+.62);
  for(const f of [-1,1]){
    const mid=[(6.12+h-.42)/2+.05,f*(d/2+.62)/2];
    box(0,mid[0],mid[1],w+1.5,.1,len,RED,f*slope);
    for(let i=0;i<=11;i++){const t=(i/11-.5)*len;box(0,mid[0]-Math.sin(slope)*t+.065*Math.cos(slope),mid[1]+f*(Math.cos(slope)*t+.065*Math.sin(slope)),w+1.52,.035,.05,LINE,f*slope)}
    for(const s of [-1,1])box(s*(w/2+.75),mid[0]-.06,mid[1],.07,.2,len,BOARD,f*slope);
  }
  box(0,6.22,0,w+1.9,.16,.34,RED);
  for(let i=-2;i<=2;i++)box(i*1.55,6.42,0,.09,.3,.12,i%2?DARK:RED);
  for(const s of [-1,1])for(const f of [-1,1])box(s*3.55,6.55,f*.16,.07,.8,.09,DARK,f*.45);
  // 向拝: 小さな切妻、千木、2 本の柱
  const pv=d/2+1.15,pt=3.95,pe=2.72,pw=1.72,ps=Math.atan2(pt-pe,pw),pl=Math.hypot(pt-pe,pw);
  for(const s of [-1,1]){
    box(s*pw/2,(pt+pe)/2,d/2+.35,pl,.08,2.1,RED,0,0,-s*ps);
    box(s*pw/2,(pt+pe)/2-.02,pv+.27,pl+.2,.17,.07,BOARD,0,0,-s*ps);
    box(s*.25,pt+.36,pv+.32,.1,.85,.06,0xe3e1db,0,0,-s*.68);
    box(s*1.02,1.45,pv,.13,2.9,.13,0x8f8a81);
  }
  box(0,2.78,pv,2.5,.14,.12,0x8f8a81);
  add(new T.ExtrudeGeometry(new T.Shape([[-1.25,2.85],[1.25,2.85],[0,pt-.12]].map(p=>new T.Vector2(...p))),{depth:.05,bevelEnabled:false}),0,0,pv-.02,WOOD);
  // 引き戸: 上はガラス、下は白い板
  box(0,1.5,d/2+.04,1.85,2.45,.1,0x8c877e);
  for(const s of [-1,1]){box(s*.43,1.45,d/2+.1,.83,2.2,.05,0xe9e8e3);box(s*.43,1.75,d/2+.13,.68,.95,.03,0x4a545a);box(s*.43,2.35,d/2+.13,.68,.18,.03,0x5a646a)}
  box(0,.12,d/2+.75,2.3,.3,1.3,0xa5a39c);box(0,-.12,d/2+1.55,2.3,.34,.5,0xa5a39c);
  for(let i=0;i<P.length;i+=3){for(const k of [0,1,2])P[i+k]*=K[k];const n=[0,1,2].map(k=>N[i+k]/K[k]),l=Math.hypot(...n);for(const k of [0,1,2])N[i+k]=n[k]/l}
  // 鳥居: 灰色の太い丸太を組んだ形
  const gy=Math.min(at(-1.4,GATE),at(1.4,GATE))-base,PIPE=0xa9b1bc,log=(u,y,r,l,rz)=>add(new T.CylinderGeometry(r*G,r*G,l*G,18),u*G,gy+y*G,GATE,PIPE,0,0,rz);
  for(const s of [-1,1])log(s*2.2,2.45,.21,5.9,s*.055);
  log(0,5.35,.25,7.2,Math.PI/2);log(0,4.25,.19,4.3,Math.PI/2);
  for(const s of [-1,1])log(s*2.06,4.25,.225,.12,s*.055);
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(P,3));geo.setAttribute('normal',new T.Float32BufferAttribute(N,3));geo.setAttribute('color',new T.Float32BufferAttribute(C,3));
  g0.add(new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true})));
  // 額
  const cv=document.createElement('canvas');cv.width=512;cv.height=128;const c=cv.getContext('2d');c.fillStyle='#b9b2a2';c.fillRect(0,0,512,128);c.strokeStyle='#4a443b';c.lineWidth=8;c.strokeRect(4,4,504,120);c.fillStyle='#1c1a17';c.font='900 88px serif';c.textAlign='center';c.textBaseline='middle';c.fillText('坂ノ下神社',256,68,470);
  const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;const plate=new T.Mesh(new T.PlaneGeometry(1.7*K[0],.42*K[1]),new T.MeshLambertMaterial({map}));plate.position.set(0,2.98*K[1],(pv+.09)*K[2]+.005);g0.add(plate);
  return (x,z,r=0)=>{
    if(Math.abs(x-O.x)>40+r||Math.abs(z-O.z)>40+r)return false;const [u,v]=local(x,z);
    return Math.abs(u)<w/2*K[0]+.05+r&&Math.abs(v)<d/2*K[2]+.05+r||Math.abs(u)<.65+r&&v>0&&v<1.65+r||[-1,1].some(s=>Math.hypot(u-s*2.3*G,v-GATE)<.2+r);
  };
}
