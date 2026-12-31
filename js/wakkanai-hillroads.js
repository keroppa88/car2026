// 丘を下る新しい道 2 本(利用者の赤い線、2027-01-01)。データは tools/wakkanai/hill_roads.py が作る。
// 地面を切り土・盛り土して、道はばの内側は横に水平にする(坂は道の向きだけ)
export const hillRoads=()=>fetch('map/wakkanai-hillroads.json?v=1').then(r=>r.json()).catch(e=>{console.warn('hill roads',e);return null});
export function gradeHillRoads(h,data){if(data)for(let i=0;i<data.grid.length;i+=2)h[data.grid[i]]=data.grid[i+1]}
const starts=new Set();let saved=null;
export function addHillRoads(roads,data){saved=data;if(data)for(const r of data.roads){roads.push(r);starts.add(r[3]+','+r[4])}}
export const isHillTrack=flat=>starts.has(flat[0]+','+flat[1]);
// 道のまわりの升は三角形ごとに点が別なので、面が角ばって見える。同じ場所の点の向きを平均してなめらかに見せる
export function smoothSlopes(geo,data=saved){
  if(!data)return;
  data.near||=new Set(data.cells.map(([k])=>k));
  const p=geo.attributes.position,n=geo.attributes.normal,sum=new Map(),at=[];
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i);if(x>-6060||x<-7380||z>-500||z<-2140)continue;let hit=false;
    for(const dx of [-.5,.5])for(const dz of [-.5,.5])hit||=data.near.has(Math.floor((x+dx)/16)+600+(Math.floor((z+dz)/16)+400)*1201);
    if(!hit)continue;
    const key=Math.round(x*20)+','+Math.round(z*20);if(!sum.has(key))sum.set(key,[0,0,0]);const s=sum.get(key);const f=n.getY(i)<0?-1:1;s[0]+=f*n.getX(i);s[1]+=f*n.getY(i);s[2]+=f*n.getZ(i);at.push([i,s,f]);
  }
  for(const [i,s,f] of at){const l=f*(Math.hypot(...s)||1);n.setXYZ(i,s[0]/l,s[1]/l,s[2]/l)}
}
// 升 → 三角形 [[x, z, 高さ] x3]。levelRoad(wakkanai.js)と同じ形
export function hillRoadCells(cells,data){
  if(data)for(const [k,list] of data.cells)cells.set(k,list.map(f=>[f.slice(0,3),f.slice(3,6),f.slice(6,9)]));
}
