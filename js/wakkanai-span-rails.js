import * as T from '../lib/three.module.js';

// Surveyed outer edges, including the gaps for side roads.
const edges = [
  [-2651,419.75,-2671.5,415.25],
  [-2669.5,391.25,-2649,396.25],
  [-2644,544.25,-2669.75,536.5],
  [-2634,534.75,-2665.5,525.25],
  [-2721.5,671.75,-2689.25,685.75,-2679.75,689],
  [-2659,671.5,-2671.5,669,-2686.5,663.75,-2713,651.25],
  [-2850.25,725,-2819,744.25,-2785.75,761],
  [-2790,773,-2830.25,752.5],
  [-2835.5,749.25,-2856,737.5],
  [-2944.5,748.75,-2949,768.5,-2950.75,792.75,-2948.75,825.75],
  [-2963.75,795,-2962.5,776.75,-2960.5,760.5,-2957.5,745.25],
  [-2963.75,802,-2962.5,823.75,-2959.5,848,-2957.5,873.5,-2950.75,957.25,-2934,1057.25],
  [-3124.75,1106.25,-3126.25,1148],
  [-3129.75,1106.5,-3131.25,1148.5],
  [-3148.5,1275.75,-3161.5,1289.5],
  [-3144,1280.25,-3157,1295]
];

const walk = (r,s) => r.walkSide && r.walkSide !== s ? 0 : r.walk || 0;
const key = (x,z) => Math.floor(x/16)*4096 + Math.floor(z/16);
function distance(x,z,a,b) {
  const dx=b[0]-a[0], dz=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz || 1)));
  return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
}

export function crossingRails(root, streets, height, bank, wet, bridge) {
  const cells=new Map(), batches=new Map(), posts=new Set();
  function nearby(x,z,r,fn) {
    for(let i=Math.floor((x-r)/16);i<=Math.floor((x+r)/16);i++)
      for(let j=Math.floor((z-r)/16);j<=Math.floor((z+r)/16);j++)
        for(const part of cells.get(i*4096+j)||[]) if(fn(...part))return true;
    return false;
  }
  const dummy=new T.Object3D();
  function beam(a,b,y,h,w,colour) {
    const x=(a[0]+b[0])/2,z=(a[1]+b[1])/2;
    const dx=b[0]-a[0],dz=b[1]-a[1],dy=b[2]-a[2];
    dummy.position.set(x,y+(a[2]+b[2])/2,z);
    dummy.rotation.set(0,-Math.atan2(dz,dx),Math.atan2(dy,Math.hypot(dx,dz)),'YXZ');
    dummy.scale.set(Math.hypot(dx,dz,dy)+.025,h,w);
    dummy.updateMatrix();
    const id=colour+':'+key(x/16,z/16);
    if(!batches.has(id))batches.set(id,{colour,items:[]});
    batches.get(id).items.push(dummy.matrix.clone());
  }
  function panel(a,b,fence,manual) {
    const x=(a[0]+b[0])/2,z=(a[1]+b[1])/2;
    if(!manual && nearby(x,z,10,(p,q,fixed)=>
      distance(x,z,p,q)<(fixed?6:.7)))return;
    const id=key(x,z);
    if(!cells.has(id))cells.set(id,[]);
    cells.get(id).push([a,b,manual]);
    const colour=fence?0x48535a:0xd3d7d7;
    for(const p of [a,b]){
      p[2]=height(p[0],p[1]);
      const k=Math.round(p[0]*10)+','+Math.round(p[1]*10);
      if(posts.has(k))continue;
      posts.add(k);
      const top=fence?1.12:.84;
      beam([p[0]-.06,p[1],p[2]],[p[0]+.06,p[1],p[2]],top/2-.05,top+.1,.12,colour);
    }
    if(fence){
      for(const y of [.26,.53,.8,1.1])beam(a,b,y,y>1?.09:.045,.075,colour);
    }else{
      beam(a,b,.62,.32,.09,colour);
      for(const y of [.51,.73])beam(a,b,y,.06,.15,0xabb4b9);
    }
  }
  function split(a,b,fn){
    const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/2.5);
    let p=a;
    for(let i=1;i<=n;i++){
      const q=[a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n];
      fn(p,q);
      p=q;
    }
  }
  for(const line of edges)for(let i=2;i<line.length;i+=2){
    const a=line.slice(i-2,i),b=line.slice(i,i+2);
    const x=(a[0]+b[0])/2,z=(a[1]+b[1])/2;
    let best=Infinity,fence=false;
    for(const r of streets.all){
      if(x<Math.min(r.x,r.u)-24||x>Math.max(r.x,r.u)+24||z<Math.min(r.z,r.v)-24||z>Math.max(r.z,r.v)+24)continue;
      if(Math.abs((b[0]-a[0])*r.dx+(b[1]-a[1])*r.dz)<.8*Math.hypot(b[0]-a[0],b[1]-a[1]))continue;
      const s=(x-r.x)*r.dz-(z-r.z)*r.dx>0?1:-1;
      const w=s*(r.w+walk(r,s));
      const d=distance(x,z,r.a(w),r.b(w));
      if(d<best){best=d;fence=walk(r,s)>0;}
    }
    split(a,b,(p,q)=>panel(p,q,fence,true));
  }

  // The water mesh has holes at road decks. Probe beyond both verges.
  for(const r of streets.all){
    if(r.landing)continue;
    const n=Math.ceil(Math.hypot(r.u-r.x,r.v-r.z)/2.4);
    const sides=[-1,1].map(s=>{
      const width=walk(r,s),outer=r.w+width;
      const offset=s*(outer-(width ? .18 : .08));
      const a=r.a(offset),b=r.b(offset);
      return {s,outer,width,at:t=>[a[0]+(b[0]-a[0])*t,b[1]+(b[1]-a[1])*t]};
    });
    for(let i=0;i<n;i++){
      const t=(i+.5)/n,x=r.x+(r.u-r.x)*t,z=r.z+(r.v-r.z)*t;
      if(bridge.near(x,z))continue;
      const y=height(x,z);
      let water=0,drops=0;
      for(const {s,outer} of sides){
        const test=(d,fn)=>fn(x+s*r.dz*(outer+d),z-s*r.dx*(outer+d));
        if(test(1,wet)||test(4,wet)||test(8,wet))water++;
        if(test(9,bank)<y-2.2) drops++;
      }
      if(water<2 && drops<2)continue;
      for(const {width,at} of sides){
        const a=at(i/n),b=at((i+1)/n);
        if((b[0]-a[0])*r.dx+(b[1]-a[1])*r.dz<=0)continue;
        split(a,b,(p,q)=>{
          if(!streets.openEdge((p[0]+q[0])/2,(p[1]+q[1])/2,r))return;
          panel(p,q,width>0,false);
        });
      }
    }
  }
  const box=new T.BoxGeometry(1,1,1),materials=new Map();
  for(const {colour,items} of batches.values()){
    if(!materials.has(colour))materials.set(colour,new T.MeshLambertMaterial({color:colour}));
    const mesh=new T.InstancedMesh(box,materials.get(colour),items.length);
    items.forEach((m,i)=>mesh.setMatrixAt(i,m));
    root.add(mesh);
  }
  return (x,z,r=0)=>nearby(x,z,r+2,(a,b)=>distance(x,z,a,b)<r+.09);
}
