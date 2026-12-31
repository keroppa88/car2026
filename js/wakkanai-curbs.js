import * as T from '../lib/three.module.js';
import {cornerTrim} from './wakkanai-corner-walks.js?v=11';
import {onCornerLot,onClosedCorner} from './wakkanai-cemetery-corner.js?v=1';
import {entryBay} from './wakkanai-streets.js?v=16';

// Project entrances onto one street only. The same profile drives the
// visible kerb, wheel contacts, pedestrian heights and pole placement.
export function curbs(root,roads,tiles,lots,height,grain,ramps,railDistance,inPatch,paved,round){
  const grid=new Map(),gates=new Map(),blocks=new Map(),town=new Set();
  const key=(x,z)=>Math.floor(x/32)*4096+Math.floor(z/32);
  function add(map,id,item){
    if(!map.has(id))map.set(id,[]);
    map.get(id).push(item);
  }
  for(const r of roads){
    r.len=Math.hypot(r.u-r.x,r.v-r.z);
    const pad=r.w+6;
    for(let i=Math.floor((Math.min(r.x,r.u)-pad)/32);i<=Math.floor((Math.max(r.x,r.u)+pad)/32);i++)
      for(let j=Math.floor((Math.min(r.z,r.v)-pad)/32);j<=Math.floor((Math.max(r.z,r.v)+pad)/32);j++)
        add(grid,i*4096+j,r);
  }
  const clamp=(t,n)=>Math.max(0,Math.min(n,t));
  function entrance(x,z,half,max,nx=0,nz=0,front=0){
    let best=max,gate;
    const id=key(x,z);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const list=grid.get(id+i*4096+j);
      if(!list)continue;
      for(const r of list){
        const t=(x-r.x)*r.dx+(z-r.z)*r.dz;
        if(t<0||t>r.len)continue;
        const a=r.x+t*r.dx-x,b=r.z+t*r.dz-z,d=Math.hypot(a,b);
        if(d-r.w>=best||(nx||nz)&&Math.abs(a*nx+b*nz)<.9*d)continue;
        if(front&&(a*nx+b*nz<=0||d-r.w-r.walk<4.6||d-r.w>front+.5))continue;
        best=d-r.w;
        const side=a*r.dz-b*r.dx>0?-1:1;
        gate=[x+a+r.dz*side*r.w,z+b-r.dx*side*r.w,half,r,side];
      }
    }
    if(!gate)return;
    const [gx,gz,,road,side]=gate;
    if(!road.walk||road.walkSide&&road.walkSide!==side)return;
    // Never stack overlapping cuts from adjacent plots.
    if(gates.get(key(gx,gz))?.some(([a,b,w])=>Math.hypot(a-gx,b-gz)<w+half+1))return;
    const k=key(gate[0],gate[1]);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)add(gates,k+i*4096+j,gate);
  }
  // Surveyed zebra ends already lie on the kerb. Re-projecting onto
  // the nearest street can pick the side street at a corner.
  for(const [x,z] of ramps){
    const k=key(x,z),ramp=[x,z,2.15,null,0];
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)add(gates,k+i*4096+j,ramp);
  }
  for(const p of new Set([...tiles.values()].flat())){
    const {x,z,u,v,c,s,home}=p;
    const id=key(x,z);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)town.add(id+i*4096+j);
    // A facade door is not a driveway. Only mixed gardens with a
    // generated approach and enough room off the pavement qualify.
    if(!home||!p.mix||u<2.4||p.front<6)continue;
    const seed=(Math.imul(Math.round(x*10),73856093)^Math.imul(Math.round(z*10),19349663))>>>0;
    const door=entryBay(seed,2*u,u*v>44&&Math.max(u,v)>7.5).entry;
    entrance(x+c*door-s*v,z+s*door+c*v,1.65,9,-s,c,p.front);
  }
  // The cleared plot south of the SAIJO store still counts as built-up, so
  // the poles and lamps along its streets stay where they were.
  for(const [x,z] of [[-3021.6,338.8],[-3010.9,320.7],[-2983.3,332.3]])
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)town.add(key(x,z)+i*4096+j);
  for(const lot of lots){
    let nearest=5,front;
    for(let i=0;i<lot.length;i++){
      const [a,b]=lot[i],[c,d]=lot[(i+1)%lot.length],span=Math.hypot(c-a,d-b);
      if(span<5)continue;
      const x=(a+c)/2,z=(b+d)/2;
      for(const r of grid.get(key(x,z))||[]){
        if(Math.abs((c-a)*r.dx+(d-b)*r.dz)<span*.9)continue;
        const t=clamp((x-r.x)*r.dx+(z-r.z)*r.dz,r.len);
        const dist=Math.abs(Math.hypot(x-r.x-t*r.dx,z-r.z-t*r.dz)-r.w);
        if(dist<nearest){nearest=dist;front=[x,z,c-a,d-b,span]}
      }
    }
    if(!front)continue;
    const [x,z,a,b,span]=front;
    for(const t of span>38?[-.27,.27]:[0])
      entrance(x+a*t,z+b*t,Math.min(3,span*.35),5,b/span,-a/span);
  }
  // 角の丸みと幅のすり付け(wakkanai-round.js)。出入口と横断歩道までの余裕を渡す
  round?.plan((x,z)=>{
    let d=99;
    for(const [a,b,w] of gates.get(key(x,z))||[])d=Math.min(d,Math.hypot(x-a,z-b)-w-1.5);
    return d;
  });
  // Clip the pavement cross-section against the actual carriageway.
  // Rounded distance buffers around survey endpoints lower straight kerbs.
  function crosses(quad,x,z,dx,dz){
    let lo=0,hi=1;
    let [a,b]=quad[3];
    for(const [u,v] of quad){
      const ex=u-a,ez=v-b;
      const d=ex*(z-b)-ez*(x-a),rate=ex*dz-ez*dx;
      if(rate>1e-8)lo=Math.max(lo,-d/rate);
      else if(rate< -1e-8)hi=Math.min(hi,-d/rate);
      else if(d<0)return false;
      if(lo>=hi)return false;
      a=u;b=v;
    }
    return true;
  }
  function profile(r,x,z,side){
    const id=key(x,z);
    let rise=r.landing?Math.min(1,Math.max(0,(Math.hypot(x+4223.7,z+494.8)-5)/5)):1;
    // Lower the whole section, including the back edge at skew crossings.
    const d=railDistance(x,z);
    if(d<r.walk+3.6){
      const at=w=>railDistance(x+r.dz*side*w,z-r.dx*side*w);
      const nearest=Math.min(d,at(r.walk*.5),at(r.walk));
      if(nearest<=2.4)return 0;
      rise=Math.min(1,(nearest-2.4)/1.2);
    }
    for(const q of grid.get(id)||[]){
      if(q===r)continue;
      // Adjacent cross sections of the same bend share a mitre.
      if((r.a===q.b||r.b===q.a)&&r.dx*q.dx+r.dz*q.dz>.55)continue;
      if(crosses(q.quad,x,z,side*r.dz*r.walk,-side*r.dx*r.walk))return 0;
    }
    for(const [a,b,w,road,f] of gates.get(id)||[]){
      if(road&&side*f*(road.dx*r.dx+road.dz*r.dz)<.9)continue;
      const d=Math.hypot(x-a,z-b);
      if(d<w+1.5)rise=Math.min(rise,.1+.6*Math.max(0,d-w));
    }
    return rise*.145;
  }
  // North of the station: end this kerb square with the side street instead
  // of letting its last sloping section run into the carriageway.
  const streetEdge=x=>-1996.63-.0116*(x+4201.7);
  const overrun=(x,z)=>x>-4206&&x<-4200.5&&z>streetEdge(x)&&z<-1994.8;
  function section(r,side,t){
    const a=r.a(side*r.w),b=r.b(side*r.w);
    return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  }
  for(const r of roads){
    if(!r.walk||r.w>12||(!r.walkSide&&r.w<2.75&&!r.kind))continue;
    const n=Math.ceil(r.len/1.1);
    for(const side of [-1,1]){
      if(r.walkSide&&r.walkSide!==side)continue;
      const h=new Float32Array(n+1);
      for(let j=0;j<=n;j++){
        const [x,z]=section(r,side,j/n);
        // Drop automatic curbs across the hand-drawn station surfaces.
        if(x>=-4210&&x<=-4133&&z>=-1999&&z<=-1906){
          const t=j/n,a=r.a(side*(r.w+r.walk)),b=r.b(side*(r.w+r.walk));
          const u=a[0]+(b[0]-a[0])*t,v=a[1]+(b[1]-a[1])*t;
          if(inPatch(x,z)||inPatch((x+u)/2,(z+v)/2)||inPatch(u,v))continue;
        }
        if(cornerTrim(x,z))continue;
        if(r.cuts?.[side]?.some(([a,b])=>j/n>=a&&j/n<=b))continue;
        if(x>-4850&&x<-4770&&z>-1866&&z<-1796){
          const t=j/n,a=r.a(side*(r.w+r.walk)),b=r.b(side*(r.w+r.walk));
          const u=a[0]+(b[0]-a[0])*t,v=a[1]+(b[1]-a[1])*t;
          if([0,.5,1].some(k=>onCornerLot(x+(u-x)*k,z+(v-z)*k)||onClosedCorner(x+(u-x)*k,z+(v-z)*k)))continue;
        }
        h[j]=profile(r,x,z,side);
      }
      // One sample of transition on either side of a real crossing.
      for(let j=0;j<=n;j++)if(!h[j]){
        if(j)h[j-1]=Math.min(h[j-1],.0725);
        if(j<n)h[j+1]=Math.min(h[j+1],.0725);
      }
      (r.heights??={})[side]=h;
      // Split even kilometre-long rural straights into local draw ranges.
      for(let start=0;start<n;start+=72){
        const x=r.x+(r.u-r.x)*start/n,z=r.z+(r.v-r.z)*start/n;
        const id=Math.floor(x/160)*4096+Math.floor(z/160);
        add(blocks,id,[r,side,h,start,Math.min(n,start+72)]);
      }
    }
  }
  function lift(x,z){
    let y=0;
    if(overrun(x,z))return 0;
    for(const r of grid.get(key(x,z))||[]){
      if(!r.heights)continue;
      const a=x-r.x,b=z-r.z,d=a*r.dz-b*r.dx,t=a*r.dx+b*r.dz;
      if(t<0||t>r.len)continue;
      const taper=r.landing?(r.w-r.landing[0]+(r.landing[0]-r.landing[1])*t/r.len)/(r.w-4.48):0;
      const offset=Math.abs(d)-r.w+taper*1.62;
      if(r.walkSide&&d*r.walkSide<0)continue;
      if(offset<0||offset>r.walk*(1-taper))continue;
      const h=r.heights[Math.sign(d)],f=t/r.len*(h.length-1),i=Math.min(h.length-2,Math.floor(f));
      y=Math.max(y,h[i]+(h[i+1]-h[i])*(f-i));
    }
    return y;
  }
  // Build indexed ribbons only for nearby cells. The flat pavement underlay
  // stays visible at a distance and through intersecting road openings.
  const material=new T.MeshLambertMaterial({map:grain,vertexColors:true,side:T.DoubleSide});
  const grey=new T.Color(0x808588),stone=new T.Color(0xa7a59f),edge=new T.Color(0x85837e);
  const grass=[0x82934b,0x939e54,0x87934c].map(c=>new T.Color(c));
  function build(list){
    const pos=[],uv=[],rgb=[],index=[];
    for(const [r,side,h,first,end] of list){
      const n=h.length-1;
      let prev=-1,prior=first;
      const lines=[0,.18,.18+Math.min(.54,r.walk*.18),r.walk].map(w=>[r.a(side*(r.w+w)),r.b(side*(r.w+w))]);
      for(let i=first;i<=end;i++){
        if(!r.walkSide&&i<end&&i-prior<4&&i>first&&h[i-1]===h[i]&&h[i]===h[i+1])continue;
        const t=i/n,start=pos.length/3;
        const points=lines.map(([[a,b],[c,d]])=>{
          const x=a+(c-a)*t,along=b+(d-b)*t,z=overrun(x,along)?streetEdge(x):along;
          return [x,height(x,z)+.025+h[i],z];
        });
        function vertex(k,color,drop=0){
          const [x,y,z]=points[k];
          pos.push(x,y-drop,z);uv.push(x/7,z/7);
          rgb.push(color.r,color.g,color.b);
        }
        // 縁石ぞいの草は、指定の 3 区域(大沼の周辺など、片側歩道の所)だけ。町なかの歩道には付けない
        // Keep the thin planted verge separate from the asphalt. Use the
        // existing ribbon and grain texture, with breaks at every driveway.
        const [x,,z]=points[0];
        const band=Math.sin(.034*x+.052*z+side*1.9)+.35*Math.sin(.097*z-.061*x);
        const planted=!!r.walkSide&&band+.5*Math.sin(.52*x+.79*z)>-.48&&h[i]>.14&&h[Math.max(0,i-2)]>.14&&h[Math.min(n,i+2)]>.14&&!paved(x,z);
        if(r.walkSide){
          const t=.45+.32*Math.sin(x*1.28+z*.91)+.22*Math.sin(z*.13-x*.31);
          for(const k of [0,1,2])points[2][k]=points[1][k]+(.08+.32*t)*(points[3][k]-points[1][k]);
        }
        const verge=planted?grass[i%3]:grey;
        vertex(0,edge,.24);vertex(0,edge);
        vertex(0,stone);vertex(1,stone);
        vertex(1,verge);vertex(2,verge);
        vertex(2,grey);vertex(3,grey);
        vertex(3,edge);vertex(3,edge,.24);
        if(prev>=0&&(h[i]||h[prior]))for(let k=0;k<10;k+=2){
          const a=prev+k,b=start+k;
          if(side>0)index.push(a,b,a+1,b,b+1,a+1);
          else index.push(a,a+1,b,b,a+1,b+1);
        }
        prev=start;prior=i;
      }
    }
    const geo=new T.BufferGeometry();
    for(const [name,data,size] of [['position',pos,3],['color',rgb,3],['uv',uv,2]])
      geo.setAttribute(name,new T.Float32BufferAttribute(data,size));
    geo.setIndex(index);geo.computeVertexNormals();
    const uv1=new Float32Array(pos.length/3*2);
    for(let i=0,j=0;i<pos.length;i+=3){
      uv1[j++]=.5+pos[i]/20480;uv1[j++]=.5-pos[i+2]/15360;
    }
    geo.setAttribute('uv1',new T.BufferAttribute(uv1,2));
    const mesh=new T.Mesh(geo,material);root.add(mesh);
    return mesh;
  }
  const active=new Map();
  function update({x,z}){
    const a=Math.floor(x/160),b=Math.floor(z/160);
    for(const [id,obj] of active){
      if(Math.abs(obj.i-a)>3||Math.abs(obj.j-b)>3){
        root.remove(obj.mesh);obj.mesh.geometry.dispose();active.delete(id);
      }
    }
    for(let i=a-3;i<=a+3;i++)for(let j=b-3;j<=b+3;j++){
      const id=i*4096+j;
      if(!blocks.has(id))continue;
      const near=Math.hypot(Math.max(0,Math.abs(x-160*i-80)-80),Math.max(0,Math.abs(z-160*j-80)-80))<265;
      if(near&&!active.has(id))active.set(id,{i,j,mesh:build(blocks.get(id))});
      if(active.has(id))active.get(id).mesh.visible=near;
    }
  }
  // The zebra taken out at the lane mouth still keeps poles off its old ramps,
  // so every pole stays where it was.
  const oldRamp=(x,z)=>x>-4193&&x<-4187&&[-1835.97,-1841.47].some(b=>(x+4190)**2+(z-b)**2<2.7**2);
  return {material,update,lift,urban:(x,z)=>town.has(key(x,z)),drive:(x,z)=>
    oldRamp(x,z)||gates.get(key(x,z))?.some(([a,b,w])=>(x-a)**2+(z-b)**2<(w+.55)**2)};
}
