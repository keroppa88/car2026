import * as T from '../lib/three.module.js';
import { trafficLights } from './wakkanai-crossings.js?v=coast1';

// All footprints use local coordinates along (t) and across (n) the road.
// 点から多角形までの距離(中なら 0)
export function polyDist(o,x,z){
  let inside=false,best=1e9;
  for(let i=0,j=o.length-1;i<o.length;j=i++){
    const [ax,az]=o[j],[bx,bz]=o[i];
    if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)inside=!inside;
    const dx=bx-ax,dz=bz-az,l2=dx*dx+dz*dz||1,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/l2));
    best=Math.min(best,Math.hypot(ax+dx*t-x,az+dz*t-z));
  }
  return inside?0:best;
}
function footprint(x,z,tx,tz,l,w) {
  return {x,z,tx,tz,l,w, along:(a,b)=>(a-x)*tx+(b-z)*tz,
    across:(a,b)=>(a-x)*tz-(b-z)*tx,
    contains(a,b,pad=0){return Math.abs(this.along(a,b))<=l+pad && Math.abs(this.across(a,b))<=w+pad}};
}
function index() {
  const cells=new Map(), key=(x,z)=>Math.floor(x/32)*1024+Math.floor(z/32);
  return {
    add(q) {
      const r=Math.ceil(Math.hypot(q.l,q.w))+2;
      for(let i=Math.floor((q.x-r)/32);i<=Math.floor((q.x+r)/32);i++)
        for(let j=Math.floor((q.z-r)/32);j<=Math.floor((q.z+r)/32);j++){
          const k=i*1024+j;
          if(!cells.has(k))cells.set(k,[]);
          cells.get(k).push(q);
        }
    },
    at:(x,z)=>cells.get(key(x,z))||[],
    over(x,z,u,v){
      const found=new Set();
      for(let i=Math.floor(x/32);i<=Math.floor(u/32);i++)
        for(let j=Math.floor(z/32);j<=Math.floor(v/32);j++)
          for(const q of cells.get(i*1024+j)||[])found.add(q);
      return found;
    }
  };
}
// 片瀬橋東端から稲村ヶ崎まで、海側の車道端を一本の折れ線でたどる。
// 道路データの継ぎ目や駐車場で切らず、横断歩道の実際の向きと幅で切る。
function coastFence(roads,zebras){
  const start=6219.25,end=9915.5;
  const route=roads.filter(s=>s.r.name==='国道134号'&&s.x+s.l>=start&&s.x-s.l<=end);
  const edge=[];
  for(let x=start;x<=end;x+=.75){
    let z=-Infinity;
    for(const s of route){
      if(Math.abs(s.tx)<.1||Math.abs(x-s.x)>s.l*Math.abs(s.tx)+.001)continue;
      z=Math.max(z,s.z+(x-s.x)*s.tz/s.tx+(s.w+.42)/Math.abs(s.tx));
    }
    if(Number.isFinite(z))edge.push([x,z]);
  }
  // The carriageways merge here. Follow the corrected outside kerb, not
  // the changing number of lanes at the centreline node.
  const guide=[[6440,254.3],[6441.25,253.5],[6445,250.85],[6452.8,245.44],
    [6459,240.85],[6461.5,239.1],[6463,238.38],[6467.39,236.96],[6474.56,234.68]];
  const path=edge.map(([x,z],i)=>{
    const j=guide.findIndex(([a])=>a>=x);
    if(j>0&&x>6440){
      const [a,b]=guide[j-1],[u,v]=guide[j];
      z=b+(v-b)*(x-a)/(u-a);
    }else{
      const group=edge.slice(Math.max(0,i-3),i+4);
      z=group.reduce((sum,p)=>sum+p[1],0)/group.length;
    }
    return [x,z];
  });
  const depth=x=>{
    const t=T.MathUtils.clamp((x-start)/.75,0,path.length-1),i=Math.floor(t);
    return T.MathUtils.lerp(path[i][1],path[Math.min(i+1,path.length-1)][1],t-i);
  };
  const gaps=[];
  for(const q of zebras){
    if(q.x<start-10||q.x>end+10||Math.abs(q.tx)<.4)continue;
    const root=d=>{
      let a=q.x-12,b=q.x+12;
      for(let i=0;i<18;i++){
        const m=(a+b)/2;
        if((q.along(m,depth(m))-d)*q.tx<0)a=m;else b=m;
      }
      return (a+b)/2;
    };
    const x=root(0);
    if(Math.abs(q.across(x,depth(x)))<=q.w)gaps.push([root(-2.45),root(2.45)].sort((a,b)=>a-b));
  }
  const sections=[];
  let a=start;
  for(const [b,c] of [...gaps.sort((a,b)=>a[0]-b[0]),[end,end]]){
    if(b>a){
      const n=Math.ceil((b-a)/2.35);
      sections.push(Array.from({length:n+1},(_,i)=>{const x=a+(b-a)*i/n;return [x,depth(x)]}));
    }
    a=Math.max(a,c);
  }
  return {sections, replaces:(x,z)=>x>=start&&x<=end&&Math.abs(depth(x)-z)<3.5};
}

export function coastPlan(data,width) {
  const roads=[],nodes=new Map(), ramps=index(), gaps=index(), erase=index(), signals=[], paint=[];
  for(const r of data.roads){
    if(r.bridge||r.longBridge||r.name==='西湘バイパス')continue;
    r.pts.slice(1).forEach(([u,v],i)=>{
      const [x,z]=r.pts[i],len=Math.hypot(u-x,v-z);
      if(len<.01)return;
      const tx=(u-x)/len,tz=(v-z)/len,w=width(r)/2;
      const seg={...footprint((x+u)/2,(z+v)/2,tx,tz,len/2,w),r};
      roads.push(seg);
      for(const [a,b,f] of [[x,z,1],[u,v,-1]]){
        const key=a+','+b;
        if(!nodes.has(key))nodes.set(key,{x:a,z:b,arms:[]});
        nodes.get(key).arms.push({r,tx:tx*f,tz:tz*f,w,f});
      }
    });
  }
  const junctions=[...nodes.values()].filter(n=>n.arms.length>2&&n.arms.some(a=>a.r.name==='国道134号'));
  const near=(x,z)=>junctions.reduce((p,n)=>Math.hypot(n.x-x,n.z-z)<Math.hypot(p.x-x,p.z-z)?n:p);
  const drives=[];
  function driveway(x,z,tx,tz,l,w) {
    const q=footprint(x,z,tx,tz,l+1.2,w+1);
    drives.push(q);ramps.add(q);gaps.add(q);
  }
  // Select access points after reserving both ends of each crossing.
  function frontages(){
    const grid=index(), candidates=[];
    for(const s of roads)grid.add(s);
    function propose(o,rank){
      let best;
      for(let i=0;i<o.length;i++){
        const [a,b]=o[i],[u,v]=o[(i+1)%o.length],len=Math.hypot(u-a,v-b);
        if(len<4)continue;
        const x=(a+u)/2,z=(b+v)/2;
        for(const s of grid.over(x-14,z-14,x+14,z+14)){
          if(Math.abs(s.along(x,z))>s.l||Math.abs((u-a)*s.tx+(v-b)*s.tz)<.91*len)continue;
          const d=s.across(x,z),gap=Math.abs(d)-s.w;
          if(gap<1||gap>(rank===2?6.5:9))continue;
          const side=Math.sign(d),off=side*(gap-1.6);
          const X=x-s.tz*off,Z=z+s.tx*off;
          if(polyDist(o,X,Z)<.1||onDeck(X,Z)||junctions.some(n=>Math.hypot(n.x-X,n.z-Z)<10))continue;
          if(grid.at(X,Z).some(r=>r!==s&&Math.abs(r.along(X,Z))<=r.l&&Math.abs(r.across(X,Z))<r.w))continue;
          const score=Math.min(10,len)-gap;
          if(!best||score>best.score)best={rank,score,X,Z,s,side};
        }
      }
      if(best)candidates.push(best);
    }
    for(const {o} of data.parking)propose(o,1);
    for(const b of data.buildings)if(!b.y0)propose(b.p,b.conbini?0:2);
    const used=[];
    for(const {rank,X,Z,s,side} of candidates.sort((a,b)=>a.rank-b.rank||b.score-a.score)){
      const nx=s.tz*side,nz=-s.tx*side;
      if(gaps.at(X,Z).some(q=>q.contains(X,Z,4))||used.some(p=>
        nx*p.nx+nz*p.nz>.35&&Math.hypot(X-p.X,Z-p.Z)<(rank===2?40:18)))continue;
      driveway(X,Z,s.tx,s.tz,rank===2?1.45:2.35,2.15);
      used.push({X,Z,nx,nz});
    }
  }
  for(const {o} of data.aprons){
    const [x,z]=o[0],[a,b]=o.at(-1),l=Math.hypot(x-a,z-b);
    if(l>1)driveway((x+a)/2,(z+b)/2,(a-x)/l,(b-z)/l,l/2,3);
  }
  const crossings=data._crosswalks,zebras=[];
  // Surveyed Route 134 junctions, identified by approximate easting.
  const major=[-6485,-5623,-4882,-3353,-2333,-1821,-709,-58,1599,3396,4170,5077,5446,6409];
  const singles=[-7150,-6892,-6170,-5859,-5391,-5159,-3078,-2745,-2097,-1415,-1016,-393,198,1250,1861,3657,3959,4360,4588,5287,5676,5847];
  const targets=new Map();
  for(const [kind,list] of [['main',major],['single',singles]])for(const x of list){
    const c=crossings.find(c=>Math.abs(c.cx-x)<2);
    if(c)targets.set(c,kind);
  }
  // Two-way, undivided stretch east of Koshigoe.
  for(const x of [6700,7070,7470,7816,8222,8585,8906,9321,9630]){
    const s=roads.find(s=>s.r.name==='国道134号'&&!s.r.oneway&&Math.abs(x-s.x)<=Math.abs(s.tx)*s.l);
    if(!s)continue;
    const {tx,tz}=s, z=s.z+(x-s.x)*tz/tx,n=near(x,z);
    const d=Math.abs(s.along(n.x,n.z)-s.along(x,z))<10 ? (x<n.x?-1:1)*Math.sign(tx)*10 : 0;
    const c={cx:x+tx*d,cz:z+tz*d,tx,tz,nx:tz,nz:-tx,W:2*s.w,ang:Math.atan2(tx,tz),added:true};
    crossings.push(c);targets.set(c,[7816,8585,9321].includes(x)?'main':'single');
  }
  function stripe(x,z,tx,tz,l,w){paint.push(footprint(x,z,tx,tz,l,w))}
  // 指示で消す横断歩道(湘南 noZebras): その所には白線を描かない
  const noZ=(x,z)=>(data.noZebras||[]).some(o=>polyDist(o,x,z)<=2.5);
  function zebra(x,z,tx,tz,w){
    if(noZ(x,z,tx,tz,w))return;
    const count=Math.max(2,Math.round((2*w-.6)/.9));
    for(let i=0;i<count;i++){
      const d=(i-(count-1)/2)*(2*w-.6)/count;
      stripe(x+tz*d,z-tx*d,tx,tz,1.95,.225);
    }
    const opening=footprint(x,z,tx,tz,2.6,w+3);
    gaps.add(opening);zebras.push(opening);
    for(const side of [-1,1]){
      const d=side*(w+1.35);
      const q=footprint(x+tz*d,z-tx*d,tx,tz,3.2,2.65);
      ramps.add(q);gaps.add(q);
    }
    erase.add(footprint(x,z,tx,tz,2.08,w+1));
  }
  function stop(x,z,tx,tz,w,one){
    const d=one?0:w/2;
    stripe(x+tz*d,z-tx*d,tx,tz,.21,one?w-.32:w/2-.18);
  }
  let id=0,majorCount=0;
  for(const c of crossings){
    const {cx:x,cz:z,tx,tz,W}=c;
    const spans=[];
    for(const s of roads){
      const dot=s.tx*tx+s.tz*tz;
      if(Math.abs(dot)<.86||s.w<2.8)continue;
      const t=((x-s.x)*tx+(z-s.z)*tz)/dot;
      if(Math.abs(t)>s.l+.001)continue;
      const a=s.x+s.tx*t,b=s.z+s.tz*t,d=(a-x)*tz-(b-z)*tx;
      if(Math.abs(d)>W/2||spans.some(q=>Math.abs(q.d-d)<1))continue;
      spans.push({a,b,d,w:s.w/Math.abs(dot)});
    }
    if(!spans.length)continue;
    if(!noZ(x,z,tx,tz,W/2))erase.add(footprint(x,z,tx,tz,2.1,W/2+1));
    for(const {a,b,w} of spans)zebra(a,b,tx,tz,w);
    const lo=Math.min(...spans.map(q=>q.d-q.w)),hi=Math.max(...spans.map(q=>q.d+q.w)),mid=(lo+hi)/2;
    const kind=targets.get(c),n=near(x,z);
    if(c.added)for(const f of [-1,1]){
      const dist=(n.x-x)*tx*f+(n.z-z)*tz*f;
      const l=dist>0&&dist<15?dist+6:4.1;
      stop(x+l*tx*f,z+l*tz*f,-tx*f,-tz*f,W/2,false);
    }
    if(!kind)continue;
    ++id;
    signals.push({id,x:x+tz*mid,z:z-tx*mid,dx:tx,dz:tz,w:(hi-lo)/2,phase:0,pair:true});
    if(kind!=='main')continue;
    let side=0;
    for(const a of n.arms){
      if(a.r.name==='国道134号'||Math.abs(a.tx*tx+a.tz*tz)>.82||a.r.oneway&&a.f>0)continue;
      const dx=a.tx,dz=a.tz,w=a.w;
      const l=Math.max(...n.arms.map(b=>b.w))+3.1;
      const u=n.x+dx*l,v=n.z+dz*l;
      if(crossings.some(q=>Math.hypot(q.cx-u,q.cz-v)<10))continue;
      if(noZ(u,v))continue;   // 横断歩道を消す所は、停止線と信号も置かない
      zebra(u,v,dx,dz,w);
      stop(u+dx*4.1,v+dz*4.1,-dx,-dz,w,a.r.oneway);
      signals.push({id,x:u,z:v,dx,dz,w,phase:1,pair:false});side++;
    }
    if(side)majorCount++;
  }
  // 指示の横断歩道(湘南 sideZebras): 国道134号から入る脇道の入口。脇道の向きに渡し、134 へ向かう側に停止線
  const segDist=(s,x,z)=>{const a=Math.max(-s.l,Math.min(s.l,s.along(x,z)));return Math.hypot(s.x+s.tx*a-x,s.z+s.tz*a-z)};
  const to134=(x,z)=>Math.min(...roads.filter(s=>s.r.name==='国道134号'&&Math.abs(s.x-x)<80&&Math.abs(s.z-z)<80).map(s=>segDist(s,x,z)),1e9);
  for(const [px,pz] of data.sideZebras||[]){
    let best=null;
    for(const s of roads){
      if(s.r.name==='国道134号'||Math.abs(s.along(px,pz))>s.l+2)continue;
      const d=Math.abs(s.across(px,pz));
      if(d<s.w+3&&(!best||d<best.d))best={s,d};
    }
    if(!best)continue;
    const s=best.s,a=s.along(px,pz),u=s.x+s.tx*a,v=s.z+s.tz*a;
    const f=to134(u+s.tx*5,v+s.tz*5)>to134(u-s.tx*5,v-s.tz*5)?1:-1,dx=s.tx*f,dz=s.tz*f;
    zebra(u,v,dx,dz,s.w);
    if(!(s.r.oneway&&f>0))stop(u+dx*4.1,v+dz*4.1,-dx,-dz,s.w,s.r.oneway);
  }
  for(const [x,z,tx,tz,w] of data._coastStops){
    erase.add(footprint(x,z,tx,tz,.28,w+.08));
    stripe(x,z,tx,tz,.21,w-.07);
  }
  frontages();
  data.barriers=data.barriers.filter(b=>b.src!=='6134');
  return {fence:coastFence(roads,zebras),onDeck,ramps,gaps,erase,paint,signals,drives,counts:{major:majorCount,single:id-majorCount,drives:drives.length},
    open:(x,z,pad)=>gaps.at(x,z).some(q=>q.contains(x,z,pad))};
}

// Cut the existing surface in place, including the triangles used for wheel contact.
// Split at both ends of each transition so long triangles cannot flatten a whole block.
function split(poly,axis,d) {
  const low=[],high=[];
  let a=poly.at(-1),u=axis(a[0],a[2])-d;
  for(const b of poly){
    const v=axis(b[0],b[2])-d;
    if(u*v<0){
      const t=u/(u-v),p=a.map((n,i)=>n+t*(b[i]-n));
      low.push(p);high.push(p);
    }
    if(v<=0)low.push(b);
    if(v>=0)high.push(b);
    a=b;u=v;
  }
  return [low,high];
}
function subdivide(polys,axis,levels){
  for(const d of levels)polys=polys.flatMap(p=>{
    const vals=p.map(a=>axis(a[0],a[2]));
    return Math.min(...vals)<d-1e-6&&Math.max(...vals)>d+1e-6?split(p,axis,d):[p];
  });
  return polys;
}
function intersects(q,p){
  for(const [axis,r] of [[q.along,q.l],[q.across,q.w]]){
    const values=p.map(a=>axis(a[0],a[2]));
    if(Math.min(...values)>=r||Math.max(...values)<=-r)return false;
  }
  return true;
}
function rampCut(pieces,q) {
  return pieces.flatMap(p=>{
    if(!intersects(q,p))return [p];
    const rows=subdivide([p],q.across,[-q.w,1-q.w,q.w-1,q.w]);
    return subdivide(rows,q.along,[-q.l,1.2-q.l,q.l-1.2,q.l]);
  });
}
function drop(ramps,x,z){
  let blend=0;
  for(const q of ramps.at(x,z))blend=Math.max(blend,Math.min(1,(q.l-Math.abs(q.along(x,z)))/1.2,q.w-Math.abs(q.across(x,z))));
  return .183*blend;
}
// 江ノ島入口。北西角は斜めの断面、海側は東西の測点で縁石を補正。
// 同じ断面で路面、白線、歩道と縁石の側面を分割する。
const bends=[
  {axis:(x,z)=>x-z,across:(x,z)=>x+z,center:6687,reach:10,
   knots:[[6208.39,0],[6212.63,-.09],[6216.73,-.065],[6220.56,-.64],[6223.13,-1.205],
     [6226.74,-2.624],[6228.51,-1.308],[6230.66,0]],dx:1},
  {axis:x=>x,across:(x,z)=>z+.7*(x-6463),center:237.6,reach:6,
   knots:[[6442.88,0],[6445.92,-.16],[6448.96,-.34],[6452.8,-.29],[6456.48,-.05],
     [6458.22,.22],[6459.96,.56],[6462.64,1.48],[6462.95,.16],[6465.19,0]],dx:0}
];
function roundCorner(poly,line=false){
  const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[2]);
  if(Math.max(...xs)<6434||Math.min(...xs)>6475||Math.min(...zs)>260||Math.max(...zs)<215)return [poly];
  let pieces=[poly];
  for(const {axis,across,center,reach,knots,dx} of bends){
    const levels=knots.map(k=>k[0]),bands=[center-reach,center-2,center+2,center+reach];
    const cut=(rows,fn,ds)=>{
      if(!line)return subdivide(rows,fn,ds);
      return rows.flatMap(([a,b])=>{
        const v=fn(a[0],a[2]),s=fn(b[0],b[2])-v;
        const pts=[0,...ds.map(d=>(d-v)/s).filter(t=>t>0&&t<1).sort((a,b)=>a-b),1]
          .map(t=>a.map((u,i)=>u+t*(b[i]-u)));
        return pts.slice(1).map((p,i)=>[pts[i],p]);
      });
    };
    pieces=cut(cut(pieces,axis,levels),across,bands).map(row=>row.map(([x,y,z])=>{
      const q=axis(x,z),j=knots.findIndex(([u])=>u>=q);
      if(j<=0)return [x,y,z];
      const [a,b]=knots[j-1],[u,v]=knots[j];
      const d=(b+(v-b)*(q-a)/(u-a))*T.MathUtils.clamp((reach-Math.abs(across(x,z)-center))/(reach-2),0,1);
      return [x+d*dx,y,z+d];
    }));
  }
  return pieces;
}

// Recut the white stripe around the former re-entrant corner. A shifted
// copy of its old mitre would still leave a triangle pointing into traffic.
function cornerStripe({poly,rgb}){
  const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[2]);
  if(Math.max(...xs)<6459.96||Math.min(...xs)>6465.19||Math.max(...zs)<235||Math.min(...zs)>240)return [{poly,rgb}];
  const stations=[[6459.96,239.19],[6462.64,237.71],[6462.95,237.56],[6465.19,236.79]];
  const out=[];
  for(const face of subdivide([poly],x=>x,stations.map(p=>p[0]))){
    const x=face.reduce((s,p)=>s+p[0],0)/face.length,i=stations.findIndex(([a])=>a>x);
    if(i<1){out.push({poly:face,rgb});continue}
    const [a,b]=stations[i-1],[u,v]=stations[i],dist=(x,z)=>z-b-(x-a)*(v-b)/(u-a);
    for(const part of subdivide([face],dist,[-2,-.08,.08])){
      const d=part.reduce((s,p)=>s+dist(p[0],p[2]),0)/part.length;
      out.push({poly:part,rgb:d< -2?rgb:Math.abs(d)<.08?[208,208,202]:[12,13,14]});
    }
  }
  return out;
}

export function lowerCurbs(w,plan){
  w=trimShore(w);
  const result=[];
  for(let i=0;i<w.length;i+=9){
    const [x,z,y,u,v,h,nx,nz,H]=w.slice(i,i+9);
    const cuts=[0,1];
    for(const q of plan.ramps.over(Math.min(x,u),Math.min(z,v),Math.max(x,u),Math.max(z,v))){
      // A segment is an open line, unlike the closed polygons used above.
      if(!intersects(q,[[x,y,z],[u,h,v]]))continue;
      for(const [axis,r,b] of [[q.along,q.l,1.2],[q.across,q.w,1]]){
        const a=axis(x,z),d=axis(u,v)-a;
        for(const k of [-r,b-r,r-b,r]){
          const t=(k-a)/d;if(t>0&&t<1)cuts.push(t);
        }
      }
    }
    const points=cuts.sort((a,b)=>a-b).map(t=>[x+(u-x)*t,y+(h-y)*t,z+(v-z)*t]);
    for(let j=1;j<points.length;j++){
      if(cuts[j]-cuts[j-1]<1e-7)continue;
      const [a,b,c]=points[j-1],[d,e,f]=points[j];
      const row=[[a,b-drop(plan.ramps,a,c),c],[d,e-drop(plan.ramps,d,f),f]];
      const parts=a>6430&&a<6480&&c>210&&c<265?roundCorner(row,true):[row];
      for(const [[X,Y,Z],[U,V,W]] of parts)result.push(X,Z,Y,U,W,V,nx,nz,H);
    }
  }
  return result;
}
export function partition(plan,chunk,P,C,K) {
  if(chunk.water)return [P,C,K];
  const X=chunk.x,Z=chunk.z,p=[],c=[],k=[];
  // Linear RGB bytes from the partition palette in tools/shonan/build_surfaces.py.
  if(!plan.markings){
    plan.markings=index();
    for(const m of plan.paint)plan.markings.add(m);
    plan.edges=new Map();
  }
  for(let i=0;i<K.length;i++){
    const a=i*9,r=C[a],g=C[a+1],b=C[a+2];
    const median=!K[i]&&r===41&&g===70&&b===11;
    const walk=K[i]===1&&(r===46||r===15)&&P[a+1]>.19;
    const road=K[i]===1&&(r===12||r===208||r===177);
    if((X===5888||X===6144)&&Z===256&&K[i]!==3&&
       X+Math.max(P[a],P[a+3],P[a+6])>=6058&&X+Math.min(P[a],P[a+3],P[a+6])<=6291&&
       Z+Math.min(P[a+2],P[a+5],P[a+8])<324){
      const face=[0,3,6].map(j=>[X+P[a+j],P[a+j+1],Z+P[a+j+2]]);
      for(const poly of cutDeck(face))for(let j=2;j<poly.length;j++){
        for(const [x,y,z] of [poly[0],poly[j-1],poly[j]]){
          p.push(x-X,y,z-Z);c.push(r,g,b);
        }
        k.push(K[i]);
      }
      continue;
    }
    if(!median&&!walk&&!road){
      for(let j=a;j<a+9;j++){p.push(P[j]);c.push(C[j])}k.push(K[i]);continue;
    }
    const face=[0,3,6].map(j=>[X+P[a+j],P[a+j+1],Z+P[a+j+2]]);
    if(median){
      const key=([x,,z])=>Math.round(x*1000)+','+Math.round(z*1000);
      face.forEach((v,j)=>{
        const u=face[(j+1)%3],A=key(v),B=key(u),e=A<B?A+'/'+B:B+'/'+A;
        if(!plan.edges.delete(e))plan.edges.set(e,[v,u]);
      });
    }
    let pieces=[{poly:face,rgb:[r,g,b]}];
    const [[x,,z],[u,,v],[s,,t]]=face,bounds=[Math.min(x,u,s),Math.min(z,v,t),Math.max(x,u,s),Math.max(z,v,t)];
    if(walk){
      let rows=[face];
      for(const q of plan.ramps.over(...bounds))rows=rampCut(rows,q);
      pieces=rows.map(poly=>({poly,rgb:[r,g,b]}));
    }
    if(road)for(const grid of [plan.erase,plan.markings]){
      if(grid===plan.erase&&r===12)continue;
      for(const q of grid.over(...bounds)){
        if(!intersects(q,face))continue;
        pieces=pieces.flatMap(piece=>{
          if(!intersects(q,piece.poly))return [piece];
          let inside=piece.poly;
          const out=[];
          for(const [axis,d,sign] of [[q.along,q.l,0],[q.along,-q.l,1],[q.across,q.w,0],[q.across,-q.w,1]]){
            const halves=split(inside,axis,d);
            if(halves[1-sign].length>=3)out.push({poly:halves[1-sign],rgb:piece.rgb});
            inside=halves[sign];
            if(inside.length<3)return out;
          }
          out.push({poly:inside,rgb:grid===plan.erase?[12,13,14]:[208,208,202]});
          return out;
        });
      }
    }
    if(X===6400&&Z===0&&bounds[2]>=6434&&bounds[0]<=6475&&bounds[3]>=215){
      pieces=pieces.flatMap(piece=>roundCorner(piece.poly).map(poly=>({poly,rgb:piece.rgb})));
      if(road)pieces=pieces.flatMap(cornerStripe);
    }
    for(const {poly,rgb} of pieces)for(let j=2;j<poly.length;j++){
      for(const [x,y,z] of [poly[0],poly[j-1],poly[j]]){
        p.push(x-X,y+(median ? .16 : walk ? -drop(plan.ramps,x,z):0),z-Z);c.push(...rgb);
      }
      k.push(K[i]);
    }
  }
  addDeck(X,Z,p,c,k);
  return [new Float32Array(p),new Uint8Array(c),new Uint8Array(k)];
}
export function installCoast(plan,native,city) {
  const sides=[];
  for(const [[x,y,z],[u,v,w]] of plan.edges.values())
    sides.push(x,y,z,u,v,w,x,y+.16,z,u,v,w,u,v+.16,w,x,y+.16,z);
  plan.edges.clear();
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(sides,3));
  geom.computeVertexNormals();
  const mesh=new T.Mesh(geom,new T.MeshLambertMaterial({color:0x94958f,side:T.DoubleSide}));
  mesh.userData.noLift=true;city.add(mesh);
  document.body.dataset.shonanJunctions=JSON.stringify(plan.counts);
  return trafficLights(city,plan.signals,(x,z)=>native.at(x,z)?.y??0,true);
}

// Project static silhouettes once. A single texture lookup per fragment keeps the
// long coast independent of the camera shadow range and leaves the sea untouched.
export function sunlight(data,native,city,walls,canopies){
  const canvas=document.createElement('canvas');
  canvas.width=8192;canvas.height=1280;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,8192,1280);
  ctx.setTransform(.4,0,0,.4,4096,640);
  function shade(points,h){
    const dx=h*.18/.906,dz=-h*.38/.906;
    ctx.beginPath();
    points.forEach(([x,z],i)=>{
      const [u,v]=points[(i+1)%points.length];
      ctx.moveTo(x,z);ctx.lineTo(u,v);ctx.lineTo(u+dx,v+dz);ctx.lineTo(x+dx,z+dz);ctx.closePath();
    });
    ctx.fill();
    if(points.length>2){
      ctx.beginPath();for(const [x,z] of points)ctx.lineTo(x+dx,z+dz);
      ctx.closePath();ctx.fill();
    }
  }
  ctx.fillStyle='#818181';
  for(const [x,z,h,w] of canopies){
    ctx.beginPath();
    ctx.ellipse(x+h*.16,z-h*.35,w*.39,w*.32,0,0,Math.PI*2);
    ctx.fill();
  }
  ctx.fillStyle='#727272';
  for(const b of data.buildings)shade(b.p,b.coastHeight||7);
  const texture=new T.CanvasTexture(canvas);
  const daylight={value:1};
  city.userData.coastDay=daylight;
  texture.flipY=false;
  const land=native.support[0].material[0];
  for(const m of [land,...walls]){
    const base=m.onBeforeCompile,ground=m===land;
    const key=m.customProgramCacheKey();
    m.customProgramCacheKey=()=>key+'-coast-'+ground;
    m.onBeforeCompile=function(shader,renderer){
      base.call(this,shader,renderer);
      shader.uniforms.coastDaylight=daylight;
      shader.uniforms.coastShade={value:texture};
      shader.vertexShader='varying vec3 coastWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\n coastWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
      shader.fragmentShader='varying vec3 coastWorld;\nuniform sampler2D coastShade; uniform float coastDaylight;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        vec3 rnd=fract(floor(coastWorld*7.)*.1031);
        rnd+=dot(rnd,rnd.yzx+33.33);
        float fleck=fract((rnd.x+rnd.y)*rnd.z)-.5;
        diffuseColor.rgb*=1.+fleck*.09*(1.-smoothstep(12.,44.,distance(coastWorld,cameraPosition)));
        ${ground?`
        float shade=texture2D(coastShade,coastWorld.xz/vec2(20480.,3200.)+.5).r;
        diffuseColor.rgb*=mix(vec3(.04,.10,.24),vec3(1.),mix(1.,shade,coastDaylight));`:`
        diffuseColor.rgb*=.69+.31*smoothstep(.0,1.55,coastWorld.y);`}`);
    };
  }
}

// Move the source positions before the lamp pools and indexed wires are built.
export function clearEntrances(plan,lights) {
  for(const p of [...lights.lamps,...lights.poles]){
    const [x,z]=p;
    const q=plan.ramps.at(x,z).find(r=>r.contains(x,z,.15));
    if(!q)continue;
    const t=q.along(x,z),side=Math.sign(t)||1;
    for(const f of [side,-side]){
      const d=f*(q.l+.6)-t,u=x+d*q.tx,v=z+d*q.tz;
      if(plan.open(u,v,.3))continue;
      p[0]=u;p[1]=v;break;
    }
  }
}

// Katase bridge. Replace only the inner shoulders; retain the mapped lane
// centres, outside sidewalks, traffic paths and the water below the deck.
// Easting, centre z and half span of the replacement strip in a z section.
const deckStations=[
  [6058,259.41,2.95],[6075,265.86,2.95],[6085,269.73,2.95],
  [6144,292.67,2.95],[6180,306.66,2.95],[6193,311.69,2.95],
  [6201,314.36,2.93],[6210,316.93,2.88],[6217,318.37,2.78],
  [6224,319.44,2.68],[6232,320.01,2.5],[6244,319.94,2.36],
  [6254,319.02,2.18],[6264,316.98,2.08],[6274,314.49,2.04],
  [6291,309.91,2.04]
];
const east=x=>x;
const sections=deckStations.slice(1).map(([b,v,h],i)=>{
  const [a,u,w]=deckStations[i];
  const distance=(x,z)=>z-u-(x-a)*(v-u)/(b-a);
  const width=x=>w+(h-w)*(x-a)/(b-a);
  return {a,b,u,v,w,h,distance,width,planes:[
    [east,a,1],[east,b,0],[(x,z)=>distance(x,z)+width(x),0,1],[(x,z)=>distance(x,z)-width(x),0,0]
  ]};
});
function onDeck(x,z){
  if(x<6058||x>6291||z<254||z>324)return false;
  const s=sections.find(s=>x<=s.b);
  return Math.abs(s.distance(x,z))<s.width(x);
}
// Clip old kerb and retaining wall segments where the channel is spanned.
export function trimShore(w){
  const result=[];
  for(let i=0;i<w.length;i+=9){
    const [x,z,y,u,v,h,nx,nz,H]=w.slice(i,i+9);
    if(Math.max(x,u)<6058||Math.min(x,u)>6291||Math.max(z,v)<254||Math.min(z,v)>324){
      result.push(x,z,y,u,v,h,nx,nz,H);continue;
    }
    const cuts=[0,1];
    for(const s of sections){
      if(s.b<Math.min(x,u)||s.a>Math.max(x,u))continue;
      for(const [fn,d] of s.planes){
        const t=(d-fn(x,z))/(fn(u,v)-fn(x,z));
        if(t>0&&t<1)cuts.push(t);
      }
    }
    const at=t=>[x+(u-x)*t,z+(v-z)*t,y+(h-y)*t];
    cuts.sort((a,b)=>a-b);
    for(let j=1;j<cuts.length;j++){
      const a=cuts[j-1],b=cuts[j];
      if(b-a>1e-7&&!onDeck(...at((a+b)/2)))result.push(...at(a),...at(b),nx,nz,H);
    }
  }
  return result;
}
function cutDeck(face){
  const xs=face.map(p=>p[0]),lo=Math.min(...xs),hi=Math.max(...xs);
  let pieces=[face];
  for(const s of sections){
    if(hi<=s.a||lo>=s.b)continue;
    pieces=pieces.flatMap(poly=>{
      if(s.planes.some(([fn,d,side])=>poly.every(([x,,z])=>side?fn(x,z)<=d:fn(x,z)>=d)))return [poly];
      const outside=[];
      for(const [fn,d,side] of s.planes){
        const halves=split(poly,fn,d);
        if(halves[1-side].length>=3)outside.push(halves[1-side]);
        poly=halves[side];
        if(poly.length<3)break;
      }
      return outside;
    });
  }
  return pieces;
}
function addDeck(X,Z,p,c,k){
  // Shore tiles are 256 m wide. Split at x=6144 to keep the local origins.
  for(const {a,b,u,v,w,h} of sections){
    if(X!==Math.floor(a/256)*256||Z!==256)continue;
    const quad=(A,B,C,D,rgb)=>{
      for(const [x,y,z] of [A,B,C,A,C,D]){p.push(x-X,y,z-Z);c.push(...rgb)}
      k.push(1,1);
    };
    const open=a>=6210&&a<6232; // 江ノ島入口
    const top=.20,wall=[67,69,71],asphalt=[12,13,14],line=[208,208,202];
    const offsets=open?[0]:[-.95,-.8,-.49,.49,.8,.95];
    const left=[-w,...offsets,w],right=[-h,...offsets,h];
    for(let j=1;j<left.length;j++){
      const r=left[j-1],s=left[j],y=!open&&j===4?top:0;
      const rgb=y?wall:!open&&(j===2||j===6)?line:asphalt;
      quad([a,y,u+r],[a,y,u+s],[b,y,v+right[j]],[b,y,v+right[j-1]],rgb);
    }
    if(open)continue;
    for(const d of [-.49,.49])quad([a,0,u+d],[a,top,u+d],[b,top,v+d],[b,0,v+d],wall);
    for(const [x,z] of [[a,u],[b,v]])if([6058,6210,6232,6291].includes(x))
      quad([x,0,z-.49],[x,top,z-.49],[x,top,z+.49],[x,0,z+.49],wall);
  }
}
