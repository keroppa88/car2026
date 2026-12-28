import { BufferAttribute, MathUtils } from '../lib/three.module.js';
export { regrade } from './harunako-regrade.js?v=7';

// Keep every original sample. Only split descending edges at a sharp crest,
// sharing the new shoulder point between both faces of the edge.
export function roundCrests(geometry,grid,hidden){
  const {nx,nz,sunk}=grid;
  const pos=geometry.attributes.position,src=geometry.index.array;
  const extra=[],edges=new Map(),out=[];
  function shoulder(a,b){
    if(pos.getY(a)<pos.getY(b)){const swap=a;a=b;b=swap}
    const top=pos.getY(a),drop=top-pos.getY(b);
    if(top<65||drop<1||hidden?.[a]||hidden?.[b])return -1;
    // Look one edge past the higher endpoint. A falling slope on both
    // sides distinguishes a crest from an ordinary steep hillside.
    const x=2*(a%nx)-b%nx,z=2*Math.floor(a/nx)-Math.floor(b/nx);
    if(x<0||x>=nx||z<0||z>=nz)return -1;
    const opposite=z*nx+x;
    if(sunk?.[opposite]||hidden?.[opposite])return -1;
    const back=top-pos.getY(opposite);
    if(back<=0)return -1;
    const span=Math.hypot(pos.getX(a)-pos.getX(b),pos.getZ(a)-pos.getZ(b));
    const turn=Math.atan(drop/span)+Math.atan(back/span);
    if(turn<.42)return -1;
    const key=a*pos.count+b;
    if(edges.has(key))return edges.get(key);
    const index=pos.count+extra.length;
    // At one third of the distance, stay just above the straight segment.
    // Neither the summit nor either valley can move.
    const lift=Math.min(drop*.17,back*.17,span*.074,7);
    extra.push({a,b,lift});
    edges.set(key,index);
    return index;
  }
  for(let i=0;i<src.length;i+=3){
    const a=src[i],b=src[i+1],c=src[i+2];
    const ab=shoulder(a,b),bc=shoulder(b,c),ca=shoulder(c,a);
    if(ab<0&&bc<0&&ca<0){out.push(a,b,c);continue}
    // Rotate the triangle so the split edge comes first. Preserve winding.
    function emit(u,v,w,p,q,r){
      if(q<0&&r<0)out.push(u,p,w,p,v,w);
      else if(r<0)out.push(u,p,w,p,v,q,p,q,w);
      else if(q<0)out.push(u,p,r,p,v,w,p,w,r);
      else out.push(u,p,r,p,v,q,r,q,w,p,q,r);
    }
    if(ab>=0)emit(a,b,c,ab,bc,ca);
    else if(bc>=0)emit(b,c,a,bc,ca,ab);
    else emit(c,a,b,ca,ab,bc);
  }
  if(!extra.length)return;
  for(const [name,attr] of Object.entries(geometry.attributes)){
    if(name==='normal')continue;
    const n=attr.itemSize,old=attr.array,next=new Float32Array(old.length+n*extra.length);
    next.set(old);
    let k=old.length;
    for(const {a,b,lift} of extra){
      for(let j=0;j<n;j++)next[k++]=(2*old[n*a+j]+old[n*b+j])/3+(name==='position'&&j===1?lift:0);
    }
    geometry.setAttribute(name,new BufferAttribute(next,n));
  }
  geometry.setIndex(out);
  geometry.deleteAttribute('normal');
  geometry.computeVertexNormals();
}

// One choice per building, including all wings of a joined roof.
export function roofAccents(buildings){
  const pitched=buildings.filter(b=>b.parts.some(p=>p.roof));
  let seed=1976;
  for(let i=pitched.length-1;i>0;i--){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const j=Math.floor((seed/4294967296)*(i+1));
    [pitched[i],pitched[j]]=[pitched[j],pitched[i]];
  }
  const colors=[0xbc827b,0x856453,0x4a4c4d,0x686c70];
  return new Map(pitched.slice(0,Math.round(pitched.length*.2)).map((b,i)=>[b,colors[i%colors.length]]));
}

// Local adapter for the same controls and animations as Wakkanai.
export function lakeWalk(course){
  const {piers,buildings,region,inPoly,edgeDist,minX,maxX,minZ,maxZ}=course.lakeFeatures;
  const docks=piers.map(p=>({...region(p.pts),y:p.y}));
  const water=course.lakes.map(l=>region(l.pts));
  const cells=new Map();
  function add(x,z,u,v,blocked){
    for(let i=Math.floor((x-1)/16);i<=Math.floor((u+1)/16);i++)
      for(let j=Math.floor((z-1)/16);j<=Math.floor((v+1)/16);j++){
        const key=i*4096+j;
        if(!cells.has(key))cells.set(key,[]);
        cells.get(key).push(blocked);
      }
  }
  function box(x,z,angle,l,w){
    const d=Math.hypot(l,w)/2,c=Math.cos(angle),s=Math.sin(angle);
    add(x-d,z-d,x+d,z+d,(a,b,r)=>Math.abs((a-x)*c+(b-z)*s)<l/2+r&&Math.abs((b-z)*c-(a-x)*s)<w/2+r);
  }
  for(const b of buildings)for(const p of b.parts){
    if(p.poly){
      const q=region(p.poly);
      add(q.x0,q.z0,q.x1,q.z1,(x,z,r)=>inPoly(q,x,z)||edgeDist(q,x,z)<r);
    }else box(...p.c,p.a,p.L,p.W);
  }
  for(const car of course.parkedCars)box(car.x,car.z,-car.heading,1.9,4.6);
  for(const m of course.colliders){
    if(m.name!=='akagi-guardrail')continue;
    const p=m.geometry.attributes.position;
    for(let i=0;i<p.count;i+=6){
      const x=p.getX(i),z=p.getZ(i),u=p.getX(i+1),v=p.getZ(i+1),dx=u-x,dz=v-z;
      add(Math.min(x,u),Math.min(z,v),Math.max(x,u),Math.max(z,v),(a,b,r)=>{
        const t=MathUtils.clamp(((a-x)*dx+(b-z)*dz)/(dx*dx+dz*dz||1),0,1);
        return (x+dx*t-a)**2+(z+dz*t-b)**2<(r+.05)**2;
      });
    }
  }
  const dockAt=(x,z)=>docks.find(p=>inPoly(p,x,z));
  return {
    setBlockFrom(){}, // Geometry is static, independent of the starting side.
    heightAt(x,z){
      const ground=course.groundHeightAt(x,z);
      return Math.max(ground,dockAt(x,z)?.y??-Infinity);
    },
    isBlocked(x,z,r){
      const local=cells.get(Math.floor(x/16)*4096+Math.floor(z/16));
      if(local?.some(test=>test(x,z,r)))return true;
      if(x<minX||x>maxX||z<minZ||z>maxZ)return true;
      return water.some(p=>inPoly(p,x,z))&&!dockAt(x,z);
    }
  };
}
