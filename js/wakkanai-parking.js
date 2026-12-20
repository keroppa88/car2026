import * as T from '../lib/three.module.js';

// First stall centre, row step, occupied stalls, heading in the local lot.
export function parkedCars(root,height,free){
  const boxes=[],wheels=[],cars=[],dummy=new T.Object3D();
  let seed=38;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const paints=[0xe2e2df,0xcdcfce,0x484b4e,0xf0efed,0x33363a,0xa8abad,0x65717e,0x805853];
  function car(lot,x,z,yaw){
    const c=Math.cos(yaw),s=Math.sin(yaw),y=height(x,z);
    const van=rand()<.4,w=van?1.49:1.72,d=van?3.38:4.26,h=van?1.79:1.47;
    const paint=paints[Math.floor(rand()*paints.length)];
    const point=(u,v)=>[x+c*u+s*v,z-s*u+c*v];
    for(const u of [-w/2,0,w/2])for(const v of [-d/2,0,d/2]){
      const [a,b]=point(u,v);
      if(!free(a,b)||Math.abs(height(a,b)-y)>.18)return;
    }
    const tilt=new T.Vector3();
    height(x,z,tilt);
    const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),tilt)
      .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),yaw));
    function part(u,t,v,width,high,depth,color,tire=false){
      dummy.position.set(u,t,v).applyQuaternion(q);
      dummy.position.x+=x;dummy.position.y+=y+.025;dummy.position.z+=z;
      dummy.quaternion.copy(q);
      dummy.scale.set(width,high,depth);
      dummy.updateMatrix();
      (tire?wheels:boxes).push([dummy.matrix.clone(),color]);
    }
    part(0,.055,0,w*.96,.04,d*.94,0x393b3c);
    part(0,.6,0,w,.69,d,paint);
    const cabin=van?d-.58:d-1.42;
    part(0,(h+.85)/2,-.22,w-.13,h-.91,cabin,0x424d55);
    part(0,h-.05,-.22,w-.09,.1,cabin+.03,paint);
    for(const f of [-1,1]){
      part(f*(w/2-.06),(h+.88)/2,-.17,.045,h-.93,.09,0x292a2a);
      for(const end of [-1,1]){
        part(f*(w/2-.06),(h+.88)/2,-.22+end*(cabin/2-.065),.06,h-.93,.14,paint);
        part(f*(w/2-.05),.31,end*d*.317,.21,.61,.61,0x242426,true);
        part(f*(w/2+.063),.31,end*d*.317,.025,.35,.35,0x9a9b9a,true);
        part(f*w*.35,.77,end*d*.5,.38,.15,.035,end===1?0xe4e5de:0x8a4641);
      }
      part(0,.5,f*d*.5,.34,.17,.04,van?0xc3b672:0xe4e4e1);
    }
    cars.push({lot,x,z,c,s,a:w/2,b:d/2});
  }
  function row(name,x,z,dx,dz,mask,yaw=0){
    for(let i=0;i<mask.length;i++)if(mask[i]!=='-')
      car(name,x+dx*i,z+dz*i,yaw+(mask[i]==='<'?Math.PI:0));
  }
  row('McDonald’s',-2138.7,492.5,2.6,0,'<<->-<');
  row('McDonald’s',-2138.7,528.5,2.6,0,'->>-<-');
  row('DAISO',-2337.5,479.3,0,2.6,'>>-<->->>',Math.PI/2);
  row('青山',-2319.7,470.3,2.6,0,'<<->');
  row('靴店',-2377.3,413.3,0,2.6,'<-<<->-',Math.PI/2);
  const a=-.294,c=Math.cos(a),s=Math.sin(a);
  for(const u of [55,70])
    row('西條',-2959.9+u*c-24*s,263.9-u*s-24*c,2.75*s,2.75*c,
      u===55?'->>-<>-->>-<<-->-->-':'<--<<->-<<--<->--<<-',a+Math.PI/2);
  row('ララプラザ',-2556,601,2.72,0,'<<<-->>-<-<<--<<--<><-');
  row('シティ',-2388,1596,2.75,0,'>->>--<<-<->><-');
  row('生鮮市場',-2093,1612,2.75,0,'<->>>--<<-<<');
  row('ツルハ',-3575,103,2.55,1.08,'>>-<->>--<',2.74);
  row('花いちもんめ',-1769,569,0,2.7,'<-<<-->>-',-Math.PI/2);
  for(const [parts,geo] of [[boxes,new T.BoxGeometry()],[wheels,new T.CylinderGeometry(.5,.5,1,12).rotateZ(Math.PI/2)]]){
    const mesh=new T.InstancedMesh(geo,new T.MeshLambertMaterial(),parts.length);
    parts.forEach(([m,color],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(color));});
    mesh.name='Wakkanai parked cars';
    root.add(mesh);
  }
  root.userData.parkedCars=cars;
  return (x,z,r=0)=>x> -3650&&x< -1700&&z>60&&z<1650&&cars.some(p=>{
    const dx=x-p.x,dz=z-p.z;
    return Math.abs(dx*p.c-dz*p.s)<p.a+r&&Math.abs(dx*p.s+dz*p.c)<p.b+r;
  });
}
