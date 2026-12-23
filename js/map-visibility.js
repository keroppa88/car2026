import * as T from 'three';
// Compact all five parts together, using the body position even for inactive lights.
function parkedCars(meshes) {
  const attrs=meshes.flatMap(m=>[m.instanceMatrix,m.instanceColor].filter(Boolean));
  const data=attrs.map(a=>a.array.slice()), matrices=data[0];
  for (const m of meshes) m.frustumCulled=false;
  const ids=new Int32Array(matrices.length/16).fill(-1);
  return (eye,overview)=>{
    let n=0, dirty=false;
    for (let i=0;i<ids.length;i++) {
      const x=matrices[16*i+12]-eye.x, z=matrices[16*i+14]-eye.z;
      if (!overview && x*x+z*z>300*300) continue;
      if (ids[n]!==i) {
        ids[n]=i;
        dirty=true;
        for (let j=0;j<attrs.length;j++) {
          const {array,itemSize:w}=attrs[j];
          for(let k=0;k<w;k++) array[n*w+k]=data[j][i*w+k];
        }
      }
      n++;
    }
    for(const m of meshes) { m.count=n; m.visible=n>0; }
    if(dirty) for(const a of attrs) a.needsUpdate=true;
  };
}

// Build local bounds from every vertex, including triangles straddling cells.
// The render copy shares vertex buffers. Physics and raycasts keep the original.
function sectorMesh(mesh, size, radius) {
  const source = mesh.geometry, pos = source.attributes.position;
  const index = source.index?.array, length = index?.length ?? pos.count;
  const grid = new Map(), point = new T.Vector3();
  for (let i=0; i<length; i+=3) {
    const a = index ? index[i] : i;
    const key = Math.floor(pos.getX(a)/size)*65536 + Math.floor(pos.getZ(a)/size);
    let cell = grid.get(key);
    if (!cell) {
      cell = { box:new T.Box3(), ids:[], active:false };
      grid.set(key, cell);
    }
    for (let j=i; j<i+3; j++) {
      const v = index ? index[j] : j;
      cell.ids.push(v);
      cell.box.expandByPoint(point.fromBufferAttribute(pos,v));
    }
  }
  const cells = [...grid.values()];
  const Ids = pos.count >= 65535 ? Uint32Array : Uint16Array;
  const draw = new T.BufferGeometry();
  for (const [key,attr] of Object.entries(source.attributes)) draw.setAttribute(key,attr);
  draw.setIndex(new T.BufferAttribute(new Ids(length),1).setUsage(T.DynamicDrawUsage));
  draw.boundingSphere = source.boundingSphere;
  draw.setDrawRange(0,0);
  for (const cell of cells) {
    cell.ids = new Ids(cell.ids);
    cell.box.applyMatrix4(mesh.matrixWorld).expandByScalar(1);
  }
  return (frustum, eye, overview) => {
    let dirty = false;
    for (const cell of cells) {
      const active = frustum.intersectsBox(cell.box) &&
        (overview || radius === Infinity || cell.box.distanceToPoint(eye) <= radius);
      if (active !== cell.active) { dirty = true; cell.active = active; }
    }
    if (dirty) {
      let n = 0;
      for (const cell of cells) if (cell.active) {
        draw.index.array.set(cell.ids,n);
        n += cell.ids.length;
      }
      draw.setDrawRange(0,n);
      if (n) {
        draw.index.updateRange.count = n;
        draw.index.needsUpdate = true;
      }
    }
    return draw;
  };
}

// Distant coastal tiles share two draws per block (land/sea). Keep tile
// boundaries fixed so that the high-detail neighbouring surface still fits.
function distantBlock(tiles) {
  const out = new T.BufferGeometry(), xyz = [], rgb = [];
  const origin = tiles[0].position;
  for (let material=0; material<2; material++) {
    const start = xyz.length/3;
    for (const tile of tiles) {
      const g = tile.geometry, part = g.groups.find(p=>p.materialIndex===material);
      if (!part) continue;
      const p = g.attributes.position.array, c = g.attributes.color.array;
      const dx = tile.position.x-origin.x, dz = tile.position.z-origin.z;
      const box = g.boundingBox;
      for (let i=part.start*3; i<(part.start+part.count)*3; i+=9) {
        const from = xyz.length;
        for (let j=i; j<i+9; j+=3) {
          let x=p[j], z=p[j+2];
          if (x>box.min.x+3 && x<box.max.x-3 && z>box.min.z+3 && z<box.max.z-3) {
            x=Math.round(x/6)*6;
            z=Math.round(z/6)*6;
          }
          xyz.push(dx+x,p[j+1],dz+z);
        }
        const a=from,b=a+3,d=b+3;
        if ((xyz[b]-xyz[a])*(xyz[d+2]-xyz[a+2]) === (xyz[d]-xyz[a])*(xyz[b+2]-xyz[a+2])) {
          xyz.length=from;
          continue;
        }
        for (let j=i; j<i+9; j++) rgb.push(c[j]);
      }
    }
    if (xyz.length/3>start) out.addGroup(start,xyz.length/3-start,material);
  }
  out.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  out.setAttribute('color',new T.Uint8BufferAttribute(rgb,3,true));
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  const far = new T.Mesh(out,tiles[0].material);
  far.name='shonan-distant-coast';
  far.position.copy(origin);
  far.visible=false;
  far.raycast=()=>{};
  tiles[0].parent.add(far);
  far.updateMatrixWorld(true);
  const bounds=out.boundingBox.clone().applyMatrix4(far.matrixWorld);
  return {tiles,far,bounds};
}

export function limitMapDrawing(scene, coast, isOverview) {
  const smallGroups=[], sectors=[], blocks=new Map(), parked=[];
  scene.updateMatrixWorld(true);
  scene.traverse(m=>{
    if (coast && m.isGroup && /^(rail-crossing|boat-)/.test(m.name)) {
      smallGroups.push({m, center:m.getWorldPosition(new T.Vector3()), radius:m.name==='rail-crossing'?520:1500});
    }
    if (!m.isMesh) return;
    if (!coast && m.name==='parked-mob-cars') parked.push(m);
    if (coast && m.userData.nativeSurface) {
      const key=Math.floor(m.position.x/512)*65536+Math.floor(m.position.z/512);
      if (!blocks.has(key)) blocks.set(key,[]);
      blocks.get(key).push(m);
      return;
    }
    const g=m.geometry;
    if (m.isInstancedMesh || g.groups.length || Array.isArray(m.material) ||
        g.drawRange.count!==Infinity || g.attributes.position.count<1200) return;
    let radius=Infinity;
    if (coast) {
      if (m.parent?.name!=='osm-city' || m.name==='mountains') return;
      if (!g.boundingBox) g.computeBoundingBox();
      if (m.name==='shonan-seawalls') radius=1800;
      else if (g.boundingBox.max.y<2) radius=520;
      else if (/^shonan-lamp|^enoden/.test(m.name)) radius=850;
      else if (g.boundingBox.max.y<15) radius=1200;
    } else if (!/^(AkagiGround|AkagiMidGround|akagi-roadside|GunmaShoulder|GunmaEdgeLine|GunmaRoad|harunako-road-curtain)$/.test(m.name)) return;
    sectors.push({m,g,select:sectorMesh(m,coast?96:120,radius)});
  });
  const shore=[...blocks.values()].map(distantBlock);
  const cars=parked.length ? parkedCars(parked) : null;
  const frustum=new T.Frustum(), matrix=new T.Matrix4(), hidden=[], changed=[];
  // Per pass, so the mirror gets its own frustum. Restore the scene before
  // any driving / ground queries. Overhead map views keep full detail.
  scene.onBeforeRender=(_renderer,_scene,camera)=>{
    const eye=camera.position, overview=isOverview() || eye.y>90;
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    cars?.(eye,overview);
    for (const s of sectors) if (s.m.visible) {
      const draw=s.select(frustum,eye,overview);
      if (draw.drawRange.count) { s.m.geometry=draw; changed.push(s); }
      else { s.m.visible=false; hidden.push(s.m); }
    }
    if (!overview) for (const {m,center,radius} of smallGroups) {
      if (m.visible && center.distanceToSquared(eye)>radius*radius) {
        m.visible=false;
        hidden.push(m);
      }
    }
    if (!overview) for (const b of shore) {
      if (b.bounds.distanceToPoint(eye)<1250) continue;
      b.far.visible=true;
      for (const m of b.tiles) if (m.visible) { m.visible=false; hidden.push(m); }
    }
  };
  scene.onAfterRender=()=>{
    for (const s of changed) s.m.geometry=s.g;
    for (const m of hidden) m.visible=true;
    for (const b of shore) b.far.visible=false;
    changed.length=hidden.length=0;
  };
}
