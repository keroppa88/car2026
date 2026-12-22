import * as T from '../lib/three.module.js';
import {treeBillboards} from './osm-city.js?v=20261219-st1';

// Both carriageways, markings, traffic and starts use one smoothed coastal axis.
export async function coast(root,cfg){
  const source=await (await fetch(cfg.routeData)).json();
  const west=source.west.slice().reverse(),east=source.east;
  function sample(path,x){
    let i=0,j=path.length-1;
    while(j-i>1){const m=(i+j)>>1;if(path[m][0]<x)i=m;else j=m}
    const [a,b]=path[i],[c,d]=path[j];
    return b+(d-b)*(x-a)/(c-a);
  }
  const min=-9780,max=9920,step=4;
  const axis=[];
  for(let x=min;x<=max;x+=step){
    let z=0;
    for(let k=-12;k<=12;k++){
      const u=x+k*step;
      z+=(sample(west,u)+sample(east,u))*(13-Math.abs(k))/338;
    }
    axis.push(z);
  }
  function center(x){
    const t=(x-min)/step,i=T.MathUtils.clamp(Math.floor(t),0,axis.length-2);
    return axis[i]+(t-i)*(axis[i+1]-axis[i]);
  }
  const direction=x=>Math.atan2(center(x+6)-center(x-6),12);
  const wide=x=>1-T.MathUtils.smoothstep(x,6060,6260);
  const width=x=>3.9+3.45*wide(x);
  const river=x=>x>=-4060&&x<-3452;
  const trainZone=x=>x>=7132&&x<9440;
  const routes={east:[],west:[]},chunks=[],trees=[],blocks=new Map();
  let seed=134;
  const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const pick=a=>a[Math.floor(rnd()*a.length)];
  const white=0xf2efe3,glass=0x405762,steel=0x7b8589;
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const lit=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  let parts=new Map(),X=0,Z=0,C=1,S=0;
  function frame(x,z,a=0){X=x;Z=z;C=Math.cos(a);S=Math.sin(a)}
  const pt=(x,y,z)=>[X+C*x-S*z,y,Z+S*x+C*z];
  function at(x,v,y=0){
    const a=direction(x);
    return [x-Math.sin(a)*v,y,center(x)+Math.cos(a)*v];
  }
  const color=new T.Color();
  function face(a,b,c,d,tint,light=false){
    const id=Math.floor(X/180)*2+Number(light);
    if(!parts.has(id))parts.set(id,{p:[],c:[],i:[],light});
    const q=parts.get(id),i=q.p.length/3;
    q.p.push(...a,...b,...c,...d);color.set(tint);
    for(let j=0;j<4;j++)q.c.push(color.r,color.g,color.b);
    q.i.push(i,i+1,i+2,i,i+2,i+3);
  }
  function box(x,y,z,w,h,d,col,light=false){
    const l=x-w/2,r=x+w/2,f=z-d/2,b=z+d/2;
    const A=pt(l,y,f),B=pt(r,y,f),D=pt(l,y,b),E=pt(r,y,b);
    const a=pt(l,y+h,f),b1=pt(r,y+h,f),d1=pt(l,y+h,b),e=pt(r,y+h,b);
    face(B,A,a,b1,col,light);face(D,E,e,d1,col,light);face(A,D,d1,a,col,light);
    face(E,B,b1,e,col,light);face(a,d1,e,b1,col,light);
  }
  function flush(target=root){
    for(const q of parts.values()){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(q.p,3));
      g.setAttribute('color',new T.Float32BufferAttribute(q.c,3));
      g.setIndex(q.i);g.computeVertexNormals();g.computeBoundingSphere();
      const mesh=new T.Mesh(g,q.light?lit:material);target.add(mesh);
      if(target===root)chunks.push(mesh);
    }
    parts.clear();
  }
  function block(x,z,w,d){
    const [u,,v]=pt(x,0,z),r=Math.hypot(w,d)/2+4;
    for(let k=Math.floor((u-r)/32);k<=Math.floor((u+r)/32);k++){
      if(!blocks.has(k))blocks.set(k,[]);
      blocks.get(k).push({u,v,C,S,w:w/2,d:d/2});
    }
  }
  const lateral=(x,z)=>(z-center(x))*Math.cos(direction(x));
  function isBlocked(x,z,r=.8){
    const v=lateral(x,z),w=width(x);
    if(x<min+2||x>max-2||v>w+2.4-r||v<-(river(x)?w+2:trainZone(x)&&!crossings.some(t=>Math.abs(x-t)<6)?w+3:60)+r)return true;
    return blocks.get(Math.floor(x/32))?.some(o=>{
      const a=x-o.u,b=z-o.v;
      return Math.abs(a*o.C+b*o.S)<o.w+r&&Math.abs(b*o.C-a*o.S)<o.d+r;
    })||false;
  }
  // Simplified footprints and junction candidates from the original Shonan map.
  const {lots,side:entries}=await (await fetch('map/shonan2-frontage.json')).json();
  const streets=[];
  for(const x of entries){
    if(x< -8200||trainZone(x)&&![7308,8508].includes(x)||Math.abs(x-6160)<155||x> -4230&&x< -3360||x-(streets.at(-1)??min)<83)continue;
    streets.push(x);
  }
  const major=streets.filter((t,i)=>i%4===1&&!trainZone(t));
  // Prefer vacant inland frontage. Reserve a manoeuvring aisle between
  // the driveway and the stalls, with clear sight lines at intersections.
  const courts=[],parked=[];
  for(let x=-9492;x<9820;x+=4){
    if(x-(courts.at(-1)?.x??min)<178+84*Math.sin(x*.011)||
       x< -8230||x> -4160&&x< -3380||x>7060&&x<9480||Math.abs(x-6160)<160||
       streets.some(t=>Math.abs(t-x)<43))continue;
    const a=direction(x);
    if(Math.abs(direction(x+20)-direction(x-20))>.052)continue;
    const count=4+Math.floor(7*(1+Math.sin(x*.024))/2);
    const w=count*2.65+2;
    const [u,,z]=at(x,-width(x)-10.45);
    const c=Math.cos(a),sn=Math.sin(a);
    if(lots.some(([p,q,b,d])=>Math.abs((p-u)*c+(q-z)*sn)<w/2+b*.45+1&&
       Math.abs((q-z)*c-(p-u)*sn)<7+d*.44))continue;
    courts.push({x,u,z,w,d:15,c,sn,a,count});
  }
  // Reserve the shop footprint behind the parking aisle before placing homes.
  const brands=new Map([[-7824,0],[-5972,1],[-4424,2],[-2552,0],[-672,2],[1072,1],[2696,0],[4196,2],[6668,1],[9684,0]]);
  const sites=[];
  for(const p of courts)if(brands.has(p.x)){
    p.brand=brands.get(p.x);
    sites.push({...p,u:p.u+p.sn*13,z:p.z-p.c*13,w:p.w+1,d:12});
  }
  const lamps=[],crossings=[7308,8508];
  const beach=x=>x>6500?10+2*Math.sin(x*.01):Math.max(18,28+9*Math.sin(x*.004)+7*Math.cos(x*.008));
  // The beach and water use vertical slices so even tight bends cannot fold the horizon.
  let previous=null;
  for(let x=min;x<=max;x+=step){
    for(const side of [-1,1]){
      const [u,,v]=at(x,side*(1.84+3.46*wide(x)));
      routes[side<0?'east':'west'].push([u,v]);
    }
    if(x===max)break;
    const b=x+step,m=x+2,a=direction(m),w=width(m),bridge=river(x);
    frame(m,center(m),a);
    const line=(l,r,y,c)=>face(at(x,l,y),at(x,r,y),at(b,r,y),at(b,l,y),c);
    const band=(f,g,y,c)=>face(at(x,f(x),y),at(x,g(x),y),at(b,g(b),y),at(b,f(b),y),c);
    const strip=(l,r,y,c)=>face([x,y,center(x)+l(x)],[x,y,center(x)+r(x)],[b,y,center(b)+r(b)],[b,y,center(b)+l(b)],c);
    const drive=courts.some(p=>Math.abs(p.x-m)<4);
    const court=courts.some(p=>Math.abs(p.x-m)<p.w/2+5);
    const junction=major.some(t=>Math.abs(t-m)<16);
    const street=streets.some(t=>Math.abs(t-m)<(major.includes(t)?8:4));

    if(!bridge){
      strip(()=>-210,()=>0,-.04,0x87916a);
      strip(()=>0,beach,-.045,0xc7b694);
      strip(beach,t=>beach(t)+1.8,-.06,0xd9e7df);
    }
    strip(()=>bridge?-350:0,t=>2200-center(t),-.18,0x287c99);
    for(let k=0;k<4;k++){
      const z=beach(m)+4+rnd()*180;
      frame(m,center(m)+z);
      const l=1+rnd()*2.5,d=.07+rnd()*.175;
      face(pt(-l,-.15,d),pt(l,-.15,d),pt(l,-.15,-d),pt(-l,-.15,-d),0x64a9ba);
    }
    frame(m,center(m),a);
    band(t=>-width(t),width,.018,0x545a60);
    if(wide(m)>.98&&!junction&&x> -8100&&!bridge&&!streets.some(t=>Math.abs(t-m)<9)){
      line(-.38,.38,.066,0x9a988b);
      line(-.29,.29,.082,0x64804b);
      line(-.6,-.48,.06,white);line(.48,.6,.06,white);
    }else if(!junction)line(-.075,.075,.045,wide(m)>.5?white:0xe6a240);
    for(const side of [-1,1]){
      // Keep the through-lane divider across minor entrances. Fade the
      // disappearing inner lane out before the two lanes become too narrow.
      if(!junction&&x%12===0&&wide(m)>.38){
        const divider=t=>side*(3.55*wide(t));
        band(t=>divider(t)-.075,t=>divider(t)+.075,.046,white);
      }
      if(side<0&&street){
        band(t=>-width(t)-2.68,t=>-width(t),.025,0x555b60);
        continue;
      }
      const off=v=>t=>side*(width(t)+v);
      band(off(-.5),off(-.36),.05,white);
      const curb=(side<0&&drive||streets.some(t=>Math.abs(t-m)<14))? .045:.16;
      band(off(0),off(2.65),curb,0xb3b0a6);
      band(off(0),off(.18),curb+.017,0xdad7cb);
      face(at(x,off(0)(x),0),at(b,off(0)(b),0),at(b,off(0)(b),curb+.017),at(x,off(0)(x),curb+.017),0x999992);
      if(side<0&&!drive&&!bridge&&!trainZone(m)&&!junction&&m<3600)
        box(0,.56,-w-.21,step/Math.cos(a)+.03,.29,.11,white);
      if(side<0&&!drive&&!bridge&&!trainZone(m)&&!junction&&m<3600)
        box(0,.12,-w-.21,.13,.75,.12,steel);
      
      if(side>0||bridge||trainZone(m)){
        const len=step/Math.cos(a);
        const edge=side>0&&!bridge?2.38:.22;
        box(0,.06,side*(w+edge),.16,.89,.16,steel);
        for(const h of [.34,.59,.84]){
          const left=at(x,off(edge)(x),h),right=at(b,off(edge)(b),h);
          face(left,right,[right[0],h+.046,right[2]],[left[0],h+.046,left[2]],steel);
        }
        if(bridge)box(0,.06,side*(w+2.4),len+.08,1.06,.23,0x879697);
      }
    }
    if(x%32===0&&!drive&&!bridge&&!street&&!junction&&!trainZone(x)){
      const v=-w-2.14;
      box(0,.1,v,.23,8.96,.23,0x828080);block(0,v,.24,.24);
      box(0,8.08,v,.14,.14,1.82,steel);
      const ends=[-.64,0,.64].map(t=>pt(0,8.24,v+t));
      if(previous&&ends[0][0]-previous[0][0]<70)ends.forEach((q,i)=>{
        const p=previous[i];let A=p;
        for(let j=1;j<=5;j++){
          const t=j/5,B=[p[0]+t*(q[0]-p[0]),8.24-1.72*t*(1-t),p[2]+t*(q[2]-p[2])];
          face(A,B,[B[0],B[1]+.04,B[2]],[A[0],A[1]+.04,A[2]],0x363943);A=B;
        }
      });
      previous=ends;
    }
    if(x%40===0&&!drive&&!street&&!junction){
      lamps.push(at(x,-w+1,.12));
      box(0,.05,-w-.65,.18,7.9,.18,steel);block(0,-w-.65,.2,.2);
      box(0,7.8,-w+.55,.15,.15,2.55,steel);
      box(0,7.65,-w+1.72,.44,.19,.92,0xffedbf,true);
    }
    if(trainZone(x)){
      line(-11.6,-7,street?.028:.08,0x756f64);
      for(const r of [-10,-8.9])line(r,r+.12,.14,steel);
      if(x%32===0&&!street){box(0,0,-11.3,.18,5.25,.18,steel);box(0,5,-10,.12,.12,2.7,steel)}
      line(-9.5,-9.45,5,0x414649);
    }
    if(!bridge&&x%12===0){
      const [gx,,gz]=at(x,-68);
      frame(gx,gz,a);
      const rise=5+2.6*Math.sin(x*.024)+1.3*Math.cos(x*.046);
      box(0,0,0,17,rise,11,0x486346);
      frame(m,center(m),a);
      if(!court&&!lots.some(([t,y])=>Math.abs(t-m)<12&&y>center(m)-55)&&!streets.some(t=>Math.abs(t-x)<14)){
        for(let j=0;j<3;j++){
          const [px,,pz]=at(x+j*4,-(trainZone(x)?17:12)-rnd()*10);
          trees.push([px,0,pz,7+rnd()*7]);
        }
      }
      const [u,,v]=at(x,-80-rnd()*20);
      trees.push([u,0,v,12+rnd()*11]);
      if(x< -8200||x> -2900&&x<2100){
        const [p,,q]=at(x,-w-4-rnd()*3);
        if(!court&&!streets.some(t=>Math.abs(t-x)<12))trees.push([p,0,q,6+rnd()*4]);
      }
    }
    if(x>4100&&x<6030&&x%20===0){
      const y=6+1.5*Math.sin(x);
      box(0,0,w+4,.31,y,.31,0x715842);
      for(let j=0;j<13;j++){
        const ang=j*2.4,L=2.2+.7*Math.sin(j);
        const p=(r,h,da=0)=>pt(Math.cos(ang+da)*r,y+h,w+4+Math.sin(ang+da)*r);
        face(p(0,0),p(1.4,.64,.25),p(L,-.65+.8*Math.cos(j)),p(1.4,.64,-.25),j%2?0x44672e:0x527b38);
      }
    }
    if(x%1000===0)flush();
  }
  for(const lane of Object.values(routes)){lane.splice(0,3);lane.splice(-3)}
  // Eastbound passing lane merges left. Place arrows in lane coordinates.
  for(const x of [6020,6060,6100]){
    frame(x,center(x),direction(x));
    const v=-1.75;
    const stripe=(u,z,U,V)=>{
      const l=Math.hypot(U-u,V-z),a=.09*(V-z)/l,b=.09*(U-u)/l;
      face(pt(u-a,.068,z+b),pt(U-a,.068,V+b),pt(U+a,.068,V-b),pt(u+a,.068,z-b),white);
    };
    stripe(-2.8,v,0,v);stripe(0,v,2.3,v-1.08);
    stripe(2.3,v-1.08,1.15,v-1.04);stripe(2.3,v-1.08,1.57,v-.22);
  }
  routes.west.reverse();
  const lane=cfg.startKey==='oiso'?routes.east:routes.west;
  const idx=lane.reduce((best,p,i)=>Math.abs(p[0]-cfg.spawnReferenceX)<Math.abs(lane[best][0]-cfg.spawnReferenceX)?i:best,0);
  const [sx,sz]=lane[idx],next=lane[idx+1];
  Object.assign(cfg,{spawnReferenceX:sx,spawnReferenceZ:sz,spawnHeading:Math.atan2(next[0]-sx,next[1]-sz)});
  // Junctions are drawn in road coordinates, including the curved curb returns.
  const canvas=document.createElement('canvas');canvas.width=128;canvas.height=512;
  const pen=canvas.getContext('2d');pen.fillStyle='white';pen.font='bold 114px sans-serif';pen.textAlign='center';
  ['止','ま','れ'].forEach((v,i)=>pen.fillText(v,64,128+i*162));
  const paint=new T.MeshLambertMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false});
  const stamp=new T.PlaneGeometry(1.12,4.6).rotateX(-Math.PI/2);
  for(const [i,x] of streets.entries()){
    const w=width(x),big=major.includes(x),H=big?4:2.6;
    frame(x,center(x),direction(x));
    const pavement=0x555b60;
    box(0,-.01,-(w+41)/2,2*H,.043,42-w,pavement);
    const extent=(big?8:4)/C,r=extent-H;
    if(trainZone(x))box(0,.034,-9.4,2*H,.03,4.2,pavement);
    for(const s of [-1,1]){
      const corner=(a,l,y)=>pt(s*(extent-(r+l)*Math.sin(a)),y,-w-r+(r+l)*Math.cos(a));
      for(let k=0;k<10;k++){
        const a=k*Math.PI/20,b=(k+1)*Math.PI/20;
        face(corner(a,0,.038),corner(b,0,.038),pt(s*H,.038,-w),pt(s*H,.038,-w),pavement);
        face(corner(a,.24,.059),corner(b,.24,.059),corner(b,.38,.059),corner(a,.38,.059),white);
        const anchor=pt(s*extent,.071,-w-r);
        face(corner(a,0,.071),corner(b,0,.071),anchor,anchor,0xaaa9a0);
      }
      box(s*(H-.31),.041,-(w+r+35)/2,.14,.016,35-w-r,white);
      if(big){
        const n=Math.floor(w*2);
        for(let j=0;j<n;j++)box(s*10,.055,j-(n-1)/2,3,.015,.47,white);
        box(s*13,.055,s*w/2,.37,.018,w-.48,white);
        box(s*12,0,-s*(w+1),.2,5.9,.2,steel);
        box(s*12,5.62,-s*(w-.7),.13,.14,3.54,steel);
        box(s*12,5,-s*(w-2),.38,.67,1.87,0x273034);
        for(const j of [0,1])box(s*12-s*.21,5.14,-s*(w-2+.54*-j),.06,.36,.36,j?0x592e26:0x554a2e);
        box(s*12-s*.21,5.14,-s*(w-2.54),.06,.36,.36,0x37dca0,true);
      }
    }
    if(big){
      for(let j=-3.5;j<4;j++)box(j,.048,-w-r-1.7,.45,.02,2.8,white);
      box(2,.05,-w-r-4.2,3.6,.02,.34,white);
      box(0,.05,-(w+r+39)/2,.12,.02,30-w-r,white);
      box(0,5,w+1,1.9,.7,.45,0x273034);
      box(-.54,5.15,w+.76,.35,.36,.05,0x22443b);
      box(0,5.15,w+.76,.35,.36,.05,0x514736);box(.54,5.15,w+.76,.35,.36,.05,0xff3527,true);
      box(0,0,w+1,.18,5.1,.18,steel);
    }else{
      box(1.22,.05,-w-r-.55,2.34,.015,.32,white);
      const mark=new T.Mesh(stamp,paint);
      mark.position.set(...pt(1.2,.069,trainZone(x)?-16:-w-r-3.55));mark.rotation.y=Math.PI-direction(x);
      root.add(mark);
    }
  }
  for(let x=min;x<max;x+=4){
    if(river(x)||x<streets[0]||x>=streets.at(-1))continue;
    frame(x,center(x));
    face(at(x,-36,.016),at(x,-41,.016),at(x+4,-41,.016),at(x+4,-36,.016),0x666967);
  }
  for(const x of streets){
    frame(x,center(x),direction(x));
    if(trainZone(x)){
      for(const side of [-1,1]){
        box(side*3.24,.06,-25,.2,1.17,19,0xaaa99f);
        box(side*3.24,1.19,-25,.38,.47,19,0x496640);
        block(side*3.24,-25,.25,19);
      }
    }
    const [u,,v]=at(x,-49);
    trees.push([u,0,v,9.2],[u+4,0,v-5,12]);
  }
  for(const x of crossings){
    frame(x,center(x),direction(x));
    for(const side of [-1,1]){
      const z=side>0?-12.7:-6.7;
      for(let k=0;k<12;k++)box(3.4*side,k*.31,z,.16,.31,.16,k%2?0x222226:0xffbd16);
      for(const sign of [-1,1]){
        box(3.4*side+sign*.32,2.35,z,.52,.48,.22,0x1d2329);
        box(3.4*side+sign*.32,2.46,z,.27,.29,.25,0xcb392b);
        for(let k=-5;k<=5;k++)box(3.4*side+k*.13,3.54+sign*k*.13,z,.18,.17,.18,k%3?0xffcc25:0x161a20);
      }
    }
  }
  // Low coastal houses, cafes and apartments, with a shallow second row.
  const wall=[0xf5eedc,0xe3e4df,0x9faaa9,0xc8bbab,0xeee9dd,0xaca599];
  const accepted=[];
  for(const [cx,cz,W,D,angle,height] of lots){
    const t=cx;
    if(t<min+12||t>max-12||t> -4095&&t< -3415)continue;
    const a=direction(t),v=-lateral(cx,cz);
    const rear=v>38;
    const w=Math.min(W*.94,32),d=Math.min(D*.93,17);
    if(w<5||d<5||v>74||streets.some(p=>Math.abs(t-p)<w/2+9))continue;
    const yaw=a+T.MathUtils.clamp(angle-a,-.32,.32);
    const reach=d/2+w*Math.abs(Math.sin(yaw-a))/2;
    const setback=rear?Math.max(43+reach,v):Math.max(width(t)+(trainZone(t)?10:5)+reach,v);
    if(!rear&&setback+reach>35)continue;
    const shift=setback-v,u=cx+Math.sin(a)*shift,z=cz-Math.cos(a)*shift;
    const c=Math.cos(yaw),sn=Math.sin(yaw);
    const overlap=accepted.concat(courts,sites).some(o=>{
      const dx=u-o.u,dz=z-o.z;
      if(Math.abs(dx)>40)return false;
      const dot=Math.abs(c*o.c+sn*o.sn),cross=Math.abs(c*o.sn-sn*o.c);
      return Math.abs(dx*c+dz*sn)<(w+dot*o.w+cross*o.d)/2+.7&&Math.abs(dz*c-dx*sn)<(d+dot*o.d+cross*o.w)/2+.7&&
        Math.abs(dx*o.c+dz*o.sn)<(o.w+dot*w+cross*d)/2+.7&&Math.abs(dz*o.c-dx*o.sn)<(o.d+dot*d+cross*w)/2+.7;
    });
    if(overlap)continue;
    accepted.push({u,z,c,sn,w,d});
    frame(u-sn*d/2,z+c*d/2,yaw);
    const house=w<14&&height<10,shop=!rear&&!house&&rnd()<.48;
    const levels=height?T.MathUtils.clamp(Math.round(height/3.25),1,9):house?(rnd()<.26?1:2):shop?pick([1,2,3]):pick([3,4,5,6]);
    const h=levels*3.25,body=pick(wall);
    block(0,-d/2,w,d);box(0,0,-d/2,w,h,d,body);
    box(0,h,-d/2,w+.3,.29,d+.3,steel);
    if(rear){
      for(let f=0;f<levels;f++)for(const k of [-1,1])box(k*w*.24,f*3.25+1,.03,w*.23,1.13,.08,glass);
      continue;
    }
    if(house&&rnd()<.74){
      const roof=pick([0x3e5159,0x895848,0x52585d]);
      for(const s of [-1,1]){
        const e=-d/2+s*(d/2+.6);
        face(pt(-w/2-.4,h+.3,e),pt(w/2+.4,h+.3,e),pt(w/2+.4,h+2.25,-d/2),pt(-w/2-.4,h+2.25,-d/2),roof);
        const g=s*w/2;
        face(pt(g,h,0),pt(g,h,-d),pt(g,h+2.25,-d/2),pt(g,h,0),body);
      }
    }
    if(shop){
      for(let f=1;f<levels;f++)for(let j=-w/2+2.4;j<w/2-1;j+=4.7)
        box(j,f*3.25+.97,.07,2.44,1.52,.17,glass);
      box(0,.13,.06,w-1.4,2.52,.14,0x536d77);
      for(const k of [-1,1]){
        box(k*.63,.12,.18,1.2,2.37,.07,0x344955);
        box(k*1.22,.12,.24,.07,2.45,.06,white);
        box(k*.12,.93,.27,.05,.6,.06,white);
      }
      box(0,.88,.23,w-1.43,.072,.04,white);
      box(0,.12,.24,.065,2.42,.06,steel);
      for(let j=-w/2+1;j<w/2;j+=2.6)if(Math.abs(j)>1.45)box(j,.24,.17,.1,2.5,.09,white);
      box(0,2.65,.63,w,.44,1.55,pick([0x337577,0xac5638,0x315374,0x986c45]));
      box(0,.012,1.25,w,.03,2.5,0xaaa9a1);
    }else{
      const n=house?2:Math.floor(w/4.6),balcony=!house&&rnd()<.47;
      box(0,0,.1,1.58,2.4,.23,0x51473e);box(0,2.5,.42,2.4,.17,1.12,steel);
      for(let f=0;f<levels;f++){
        for(let i=0;i<n;i++){
          const p=(i-(n-1)/2)*w/n;
          if(!f&&Math.abs(p)<3.8)continue;
          const y=f*3.25+1.05;
          box(p,y,.05,house?1.68:2.16,1.35,.13,pick([glass,0x52636b,0x617580]),Math.sin(t*27+f*7+i*51)>.94);
          box(p,y,.13,.07,1.35,.05,steel);
        }
        if(f&&balcony){box(0,f*3.25,.55,w-.8,.2,1.3,body);box(0,f*3.25+.18,1.16,w-.8,.91,.12,0x81969a)}
        for(const s of [-1,1])box(s*w/2,f*3.25+1.22,-d*.55,.08,1.04,1.28,glass);
      }
      if(house){
        const fence=pick([0xbab8b0,0x99968c,0xafa18e]);
        for(const s of [-1,1]){
          box(s*w*.48,.05,(3-d)/2,.17,.96,d+3,fence);
          block(s*w*.48,(3-d)/2,.18,d+3);
          box(s*1.05,0,2.85,.24,1.22,.3,fence);
        }
        box(0,0,-d,w,.97,.18,fence);
        const len=w*.48-1.05;
        if(w<9||rnd()<.4){
          box(-1.05-len/2,0,2.85,len,1,.27,fence);block(-1.05-len/2,2.85,len,.28);
        }
        block(w*.29,2.85,w*.39,.3);
        box(w*.29,0,2.85,w*.39,1.05,.28,0xbab8b0);
        box(w*.29,.96,2.74,w*.4,.57,.67,0x486143);
      }
    }
  }
  flush();
  // Symbol-only direction boards and pedestrian crossing signs.
  function stroke(x,y,u,v,z,width,col){
    const n=Math.hypot(u-x,v-y),a=(v-y)*width/(2*n),b=(u-x)*width/(2*n);
    face(pt(x-a,y+b,z),pt(u-a,v+b,z),pt(u+a,v-b,z),pt(x+a,y-b,z),col);
  }
  major.forEach((t,i)=>{
    for(const side of [-1,1]){
      const board=i%2===0&&side===(i%4===0?1:-1);
      const x=t-side*(board?66:24);
      if(river(x)||streets.some(j=>Math.abs(j-x)<18)||courts.some(p=>Math.abs(p.x-x)<10))continue;
      const [u,,z]=at(x,-side*(width(x)+1.5));
      frame(u,z,direction(x)-side*Math.PI/2);
      box(0,0,0,.15,board?7.4:3.57,.15,steel);block(0,0,.16,.16);
      if(board){
        box(-1.7,6.7,0,3.5,.13,.13,steel);
        box(-3,5.55,.15,4.9,2.35,.13,white);box(-3,5.61,.23,4.77,2.23,.06,0x175597);
        const bar=(a,b,c,d)=>stroke(-3+a*side,b,-3+c*side,d,.275,.13,white);
        bar(0,5.88,0,7.55);bar(-.33,7.18,0,7.55);bar(.33,7.18,0,7.55);
        bar(0,6.58,1.65,6.58);bar(1.3,6.88,1.65,6.58);bar(1.3,6.28,1.65,6.58);
      }else{
        box(0,2.64,.1,.85,.85,.09,white);box(0,2.68,.15,.78,.77,.044,0x145098);
        const bar=(a,b,c,d)=>stroke(a,3+b,c,3+d,.18,.055,white);
        bar(.02,.22,.02,.13);bar(.02,.11,-.04,-.05);
        bar(-.04,-.05,.14,-.2);bar(-.04,-.05,-.17,-.2);bar(-.14,.02,.15,.08);
        for(let j=-2;j<=2;j++)bar(j*.115,-.26,j*.115,-.21);
      }
    }
  });
  // Roadside parking courts. Keep the asphalt in the terrain batches.
  const sign=document.createElement('canvas');sign.width=sign.height=128;
  const ink=sign.getContext('2d');ink.fillStyle='#184682';ink.fillRect(0,0,128,128);
  ink.fillStyle='white';ink.font='bold 112px sans-serif';ink.textAlign='center';ink.fillText('P',64,105);
  const signMat=new T.MeshLambertMaterial({map:new T.CanvasTexture(sign),side:T.FrontSide});
  const signGeo=new T.PlaneGeometry(1.45,1.45);
  function convenience(p,pole){
    const b=p.brand,w=Math.min(23,p.w-1.6);
    // Colour bands are ordered from bottom to top. No lettering or decals.
    const stripes=[
      [[0x00965e,.24],[white,.08],[0xe33225,.22],[white,.08],[0xff8420,.38]],
      [[0x0067af,.36],[white,.1],[0x138cda,.54]],
      [[0x0079c6,.24],[white,.43],[0x32b34c,.33]]
    ][b];
    box(0,.01,-12.9,w,4.48,9.6,b===0?0xbe967a:0xecebe4);
    block(0,-12.9,w,9.6);
    box(0,4.48,-12.9,w+.32,.19,9.94,steel);
    box(0,.01,-7.55,p.w,.059,2.54,0xc0bfb9);
    box(0,.34,-8.05,w-1,2.65,.15,0x354957);
    for(let j=-w/2+1;j<w/2-.5;j+=2.2){
      box(j,.33,-7.94,.08,2.69,.08,0x232f33);
      if(Math.abs(j)>2&&j<w/2-2){
        box(j+.95,2.6,-7.94,1.8,.14,.04,0xfff8e0,true);
        for(let k=0;k<3;k++)box(j+.95,.6+k*.34,-7.94,1.7,.19,.05,[0x889d9e,0xafa48d,0x808b80][k]);
      }
    }
    box(0,.08,-7.84,2.75,2.84,.15,0x273d46);
    for(const k of [-1,1]){
      box(.65*k,.15,-7.75,1.19,2.57,.06,0x60818b);
      box(.65*k,1.18,-7.7,1.19,.07,.04,white);
    }
    box(0,2.98,-7.7,w+.24,1.23,1.18,white);
    box(pole,3.8,6.45,.19,2.06,.19,steel);
    box(pole,4.48,6.45,.42,1.95,2.05,white);
    let y=0;
    for(const [col,h] of stripes){
      box(0,3.08+y,-7.06,w+.28,h,.14,col,true);
      for(const side of [-1,1])box(side*(w/2+.13),3.08+y,-9.3,.08,h,4.54,col,true);
      box(pole,4.59+1.72*y,6.45,.46,1.72*h,1.89,col,true);
      y+=h;
    }
  }
  for(const p of courts){
    frame(p.u,p.z,p.a);
    box(0,-.055,0,p.w,.09,15.9,0x797c7c);
    box(0,.026,7.6,7,.014,1.3,0x888987);
    for(const side of [-1,1]){
      const u=side*(p.w/2-.12);
      box(u,.03,0,.19,.52,15,0xa4a49d);block(u,0,.19,15);
      const len=p.w/2-4.25;
      box(side*(4.25+len/2),.035,7.05,len,p.count%2?.64:.28,p.count%2?.8:.24,p.count%2?0x4f713d:0xaea99c);
      block(side*(4.25+len/2),7.05,len,.8);
    }
    const pole=p.w/2-.68;
    box(pole,.03,6.45,.14,4,.14,steel);
    const style=Math.abs(Math.trunc(p.x/23))%4;
    if(style===2||style===3){
      const q=-p.w/2+1;
      box(q,.04,4,1.32,1.88,.86,style===2?0x9c3733:white);
      box(q,.82,4.45,1.16,.94,.03,0x384552);
      for(let j=0;j<5;j++)for(let k=0;k<3;k++)
        box(q-.43+j*.214,.91+.3*k,4.48,.13,.21,.05,[white,0x4d88be,0xb24236][(j+k)%3]);
      block(q,4,1.32,.86);
    }
    if(p.brand!==undefined)convenience(p,pole);
    else {
    const label=new T.Mesh(signGeo,signMat);
    label.position.set(...pt(pole,3.55,6.45));label.rotation.y=(style===1?0:Math.PI/2+.18)-p.a;root.add(label);
    const reverse=label.clone();reverse.rotation.y+=Math.PI;root.add(reverse);
    box(0,.04,-7.32,p.w,.55,.2,0xacaea8);block(0,-7.32,p.w,.2);
    }
    for(let i=0;i<=p.count;i++){
      const u=(i-p.count/2)*2.65;
      box(u,.036,-3.78,.1,.012,5.2,white);
      if(i===p.count)break;
      for(const side of [-1,1])box(u+1.325+side*.64,.04,-5.48,.52,.115,.18,0xc5c5bb);
      if(i!==Math.floor(p.count/2)&&rnd()<[.95,.64,.84,.73][style])parked.push([p,u+1.325]);
    }
  }
  flush();
  const front=(x,y,z,w,h,col)=>face(pt(x-w/2,y,z),pt(x+w/2,y,z),pt(x+w/2,y+h,z),pt(x-w/2,y+h,z),col);
  
  function car(x,z){
    const kind=pick(['saloon','saloon','compact','wagon','van','kei']);
    const van=kind==='van'||kind==='kei',small=kind==='kei'||kind==='compact';
    const paint=pick([0xe6e7e1,0xf2f0e7,0xbac0c4,0xbfc1bb,0x6b7883,0x313d54,0x803637,0x31373b,0x3f625d,0x9cafba]);
    const base=[X,Z,Math.atan2(S,C)],origin=pt(x,0,z);
    frame(origin[0],origin[2],base[2]+(rnd()<.34?Math.PI:0));
    const w=kind==='kei'?.735:small ? .81:.875, l=kind==='kei'?1.68:small?1.92:2.23;
    const belt=van?1.09:.93,H=van?1.91:small?1.54:1.49;
    const nose=van?-.79:-.59,tail=kind==='saloon'?.67:.93;
    const f=nose*l,b=tail*l,F=f+(van ? .33:.7),B=b-(kind==='saloon'?.54:.24);
    const dark=0x26292b,trim=0x4c5253;
    box(0,.32,0,2*w,belt-.32,2*l,paint);
    box(0,.245,0,w*1.91,.13,2*l-.18,dark);
    box(0,H-.035,(F+B)/2,1.69*w,.084,B-F,paint);
    for(const sign of [-1,1]){
      const side=(y,u)=>pt(sign*(y===H ? .83:.98)*w,y,u);
      face(side(belt,f),side(belt,b),side(H,B),side(H,F),0x344555);
      for(const [u,v] of [[f,F],[.17,.17],[b,B]]){
        face(side(belt,u-.055),side(belt,u+.055),side(H,v+.055),side(H,v-.055),u===.17?dark:paint);
      }
      box(sign*(w+.052),belt+.04,f+.28,.19,.13,.175,paint);
      box(sign*w,belt-.14,.02,.025,.042,.19,trim);
      const low=sign<0?f:b,high=sign<0?F:B;
      face(pt(-.98*w,belt,low),pt(.98*w,belt,low),pt(.83*w,H,high),pt(-.83*w,H,high),sign<0?0x506675:0x394855);
      box(0,.38,sign*l,w*1.95,.145,.09,trim);
      front(0,.58,sign*(l+.01),w*.91,.19,sign<0?dark:paint);
      front(0,.415,sign*(l+.057),.39,.18,kind==='kei'?0xe9b738:0xe9e9df);
      for(const j of [-1,1]){
        front(j*w*.7,belt-.25,sign*(l+.018),w*.5,.165,sign<0?0xdee5e5:0xb32b29);
        front(j*w*.88,belt-.25,sign*(l+.022),.077,.118,0xe59933);
        const zc=j*l*.62;
        for(let i=0;i<10;i++){
          const rim=(k,r,dx)=>pt(sign*(w+dx),.405+r*Math.sin(k*Math.PI/5),zc+r*Math.cos(k*Math.PI/5));
          const p=rim(i,.298,.028),q=rim(i+1,.298,.028);
          face(p,q,rim(i+1,.165,.029),rim(i,.165,.029),0x202124);
          face(p,q,rim(i+1,.298,-.14),rim(i,.298,-.14),0x222527);
          const mid=rim(i,0,.033);
          face(rim(i,.165,.03),rim(i+1,.165,.03),mid,mid,i%2?0xb4b6ba:0x808589);
        }
      }
    }
    block(0,0,2*w,2*l+.08);
  }
  for(const [p,u] of parked){
    frame(p.u,p.z,p.a);car(u,-3.73);
  }
  const startCars=chunks.length;
  flush();
  for(const m of chunks.slice(startCars))m.userData.parked=true;
  // Enoshima silhouette, lighthouse, access pier and sailboats.
  frame(6350,1150);
  const island=new T.Group();root.add(island);
  for(let j=0;j<16;j++){
    const hill=new T.Mesh(new T.SphereGeometry(1,16,9),new T.MeshLambertMaterial({color:pick([0x476646,0x537550,0x385942]),fog:false}));
    hill.scale.set(135,45+rnd()*28,149);hill.position.set(6140+j*26,-11,1050+rnd()*130);island.add(hill);
  }
  for(let j=0;j<30;j++){
    const tree=new T.Mesh(new T.IcosahedronGeometry(1,0),island.children[j%16].material);
    tree.position.set(6105+(j*83)%485,35+18*Math.sin(j*.83),969+52*Math.sin(j*3));
    tree.scale.set(34,19,40);island.add(tree);
  }
  box(0,47,0,10,69,10,white);box(0,103,0,24,9,24,glass);box(0,114,0,21,3,21,white);
  for(let k=-6;k<=6;k++){
    box(k*36,0,-216,35,6+4*Math.sin(k*22),13,white);
    box(k*36,3,-209,22,1.5,.3,glass);
  }
  flush(island);
  const beacon=material.clone();beacon.fog=false;for(const m of island.children.slice(46))m.material=beacon;
  for(let j=0;j<12;j++){frame(6275,center(6275)+42+j*60);box(0,-.12,0,13,2,60.1,0x989492)}
  for(let j=0;j<52;j++){
    const t=min+rnd()*(max-min);
    frame(t,center(t)+140+rnd()*270);
    box(0,0,0,10,1.2,3,white);
    face(pt(-4,1,0),pt(0,14,0),pt(0,1,0),pt(-4,1,0),0xeee8d9);
  }
  flush();
  const train=new T.Group();root.add(train);frame(0,0);
  box(0,.45,0,16,3,2.72,0x24614d);box(0,1.52,0,16.05,1.65,2.77,0xe9dabc);
  box(0,3.45,0,16,.26,2.83,steel);
  for(let i=-7;i<=7;i+=2)box(i,1.83,0,1.42,1.06,2.8,glass);
  for(const s of [-1,1])box(s*8,1.8,0,.14,1.1,2.24,glass);
  flush(train);
  // Keep the tree instances in short strips for frustum culling.
  const groves=new Map();
  for(const p of trees){
    const k=Math.floor(p[0]/500);
    if(!groves.has(k))groves.set(k,[]);
    groves.get(k).push(p);
  }
  for(const list of groves.values())for(const m of treeBillboards(list,'coastal-pines')){
    m.computeBoundingSphere();chunks.push(m);root.add(m);
  }
  const skyline=new T.Group();root.add(skyline);
  frame(0,0);
  for(let i=-180;i<180;i++){
    const ridge=j=>T.MathUtils.smoothstep(180-Math.abs(j),0,48)*(120+39*Math.sin(j*.078)+17*Math.sin(j*.227));
    const peak=j=>Math.max(0,470*Math.exp(-(Math.abs(j/21)**1.46)));
    const summit=j=>Math.max(ridge(j),peak(j));
    const p=(j,h)=>[-5400,h,j*34-110];
    const snow=j=>Math.min(summit(j),336+Math.sin(j*12)*32);
    face(p(i,-20),p(i+1,-20),p(i+1,summit(i+1)),p(i,summit(i)),0x718da4);
    if(summit(i)>300)face(p(i,snow(i)),p(i+1,snow(i+1)),p(i+1,summit(i+1)),p(i,summit(i)),0xe2e5e2);
  }
  flush(skyline);
  const farMat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false});
  for(const m of skyline.children)m.material=farMat;
  const lightMap=document.createElement('canvas');lightMap.width=lightMap.height=64;
  const ctx=lightMap.getContext('2d'),g=ctx.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,'#ffe4b4');g.addColorStop(1,'#ffe4b400');ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
  const pools=new T.InstancedMesh(new T.PlaneGeometry(34,17).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:new T.CanvasTexture(lightMap),transparent:true,opacity:.48,blending:T.AdditiveBlending,depthWrite:false}),lamps.length);
  const mat=new T.Matrix4();
  lamps.forEach(([x,y,z],i)=>pools.setMatrixAt(i,mat.makeRotationY(-direction(x)).setPosition(x,y,z)));
  pools.frustumCulled=false;root.add(pools);
  const floor=new T.Mesh(new T.PlaneGeometry(19700,4200).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({visible:false,side:T.DoubleSide,name:'M06_Steel_Smoke'}));
  floor.position.x=70;root.add(floor);
  let clock=0;
  return {parking: courts,parkedCount:parked.length,routes,isBlocked,center,streets,buildingCount:accepted.length,onTerrain:f=>f([floor]),setNight(n){lit.color.setRGB(n?2.4:.78,n?1.6:.78,n? .88:.78);pools.visible=n;farMat.color.setScalar(n?.045:1)},
    update(dt,camera){
      skyline.position.set(camera.position.x,0,camera.position.z);
      clock+=dt;
      const x=8286+1138*Math.sin(clock*.011);
      train.position.set(...at(x,-9.4));train.rotation.y=-direction(x);
      for(const m of chunks){
        const b=m.boundingSphere||m.geometry.boundingSphere;
        m.visible=m.userData.parked
          ? Math.hypot(camera.position.x-b.center.x,camera.position.z-b.center.z)<300+b.radius
          : camera.position.y>160||Math.abs(camera.position.x-b.center.x)<1060+b.radius;
      }
    }};
}
