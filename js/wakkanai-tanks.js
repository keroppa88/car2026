// 北洋ふ頭の油槽所(利用者の線と写真)。階段・手すり・配管・文字は付けない、シンプルな形(利用者の指示)。
// 大きさは地図の測量値。位置は利用者の線の中。
import * as T from '../lib/three.module.js';
export const depotPlot=[[-3736.25,-1044.75],[-3733.25,-948.75],[-3488.75,-956.75],[-3494,-1048.25]];
const mint=0xc9ded9, cream=0xe6e3d8;
// x, z, 半径, 高さ, 色
const drums=[
  [-3646.2,-992.6,8.7,13.5,mint],[-3609.3,-1008.7,6.4,15,mint],[-3612.4,-990.5,7.2,15.5,mint],   // 赤: 中くらい
  [-3599.6,-1033.6,4.3,11.5,cream],[-3584.6,-1024.6,4.3,11.5,cream],[-3599.2,-1022.9,4.3,11.5,mint],   // 水色: 小さい
  [-3589.1,-1000.9,9.4,16.5,mint],[-3590.4,-977.2,9.5,16.5,mint],   // 黒: 大きい
  [-3511.2,-1008.5,4,5.5,mint],   // 黄緑: 小さい
];
const spheres=[[-3550.3,-1028.3,7],[-3549.2,-1012.9,5.6]];   // 白: 球体
// 小屋: x, z, 幅, 奥行, 向き, 高さ, 屋根の色
const blue=0x4a7192, slate=0x69737c, sheds=[
  [-3672.1,-1027,10.3,11.8,1.56,4.6,blue],[-3695,-994.4,23.7,9.8,-.01,5.2,blue],[-3696.5,-963.8,11.5,15.1,1.56,4.8,slate],
  [-3676.5,-964.5,20.9,5.2,3.13,4.2,blue],[-3612.9,-967.8,20.5,5.7,0,3.8,blue],[-3560.5,-969.6,15.1,4.6,1.57,3.4,slate],
  [-3524.6,-979.4,7.6,5.2,1.57,3.6,blue],[-3543.8,-998.4,4.2,5.1,1.57,3,slate],[-3525,-1011.2,10.2,4.1,1.57,3.4,blue],
  [-3540.7,-965.3,7.2,12.9,1.57,4,slate],
];
const bund=[[-3665,-1011.5],[-3627.5,-1011.5],[-3627.5,-1041],[-3571.8,-1041],[-3571.8,-963.6],[-3600.5,-963.6],[-3600.5,-972.8],[-3665,-972.8]];

// 舗装: 明るさ, 四角形。北西のすみと東の端は芝のまま
export const depotPaving=[
  [.62,[[-3734.5,-1022],[-3670,-1022],[-3670,-951.5],[-3733,-950]]],
  [.9,[[-3670,-1011.5],[-3627.5,-1011.5],[-3627.5,-952.5],[-3670,-951.5]]],
  [.9,[[-3627.5,-1041.5],[-3568,-1041.5],[-3568,-954],[-3627.5,-952.5]]],
  [.78,[[-3568,-1043],[-3520,-1044],[-3520,-956],[-3568,-954]]],
];

export function oilDepot(root,height){
  const xyz=[],nor=[],rgb=[],m=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),n=new T.Matrix3(),v=new T.Vector3(),tint=new T.Color();
  function add(geo,x,y,z,color,yaw=0,pitch=0,roll=0){
    m.compose(v.set(x,y,z).clone(),q.setFromEuler(e.set(pitch,yaw,roll,'YXZ')),new T.Vector3(1,1,1));
    n.getNormalMatrix(m); tint.set(color);
    const g=geo.index?geo.toNonIndexed():geo,p=g.attributes.position,o=g.attributes.normal;
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).applyMatrix4(m); xyz.push(v.x,v.y,v.z);
      v.fromBufferAttribute(o,i).applyMatrix3(n).normalize(); nor.push(v.x,v.y,v.z);
      rgb.push(tint.r,tint.g,tint.b);
    }
  }
  for(const [x,z,r,h,color] of drums){
    const y=height(x,z);
    add(new T.CylinderGeometry(r,r,h+1,40,1,true),x,y+(h-1)/2,z,color);
    add(new T.ConeGeometry(r+.12,r*.09,40,1,true),x,y+h+r*.045,z,0xe9ecea);
    add(new T.CylinderGeometry(r+.12,r+.12,.22,40,1,true),x,y+h-.1,z,0xb4c4c1);
    add(new T.CylinderGeometry(r+.5,r+.5,1.2,40),x,y-.35,z,0x9d9b94);   // 基礎
  }
  for(const [x,z,r] of spheres){
    const y=height(x,z),mid=r+2;
    add(new T.SphereGeometry(r,32,20),x,y+mid,z,0xefece1);
    for(let i=0;i<8;i++){
      const a=(i+.5)*Math.PI/4,d=r+.05,c=Math.cos(a),s=Math.sin(a);
      add(new T.CylinderGeometry(.32,.32,mid*.55+1,8),x+c*d,y+mid*.275-.5,z+s*d,0x8c96ab);
      add(new T.CylinderGeometry(.28,.28,mid*.5,8),x+c*d,y+mid*.8,z+s*d,0xefece1);
      // となりの脚との筋かい
      const b=a+Math.PI/4,dx=(Math.cos(b)-c)*d,dz=(Math.sin(b)-s)*d,flat=Math.hypot(dx,dz),rise=mid*.62;
      for(const k of [-1,1])
        add(new T.BoxGeometry(.13,.13,Math.hypot(flat,rise)),x+c*d+dx/2,y+.4+rise/2,z+s*d+dz/2,0xe4e2d9,Math.atan2(dx,dz),k*Math.atan2(rise,flat));
    }
    add(new T.CylinderGeometry(1.1,1.1,.5,12),x,y+mid+r+.1,z,0xc9ccca);
  }
  for(const [x,z,w,d,a,h,roof] of sheds){
    const y=height(x,z),yaw=-a,wide=w>=d,long=wide?w:d,half=(wide?d:w)/2,rise=half*.32;
    // 切妻: 断面を長い方向へ押し出す
    const body=new T.ExtrudeGeometry(new T.Shape([[-half,-1],[half,-1],[half,h],[0,h+rise],[-half,h]].map(p=>new T.Vector2(...p))),{depth:long,bevelEnabled:false});
    const lid=new T.ExtrudeGeometry(new T.Shape([[-half-.3,h-.1],[0,h+rise],[half+.3,h-.1],[half+.3,h+.08],[0,h+rise+.2],[-half-.3,h+.08]].map(p=>new T.Vector2(...p))),{depth:long+.6,bevelEnabled:false});
    body.translate(0,0,-long/2); lid.translate(0,0,-long/2-.3);
    const turn=yaw+(wide?Math.PI/2:0);
    add(body,x,y,z,0xd9dcdb,turn); add(lid,x,y,z,roof,turn);
    const c=Math.cos(turn),s=Math.sin(turn);
    for(const f of [-1,1])for(let k=-long/2+2;k<long/2-1;k+=4)
      add(new T.BoxGeometry(.08,1,1.4),x+f*(half+.03)*c+k*s,y+h*.52,z-f*(half+.03)*s+k*c,0x4b5a63,turn);
  }
  // タンクのまわりの低いコンクリートの囲い
  bund.forEach(([x,z],i)=>{
    const [u,w]=bund[(i+1)%bund.length],dx=u-x,dz=w-z,l=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz),y=height((x+u)/2,(z+w)/2);
    add(new T.BoxGeometry(.35,2.1,l+.35),(x+u)/2,y+.55,(z+w)/2,0x8a8379,yaw);
  });
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(nor,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  const obj=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true}));
  obj.name='Oil depot';
  root.add(obj);
  return (x,z,r=0)=>{
    if(x< -3740-r||x> -3485+r||z< -1050-r||z> -945+r)return false;
    if(drums.some(([a,b,d])=>Math.hypot(x-a,z-b)<d+.3+r)||spheres.some(([a,b,d])=>Math.hypot(x-a,z-b)<d+.4+r))return true;
    if(sheds.some(([a,b,w,d,t])=>{const c=Math.cos(t),s=Math.sin(t),u=(x-a)*c+(z-b)*s,k=(z-b)*c-(x-a)*s;return Math.abs(u)<w/2+r&&Math.abs(k)<d/2+r;}))return true;
    return bund.some(([a,b],i)=>{
      const [c,d]=bund[(i+1)%bund.length],l=(c-a)**2+(d-b)**2,t=Math.max(0,Math.min(1,((x-a)*(c-a)+(z-b)*(d-b))/l));
      return Math.hypot(x-a-t*(c-a),z-b-t*(d-b))<.2+r;
    });
  };
}
