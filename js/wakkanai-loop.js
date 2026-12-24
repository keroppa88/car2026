// Red traces, x/z metres. Positive signed area is clockwise with north at -Z.
const marks = `-4195.75,-1890.25 -4200.75,-1789 -4215,-1604.25 -4236,-1228.5 -4242,-1068.75 -4242.25,-883.5 -4241.25,-759.75
-4239.5,-683 -4235.75,-644.25 -4235.25,-611.25 -4236.75,-601.25 -4231,-559 -4209.75,-507.25 -4176.5,-455.5
-4157,-419.75 -4145.75,-387.5 -4063.5,-297.25 -3980.25,-226.75 -3876.75,-142.5 -3778.25,-74 -3581.75,51
-3550.5,66.75 -3200.5,222.75 -2687.75,400.5 -2518.75,430.5 -2338,457 -2038.75,479.5 -1955.5,479.5
-1912,489.75 -1873.5,509.5 -1850.5,540.75 -1840.5,552 -1718.5,552.75 -1488.25,552 -996.5,546.25
-868.5,532 -489.5,472.5 -367.25,446.25 67,322 517.75,196.5 591.5,170 744,62.5
851.5,-12.5 1076.75,-194.75 1267,-396.25 1347.75,-472 1439,-522 1548.5,-559.25 1631.75,-561.5
1750,-546 1830.25,-512.5 1942,-453.25 2113.25,-368.5 2217.75,-322.25 2301,-299.75 2355,-293.75
2438,-294.5 2500,-302.75 2673.5,-324 2887.75,-346.75 2900.75,80.5 2919,802.5 2924.5,991.25
2909,991.25 2898.75,984.5 2887.5,981.75 2073.25,1032.25 1407.25,1078.75 1389.5,1093.5 1320,1179.5
1056.5,1696.25 1026.5,1810 926,2100.5 353.25,2109.5 177.25,2108.75 154.25,2094.25 137,2062.25
128.75,2017.25 119.5,1876.5 92.5,1803.5 73,1774.75 71,1757.75 25,1757.25 -33.25,1604.75
-118.75,1555.5 -149,1540 -151,1529.75 -189.25,1541 -226.5,1549.75 -346.75,1535.25 -406.25,1544.5
-407,1547.5 -508.5,1602 -550,1620.75 -602.25,1492.25 -765.75,1575.5 -814,1444.5 -955.5,1498.5
-1305.5,1506.5 -2044.5,1516.5 -2509.25,1508.5 -2909.75,1505 -2920.75,1149.75 -2952.75,859.5 -2960.75,794.75
-2983.5,792.75 -2994.25,777 -3017,698 -3040.25,658.75 -3100.75,804.75 -3310,721.25 -3373.75,702.25
-3437.75,750 -3453,814.5 -3526.5,869.75 -3560,860 -3676.5,793.75 -4160.75,1290.75 -4435.5,1590.25
-4537.25,1757 -4552.75,1776 -4601.25,1803.75 -4794,1776.25 -4910.5,1790.5 -4971,1806 -5052.5,1909
-5093,1920.5 -5302.25,1939.5 -5586.5,2011 -5685.25,2037.5 -5939.5,2176.75 -5978.25,2227 -5997.75,2305.75
-5909.5,2552.5 -5803.5,2799.5 -5786.25,2874 -5837.25,2868.25 -5970.25,2651.75 -6151.75,2477.25 -6479.75,2112.25
-6632,1808.5 -6687.25,1642 -6768.5,1515.5 -6948.25,1146.25 -7038.25,964.75 -7085.75,836 -7156,588.5
-7246.5,37 -7305.25,-276 -7364.5,-590.75 -7335,-827.75 -7364.75,-1113.25 -7379.25,-1368.75 -7383.5,-1484.25
-7252.75,-1822.75 -7219.75,-1983 -7225.5,-2081.5 -7268.5,-2229.25 -7280.5,-2446.5 -7294.25,-2741.25 -7175.5,-3005.5
-7171.5,-3059.25 -7191.5,-3256 -7158.25,-3396 -7075.25,-3526.5 -7049.75,-3640.5 -7026,-3891.5 -6897.25,-4213.25
-6681.5,-4496.75 -6629,-4568 -6611.75,-4636 -6601,-4938.75 -6583.5,-5003.75 -6521,-5157.25 -6476.25,-5179
-6408.5,-5188.75 -6379.75,-5177.5 -6333.25,-5127.5 -6026.25,-4741.75 -5794,-4454.5 -5650.75,-4317.75 -5388,-4044.75
-5193,-3844.5 -4988.75,-3566.75 -4827.25,-3281.75 -4695.5,-2987.75 -4624.75,-2820.5 -4471.25,-2874.25 -4410.25,-2721.75
-4377.25,-2621.75 -4332.75,-2461.25 -4316,-2407.5 -4282.75,-2333.5 -4212.25,-2311.75 -4149.75,-2302.75 -4085.75,-2281
-4083.25,-2074 -4209,-2047.5 -4196,-1888.75 -4194.75,-1885`.trim().split(/\s+/).map(pair=>pair.split(',').map(Number));

// Fit the guide to parallel pavement segments before applying a left lane offset.
// World +Z points south, so (dz,-dx) is the driver's left.
function lanePath(guide,roads){
  const grid=new Map(),points=[];
  for(const r of roads){
    if(r.w>10||r.w<1.9)continue;
    for(let u=Math.floor((Math.min(r.x,r.u)-32)/64);u<=Math.floor((Math.max(r.x,r.u)+32)/64);u++)
      for(let v=Math.floor((Math.min(r.z,r.v)-32)/64);v<=Math.floor((Math.max(r.z,r.v)+32)/64);v++){
        const key=u*4096+v;
        if(!grid.has(key))grid.set(key,[]);
        grid.get(key).push(r);
      }
  }
  for(let i=0;i<guide.length;i++){
    const [x,z]=guide[i], [u,v]=guide[(i+1)%guide.length];
    const len=Math.hypot(u-x,v-z), dx=(u-x)/len,dz=(v-z)/len;
    const steps=Math.ceil(len/3);
    for(let j=0;j<steps;j++){
      const X=x+(u-x)*j/steps,Z=z+(v-z)*j/steps;
      let best=32,shift=0;
      for(const r of grid.get(Math.floor(X/64)*4096+Math.floor(Z/64))||[]){
        const dot=r.dx*dx+r.dz*dz;
        if(Math.abs(dot)<.78)continue;
        const a=X-r.x,b=Z-r.z,t=a*r.dx+b*r.dz;
        const beyond=Math.max(0,-t,t-Math.hypot(r.u-r.x,r.v-r.z));
        const side=a*r.dz-b*r.dx;
        const score=Math.hypot(side,beyond*2)+32*(1-Math.abs(dot))-(r.kind===2?r.w*.9:0);
        if(score>=best)continue;
        best=score;
        const lane=r.kind===1?Math.max(0,r.w-1.85):r.kind===2&&r.w>=6.8?(r.w-.395)*.75:Math.max(0,(r.w-.395)*.5);
        shift=(lane-Math.sign(dot)*side)/Math.abs(dot);
      }
      points.push([X+dz*shift,Z-dx*shift]);
    }
  }
  // Blend across width changes and junctions, then resample at uniform spacing.
  const smooth=points.map((_,i)=>{
    let x=0,z=0;
    for(let j=-4;j<=4;j++){
      const p=points[(i+j+points.length)%points.length],w=5-Math.abs(j);
      x+=p[0]*w;z+=p[1]*w;
    }
    return [x/25,z/25];
  });
  const out=[];let next=0;
  smooth.forEach(([x,z],i)=>{
    const [u,v]=smooth[(i+1)%smooth.length],len=Math.hypot(u-x,v-z);
    for(;next<len;next+=2)out.push([x+(u-x)*next/len,z+(v-z)*next/len]);
    next-=len;
  });
  if(Math.hypot(out.at(-1)[0]-out[0][0],out.at(-1)[1]-out[0][1])<1)out.pop();
  return out;
}

export function redLoop(roads){
  // Omit the return stroke past the start and the short backtrack at the join.
  let pts=marks.slice(0,-2);
  pts.splice(pts.findIndex(([x])=>x===-406.25),1);
  // The drawn shortcut here cuts across the stream; follow the two mapped junctions.
  const bend=pts.findIndex(([x])=>x===92.5);
  pts.splice(bend,pts.findIndex(([x])=>x===-346.75)-bend,
    [105,1821],[90,1798],[83,1781],[46,1781],[46,1773],[32,1753],[19,1725],
    [-2,1673],[-23,1627],[-39,1607],[-64,1595],[-113,1577],[-125,1569],
    [-132,1553],[-172,1564],[-216,1567],[-264,1561]);
  pts=lanePath(pts,roads);
  const n=pts.length, sections=[];
  let length=0;
  for(let i=0;i<n;i++){
    const [x,z]=pts[i], [u,v]=pts[(i+1)%n];
    const len=Math.hypot(u-x,v-z);
    sections.push({x,z,dx:(u-x)/len,dz:(v-z)/len,len,start:length});
    length+=len;
  }
  for(let i=0;i<n;i++){
    const a=sections[i],b=sections[(i+4)%n];
    const bend=Math.max(0,1-a.dx*b.dx-a.dz*b.dz);
    a.limit=Math.min(19,3.4/Math.sqrt(bend+.001));
  }
  let idx=0, offset=0;
  function sample(d){
    let i=idx, t=offset+d;
    while(t<0){i=(i+n-1)%n;t+=sections[i].len}
    while(t>=sections[i].len){t-=sections[i].len;i=(i+1)%n}
    const a=sections[i];
    return {x:a.x+t*a.dx,z:a.z+t*a.dz};
  }
  function place(player,speed){
    // Symmetric smoothing rounds sharp corners without shifting straight roads.
    const a=sample(-4), b=sample(0), c=sample(4);
    player.pos.x=(a.x+4*b.x+c.x)/6;
    player.pos.z=(a.z+4*b.z+c.z)/6;
    const h=Math.atan2(c.x-a.x,c.z-a.z);
    player.heading+=Math.atan2(Math.sin(h-player.heading),Math.cos(h-player.heading));
    player.vel.set(speed*Math.sin(h),0,speed*Math.cos(h));
  }
  function join(player){
    let best=Infinity;
    sections.forEach(({x,z,dx,dz,len},i)=>{
      const u=player.pos.x-x,v=player.pos.z-z;
      const t=Math.min(len,Math.max(0,u*dx+v*dz));
      const d=(u-t*dx)**2+(v-t*dz)**2;
      if(d<best){best=d;idx=i;offset=t}
    });
    player.drifting=false;player.steer=0;
    place(player,0);
  }
  function target(){
    let limit=19,dist=sections[idx].len-offset,i=idx;
    while(dist<85){
      limit=Math.min(limit,Math.sqrt(sections[i].limit**2+7*Math.max(0,dist-5)));
      i=(i+1)%n;dist+=sections[i].len;
    }
    const prev=sections[(idx+n-1)%n];
    return offset<4?Math.min(prev.limit,limit):limit;
  }
  function move(player,dt,speed){
    offset+=dt*Math.max(0,speed);
    while(offset>=sections[idx].len){
      offset-=sections[idx].len;
      idx=(idx+1)%n;
    }
    place(player,Math.max(0,speed));
  }
  return {join,target,move,length,points:sections.map(({x,z})=>({x,z}))};
}
