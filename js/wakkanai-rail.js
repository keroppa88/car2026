import * as T from '../lib/three.module.js';

// Distances follow the OSM polyline from the end of the station model.
function alignment(path) {
  const s = [0];
  for (let i = 1; i < path.length; i++) {
    const [x, z] = path[i - 1];
    s.push(s[i - 1] + Math.hypot(path[i][0] - x, path[i][1] - z));
  }
  const length = s.at(-1);
  let i = 1;
  function sample(d) {
    d = Math.max(0, Math.min(length, d));
    while (i > 1 && d < s[i - 1]) i--;
    while (d > s[i]) i++;
    const f = (d - s[i - 1]) / (s[i] - s[i - 1]);
    const [x, z] = path[i - 1];
    return [x + (path[i][0] - x) * f, z + (path[i][1] - z) * f];
  }
  // Ease the corners without moving either end of a turnout.
  function point(d) {
    const w = Math.min(6, d, length - d);
    const a = sample(d - w), b = sample(d), c = sample(d + w);
    return [(a[0] + 2*b[0] + c[0])/4, (a[1] + 2*b[1] + c[1])/4];
  }
  return { point, length };
}

// Sample the same smoothed track as the rendered rails. Exclude the
// viaduct so streets underneath keep their normal pavement.
export function railCorridor(tracks){
  const cells=new Map();
  tracks.forEach(({path},index)=>{
    const {point,length}=alignment(path);
    for(let s=0;s<length;s+=4){
      if(!index&&s>=332&&s<1108)continue;
      const [x,z]=point(s),[u,v]=point(Math.min(s+4,length));
      const dx=u-x,dz=v-z,seg={x,z,dx,dz,len2:dx*dx+dz*dz||1,index};
      for(let i=Math.floor((Math.min(x,u)-7)/16);i<=Math.floor((Math.max(x,u)+7)/16);i++)
        for(let j=Math.floor((Math.min(z,v)-7)/16);j<=Math.floor((Math.max(z,v)+7)/16);j++){
          const key=i*4096+j;
          if(!cells.has(key))cells.set(key,[]);
          cells.get(key).push(seg);
        }
    }
  });
  return (x,z,except=-1)=>{
    const list=cells.get(Math.floor(x/16)*4096+Math.floor(z/16));
    if(!list)return Infinity;
    let best=Infinity;
    for(const r of list){
      if(r.index===except)continue;
      const a=x-r.x,b=z-r.z,t=Math.max(0,Math.min(1,(a*r.dx+b*r.dz)/r.len2));
      best=Math.min(best,(a-t*r.dx)**2+(b-t*r.dz)**2);
    }
    return Math.sqrt(best);
  };
}

// Drawn areas where the line has no trackside fence.
const unfenced=[
  [[-3050.5,1500.75],[-2982.75,1504],[-2931,1776.25]],
  [[-2932.25,1768.75],[-3029,2240.5],[-3173.75,2401],[-3573.25,2548],[-3615.5,2802],[-3778.5,3101],
   [-4152.25,3264],[-4246.75,3431],[-4238.5,3657],[-4513,4092.25],[-4724.25,4209.5],[-5136.5,4329.75],
   [-5163.75,4660.25],[-4994.5,4883.75],[-4980.5,5186],[-5185.5,5234.5],[-5184.5,4908.5],[-5333.25,4649],
   [-5292.25,4371.75],[-5194,4182.25],[-4888.5,4113],[-4461.25,3818],[-4347.75,3625.25],[-4380.75,3289.25],
   [-4176.5,3067],[-3762.25,2864.25],[-3636.5,2503.5],[-3377.5,2255.5],[-3177.25,2243],[-3040,1807.25],
   [-3034.25,1620.5],[-3050.5,1500]]
];
const bare=(x,z)=>unfenced.some(ring=>{
  let hit=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j];
    if((b>z)!==(d>z) && x<(c-a)*(z-b)/(d-b)+a)hit=!hit;
  }
  return hit;
});

export function soyaLine(root, tracks, height, streetClear, railDistance) {
  const clear = new Set(), columns = [];
  const cube = new T.BoxGeometry(), material = new T.MeshLambertMaterial();
  const obj = new T.Object3D(), color = new T.Color();
  const batches = new Map();
  const concrete = 0xa6a6a0, steel = 0x989c9d, dark = 0x29292b;
  function box(x, y, z, w, h, d, tint, yaw = 0, slope = 0, roll = 0) {
    const key = Math.floor(x / 160) + 256 * Math.floor(z / 160);
    if (!batches.has(key)) batches.set(key, []);
    obj.position.set(x,y,z);
    obj.rotation.set(-slope,yaw,roll,'YXZ');
    obj.scale.set(w,h,d);
    obj.updateMatrix();
    // Keep the deck, piers and ballast as a prefix for distant views.
    const tier = w>=1.5 && (d>1 || h>.7) ? (h>.4 ? 0 : 1) : 2;
    batches.get(key).push([obj.matrix.clone(), tint,tier]);
  }
  const fence=chainLink(root);
  const green=chainLink(root,'#228451');
  const stationLines=[
    [[-4138.25,-1852.75],[-4136.25,-1852.75],[-4137,-1783.25],[-4138.25,-1745.5],[-4140.75,-1715],[-4146.5,-1652.25]],
    [[-4140.5,-1651],[-4129.75,-1765.25],[-4129.75,-1770],[-4130,-1781.25],[-4118.25,-1780.75],[-4117.25,-1835.75],[-4124.5,-1835.75],[-4123.25,-1908]]
  ];
  for(const line of stationLines){
    let [x,z]=line[0],y=height(x,z);
    box(x,y+.77,z,.075,1.76,.075,0x227447);
    for(const [u,v] of line.slice(1)){
      const a=x,b=z,dx=u-a,dz=v-b,yaw=Math.atan2(dx,dz);
      const n=Math.ceil(Math.hypot(dx,dz)/2.5);
      for(let i=1;i<=n;i++){
        const X=a+dx*i/n,Z=b+dz*i/n,Y=height(X,Z);
        const span=Math.hypot(X-x,Z-z),rise=Y-y;
        box(X,Y+.77,Z,.075,1.76,.075,0x227447,yaw);
        box((X+x)/2,(Y+y)/2+1.55,(Z+z)/2,.05,.05,Math.hypot(span,rise),0x288651,yaw,Math.atan2(rise,span));
        green.panel(x,y,z,X,Y,Z,Math.max(1,Math.round(span*7.2)));
        x=X;y=Y;z=Z;
      }
    }
  }
  green.finish();
  // Main line and yard sidings in wakkanai-rail.json. Keep the outer
  // perimeter when removing the parallel interior runs (s in metres).
  function omitFence(index,side,s,x){
    switch(index){
      case 0: return (s>=1109 && s<1178) ||
        (side>0 && s>1451 && s<1950) ||
        (side<0 && x>=-3807 && x<-3433 && s<2600);
      case 1: case 6: case 7: case 8: case 9: case 10: return true;
      case 2: return s<12.5;
      case 5: return side>0 && x>=-3706.5 && x<=-3658.5; // 南稚内駅ホーム
      case 11: return side>0 || x>=-3553;
      case 12: return side>0 && s<187.5;
      default: return false;
    }
  }
  // Join the surveyed returns to the nearest retained post on the same side.
  const returns=[
    [[-4302.75,-638],[-4299,-620,0,1]],
    [[-4307.5,-639.5],[-4304.5,-618.5,0,-1]],
    [[-4224.5,-376,0,1],[-4189.25,-395.5],[-4185.25,-387.5]],
    [[-3935,29,2,1],[-3941.5,19],[-3906.75,-15.75],[-3902.5,-20],
     [-3966.25,-88],[-3989.5,-100.5],[-4046.75,-154.75],[-4098,-253]],
    [[-3441.25,391.25,12,1],[-3431.25,375.75,0,-1]]
  ];
  const ends=returns.flat().filter(p=>p.length===4);
  const joins=new Map();
  function link(X,Y,Z,x,y,z,repeats=18){
    const dx=x-X,dz=z-Z,dy=y-Y,span=Math.hypot(dx,dz);
    box((X+x)/2,(Y+y)/2+1.55,(Z+z)/2,.042,.045,Math.hypot(span,dy),0x676a69,
      Math.atan2(dx,dz),Math.atan2(dy,span));
    fence.panel(X,Y,Z,x,y,z,repeats);
  }
  const roadBridge = lo => (lo > 1170 && lo < 1190) || lo > 3900;
  tracks.forEach(({path, crossings, piers}, index) => {
    const main = index === 0;
    const {point, length} = alignment(path);
    function profile(s) {
      const [x,z] = point(s);
      const ground = height(x,z);
      let level = ground, near = 100, under = false;
      for (const [lo,hi] of crossings) {
        if(main && lo===1178)continue; // Continuous track below the Minato deck.
        const dist = Math.max(0, lo-s, s-hi);
        if (dist >= near) continue;
        near = dist;
        under = main && roadBridge(lo);
      }
      // Railway viaduct over Route 40. Both approach ramps finish before the next road.
      if (main && s > 164 && s < 1174) {
        const deck = 9.8 + (s-331)*0.004;
        const blend = Math.min(1,(s-164)/167,(1174-s)/66);
        level += (deck-ground)*blend;
      }
      if (main && s < 16) level += (2.8-ground)*(1-s/16);
      if (main && s > 3957 && s < 4012)
        level += 0.9*Math.min(1,(s-3957)/20,(4012-s)/20);
      const recess = Math.max(0,1-near/3);
      level -= recess * (under ? 0.57 : 0.14);
      return {x,z,level,ground,near,under};
    }
    const pitch = 0.75;
    let a = profile(0);
    for (let start = 0; start < length;) {
      const end = Math.min(length, start + (a.near < 8 ? pitch : pitch*3));
      const b = profile(end);
      const dx = b.x-a.x, dz = b.z-a.z, dy = b.level-a.level;
      const yaw = Math.atan2(dx,dz), slope = Math.atan2(dy,Math.hypot(dx,dz));
      const x = (a.x+b.x)/2, z = (a.z+b.z)/2, y = (a.level+b.level)/2;
      const span = Math.hypot(dx,dz,dy);
      const s = (start+end)/2;
      const key = Math.round(x/16+600)+1201*Math.round(z/16+400);
      clear.add(key);
      const beam = (offset, rise, width, h, tint) =>
        box(x+Math.cos(yaw)*offset,y+rise,z-Math.sin(yaw)*offset,width,h,span+0.025,tint,yaw,slope);
      const elevated = main && s >= 331 && s <= 1109;
      if (elevated) {
        beam(0,-0.62,4.85,1.24,concrete);
        for (const side of [-1,1]) beam(side*2.27,0.31,0.27,1.1,0xb8b8ae);
        if (s > 726 && s < 786)
          for (const side of [-1,1]) beam(side*2,-1.17,0.35,1.3,0x496365);
      } else if (main && s > 3977 && s < 3992) {
        beam(0,-0.48,3.65,0.92,0x4d5e60);
      } else if (y > (a.ground+b.ground)/2 + 0.05) {
        const h = y - Math.min(a.ground,b.ground) + 0.5;
        beam(0,-h/2,4.05,h,concrete);
      }
      const crossing = a.near === 0 || b.near === 0;
      if (crossing && !a.under) {
        // Flush dark crossing panels with two recessed flangeways.
        beam(0,0.184,3.36,0.122,0x454444);
        for (const side of [-1,1]) beam(side*0.534,0.244,0.26,0.022,0x191a1c);
      } else if (!crossing) {
        beam(0,-0.03,3.05,0.27,0x626465);
        if (a.near < 3 || b.near < 3) beam(0,0.1,3.05,0.15,0x626465);
        for (let t=start+pitch/2; t<end; t+=pitch) {
          const f = (t-start)/(end-start);
          box(a.x+dx*f,a.level+dy*f+0.125,a.z+dz*f,2.15,0.12,0.21,0x604f40,yaw,slope);
        }
      }
      for (const side of [-1,1]) beam(side*0.534,0.22,0.095,0.13,crossing ? 0xd4d6d5 : steel);
      start = end;
      a = b;
    }
    // Leave the station, bridge decks, adjoining tracks and road approaches open.
    for(const side of [-1,1]){
      // Resume automatic fencing beyond the two surveyed station runs.
      const end=stationLines[side<0?0:1].at(-1);
      let prev=main?[end[0],height(...end),end[1]]:null;
      for(let s=main?136:0;s<length;s+=2.5){
        if((main&&((s>=331&&s<=1109)||(s>=3977&&s<=3992)))||
            crossings.some(([lo,hi])=>s>=lo-3&&s<=hi+3)){prev=null;continue}
        const [a,b]=point(s),[u,v]=point(Math.min(length,s+1));
        const yaw=Math.atan2(u-a,v-b);
        const x=a+side*2.7*Math.cos(yaw),z=b-side*2.7*Math.sin(yaw);
        const open=(x,z)=>streetClear(x,z,true)&&railDistance(x,z,index)>2.65;
        if(omitFence(index,side,s,x)||bare(x,z)||!open(x,z)){prev=null;continue}
        const y=height(x,z);
        box(x,y+.77,z,.066,1.76,.066,0x55595a,yaw);
        if(prev&&open((prev[0]+x)/2,(prev[2]+z)/2)){
          link(...prev,x,y,z);
        }
        for(const end of ends){
          if(index!==end[2] || side!==end[3])continue;
          const d=Math.hypot(x-end[0],z-end[1]);
          if(d<(joins.get(end)?.d??5))joins.set(end,{x,z,d});
        }
        prev=[x,y,z];
      }
    }
    if (!main) return;
    for (const s of piers) {
      const {x,z,level,ground} = profile(s);
      const [u,v] = point(s+1);
      const yaw = Math.atan2(u-x,v-z);
      const bottom = ground-0.75, top = level-1.15;
      box(x,(top+bottom)/2,z,1.85,top-bottom,1.55,concrete,yaw);
      box(x,top-0.53,z,4.25,1.13,1.85,concrete,yaw);
      columns.push([x,z]);
    }
    // A pair of crossbucks outside each level crossing. Keep both arms raised.
    for (const [lo,hi] of crossings) {
      if (roadBridge(lo)) continue;
      for (const side of [-1,1]) {
        const s = side < 0 ? lo-2 : hi+2;
        const [a,b] = point(s), [u,v] = point(s+1);
        const yaw = Math.atan2(u-a,v-b);
        const x = a+side*4*Math.cos(yaw), z = b-side*4*Math.sin(yaw);
        const y = height(x,z);
        const yellow = 0xf7b828;
        for (let i=0; i<12; i++)
          box(x,y+0.16+0.32*i,z,0.16,0.33,0.16,i%2 ? dark : yellow,yaw);
        const gx = x-side*Math.cos(yaw), gz = z+side*Math.sin(yaw);
        box(gx,y+0.48,gz,0.48,1.16,0.52,0x545556,yaw);
        for (let k=0; k<9; k++)
          box(gx,y+1.19+k*0.43,gz,0.11,0.43,0.11,k%2 ? dark : yellow,yaw);
        for (const dir of [-1,1]) {
          box(x,y+3.46,z,1.43,0.17,0.18,yellow,yaw+Math.PI/2,0,dir*0.73);
          box(x+dir*0.32*Math.sin(yaw),y+2.67,z+dir*0.32*Math.cos(yaw),0.32,0.4,0.4,dark,yaw);
          box(x+dir*0.32*Math.sin(yaw),y+2.67,z+dir*0.32*Math.cos(yaw),0.35,0.21,0.21,0x781919,yaw);
        }
      }
    }
  });
  for(const line of returns){
    const point=p=>joins.has(p)?[joins.get(p).x,joins.get(p).z]:p;
    let [x,z]=point(line[0]),y=height(x,z);
    if(!joins.has(line[0]))box(x,y+.77,z,.066,1.76,.066,0x55595a);
    for(const end of line.slice(1)){
      const [u,v]=point(end),a=x,b=z,dx=u-a,dz=v-b;
      const n=Math.ceil(Math.hypot(dx,dz)/2.5);
      for(let i=1;i<=n;i++){
        const X=a+dx*i/n,Z=b+dz*i/n,Y=height(X,Z);
        if(i<n||!joins.has(end))box(X,Y+.77,Z,.066,1.76,.066,0x55595a,Math.atan2(dx,dz));
        link(x,y,z,X,Y,Z,Math.max(1,Math.round(Math.hypot(dx,dz)*7.2/n)));
        x=X;y=Y;z=Z;
      }
    }
  }
  fence.finish();
  const spans=[];
  for (const entries of batches.values()) {
    entries.sort((a,b)=>a[2]-b[2]);
    const batch = new T.InstancedMesh(cube,material,entries.length);
    batch.name = 'Soya Line';
    entries.forEach(([matrix,tint],i) => {
      batch.setMatrixAt(i,matrix);
      batch.setColorAt(i,color.set(tint));
    });
    batch.computeBoundingBox();
    batch.computeBoundingSphere();
    spans.push([batch,entries.length,entries.filter(e=>e[2]<2).length,entries.filter(e=>!e[2]).length]);
    root.add(batch);
  }
  function update(camera,aerial){
    fence.update(camera.position);
    green.update(camera.position);
    for(const [batch,full,bed,deck] of spans){
      const d=batch.boundingBox.distanceToPoint(camera.position);
      batch.count=d<150?full:(d<850||aerial)?bed:deck;
      batch.visible=batch.count>0;
    }
  }
  return {clear, update, blocked:(x,z,r) => x < -4149 && x > -4321 && z > -1460 && z < -699 &&
    columns.some(([a,b]) => Math.hypot(x-a,z-b)<r+1)};
}
// The mesh pattern is a repeating texture on one strip per side, not
// individual wires. Leave the service roads and bridge openings clear.
function chainLink(root,tint='#464e50'){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=32;
  const ctx=canvas.getContext('2d');
  ctx.strokeStyle=tint;ctx.lineWidth=1.55;
  ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(32,32);
  ctx.moveTo(32,0);ctx.lineTo(0,32);ctx.stroke();
  const map=new T.CanvasTexture(canvas);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.colorSpace=T.SRGBColorSpace;
  const cells=new Map(),meshes=[];
  const mat=new T.MeshBasicMaterial({map,side:T.DoubleSide,transparent:true,depthWrite:false});
  mat.forceSinglePass=true;
  function panel(X,Y,Z,x,y,z,repeats=18){
    const key=Math.floor(x/160)+256*Math.floor(z/160);
    if(!cells.has(key))cells.set(key,{pos:[],uv:[]});
    const {pos,uv}=cells.get(key);
    pos.push(X,Y,Z,x,y,z,x,y+1.55,z,x,y+1.55,z,X,Y+1.55,Z,X,Y,Z);
    uv.push(0,0,repeats,0,repeats,11,repeats,11,0,11,0,0);
  }
  function finish(){
    for(const {pos,uv} of cells.values()){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      g.computeBoundingBox();
      const mesh=new T.Mesh(g,mat);
      mesh.name='Soya chain link';
      root.add(mesh);
      meshes.push(mesh);
    }
    cells.clear();
  }
  function update(position){
    for(const m of meshes)m.visible=m.geometry.boundingBox.distanceToPoint(position)<150;
  }
  return {panel,finish,update};
}
