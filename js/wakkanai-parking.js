import { nearbyInstances } from './wakkanai-nearby.js?v=2';
import * as T from '../lib/three.module.js';

// One low-poly shell per silhouette. +Z is forward. No separate wheel,
// window, lamp or trim objects. Values are metres.
const types=[
  ['乗用車',1.69,4.31,1.39,-1.55,1.19,-1.02,.54],
  ['ワンボックス',1.68,4.36,1.93,-2.12,2.02,-2.03,1.59],
  ['軽トラ',1.39,3.29,1.76,.28,1.58,.33,1.34]
];
function shell(type,far=false){
  const [,w,d,h,rear,front,topRear,topFront]=types[type];
  const x=w/2,z=d/2,belt=type===2?.86:.91;
  const pos=[],rgb=[],color=new T.Color();
  const body=0xffffff,glass=0x59636b,rubber=0x2d2d2e;
  function tri(a,b,c,tint){
    pos.push(...a,...b,...c);
    color.setHex(tint);
    for(let i=0;i<3;i++)rgb.push(color.r,color.g,color.b);
  }
  function quad(a,b,c,d,tint){tri(a,b,c,tint);tri(a,c,d,tint)}
  function horizontal(y,u,v,r,tint){
    quad([-r,y,u],[-r,y,v],[r,y,v],[r,y,u],tint);
  }
  horizontal(belt,front,z,x,body);
  horizontal(h,topRear,topFront,x-.09,body);
  horizontal(belt,-z,rear,x,type===2?0x73767a:body);
  for(const f of [-1,1]){
    const end=f*z,lower=f===1?front:rear,upper=f===1?topFront:topRear;
    quad([-x,.23,end],[x,.23,end],[x,belt,end],[-x,belt,end],body);
    quad([-x,belt,lower],[x,belt,lower],[x-.09,h,upper],[-x+.09,h,upper],glass);
    quad([f*x,.23,-z],[f*x,.23,z],[f*x,belt,z],[f*x,belt,-z],body);
    const edge=(y,t)=>[f*(x-.09*t),belt+(h-belt)*t,y];
    quad(edge(rear,0),edge(front,0),edge(topFront,1),edge(topRear,1),glass);
    if(far)continue;
    if(type!==2){
      const mid=type===0?-.15:.6;
      quad([f*(x+.01),belt,mid],[f*(x+.01),belt,mid+.1],
        [f*(x-.08),h,mid+.1],[f*(x-.08),h,mid],body);
    }else{
      // Open cargo bed, light top rails and a dark inset.
      horizontal(belt+.01,-z,-z+.1,x,body);
      quad([f*x,belt,-z],[f*x,belt,rear],[f*(x-.09),belt,rear],[f*(x-.09),belt,-z],body);
    }
    for(const side of [-1,1]){
      const l=side*x*.93,r=side*x*.46,v=end+f*.012;
      quad([l,.59,v],[r,.59,v],[r,.76,v],[l,.76,v],f>0?0xfff8db:0xbc4946);
      const tire=(i)=>[side*(x+.012),.29+.29*Math.sin(Math.PI*i/3),end*.64+.31*Math.cos(Math.PI*i/3)];
      for(let i=1;i<5;i++)tri(tire(0),tire(i),tire(i+1),rubber);
    }
    // Flat tread faces close the gap under the bumper in an end view.
    for(const side of [-1,1]){
      const a=side*(x-.03),b=side*(x-.23),v=end*.64;
      quad([a,0,v],[b,0,v],[b,.28,v],[a,.28,v],rubber);
    }
    const v=end+f*.013;
    quad([-.17,.42,v],[.17,.42,v],[.17,.58,v],[-.17,.58,v],type===2?0xf7c65e:0xdddddb);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geo.computeVertexNormals();
  return geo;
}

export function parkedCars(root,height,free,lots,inside,paved){
  const cars=[],dummy=new T.Object3D(),bins=new Map();
  let seed=38;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const key=(x,z)=>Math.floor(x/12)*4096+Math.floor(z/12);
  function blocked(x,z,r=0){
    const list=bins.get(key(x,z));
    return list?.some(p=>{
      const dx=x-p.x,dz=z-p.z;
      return Math.abs(dx*p.c-dz*p.s)<p.a+r&&Math.abs(dx*p.s+dz*p.c)<p.b+r;
    })??false;
  }
  const colors=[0xf5f4ef,0xd0d1ce,0x636769,0xf5f6f5,0x535459,0xa8abad,0x7a8798,0x96615c];
  // marked: silhouette chosen by hand for a surveyed kerbside space.
  function car(lot,x,z,yaw,outline,marked){
    if(blocked(x,z,1.4))return;
    const c=Math.cos(yaw),s=Math.sin(yaw),y=height(x,z);
    const work=paved[Math.round(x/16)+600+1201*(Math.round(z/16)+400)]||x>1000||x< -5000;
    const n=rand(),type=marked??(n<(work ? .44 : .105)?2:n<(work ? .69 : .39)?1:0);
    const [name,w,d]=types[type];
    if(y<.5)return;
    for(const u of [-w/2,0,w/2])for(const v of [-d/2,0,d/2]){
      const a=x+c*u+s*v,b=z-s*u+c*v;
      if((outline&&!inside(a,b,outline))||blocked(a,b,.23)||Math.abs(height(a,b)-y)>.18||marked===undefined&&!free(a,b))return;
    }
    const p={lot,x,z,c,s,a:w/2,b:d/2,type:name};
    cars.push(p);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const id=key(x,z)+i*4096+j;
      if(!bins.has(id))bins.set(id,[]);
      bins.get(id).push(p);
    }
    const normal=new T.Vector3();
    height(x,z,normal);
    dummy.position.set(x,y+.025,z);
    dummy.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),normal);
    dummy.rotateY(yaw);dummy.updateMatrix();
    batches[type].push([dummy.matrix.clone(),type===2?0xe7e8e6:colors[Math.floor(rand()*colors.length)]]);
    return true;
  }
  const batches=types.map(()=>[]);
  function row(name,x,z,dx,dz,mask,yaw=0){
    for(let i=0;i<mask.length;i++)if(mask[i]!=='-')
      car(name,x+dx*i,z+dz*i,yaw+(mask[i]==='<'?Math.PI:0));
  }
  row('McDonald’s',-2138.7,492.5,2.6,0,'<<->-<');
  row('McDonald’s',-2138.7,528.5,2.6,0,'->>-<-');
  row('DAISO',-2337.5,479.3,0,2.6,'>>-<->->>',Math.PI/2);
  row('青山',-2319.7,470.3,2.6,0,'<<->');
  row('靴店',-2377.3,413.3,0,2.6,'<-<<->-',Math.PI/2);
  const a=-.294,c=Math.cos(a),s=Math.sin(a);
  for(const u of [55,70])
    row('西條',-2959.9+u*c-24*s,263.9-u*s-24*c,2.75*s,2.75*c,
      u===55?'->>-<>-->>-<<-->-->-':'<--<<->-<<--<->--<<-',a+Math.PI/2);
  row('ララプラザ',-2556,601,2.72,0,'<<<-->>-<-<<--<<--<><-');
  row('シティ',-2388,1596,2.75,0,'>->>--<<-<->><-');
  row('生鮮市場',-2093,1612,2.75,0,'<->>>--<<-<<');
  row('ツルハ',-3575,103,2.55,1.08,'>>-<->>--<',2.74);
  row('花いちもんめ',-1769,569,0,2.7,'<-<<-->>-',-Math.PI/2);
  // The dealers use the same three shells as the other parking areas.
  for(let i=0;i<7;i++){
    car('DAIHATSU',-1810.5+13.18,514.2+16-i*2.64,Math.PI/2);
    const u=15+i*3.2;
    car('COROLLA',-2729.7+u*Math.cos(.28)+6*Math.sin(.28),
      421.2+u*Math.sin(.28)-6*Math.cos(.28),-.28);
  }
  for(const z of [-1506.5,-1490.5,-1484.5])row('市立病院',-4420.7,z,2.6,0,'<->>-<>--<<->');
  row('ホテル',-4064,-2162,2.7,0,'<<--<->>-<');
  row('水夢館',-4058,-2069,2.7,0,'<->-->--<<');
  // Orient rows along the longest surveyed edge. Reserve a 6 m aisle
  // between rows and leave interrupted stretches at the entrances.
  const fixed=cars.slice();
  lots.forEach((lot,index)=>{
    let yaw=0,longest=0;
    for(let i=0;i<lot.length;i++){
      const [x,z]=lot[i],[u,v]=lot[(i+1)%lot.length],len=Math.hypot(u-x,v-z);
      if(len>longest){longest=len;yaw=Math.atan2(z-v,u-x)}
    }
    if(longest<11)return;
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const us=lot.map(([x,z])=>x*c-z*s),vs=lot.map(([x,z])=>x*s+z*c);
    const left=Math.min(...us),right=Math.max(...us),back=Math.min(...vs),front=Math.max(...vs);
    if(front-back<10)return;
    let count=0;
    const cap=Math.min(24,Math.ceil((right-left)*(front-back)/105));
    for(let v=back+3.7;v<front-3;v+=11.5){
      for(let u=left+2.5;u<right-2&&count<cap;u+=2.75){
        if(rand()>.42||Math.abs(u-(left+right)/2)<3.5)continue;
        const x=c*u+s*v,z=c*v-s*u;
        if(fixed.some(p=>Math.abs(p.x-x)<7&&Math.abs(p.z-z)<7))continue;
        if(car(index,x,z,yaw+(rand()<.5?Math.PI:0),lot))count++;
      }
    }
  });
  // Station front: one car along each drawn line, nose towards the second point.
  for(const [x,z,u,v,type] of [
    [-4144.25,-1921.75,-4146.5,-1920.75,0],
    [-4152,-1919,-4155.5,-1917.75,1],
    [-4172.25,-1909.5,-4177.5,-1906.75,0],
    // Lot west of the forecourt.
    [-4212.25,-1877.25,-4212.25,-1880.75,0],
    [-4217,-1877.5,-4217,-1880.75,1],
    [-4226,-1881,-4226,-1877.5,0],
    [-4231.75,-1880.75,-4232,-1877.25,2],
    [-4225.75,-1891.75,-4225.75,-1888,1],
    [-4231.25,-1887.75,-4231.25,-1891.75,0],
  ])car('稚内駅前',(x+u)/2,(z+v)/2,Math.atan2(u-x,v-z),undefined,type);
  const refresh=batches.map((list,type)=>{
    const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    const mesh=new T.InstancedMesh(shell(type),mat,list.length);
    mesh.castShadow=false;
    mesh.receiveShadow=false;
    const shade=new T.Color();
    list.forEach(([m,tint],i)=>{
      mesh.setMatrixAt(i,m);
      mesh.setColorAt(i,shade.setHex(tint));
    });
    mesh.name='Wakkanai parked '+types[type][0];
    root.add(mesh);
    const distant=new T.InstancedMesh(shell(type,true),mat,list.length);
    distant.instanceMatrix.array.set(mesh.instanceMatrix.array);
    distant.instanceColor=mesh.instanceColor?.clone()??null;
    distant.name=mesh.name+' distant';
    root.add(distant);
    const close=nearbyInstances([mesh],150),far=nearbyInstances([distant],300,150);
    return position=>{close(position);far(position)};
  });
  root.userData.parkedCars=cars;
  function update(playerPosition){
    for(const draw of refresh)draw(playerPosition);
  }
  return {blocked,update};
}
