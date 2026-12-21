import * as T from '../lib/three.module.js';
import { buildMobCarGeos } from './osaka-mob.js?v=20261209-5';

const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const dot=(a,b)=>a.dx*b.dx+a.dz*b.dz;
const key=(x,z)=>Math.floor(x/64)*4096+Math.floor(z/64);

// Side roads share survey vertices. The divided highways instead have a
// single reconstructed centreline, so split them at the crossing streets.
function network(roads,links){
  const nodes=new Map(),grid=new Map(),major=[],local=[];
  function node(x,z){
    const id=Math.round(x*100)+','+Math.round(z*100);
    if(!nodes.has(id))nodes.set(id,{x,z,out:[],in:[]});
    return nodes.get(id);
  }
  function cells(a,b,margin,fn){
    for(let i=Math.floor((Math.min(a.x,b.x)-margin)/64);i<=Math.floor((Math.max(a.x,b.x)+margin)/64);i++)
      for(let j=Math.floor((Math.min(a.z,b.z)-margin)/64);j<=Math.floor((Math.max(a.z,b.z)+margin)/64);j++)fn(i*4096+j);
  }
  const cuts=new Map();
  for(const r of roads){
    if(r[0]>200||r[0]<45)continue; // runway and single-track lanes
    const bridge=links.includes(r);
    const wide=r[0]>=138;
    let a=node(r[3]/10,r[4]/10);
    for(let i=5;i<r.length;i+=2){
      let b=node(r[i]/10,r[i+1]/10);
      if(a===b)continue;
      const seg={a,b,w:r[0]/10,one:r[1]===1,bridge,wide,split:[[0,a],[1,b]]};
      if(wide){
        major.push(seg);
        cells(a,b,10,id=>{if(!cuts.has(id))cuts.set(id,[]);cuts.get(id).push(seg)});
      }else local.push(seg);
      a=b;
    }
  }
  for(const s of [...local,...major]){
    if(s.bridge)continue;
    const {a,b}=s,dx=b.x-a.x,dz=b.z-a.z;
    cells(a,b,0,id=>{
      for(const m of cuts.get(id)||[]){
        if(m===s||m.a===a||m.b===b||m.a===b||m.b===a)continue;
        const u=m.b.x-m.a.x,v=m.b.z-m.a.z,det=dx*v-dz*u;
        if(Math.abs(det)<.45*Math.hypot(dx,dz)*Math.hypot(u,v))continue;
        const X=m.a.x-a.x,Z=m.a.z-a.z,t=(X*v-Z*u)/det,f=(X*dz-Z*dx)/det;
        if(f<0||f>1||t<0||t>1)continue;
        const p=node(a.x+t*dx,a.z+t*dz);
        m.split.push([f,p]);s.split.push([t,p]);
      }
    });
  }
  function link(a,b,s){
    const l=Math.hypot(b.x-a.x,b.z-a.z);
    if(l<.005)return;
    const e={a,b,l,dx:(b.x-a.x)/l,dz:(b.z-a.z)/l,w:s.w,one:s.one,wide:s.wide,bridge:s.bridge};
    a.out.push(e);b.in.push(e);
    cells(a,b,0,id=>{if(!grid.has(id))grid.set(id,[]);grid.get(id).push(e)});
  }
  for(const s of [...local,...major]){
    s.split.sort((a,b)=>a[0]-b[0]);
    for(let i=1;i<s.split.length;i++){
      const a=s.split[i-1][1],b=s.split[i][1];
      link(a,b,s);if(!s.one)link(b,a,s);
    }
  }
  return grid;
}

function project(e,x,z){
  const t=clamp((x-e.a.x)*e.dx+(z-e.a.z)*e.dz,0,e.l);
  const X=e.a.x+t*e.dx-x,Z=e.a.z+t*e.dz-z;
  return {t,d:Math.hypot(X,Z)};
}

// Trace either way along legal directed edges. A branch on the upstream
// half gives an entering car, one downstream gives a departing car.
function trace(edge,back,length,branch,rand){
  const path=[];
  let e=edge,turned=false;
  for(let count=0;count<600&&length>0;count++){
    const candidates=(back?e.a.in:e.b.out).filter(n=>dot(n,e)>-.65);
    if(!candidates.length)break;
    candidates.sort((a,b)=>dot(b,e)-dot(a,e));
    const turns=candidates.filter(n=>dot(n,e)<.73&&n.w>=5.5);
    let next=candidates[0];
    if(turns.length&&((branch&&!turned)||(!branch&&rand()<.055))){
      next=turns[Math.floor(rand()*turns.length)];turned=true;
    }
    path.push(next);length-=next.l;e=next;
  }
  return path;
}

function route(edge,t,mode,rand){
  const before=trace(edge,true,540,mode==='enter',rand).reverse();
  const after=trace(edge,false,820,mode==='leave',rand);
  return smooth([...before,edge,...after],-t-before.reduce((v,e)=>v+e.l,0));
}
function smooth(list,s){

  const points=[];
  for(const e of list){
    const n=Math.ceil(e.l/2);
    // In Japan the left normal of (dx,dz) is (dz,-dx).
    const offset=e.one?0:e.wide?e.w*.36:e.w*.24;
    for(let i=0;i<n;i++){
      const d=e.l*i/n;
      points.push({s:s+d,x:e.a.x+e.dx*d+offset*e.dz,z:e.a.z+e.dz*d-offset*e.dx,e});
    }
    s+=e.l;
  }
  if(points.length<3)return null;
  // Smooth the offset lane across junctions. Recompute arc lengths so a
  // tight left turn never sends a car backwards or changes its speed.
  const samples=[];
  for(let i=0;i<points.length;i++){
    const p=points[i];
    let x=0,z=0,sum=0;
    const radius=p.e.wide?12:7;
    for(let j=Math.max(0,i-16);j<Math.min(points.length,i+17);j++){
      const w=radius-Math.abs(points[j].s-p.s);
      if(w>0){x+=w*points[j].x;z+=w*points[j].z;sum+=w}
    }
    x/=sum;z/=sum;
    const last=samples.at(-1);
    const l=last?Math.hypot(x-last.x,z-last.z):0;
    if(last&&l<.12)continue;
    samples.push({x,z,e:p.e,arc:(last?.arc||0)+l,s:p.s});
  }
  const origin=samples.find(p=>p.s>=0);
  if(!origin)return null;
  const zero=origin.arc;
  for(const p of samples)p.arc-=zero;
  return {samples,start:samples[0].arc,end:samples.at(-1).arc,list};
}
function at(path,s){
  const pts=path.samples;
  let lo=0,hi=pts.length-1;
  while(hi-lo>1){
    const mid=(lo+hi)>>1;
    if(pts[mid].arc>s)hi=mid;else lo=mid;
  }
  const a=pts[lo],b=pts[hi],l=b.arc-a.arc,t=clamp((s-a.arc)/l,0,1);
  const dx=(b.x-a.x)/l,dz=(b.z-a.z)/l;
  return {x:a.x+t*l*dx,z:a.z+t*l*dz,dx,dz,e:a.e};
}

export function localTraffic(root,roads,ground,deck,links=[]){
  const grid=network(roads,links),limit=18;
  const geometry=buildMobCarGeos(T);
  const paints=[0xe5e4e0,0x44484b,0xbfc2c5,0xf1efea,0x354760,0x7b3737,0x979da2,0x29292b,0xb5a995];
  const meshes=Object.entries(geometry).filter(([name])=>name!=='headR').map(([name,geo])=>{
    const options={side:T.DoubleSide,vertexColors:name!=='body'};
    const mat=name==='body'||name==='dark'?new T.MeshLambertMaterial(options):new T.MeshBasicMaterial(options);
    const mesh=new T.InstancedMesh(geo,mat,limit);
    mesh.name='Wakkanai traffic '+name;
    mesh.frustumCulled=false;mesh.count=0;root.add(mesh);
    return mesh;
  });
  const dummy=new T.Object3D(),color=new T.Color(),cars=[];
  let seed=9123,clock=0,first=true,serial=0;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const roadY=p=>p.e.bridge?deck(p.x,p.z):ground(p.x,p.z);
  function closest(player){
    const {x,z,y}=player.pos,dir={dx:Math.sin(player.heading),dz:Math.cos(player.heading)};
    let best=Infinity,near;
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      for(const e of grid.get(key(x,z)+4096*i+j)||[]){
        const p=project(e,x,z);
        if(p.d>50)continue;
        const score=Math.max(0,p.d-e.w/2)+p.d*.2+3*(1-dot(dir,e))+
          Math.abs((e.bridge?deck(x,z):ground(x,z))-y);
        if(score<best){best=score;near={e,t:p.t}}
      }
    }
    return near;
  }
  const modes=['slow','opposite','fast','enter','leave','opposite','slow','enter','fast','opposite','leave','enter'];
  function spawn(player,near,initial){
    let {e,t}=near;
    const mode=modes[serial++%modes.length];
    const opposite=mode==='opposite'||(mode==='enter'&&rand()<.5);
    if(opposite){
      const rev=e.b.out.find(r=>r.b===e.a);
      if(rev){e=rev;t=e.l-t}
    }
    const path=route(e,t,mode,rand);
    if(!path)return;
    const fast=mode==='fast';
    const k=cars.length;
    let s=initial&&k<3?[66,-115,-55][k]:-(initial?65+rand()*335:220+rand()*200);
    if(mode==='slow'&&k>=3)s=-s;
    if(s<path.start+8||s>path.end-65)return;
    if(path.end<100&&Math.hypot(path.samples.at(-1).x-player.pos.x,path.samples.at(-1).z-player.pos.z)<65)return;
    const p=at(path,s);
    const lane=fast&&p.e.wide?1:0;
    const shift=lane*p.e.w*.24;
    const x=p.x-shift*p.dz,z=p.z+shift*p.dx;
    if(Math.hypot(x-player.pos.x,z-player.pos.z)<(initial?32:170)||
       cars.some(a=>Math.hypot(x-a.x,z-a.z)<24))return;
    const cruise=fast?18+rand()*3:mode==='slow'?8+rand()*2:11+rand()*4;
    cars.push({path,s,cruise,mode,lane,shift,x,z,y:roadY(p),dx:p.dx,dz:p.dz,
      pitch:0,yaw:Math.atan2(p.dx,p.dz),v:Math.min(cruise,p.e.wide?21:p.e.w>=7?14:8),paint:paints[Math.floor(rand()*paints.length)],id:serial});
  }
  // Retain the actual road links around the car when extending a moving
  // traffic window. Only the distant end is allowed to pick new turns.
  function extend(car){
    const old=car.path,list=old.list;
    const tail=trace(list.at(-1),false,650,false,rand);
    if(!tail.length){old.stop=true;return}
    let from=list.length,dist=0;
    while(from>0&&dist<155)dist+=list[--from].l;
    const next=smooth(list.slice(from).concat(tail),0);
    if(!next){old.stop=true;return}
    const p=at(old,car.s);
    let best=Infinity;
    for(let i=1;i<next.samples.length;i++){
      const a=next.samples[i-1],b=next.samples[i];
      if(a.e!==p.e)continue;
      const dx=b.x-a.x,dz=b.z-a.z;
      const u=clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz),0,1);
      const d=(p.x-a.x-u*dx)**2+(p.z-a.z-u*dz)**2;
      if(d<best){best=d;car.s=a.arc+u*(b.arc-a.arc)}
    }
    if(best===Infinity)old.stop=true;
    else car.path=next;
  }
  function advance(car,dt,player){
    if(!car.path.stop&&car.path.end-car.s<75)extend(car);
    const {path,s}=car,p=at(path,s),ahead=at(path,s+16);
    const wide=p.e.wide&&ahead.e.wide;
    let goal=Math.min(car.cruise,p.e.wide?21:p.e.w>=7?14:8);
    if(dot(p,ahead)<.87||dot(p,at(path,s+6))<.88)goal=Math.min(goal,5);
    if(path.stop)goal=Math.min(goal,Math.sqrt(5*Math.max(0,path.end-4-s)));
    let gap=60,leader=0,rightFree=true,leftFree=true,approaching=0;
    function check(x,y,z,dx,dz,speed,id){
      if(Math.abs(y-car.y)>3)return;
      const X=x-car.x,Z=z-car.z;
      const along=X*p.dx+Z*p.dz,side=X*p.dz-Z*p.dx;
      const forward=dx*p.dx+dz*p.dz;
      if(id===-1&&forward>.9&&Math.abs(side)<1.95&&along< -3&&along> -48&&speed>car.v)
        approaching=speed;
      if(forward>.6&&along>-24&&along<26){
        if(side<-1.65&&side>-6)rightFree=false;
        if(side>1.65&&side<6)leftFree=false;
      }
      if(along>0&&along<gap&&Math.abs(side)<2.1&&forward>-.55){gap=along;leader=Math.max(0,speed*forward)}
      if(Math.abs(forward)<.55&&along>1&&along<18&&speed>1&&id<car.id){
        const t=along/Math.max(car.v,3);
        if(Math.abs(side+(dx*p.dz-dz*p.dx)*speed*t)<4)goal=Math.min(goal,Math.max(0,(along-5)*.48));
      }
    }
    // Distant drivers can reuse their traffic decisions for at most 200 ms.
    // Continue integrating motion and checking swept collisions every frame.
    const distance2=(player.pos.x-car.x)**2+(player.pos.z-car.z)**2;
    if(distance2>220**2&&car.nextCheck>0){
      car.nextCheck-=dt;
      gap=Math.max(0,car.lastGap-Math.max(0,car.v-car.lastLeader)*dt);
      car.lastGap=gap;
      leader=car.lastLeader;
      rightFree=leftFree=true;
      goal=Math.min(goal,car.lastGoal);
    }else{
      if(distance2<80**2)check(player.pos.x,player.pos.y,player.pos.z,Math.sin(player.heading),Math.cos(player.heading),Math.hypot(player.vel.x,player.vel.z),-1);
      for(const b of cars)if(b!==car)check(b.x,b.y,b.z,b.dx,b.dz,b.v,b.id);
      car.nextCheck=distance2>220**2&&gap>25&&rightFree&&leftFree ? .2-dt : 0;
      car.lastGap=gap;car.lastLeader=leader;car.lastGoal=goal;
    }
    if(approaching&&wide&&rightFree&&!car.lane)car.yieldFor=6;
    // Until the passing lane opens, avoid braking directly in front of a
    // faster player on a clear straight.
    if(approaching&&wide&&!rightFree&&gap>32&&dot(p,ahead)>.98)
      goal=Math.max(goal,Math.min(21,approaching+1));
    car.yieldFor=Math.max(0,(car.yieldFor||0)-dt);
    if(!wide)car.lane=0;
    else if(!car.lane&&((gap<39&&leader+1<goal)||car.yieldFor>0)&&rightFree)car.lane=1;
    else if(car.lane&&leftFree&&gap>40&&!car.yieldFor&&car.mode!=='fast')car.lane=0;
    const shift=car.lane*p.e.w*.24;
    const previousShift=car.shift;
    const lateral=clamp(shift-car.shift,-dt*2.1,dt*2.1);
    car.shift+=lateral;
    goal=Math.min(goal,Math.max(0,leader+(gap-6-car.v*.68)*.68));
    if(gap<5.4)goal=0;
    car.v+=clamp(goal-car.v,-dt*6,dt*2.6);
    car.s+=Math.min(car.v*dt,Math.max(0,gap-4.9),Math.max(0,path.end-4-car.s));
    const q=at(path,car.s);
    const x=q.x-q.dz*car.shift,z=q.z+q.dx*car.shift;
    // Check the swept lane change as well as the centreline gap. Keep a
    // stopped or crossing vehicle clear even when the two paths converge.
    for(const other of cars){
      if(car===other||Math.abs(car.y-other.y)>3)continue;
      const X=other.x-x,Z=other.z-z;
      if(Math.abs(X)>5||Math.abs(Z)>5)continue;
      const front=X*q.dx+Z*q.dz,side=X*q.dz-Z*q.dx;
      const parallel=Math.abs(dot(q,other));
      if(Math.abs(front)>3.3+1.2*parallel||Math.abs(side)>3.2-1.35*parallel)continue;
      if(X*X+Z*Z>=(other.x-car.x)**2+(other.z-car.z)**2)continue;
      car.s=s;car.shift=previousShift;car.v=0;
      return;
    }
    const a=at(path,car.s-1.7),b=at(path,car.s+1.7);
    const targetYaw=Math.atan2(b.x-a.x,b.z-a.z)-Math.atan2(lateral,Math.max(.1,dt*car.v));
    const delta=targetYaw-car.yaw;
    const yaw=car.yaw+clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-dt*1.85,dt*1.85);
    car.dx=Math.sin(yaw);car.dz=Math.cos(yaw);
    car.x=x;car.z=z;car.y=roadY({x,z,e:q.e});
    car.pitch=-Math.atan2(roadY(b)-roadY(a),3.4);
    car.yaw=yaw;
  }
  function update(dt,player){
    clock-=dt;
    if(clock<=0){
      clock=.45;
      for(let i=cars.length-1;i>=0;i--){
        const a=cars[i];
        if(Math.hypot(a.x-player.pos.x,a.z-player.pos.z)>465)cars.splice(i,1);
      }
      const near=closest(player);
      if(near){
        const target=near.e.wide?limit:near.e.w>=7?13:7;
        for(let j=0;j<(first?24:4)&&cars.length<target;j++)spawn(player,near,first);
        first=false;
      }
    }
    let n=0;
    for(let i=cars.length-1;i>=0;i--){
      const a=cars[i];
      advance(a,dt,player);
      dummy.position.set(a.x,a.y+.03,a.z);
      dummy.rotation.set(a.pitch,a.yaw,0,'YXZ');
      dummy.updateMatrix();
      for(const m of meshes)m.setMatrixAt(n,dummy.matrix);
      meshes[0].setColorAt(n++,color.setHex(a.paint));
    }
    for(const m of meshes){m.count=n;m.instanceMatrix.needsUpdate=true}
    if(n)meshes[0].instanceColor.needsUpdate=true;
  }
  return {update,cars};
}
