import { MathUtils } from '../lib/three.module.js';

// Two box filters approximate a rounded profile. Filter weights separately
// so clipped terrain (-300) never pulls a visible summit down into a pit.
function blur(a,nx,nz,r){
  const b=new Float32Array(a.length);
  function pass(src,dst,count,rows,stride,step){
    for(let j=0;j<rows;j++){
      const base=j*step;
      let sum=0;
      for(let i=-r;i<count;i++){
        if(i+r<count)sum+=src[base+(i+r)*stride];
        if(i>r)sum-=src[base+(i-r-1)*stride];
        if(i>=0)dst[base+i*stride]=sum;
      }
    }
  }
  for(let k=0;k<2;k++){
    pass(a,b,nx,nz,1,nx);
    pass(b,a,nz,nx,nx,1);
  }
}

export function softenHills(data,route){
  for(const grid of [data.ground,data.mid,data.far]){
    if(!grid)continue;
    const {nx,nz,h,sunk,cell,x0,z0}=grid;
    const weights=new Float32Array(h.length),heights=new Float32Array(h.length);
    for(let i=0;i<h.length;i++){
      if(sunk?.[i])continue;
      weights[i]=1;
      heights[i]=h[i];
    }
    const radius=Math.max(2,Math.round(65/cell));
    blur(weights,nx,nz,radius);
    blur(heights,nx,nz,radius);
    // Keep the road corridor intact and fade in the change beyond it.
    const blend=new Float32Array(h.length).fill(1);
    if(grid===data.ground){
      const reach=Math.ceil(175/cell),width=2*reach+1;
      const kernel=new Float32Array(width*width);
      for(let j=-reach;j<=reach;j++)for(let i=-reach;i<=reach;i++){
        kernel[(j+reach)*width+i+reach]=MathUtils.smoothstep((i*i+j*j)*cell*cell,90**2,175**2);
      }
      for(let k=0;k<route.length;k+=3){
        const x=Math.round((route[k].x-x0)/cell),z=Math.round((route[k].z-z0)/cell);
        for(let j=Math.max(0,z-reach);j<=Math.min(nz-1,z+reach);j++){
          const row=(j-z+reach)*width+reach-x;
          for(let i=Math.max(0,x-reach);i<=Math.min(nx-1,x+reach);i++){
            const p=j*nx+i;
            if(blend[p]>kernel[row+i])blend[p]=kernel[row+i];
          }
        }
      }
    }
    for(let i=0;i<h.length;i++){
      if(!weights[i]||h[i]<=20||!blend[i])continue;
      const rounded=heights[i]/weights[i];
      const amount=blend[i]*MathUtils.smoothstep(h[i],20,85);
      h[i]+=amount*(.84*(rounded-h[i])-.14*(rounded-20));
    }
  }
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
