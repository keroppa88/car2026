import * as T from '../lib/three.module.js';

// Survey limits only. Each row pairs the two sides of one crossing.
// Width in decimetres, then the two edge guides in world metres.
const crossings=[
  [164,[-2666.75,393.75,-2650.75,397.25],[-2670.75,415.25,-2652.5,419.75]],
  [74,[-2653.5,284.5,-2642,285.75],[-2658,295.5,-2642,298]],
  [138,[-2507.5,-30.25,-2497,-30.5],[-2508.5,-49.5,-2496.5,-49.75]],
  [70,[-2494.5,-226.75,-2515.25,-226.75],[-2515.5,-238.5,-2484.25,-238.25]],
  [70,[-2665.5,527,-2640,535],[-2647.25,544.75,-2670.25,537.5]],
  [148,[-2708.75,678.5,-2684.75,688.25],[-2678.75,669.25,-2702.25,658.75]],
  [70,[-2847,729,-2825.5,742],[-2835.5,749.75,-2852.5,739.25]],
  [70,[-3140.75,1505.25,-3101,1506],[-3100.5,1494.25,-3141,1493.25]],
  [70,[-2144.25,1520.5,-2111.75,1521.5],[-2111.75,1510.25,-2144,1509.25]],
  [70,[-2125.25,1053.25,-2096,1056.75],[-2096,1045.25,-2124.5,1042.25]],
  [70,[-2129.75,838,-2092.5,836],[-2093,824.5,-2131.25,827]],
  [164,[-1857.5,693.25,-1857.5,645],[-1836,691.5,-1836,644]],
  [178,[-1703.5,564,-1670,563.75],[-1670.25,540.5,-1703.5,540.5]],
  [70,[-1701.75,495.75,-1664,496],[-1664.25,484.5,-1702.5,484.5]],
  [74,[-1850.25,1974.75,-1798,1963.5],[-1801,1951.75,-1852,1963]],
  [164,[-1843.75,1596.5,-1846.75,1564.25],[-1822.5,1594.75,-1825.75,1562.25]],
  [70,[-2001.25,1524,-1971,1524],[-1971.25,1512.25,-2004.5,1512.25]],
  [164,[-3049.75,277.25,-3033.5,284],[-3052,300,-3044.75,303.25]],
  [70,[-3118.75,403.5,-3112,406.25],[-3105.5,397,-3112.25,393.75]],
  [74,[-3015.5,194.75,-2998.75,202],[-2994.5,191.25,-3009.75,183.5]],
  [138,[-2996.75,-24,-2984,-23.5],[-2983.5,-42.75,-2996,-43]],
  [70,[-3001,-167,-2974.75,-166.5],[-2991.25,-155,-2978.75,-155]],
  [178,[2284.75,-287.5,2429.75,-283.25],[2426.75,-306.75,2302.25,-307.75]],
  [70,[2191.25,-388,2328.25,-437.25],[2324,-448,2197.5,-401]],
  [70,[2889,-68.25,2885.75,-185.5],[2900.5,-69.5,2896.75,-186.25]],
  [70,[3059.25,94.75,3169.25,93.25],[3169,82.5,3057.75,83.25]],
  [40,[3349.5,1086.25,3309.25,1063.5],[3347,1092,3306.75,1069.5]],
  [74,[-2951,810.5,-2946.5,754],[-2958.25,752,-2963.5,795.25],[-2964,802,-2962.75,815.5]]
];

// Intersect only the surveyed runs with the same cross sections that
// buildRoads uses. Never sample the river bank or alter wheel contacts.
function bridgeEdges(roads,height,emit){
  for(const [width,...lines] of crossings){
    const nearby=roads.filter(r=>Math.max(r.x,r.u)>=Math.min(lines[0][0],lines[0][2])-50 &&
      Math.min(r.x,r.u)<=Math.max(lines[0][0],lines[0][2])+50 &&
      Math.max(r.z,r.v)>=Math.min(lines[0][1],lines[0][3])-50 &&
      Math.min(r.z,r.v)<=Math.max(lines[0][1],lines[0][3])+50);
    for(const line of lines){
      const [x,z,u,v]=line,L=Math.hypot(u-x,v-z),dx=(u-x)/L,dz=(v-z)/L;
      const along=(a,b)=>(a-x)*dx+(b-z)*dz;
      const across=(a,b)=>(a-x)*dz-(b-z)*dx;
      const other=lines[line===lines[0]?1:0];
      const sign=-Math.sign(across(other[0],other[1])+across(other[2],other[3]));
      for(const r of nearby){
        const dot=r.dx*dx+r.dz*dz;
        if(r.w*20!==width||Math.abs(dot)<.88)continue;
        const side=sign*Math.sign(dot);
        const walk=r.walkSide&&r.walkSide!==side?0:r.walk;
        const offset=side*(r.w+walk-.10);
        const a=r.a(offset),b=r.b(offset),s=along(...a),d=along(...b)-s;
        if(Math.abs(d)<.01)continue;
        const lo=Math.max(0,Math.min(-s/d,(L-s)/d)),hi=Math.min(1,Math.max(-s/d,(L-s)/d));
        if(hi<=lo)continue;
        const at=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
        if(Math.abs(across(...at((lo+hi)/2)))>(L>100?8:4))continue;
        const h=r.heights?.[side];
        // Match the raised pavement mesh, including its decimated vertices.
        const n=h?h.length-1:Math.ceil(r.len/1.1);
        let prior=0;
        for(let i=1;i<=n;i++){
          if(h&&!r.walkSide&&i<n&&i%72&&i-prior<4&&h[i-1]===h[i]&&h[i]===h[i+1])continue;
          const t0=prior/n,t1=i/n,j=prior;
          prior=i;
          if(t1<=lo||t0>=hi)continue;
          const raised=h&&(h[j]||h[i]);
          const level=(t,k)=>height(...at(t))+(raised ? .025+h[k] : walk ? .021 : .025);
          const y0=level(t0,j),y1=level(t1,i);
          const point=t=>[...at(t),y0+(y1-y0)*(t-t0)/(t1-t0)];
          const start=Math.max(lo,t0),end=Math.min(hi,t1);
          const count=Math.ceil((end-start)*r.len/2.5);
          for(let k=0;k<count;k++){
            const p=point(start+(end-start)*k/count),q=point(start+(end-start)*(k+1)/count);
            // Leave intersecting carriageways open, including at bridge ends.
            if(nearby.some(o=>{
              if(o===r||Math.abs(o.dx*r.dx+o.dz*r.dz)>.95)return false;
              return [p,q].some(([a,b])=>{
                const x=a-o.x,z=b-o.z,t=x*o.dx+z*o.dz;
                return t>=0&&t<=o.len&&Math.abs(x*o.dz-z*o.dx)<o.w+.1;
              });
            }))continue;
            emit(p,q,line);
          }
        }
      }
    }
  }
}

export function bridgeRails(root,roads,height){
  const cells=new Map(),posts=new Set();
  const up=new T.Vector3(0,1,0),obj=new T.Object3D(),axis=new T.Vector3();
  function bar(x,y,z,u,v,w,size){
    axis.set(u-x,v-y,w-z);
    const length=axis.length();
    if(length<.01)return;
    obj.position.set((x+u)/2,(y+v)/2,(z+w)/2);
    obj.scale.set(size,length+.025,size);
    obj.quaternion.setFromUnitVectors(up,axis.normalize());
    obj.updateMatrix();
    const key=Math.floor(x/160)*4096+Math.floor(z/160);
    if(!cells.has(key))cells.set(key,[]);
    cells.get(key).push(obj.matrix.clone());
  }
  function post(x,z,y){
    const key=Math.round(x*10)+','+Math.round(z*10);
    if(posts.has(key))return;
    posts.add(key);
    bar(x,y-.025,z,x,y+1.12,z,.095);
  }
  bridgeEdges(roads,height,([x,z,y],[u,w,v])=>{
    post(x,z,y);post(u,w,v);
    for(const rise of [.26,.53,.8,1.08])
      bar(x,y+rise,z,u,v+rise,w,rise===1.08 ? .085 : .05);
  });
  const cube=new T.BoxGeometry(),mat=new T.MeshLambertMaterial({color:0x50595d});
  for(const entries of cells.values()){
    const batch=new T.InstancedMesh(cube,mat,entries.length);
    batch.name='Wakkanai bridge rail';
    entries.forEach((matrix,i)=>batch.setMatrixAt(i,matrix));
    batch.computeBoundingSphere();
    root.add(batch);
  }
}
