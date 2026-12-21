// Limit rendering of static instances without changing world collision data.
export function nearbyInstances(meshes,radius=300,min=0,nightMask=null) {
  const cell=150, grid=new Map();
  const attrs=[];
  for(const mesh of meshes){
    attrs.push(mesh.instanceMatrix);
    if(mesh.instanceColor)attrs.push(mesh.instanceColor);
    for(const a of Object.values(mesh.geometry.attributes))if(a.isInstancedBufferAttribute)attrs.push(a);
    mesh.frustumCulled=false;
    mesh.count=0;
    mesh.visible=false;
  }
  const data=attrs.map(a=>a.array.slice());
  const positions=data[0],count=positions.length/16;
  for(let i=0;i<count;i++){
    const k=Math.floor(positions[i*16+12]/cell)*4096+Math.floor(positions[i*16+14]/cell);
    if(!grid.has(k))grid.set(k,[]);
    grid.get(k).push(i);
  }
  const ids=new Int32Array(count).fill(-1);
  let lastX=Infinity,lastZ=Infinity;
  let lastNight=false;
  return ({x,z},night=false)=>{
    if(x===lastX&&z===lastZ&&night===lastNight)return;
    lastNight=night;
    lastX=x;lastZ=z;
    let n=0,dirty=false;
    for(let u=Math.floor((x-radius)/cell);u<=Math.floor((x+radius)/cell);u++){
      for(let v=Math.floor((z-radius)/cell);v<=Math.floor((z+radius)/cell);v++){
        const list=grid.get(u*4096+v);
        if(!list)continue;
        for(const i of list){
          if(night&&nightMask&&!nightMask[i])continue;
          const dx=positions[i*16+12]-x,dz=positions[i*16+14]-z;
          const d2=dx*dx+dz*dz; if(d2>radius*radius||(min>0&&d2<=min*min))continue;
          if(ids[n]!==i){
            ids[n]=i;
            dirty=true;
            for(let j=0;j<attrs.length;j++){
              const {array,itemSize:w}=attrs[j];
              for(let k=0;k<w;k++)array[n*w+k]=data[j][i*w+k];
            }
          }
          n++;
        }
      }
    }
    for(const m of meshes){m.count=n;m.visible=n>0}
    if(dirty)for(const a of attrs){
      a.updateRange.count=n*a.itemSize;
      a.needsUpdate=true;
    }
  };
}
