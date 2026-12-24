// Two drawn sites on the eastern hills: car parks at the end of existing
// lanes, and a pair of joined five-storey brown buildings.
// Each car park is a true rectangle: [origin axis, u range, v range].
const frame=(c,s)=>(u,v)=>[u*c-v*s,u*s+v*c];

// West site beside the long shed. n runs across the slope, d along the shed.
const west={c:.9805,s:.1964,u:[-946,-899],v:[3346,3471]};
// East site. The buildings share its axes.
const east={c:.9888,s:-.1494,u:[-1241.5,-1097.5],v:[1715.5,1812.3]};
const wing={c:.9888,s:-.1494,u:[-1274.5,-1237],v:[1722.5,1786]};

export const hillCarParks=[west,east].map(({c,s,u,v})=>{
  const at=frame(c,s);
  return [at(u[0],v[0]),at(u[1],v[0]),at(u[1],v[1]),at(u[0],v[1])];
});

// Town rows in decimetres: x, z, length, depth, angle, storeys.
export const hillBuildings=[[-8888,19417,1363,418,-15,5],[-9796,19222,375,635,-15,5]];
export const hillBrown=0x8f634a;

// Drawn outline of the crematorium terrace beside Route 40, levelled at 15 m.
const terrace=[[-459.75,3155.25],[-509,3235.5],[-437.75,3283],[-384.5,3206]],terraceY=15;
// Its access lane: p runs from the Route 40 centreline to the terrace, q across.
const laneFoot=[-498.2,3304.2],laneAxis=[.5617,-.8274];
const ease=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);};

// Level the terrace exactly, ramp the lane evenly and ease into the hillside.
// The nodes that carry Route 40 stay as surveyed.
function gradeCrematorium(h){
  const n=terrace.length;
  // Distance outside the outline, negative inside. The outline turns anticlockwise.
  const outside=(x,z)=>{
    let near=Infinity,inner=true;
    for(let i=0;i<n;i++){
      const [a,b]=terrace[i],[c,d]=terrace[(i+1)%n],u=c-a,v=d-b,l=u*u+v*v;
      const t=Math.min(1,Math.max(0,((x-a)*u+(z-b)*v)/l));
      near=Math.min(near,Math.hypot(a+t*u-x,b+t*v-z));
      if((x-a)*v-(z-b)*u<0)inner=false;
    }
    return inner?-near:near;
  };
  // Height nodes of every ground triangle reached by the sampled points.
  const nodes=points=>{
    const set=new Set();
    for(const [x,z] of points){
      const i=Math.floor(x/16),j=Math.floor(z/16),k=i+600+(j+400)*1201;
      set.add(k+1).add(k+1201).add(x/16-i+z/16-j>1?k+1202:k);
    }
    return set;
  };
  const flat=[],road=[];
  for(let z=3150;z<=3288;z++)for(let x=-514;x<=-380;x++)if(outside(x,z)<=.75)flat.push([x,z]);
  for(let q=-90;q<=90;q++)for(let p=-10;p<=10;p++)
    road.push([laneFoot[0]+p*laneAxis[0]-q*laneAxis[1],laneFoot[1]+p*laneAxis[1]+q*laneAxis[0]]);
  const level=nodes(flat),keep=nodes(road);
  for(let j=191;j<=209;j++)for(let i=-37;i<=-19;i++){
    const k=i+600+(j+400)*1201,x=i*16,z=j*16;
    if(keep.has(k)&&!level.has(k))continue;
    const d=outside(x,z);
    let y=level.has(k)?terraceY:terraceY+(h[k]-terraceY)*ease((d-10)/36);
    const p=(x-laneFoot[0])*laneAxis[0]+(z-laneFoot[1])*laneAxis[1];
    const q=Math.abs((z-laneFoot[1])*laneAxis[0]-(x-laneFoot[0])*laneAxis[1]);
    if(p>0&&p<48){
      const ramp=12.25+(terraceY-12.25)*Math.max(0,(p-12)/36);
      y=ramp+(y-ramp)*ease((q-15)/18);
    }
    h[k]=y;
  }
}

// Grade the ground under each site before anything samples it.
export function gradeHillSites(h){
  const level=({c,s,u,v},grow,height)=>{
    const [x,z]=frame(c,s)((u[0]+u[1])/2,(v[0]+v[1])/2),r=Math.hypot(u[1]-u[0],v[1]-v[0])/2+grow;
    for(let j=Math.ceil((z-r)/16);j<=(z+r)/16;j++)for(let i=Math.ceil((x-r)/16);i<=(x+r)/16;i++){
      const a=i*16*c+j*16*s,b=j*16*c-i*16*s;
      if(a>u[0]-grow&&a<u[1]+grow&&b>v[0]-grow&&b<v[1]+grow)h[i+600+(j+400)*1201]=height(a,b);
    }
  };
  level(west,5,(a,b)=>20.43+.0575*(a+922.5)+.017*(b-3408.5));
  level(east,8,()=>31);
  level(wing,8,()=>31);
  gradeCrematorium(h);
}

// Continue the two dead-end lanes along the drawn strips, square to the car parks.
export function extendHillLanes(roads){
  for(const r of roads){
    const x=r.at(-2),z=r.at(-1);
    if(x===-16420&&z===31550)
      r.push(-16335,31612,-16285,31642,-16230,31668,-16170,31689,-16110,31704,-15998,31727);
    if(x===-8865&&z===18475)r.push(-8862,18530,-8854,18600,-8842,18689);
  }
  // Join two hill roads through the drawn S-bend, midway between its edge lines.
  // The stub of the northern road points past the bend and is left out. One
  // polyline carries both, so there is no seam.
  const south=roads.find(r=>r[3]===-6091&&r[4]===32218&&r.at(-2)===-11402&&r.at(-1)===31282);
  const north=roads.find(r=>r[3]===-11381&&r[4]===30795);
  const joint=north?north.indexOf(-11606,3):-1;
  if(south&&joint>3){
    south.splice(south.indexOf(-11139.7,3)+2,south.length,
        -11163,31242,-11186,31250,-11209,31258,-11231,31267,-11254,31275,-11278,31282,-11301,31288,-11325,31293,-11349,31296,-11374,31297,
        -11398,31295,-11422,31290,-11445,31281,-11465,31267,-11480,31248,-11488,31226,-11492,31201,-11491,31177,-11487,31153,-11479,31130,
        -11466,31109,-11450,31091,-11431,31075,-11411,31062,-11391,31049,-11370,31036,-11349,31023,-11329,31010,-11309,30995,-11290,30980,
        -11272,30963,-11256,30946,-11240,30927,-11227,30906,-11216,30885,-11209,30861,-11207,30837,-11212,30813,-11222,30791,-11236,30772,
        -11253,30754,-11272,30738,-11292,30724,-11313,30712,-11334,30701,-11357,30692,-11380,30684,-11404,30678,-11427,30672,-11451,30667,
        -11475,30662,-11499,30655,-11521,30647,-11543,30636,-11563,30622,-11580,30604,-11594,30584,
        ...north.slice(joint));
    roads.splice(roads.indexOf(north),1);
  }
}

// The added lane pieces carry no pedestrians.
export const isHillLane=({x,z,u,v})=>{
  const a=(x+u)/2,b=(z+v)/2;
  return (a>-890&&a<-880&&b>1847.6&&b<1870)||(a>-1642&&a<-1599&&b>3155&&b<3174)||
    (a>-1162&&a<-1118&&b>3056&&b<3132);
};
