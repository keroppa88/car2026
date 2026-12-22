import * as T from '../lib/three.module.js';

// Four windswept black pines and two broadleaf crowns, sharing the six UV
// slots and the camera-facing vertex shader used by the street trees.
function coastalAtlas(seed,leaves) {
  const S=384,canvas=document.createElement('canvas');
  canvas.width=S*6;canvas.height=S;
  const g=canvas.getContext('2d');
  g.lineCap='round';
  for(let i=0;i<4;i++){
    const R=seed(736+i*83),lean=[-27,38,12,-9][i];
    g.save();g.translate(i*S,0);g.beginPath();g.rect(10,0,S-20,S);g.clip();
    const stroke=(x,y,u,v,w,color)=>{
      g.strokeStyle=color;g.lineWidth=w;
      g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();
    };
    const branch=(x,y,u,v,w)=>{
      stroke(x,y,u,v,w,'#29271e');
      stroke(x-w*.2,y,u-w*.2,v,w*.31,'#504330');
    };
    const crowns=[];
    let x=192,y=S;
    for(let j=1;j<=10;j++){
      const u=192+lean*j/10+Math.sin(i*2+j*.91)*12,v=S-j*30;
      branch(x,y,u,v,13-j);
      if(j>=4&&j<10){
        for(const side of [-1,1]){
          if(R()<.14&&j<9)continue;
          const length=(.60+R()*.40)*(151-(j-4)*14);
          let a=u,b=v;
          for(let k=1;k<=3;k++){
            const c=Math.max(60,Math.min(324,a+side*length/3)),d=b+14-R()*21-k*4;
            branch(a,b,c,d,Math.max(2,10-j*.55-k));
            const tip=Math.max(54+R()*16,d-10-R()*22);
            branch(c,d,c+side*6,tip,2.5);
            if(k>1||j>7)crowns.push([c+side*6,tip,21+R()*17]);
            a=c;b=d;
          }
        }
      }
      x=u;y=v;
    }
    branch(x,y,x+lean*.16,49,3);
    crowns.push([x+lean*.16,49+R()*8,27],[x+22,72,28],[x-22,78,33]);
    crowns.sort((a,b)=>b[1]-a[1]);
    for(const [cx,cy,r] of crowns){
      for(let j=0;j<90;j++){
        const a=R()*Math.PI*2,d=Math.sqrt(R())*r;
        const u=cx+Math.cos(a)*d,v=cy+Math.sin(a)*d*.46;
        const light=(cy-v)/r*.82+R()*.38+(j/90)*.12;
        const color=light<0?'#11291b':light<.27?'#193922':light<.48?'#25502a':light<.7?'#38612d':'#547635';
        g.fillStyle=color;g.beginPath();g.ellipse(u,v,3+R()*4,3+R()*5,R()-.5,0,6.284);g.fill();
        // Irregular upward sprays at the tips of the horizontal branches.
        for(let k=-1;k<=1;k++)stroke(u,v,u+k*(3+R()*7),v-7-R()*12,1.2+R(),color);
      }
    }
    g.restore();
  }
  for(let i=0;i<2;i++){
    const x=(i+4)*S;
    // Layer a darker, lower crown beneath the sunlit canopy.
    g.save();g.beginPath();g.rect(x,0,S,S);g.clip();
    g.drawImage(leaves.image,4*S,0,S,S,x,S*.41,S,S);
    g.globalCompositeOperation='source-atop';
    g.fillStyle='rgba(8,32,19,.50)';g.fillRect(x,0,S,S);
    g.globalCompositeOperation='source-over';
    g.drawImage(leaves.image,(i?4:0)*S,0,S,S,x,0,S,S);
    g.restore();
    g.globalCompositeOperation='source-atop';
    g.fillStyle='rgba(8,44,28,.54)';g.fillRect(x,0,S,S);
    g.globalCompositeOperation='source-over';
  }
  leaves.dispose();
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}

export function plantCoast(data,city,onRoad,blocked,railOn,helpers){
  const {seed,inPoly,ground,leaves,billboard,geometry}=helpers;
  const material=billboard(new T.MeshLambertMaterial({map:coastalAtlas(seed,leaves()),alphaTest:.46,side:T.DoubleSide}));
  const batches=new Map(),canopies=[];
  let pines=0;
  for(const w of data.woods){
    const o=w.o,R=seed(o[0][0]*41+o[0][1]*53);
    const area=o.reduce((sum,[x,z],i)=>{const [a,b]=o[(i+1)%o.length];return sum+x*b-z*a},0);
    const inward=area>0?1:-1;
    function tree(x,z,h,width,pine){
      if(!inPoly(o,w.h,x,z))return;
      const r=width*.37;
      if(onRoad(x,z)||onRoad(x+r,z)||onRoad(x-r,z)||onRoad(x,z+r)||onRoad(x,z-r)
         ||railOn?.(x,z,r)||blocked.hitsBuilding?.(x,z,r*.65))return;
      const kind=pine?Math.floor(R()*4):4+Math.floor(R()*2);
      const key=Math.floor(x/320)+','+Math.floor(z/320)+','+kind;
      if(!batches.has(key))batches.set(key,{kind,trees:[]});
      batches.get(key).trees.push([x,ground(x,z)-.08,z,width,h,.67+R()*.33]);
      if(pine)pines++;
      if(h>4)canopies.push([x,z,h,width]);
    }
    // Keep the front rank low. Random depth and spacing let the trunks and
    // the long lateral branches show between foreground leaves.
    for(let j=0;j<o.length;j++){
      const [x,z]=o[j],[u,v]=o[(j+1)%o.length],len=Math.hypot(u-x,v-z);
      if(len<.2)continue;
      const dx=(u-x)/len,dz=(v-z)/len;
      for(const [base,step] of [[2.35,3.35],[5.3,5.2],[10.2,7.4]]){
        for(let d=R()*step;d<len;d+=step*(.73+.55*R())){
          const pine=base>4&&R()<.86,depth=base+R()*(pine?3:1.4);
          const h=pine?8+R()*6.5:base>4?4+R()*4:3.1+R()*3.4;
          tree(x+dx*d-dz*depth*inward,z+dz*d+dx*depth*inward,h,pine?6.8+R()*4.4:5.2+R()*2.2,pine);
        }
      }
    }
    const xs=o.map(p=>p[0]),zs=o.map(p=>p[1]);
    const maxX=Math.max(...xs),maxZ=Math.max(...zs),minZ=Math.min(...zs);
    for(let x=Math.min(...xs)+5;x<maxX;x+=10)for(let z=minZ+5;z<maxZ;z+=10){
      const pine=R()<.58;
      tree(x+R()*7-3.5,z+R()*7-3.5,pine?11+R()*5:7+R()*4,10+R()*5,pine);
    }
  }
  const matrix=new T.Matrix4(),tint=new T.Color(),tiles=[];
  const shapes=Array.from({length:6},(_,i)=>geometry(i));
  for(const {trees,kind} of batches.values()){
    const mesh=new T.InstancedMesh(shapes[kind],material,trees.length);
    trees.forEach(([x,y,z,w,h,c],i)=>{
      mesh.setMatrixAt(i,matrix.makeScale(w,h,w).setPosition(x,y,z));
      mesh.setColorAt(i,tint.setRGB(c,c,c));
    });
    mesh.name=kind<4?'coast-pines':'coast-broadleaves';
    mesh.computeBoundingBox();mesh.computeBoundingSphere();city.add(mesh);tiles.push(mesh);
  }
  document.body.dataset.osmWoods=String([...batches.values()].reduce((s,b)=>s+b.trees.length,0));
  document.body.dataset.shonanPines=String(pines);
  return {canopies,update(camera){
    for(const m of tiles)m.visible=m.boundingBox.distanceToPoint(camera.position)<520;
  }};
}
