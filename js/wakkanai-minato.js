import * as T from '../lib/three.module.js';

// Minato only. Split the west service road from the highway, then replace
// the three original surface links by one continuous viaduct.
export function minato(mesh,roads,h,ground,grain) {
  const links=roads.filter(r=>r[0]===74 && (
    (r[3]===-43290 && r[4]===-6340) ||
    (r[3]===-42930 && r[4]===-6243) ||
    (r[3]===-42237 && r[4]===-4948)));
  if(links.length!==3)throw Error('Unexpected Minato alignment');
  const surface=roads.filter(r=>!links.includes(r)).map(r=>{
    if(r.at(-2)!==-44177||r.at(-1)!==-6287)return r;
    if(r[3]===-43325)return [...r.slice(0,7),-44097,-6396,-44109,-6390,-44117,-6375,-44129,-6290];
    return [...r.slice(0,7),-44115,-6175,-44130,-6181,-44138,-6194,-44129,-6290];
  });
  // End the four-lane approach with two full-width carriageways. The
  // traffic graph retains a shared node, but the asphalt never pinches.
  const trunk=surface.find(r=>r[0]===153&&r[3]===-42460&&r[4]===-6899);
  const westBranch=surface.find(r=>r[1]===1&&r.at(-2)===-42460&&r.at(-1)===-6899);
  const eastBranch=surface.find(r=>r[1]===1&&r[3]===-42460&&r[4]===-6899);
  const approach=[...trunk.slice(0,3),...trunk.slice(trunk.indexOf(-42443.9))];
  const left=[...westBranch.slice(0,westBranch.indexOf(-42767)),-42778,-6076,-42785,-6202.5,
    -42755,-6327.5,-42707,-6410,-42649,-6540,-42570,-6740,
    -42533,-6810,-42508,-6870,-42494,-6940,-42484,-7040,-42480,-7180,-42481,-7486];
  const right=[...eastBranch.slice(0,3),-42406.8,-7486,-42405,-7180,-42408,-7060,
    -42410,-6960,-42407,-6880,-42390,-6710,-42368,-6550,-42354,-6411,
    -42355,-6117.5,...eastBranch.slice(7)];
  const replace=(r,l,e)=>r===trunk?approach:r===westBranch?l:r===eastBranch?e:r;
  const junction=approach.slice(3,5);
  const trafficLeft=[...left.slice(0,-2),-42481,-7440,...junction];
  const trafficRight=[...right.slice(0,3),...junction,-42407,-7440,...right.slice(5)];
  const routes=surface.map(r=>replace(r,trafficLeft,trafficRight)).concat(links);
  surface.forEach((r,i)=>{
    if(r[3]===-42390&&r[4]===-6411)routes[i]=surface[i]=[...r.slice(0,3),-42354,...r.slice(4)];
    else surface[i]=replace(r,left,right);
  });
  surface.push([94,2,'',-44311,-6278,-44228,-6284]);   // 歩道が陸橋の入口をふさがないよう、歩道の外まで
  // Level the terrain triangles that straddle the east landing. The
  // asphalt, the suspension surface and the end of the deck share this plane.
  for(let x=-4240;x<=-4208;x+=16)for(let z=-512;z<=-480;z+=16)
    h[600+x/16+1201*(400+z/16)]=2.15;
  const path=[[-4427.5,-628.1]];
  for(const start of [-43290,-42930,-42237]){
    const r=links.find(a=>a[3]===start);
    for(let i=start===-43290?3:r.length-4;i>=3;i-=2)path.push([r[i]/10,r[i+1]/10]);
  }
  // Match the approach tangent to the last span, keeping the graph node.
  const landing=surface.find(r=>r[0]===122&&r.at(-2)===-42237&&r.at(-1)===-4948);
  if(landing){
    const approach=landing.slice();
    const curve=[];
    for(let j=1;j<10;j++){
      const t=j/10,u=1-t;
      const cubic=(a,b,c,d)=>u*u*u*a+3*u*u*t*b+3*u*t*t*c+t*t*t*d;
      curve.push(cubic(-42017.8,-42097,-42178.8,-42237),
                 cubic(-4640.3,-4745,-4840.6,-4948));
    }
    approach.splice(-6,4,...curve);
    surface[surface.indexOf(landing)]=approach;
    routes[routes.indexOf(landing)]=approach;
  }
  const points=[];
  let length=0;
  for(let i=1;i<path.length;i++){
    const [x,z]=path[i-1],dx=path[i][0]-x,dz=path[i][1]-z;
    const len=Math.hypot(dx,dz),count=Math.ceil(len/2);
    for(let j=0;j<count;j++)points.push({x:x+dx*j/count,z:z+dz*j/count,s:length+len*j/count});
    length+=len;
  }
  points.push({x:path.at(-1)[0],z:path.at(-1)[1],s:length});
  const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
  const west=ground(points[0].x,points[0].z),east=ground(points.at(-1).x,points.at(-1).z);
  for(let i=0;i<points.length;i++){
    const p=points[i],a=points[i-1]||p,b=points[i+1]||p;
    const len=Math.hypot(b.x-a.x,b.z-a.z);
    p.nx=(b.z-a.z)/len;p.nz=(a.x-b.x)/len;
    p.y=west+(10.85-west)*smooth((p.s+5)/92)+(east-10.85)*smooth((p.s-146)/(length-146));
    p.at=(v,dy=0)=>{
      const x=p.x+p.nx*v,z=p.z+p.nz*v;
      const blend=smooth(Math.min(p.s/2,(length-p.s)/8));
      return [x,ground(x,z)*(1-blend)+p.y*blend+.025+dy,z];
    };
  }
  const batches=new Map(),concrete=0xa2a29d,rail=0xdadbd8,road=0x515559;
  function quad(color,a,b,c,d){
    if(!batches.has(color))batches.set(color,[]);
    batches.get(color).push(...a,...b,...c,...c,...d,...a);
  }
  const solid=s=>s<7 || (s>23&&s<94) || s>176;
  const pier=s=>Math.abs(s-115)<1.05||Math.abs(s-140)<1.05;
  const supports=[];
  const OPEN=5.8;   // 西の入口: 大通りの歩道にかかる所は、柵も縁石も置かない(利用者の赤線 2026-12-31)
  let post=-3;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],s=(a.s+b.s)/2;
    if(solid(s)||pier(s)){
      if(supports.at(-1)?.[1]===a.s)supports.at(-1)[1]=b.s;
      else supports.push([a.s,b.s]);
    }
    const strip=(l,r,y,h,c)=>quad(c,a.at(l,y),a.at(r,h),b.at(r,h),b.at(l,y));
    strip(-4.48,4.48,0,0,road);
    strip(-4.48,4.48,-.62,-.62,concrete);
    strip(-.08,.08,.025,.025,0xf2efdb);
    for(const f of [-1,1]){
      const v=f*4.36;
      strip(f*3.52,f*3.68,.024,.024,0xf2efdb);
      const open=b.s<=OPEN;
      strip(f*4.48,f*4.48,-.62,open?0:.24,concrete);
      if(!open){
        strip(f*4.18,f*4.18,0,.24,concrete);
        strip(f*4.18,f*4.48,.24,.24,rail);
        for(const y of [.56,.96])strip(v,v,y,y+.14,rail);
        if(a.s<=OPEN)quad(concrete,a.at(f*4.18,0),a.at(f*4.48,0),a.at(f*4.48,.24),a.at(f*4.18,.24));   // 縁石の端のふた
      }
      if(!open&&(a.s-post>=2.6||a.s<=OPEN)){
        const edge=(y,k)=>[a.x+a.nx*v-a.nz*k,a.at(v,y)[1],a.z+a.nz*v+a.nx*k];
        quad(rail,edge(.23,-.065),edge(.23,.065),edge(1.1,.065),edge(1.1,-.065));
        quad(rail,a.at(v-.065,.23),a.at(v+.065,.23),a.at(v+.065,1.1),a.at(v-.065,1.1));
      }
      if(solid(s)||pier(s)){
        const w=f*4;
        strip(w,w,-.6,-10,concrete);
        for(const p of [a,b])quad(concrete,p.at(-4,-.61),p.at(4,-.61),p.at(4,-10),p.at(-4,-10));
      }else strip(f*3.72,f*3.72,-.6,-.9,0x718887);
    }
    if(b.s>OPEN&&(a.s-post>=2.6||a.s<=OPEN))post=a.s;
  }
  for(const [color,xyz] of batches){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    if(color===road){
      const uv=[];
      for(let i=0;i<xyz.length;i+=3)uv.push(xyz[i]/7,xyz[i+2]/7);
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    }
    g.computeVertexNormals();
    mesh(g,new T.MeshLambertMaterial({color,side:T.DoubleSide,map:color===road?grain:null}));
  }
  function locate(x,z){
    if(x< -4435||x> -4213||z< -645||z> -485)return null;
    let near=81,hit=null;
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],dx=b.x-a.x,dz=b.z-a.z,l=b.s-a.s;
      const t=((x-a.x)*dx+(z-a.z)*dz)/(l*l);
      if((i===1&&t<0)||(i===points.length-1&&t>1))return null;
      const u=Math.max(0,Math.min(1,t)),X=x-a.x-u*dx,Z=z-a.z-u*dz,d=X*X+Z*Z;
      if(d<near){
        near=d;
        const v=(X*dz-Z*dx)/l,ya=a.at(v)[1],yb=b.at(v)[1];
        hit={s:a.s+l*u,d:Math.sqrt(d),y:ya+(yb-ya)*u,dx,dz,slope:(yb-ya)/(l*l)};
      }
    }
    return hit;
  }
  // Latch only at either ramp mouth. A street crossing the deck midway
  // never changes the layer used for suspension and longitudinal grade.
  let upper=false;
  function setBlockFrom(x,z){
    const p=locate(x,z);
    upper=!!p&&p.d<4.65&&(upper||p.s<5||p.s>length-5);
  }
  function height(x,z,normal){
    const p=upper&&locate(x,z);
    if(!p||p.d>5)return ground(x,z,normal);
    if(normal)normal.set(-p.dx*p.slope,1,-p.dz*p.slope).normalize();
    return p.y-.025;
  }
  function blocked(x,z,r){
    const p=locate(x,z);
    if(!p)return false;
    if(upper)return p.s>OPEN&&p.d+r>4.18;
    if(p.s<5||p.s>length-5)return false;
    return p.d<4+r&&supports.some(([a,b])=>p.s>=a-r&&p.s<=b+r);
  }
  function deck(x,z){
    const p=locate(x,z);
    return p&&p.d<5?p.y-.025:ground(x,z);
  }
  return {surface,routes,links,height,deck,setBlockFrom,blocked,near:(x,z)=>!!locate(x,z)};
}
