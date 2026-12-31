// 榛名湖: 決めた所だけ、地面を切り取って細かく作りなおす(利用者の指示)。
//  quay  … 東の岸。直角に折れたコンクリートの護岸。前は水、後ろは護岸の高さからもとの地面へなめらかに
//  lot   … 駐車場の広場を水平に。まわりは土手で元の地面へ
//  shore … 砂浜。岸を角のない 1 本の線にし、水の下へゆるい斜面で沈める
//  roads … 斜面にそって横に傾いていた道を、横だけ水平に。山側は切り取って擁壁、谷側は盛り土の土手。soil を付けた道は、壁を作らず両側とも土と草の斜面に
// もとの地面の三角形を、作りなおす形できっちり切り抜いてからはめるので、すき間も重なりもできない。
import * as T from '../lib/three.module.js';
const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)},mix=(a,b,t)=>a+(b-a)*t;

export function regrade(spec,{ground,meshes,sample,room,scenery}){
  const decks=[];   // 作りなおした道の路面(草を生やさない)
  const base=(x,z)=>at(x,z)??sample(x,z);   // 今の地面の高さ(前に作りなおした所を含む)
  const tris=[],cells=new Map(),SIZE=4,key=(i,j)=>(i+32768)*65536+j+32768;
  // 高さを引く三角形の表。あとから入れた方が優先
  function store(p,q,r,layer){
    const t=[p,q,r,layer];tris.push(t);
    for(let i=Math.floor(Math.min(p[0],q[0],r[0])/SIZE);i<=Math.floor(Math.max(p[0],q[0],r[0])/SIZE);i++)
      for(let j=Math.floor(Math.min(p[2],q[2],r[2])/SIZE);j<=Math.floor(Math.max(p[2],q[2],r[2])/SIZE);j++){const k=key(i,j);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(t)}
  }
  function at(x,z){
    const list=cells.get(key(Math.floor(x/SIZE),Math.floor(z/SIZE)));if(!list)return null;let best=null,top=-1;
    for(const [a,b,c,layer] of list){
      if(layer<top)continue;
      const den=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);if(Math.abs(den)<1e-9)continue;
      const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/den,v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/den;
      if(u<-1e-5||v<-1e-5||u+v>1.00001)continue;
      const y=u*a[1]+v*b[1]+(1-u-v)*c[1];if(layer>top||y>best){best=y;top=layer}
    }
    return best;
  }

  // ---- 切り抜き ---- quads: 凸の多角形 [[x,z],...] の並び
  const parts=[ground,...meshes];
  function cutOut(quads){
    const grid=new Map(),S=8;
    quads=quads.map(q=>{let a=0;q.forEach(([x,z],i)=>{const [u,v]=q[(i+1)%q.length];a+=x*v-u*z});return a<0?[...q].reverse():q}).filter(q=>{let a=0;q.forEach(([x,z],i)=>{const [u,v]=q[(i+1)%q.length];a+=x*v-u*z});return a>1e-4});
    let X0=1e9,X1=-1e9,Z0=1e9,Z1=-1e9;
    quads.forEach((q,n)=>{const xs=q.map(p=>p[0]),zs=q.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs);X0=Math.min(X0,x0);X1=Math.max(X1,x1);Z0=Math.min(Z0,z0);Z1=Math.max(Z1,z1);
      for(let i=Math.floor(x0/S);i<=Math.floor(x1/S);i++)for(let j=Math.floor(z0/S);j<=Math.floor(z1/S);j++){const k=key(i,j);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(n)}});
    const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
    // 多角形 P から凸の Q を引いた残り
    const minus=(P,Q)=>{
      const out=[];
      for(let i=0;i<Q.length&&P.length;i++){
        const [ax,az]=Q[i],[bx,bz]=Q[(i+1)%Q.length],side=p=>(bx-ax)*(p[2]-az)-(bz-az)*(p[0]-ax),I=[],O=[];
        P.forEach((p,n)=>{const q=P[(n+1)%P.length],s=side(p),r=side(q);(s>=0?I:O).push(p);if((s>=0)!==(r>=0)){const c=lerp(p,q,s/(s-r));I.push(c);O.push(c)}});
        if(O.length>2)out.push(O);P=I.length>2?I:[];
      }
      return out;
    };
    for(const m of parts){
      const g=m.geometry,names=Object.keys(g.attributes),A=names.map(n=>g.attributes[n]),pos=g.attributes.position,ix=g.index?.array,N=ix?ix.length:pos.count,at0=names.indexOf('position');
      if(!g.boundingBox)g.computeBoundingBox();const B=g.boundingBox;if(B.max.x<X0||B.min.x>X1||B.max.z<Z0||B.min.z>Z1)continue;
      const order=[at0,...names.keys()].filter((v,i,l)=>l.indexOf(v)===i),read=i=>order.flatMap(a=>{const o=[];for(let k=0;k<A[a].itemSize;k++)o.push(A[a].array[i*A[a].itemSize+k]);return o});
      const keep=[],shared=new Map(),k3=p=>Math.round(p[0]*500)+','+Math.round(p[1]*500)+','+Math.round(p[2]*500);let fresh=[],hit=false;
      for(let t=0;t<N;t+=3){
        const id=ix?[ix[t],ix[t+1],ix[t+2]]:[t,t+1,t+2],x=id.map(i=>pos.getX(i)),z=id.map(i=>pos.getZ(i)),x0=Math.min(...x),x1=Math.max(...x),z0=Math.min(...z),z1=Math.max(...z);
        if(x1<X0||x0>X1||z1<Z0||z0>Z1){keep.push(...id);continue}
        const near=new Set();for(let i=Math.floor(x0/S);i<=Math.floor(x1/S);i++)for(let j=Math.floor(z0/S);j<=Math.floor(z1/S);j++)for(const n of grid.get(key(i,j))||[])near.add(n);
        if(!near.size){keep.push(...id);continue}
        let P=[id.map(read)],cut=false;
        for(const n of near){const Q=quads[n],next=[];for(const p of P){const inside=clipArea(p,Q);if(inside<1e-5){next.push(p);continue}cut=true;next.push(...minus(p,Q))}P=next}
        if(!cut){keep.push(...id);continue}
        hit=true;if(ix)id.forEach(i=>shared.set(k3([pos.getX(i),pos.getY(i),pos.getZ(i)]),i));for(const p of P)for(let k=1;k+1<p.length;k++)fresh.push(p[0],p[k],p[k+1]);
      }
      if(!hit)continue;
      // 同じ場所の点は 1 つにまとめる(別々のままだと、あとで面の向きを計算しなおした時に、切り口の三角形だけ平たく暗く見える)
      let link=null;if(ix){const only=[];link=fresh.map(v=>{const k=k3(v);if(!shared.has(k)){shared.set(k,pos.count+only.length);only.push(v)}return shared.get(k)});fresh=only}
      const ng=new T.BufferGeometry(),old=ix?pos.count:keep.length;
      order.forEach((a,n)=>{
        const s=A[a].itemSize,arr=new Float32Array((old+fresh.length)*s),off=order.slice(0,n).reduce((q,b)=>q+A[b].itemSize,0);
        if(ix)arr.set(A[a].array.subarray(0,old*s));else keep.forEach((i,k)=>{for(let j=0;j<s;j++)arr[k*s+j]=A[a].array[i*s+j]});
        fresh.forEach((v,k)=>{for(let j=0;j<s;j++)arr[(old+k)*s+j]=v[off+j]});ng.setAttribute(names[a],new T.BufferAttribute(arr,s));
      });
      if(ix)ng.setIndex([...keep,...link]);
      if(m===ground)for(const n of names)g.setAttribute(n,ng.attributes[n]);   // 地面は、あとの処理が同じ形を持ち続けているので中身だけ入れかえる
      if(m===ground){g.setIndex(ng.index);g.computeBoundingBox();g.computeBoundingSphere()}else{m.geometry.dispose();m.geometry=ng}
    }
  }
  function clipArea(P,Q){
    let I=P.map(p=>[p[0],p[2]]);
    for(let i=0;i<Q.length&&I.length;i++){const [ax,az]=Q[i],[bx,bz]=Q[(i+1)%Q.length],side=p=>(bx-ax)*(p[1]-az)-(bz-az)*(p[0]-ax),o=[];
      I.forEach((p,n)=>{const q=I[(n+1)%I.length],s=side(p),r=side(q);if(s>=0)o.push(p);if((s>=0)!==(r>=0)){const t=s/(s-r);o.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t])}});I=o}
    let a=0;I.forEach(([x,z],i)=>{const [u,v]=I[(i+1)%I.length];a+=x*v-u*z});return Math.abs(a)/2;
  }

  // ---- はめる面 ---- faces: [点, 点, 点, 点] の四角。点は [x,y,z]。同じ場所の点は 1 つにまとめて、なめらかに
  const tone=[.09,.14,.042];let layer=0;
  // 急な土手がのっぺり見えないように、草の色へ濃淡を付ける
  const hash=(i,j)=>{const v=Math.sin(i*127.1+j*311.7)*43758.5453;return v-Math.floor(v)},shade=(x,z)=>.74+.52*(hash(Math.round(x*5),Math.round(z*5))*.45+(.5+.5*Math.sin(x*.55+Math.sin(z*.4)*1.7)*Math.sin(z*.47-x*.13))*.55);
  function put(faces,{hard=false,colour=tone,tint=null,name='akagi-roadside',material=ground.material}={}){
    const P=[],I=[],map=new Map(),id=p=>{const k=hard?P.length+'':p.map(v=>Math.round(v*200)).join();if(!map.has(k)){map.set(k,P.length/3);P.push(...p)}return map.get(k)};
    for(const q of faces){
      // 向きを上にそろえる
      const [a,b,c]=q,up=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]),f=up<0?[...q].reverse():q,v=f.map(id);
      for(let k=1;k+1<v.length;k++)if(new Set([v[0],v[k],v[k+1]]).size===3)I.push(v[0],v[k],v[k+1]);
    }
    if(!I.length)return null;
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));
    g.setAttribute('color',new T.Float32BufferAttribute(Array.from({length:P.length},(_,i)=>{const n=i-i%3;return (tint?tint(P[n],P[n+1],P[n+2])[i%3]:colour[i%3])*shade(P[n],P[n+2])}),3));g.setIndex(I);
    const flat=g.toNonIndexed();if(hard)flat.computeVertexNormals();else{g.computeVertexNormals();flat.setAttribute('normal',g.toNonIndexed().attributes.normal)}
    const m=new T.Mesh(flat,material);m.name=name;scenery.add(m);return m;
  }
  const keepY=faces=>{layer++;for(const q of faces)for(let k=1;k+1<q.length;k++)store(q[0],q[k],q[k+1],layer)};
  // 継ぎ目の下敷き: ごく細いすき間から下が見えないように
  // 作りなおしがすべて済んでから付ける(あとの作りなおしで消えた所には付けない)
  const seams=[];
  function skirt(list){
    const P=[],N=[],C=[];
    for(const faces of list){
    const E=new Map(),k3=p=>p.map(v=>Math.round(v*100)).join();
    for(const q of faces){
      const [a,b,c]=q,n=[(b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1]),(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]),(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])],l=(Math.hypot(...n)||1)*(n[1]<0?-1:1);   // となりの面と同じ明るさに
      q.forEach((p,i)=>{const r=q[(i+1)%q.length],k=k3(p),m=k3(r);if(k===m)return;const e=k<m?k+'|'+m:m+'|'+k;E.set(e,E.has(e)?null:[p,r,n.map(v=>v/l)])});
    }
    for(const e of E.values()){
      if(!e)continue;const [a,b,n]=e,x=(a[0]+b[0])/2,z=(a[2]+b[2])/2,y=at(x,z);if(y!=null&&Math.abs(y-(a[1]+b[1])/2)>.06)continue;
      // 面の傾きにそって、ふちの両わき 20cm の帯を 1.5cm 下に敷く
      const l=Math.hypot(b[0]-a[0],b[2]-a[2]);if(l<.02)continue;const wx=-(b[2]-a[2])/l*.2,wz=(b[0]-a[0])/l*.2,rise=n[1]>.5?-(n[0]*wx+n[2]*wz)/n[1]:0,v=(p,s)=>[p[0]+wx*s,p[1]-.015+rise*s,p[2]+wz*s],q=[v(a,-1),v(b,-1),v(b,1),v(a,1)];
      for(const i of [0,1,2,0,2,3]){P.push(...q[i]);N.push(...(n[1]>.5?n:[0,1,0]));C.push(...tone)}
    }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('color',new T.Float32BufferAttribute(C,3));
    const m=new T.Mesh(g,ground.material);m.name='akagi-roadside';scenery.add(m);
  }
  const concrete=new T.MeshLambertMaterial({name:'HarunakoConcrete',vertexColors:true,side:T.DoubleSide}),walls=[];
  const lay=(faces,opt)=>{const m=put(faces,opt);if(m)parts.push(m);keepY(faces);seams.push(faces)};
  // 土の斜面: 傾きは場所ごとに少しずつ変え、面は細かく割って、上は丸く・すそはゆるく。中ほどはところどころ土が見える
  const wave=(x,z)=>.5+.25*Math.sin(x*.23+z*.31+1.3*Math.sin(z*.11))+.25*Math.sin(z*.53-x*.37+.7),slope=(x,z,s)=>.62+.34*wave(x+s*9,z);
  const EARTH=[.15,.117,.066],earthy=new Map(),ek=(x,y,z)=>[x,y,z].map(v=>Math.round(v*200)).join();
  const earthTint=(x,y,z)=>{const e=earthy.get(ek(x,y,z))||0;return tone.map((v,i)=>mix(v,EARTH[i],e))};
  function soilBank(f,a,b){   // f: [道側 a, 道側 b, 上 b, 上 a]
    const U=4,V=9,out=[],pt=(u,t)=>{
      const p=f[0].map((v,k)=>mix(mix(v,f[1][k],u),mix(f[3][k],f[2][k],u),t)),rise=mix(a,b,u),big=Math.min(1,Math.max(0,(Math.abs(rise)-.3)/1.2)),n=wave(p[0]*2.1,p[2]*1.9),rough=hash(Math.round(p[0]*20),Math.round(p[2]*20));
      if(t>0&&t<1)p[1]+=-Math.sin(t*2*Math.PI)*.055*rise+(n-.5)*.34*big*Math.sin(t*Math.PI)+(rough-.5)*.05*big;
      earthy.set(ek(...p),big*smooth(t/.12)*smooth((1-t)/.3)*smooth((n*.8+rough*.18-.36)/.42));return p};
    const G=Array.from({length:U+1},(_,i)=>Array.from({length:V+1},(_,j)=>pt(i/U,j/V)));
    for(let i=0;i<U;i++)for(let j=0;j<V;j++)out.push([G[i][j],G[i+1][j],G[i+1][j+1],G[i][j+1]]);return out;
  }
  const lines=(list,step)=>{const o=[...new Set(list)].sort((a,b)=>a-b),r=[];for(let i=0;i+1<o.length;i++){const n=Math.max(1,Math.ceil((o[i+1]-o[i])/step-1e-6));for(let k=0;k<n;k++)r.push(o[i]+(o[i+1]-o[i])*k/n)}r.push(o.at(-1));return r};

  // ---- 護岸 ----
  if(spec.quay){
    const {wall,y:Y,east}=spec.quay,z0=wall[0][1],z1=wall.at(-1)[1],x0=Math.min(...wall.map(p=>p[0]))-10;
    const edge=z=>{for(let i=0;i+1<wall.length;i++)if(wall[i][0]===wall[i+1][0]&&z>=wall[i][1]&&z<=wall[i+1][1])return wall[i][0]};   // その z での護岸の x
    const dist=(x,z)=>Math.min(...wall.slice(1).map((b,i)=>{const a=wall[i],u=b[0]-a[0],v=b[1]-a[1],t=Math.min(1,Math.max(0,((x-a[0])*u+(z-a[1])*v)/(u*u+v*v)));return Math.hypot(x-a[0]-u*t,z-a[1]-v*t)}));
    const X=lines([x0,...wall.map(p=>p[0]),east],2),Z=lines(wall.map(p=>p[1]),2),land=[],sea=[],h=new Map();
    const high=(x,z)=>{const k=x+','+z;if(!h.has(k)){const o=base(x,z),flat=Math.max(o,Y),s=mix(Y,flat,smooth((dist(x,z)-1.5)/7));h.set(k,mix(o,s,smooth(Math.min(z-z0,z1-z,east-x)/4)))}return h.get(k)};
    for(let j=0;j+1<Z.length;j++){const e=edge((Z[j]+Z[j+1])/2);for(let i=0;i+1<X.length;i++){const q=[[X[i],Z[j]],[X[i+1],Z[j]],[X[i+1],Z[j+1]],[X[i],Z[j+1]]];((X[i]+X[i+1])/2>e?land:sea).push(q)}}
    const L=land.map(q=>q.map(([x,z])=>[x,high(x,z),z])),deep=sea.map(q=>q.map(([x,z])=>[x,-1.7,z]));
    cutOut([...land,...sea]);lay(L);keepY(deep);
    // コンクリートの壁: 上の面(幅 60cm)と前の面。5m ごとの継ぎ目
    const P=[],N=[],C=[],quad=(a,b,c,d,n,t)=>{for(const v of [a,b,c,a,c,d]){P.push(...v);N.push(...n);C.push(...t)}},top=Y+.05,TOP=[.50,.50,.47],FACE=[.36,.36,.34],JOINT=[.24,.24,.23];
    for(let i=0;i+1<wall.length;i++){
      const [ax,az]=wall[i],[bx,bz]=wall[i+1],l=Math.hypot(bx-ax,bz-az),ux=(bx-ax)/l,uz=(bz-az)/l;
      // 陸の側(法線の逆)を、線の少し横で調べる
      const px=(ax+bx)/2-uz*.5,pz=(az+bz)/2+ux*.5,s=px>(edge(Math.min(z1-.01,Math.max(z0+.01,pz)))??-1e9)?1:-1,nx=-uz*s,nz=ux*s,w=.6;
      const n=Math.max(1,Math.round(l/5));
      for(let k=0;k<n;k++){
        const a=l*k/n+(k?.03:0),b=l*(k+1)/n-(k+1<n?.03:0),A=[ax+ux*a,az+uz*a],B=[ax+ux*b,az+uz*b];
        // 角では上の面を 60cm のばして、欠けも重なりもなくす(同じ高さ・同じ色)
        const a0=k?0:-w,b0=k+1<n?0:w,At=[ax+ux*(a+a0),az+uz*(a+a0)],Bt=[ax+ux*(b+b0),az+uz*(b+b0)],ok=(q,e)=>{const x=q[0]+nx*.3,z=q[1]+nz*.3;return z<=z0||z>=z1||x>=edge(z)-.01?q:e},At2=ok(At,A),Bt2=ok(Bt,B);
        quad([At2[0],top,At2[1]],[Bt2[0],top,Bt2[1]],[Bt2[0]+nx*w,top,Bt2[1]+nz*w],[At2[0]+nx*w,top,At2[1]+nz*w],[0,1,0],TOP);
        quad([A[0],top,A[1]],[B[0],top,B[1]],[B[0],-1.8,B[1]],[A[0],-1.8,A[1]],[-nx,0,-nz],FACE);
        quad([At2[0]+nx*w,top,At2[1]+nz*w],[Bt2[0]+nx*w,top,Bt2[1]+nz*w],[Bt2[0]+nx*w,top-.4,Bt2[1]+nz*w],[At2[0]+nx*w,top-.4,At2[1]+nz*w],[nx,0,nz],FACE);
      }
      quad([ax+nx*.02,top-.02,az+nz*.02],[bx+nx*.02,top-.02,bz+nz*.02],[bx+nx*.02,-1.8,bz+nz*.02],[ax+nx*.02,-1.8,az+nz*.02],[-nx,0,-nz],JOINT);
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('color',new T.Float32BufferAttribute(C,3));
    const m=new T.Mesh(g,concrete);m.name='harunako-quay';scenery.add(m);
  }

  // ---- 砂浜 ---- land: 陸側の線、lake: 湖側の線(どちらも [始まり..., 角, ..., 終わり]。corner は角の番号)。waterY: 水面
  for(const Q of spec.shore||[]){
    const run=(pts,n)=>{const D=[0];for(let i=1;i<pts.length;i++)D.push(D[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));   // 折れ線を n 等分
      return Array.from({length:n+1},(_,k)=>{const d=D.at(-1)*k/n;let i=0;while(i<D.length-2&&D[i+1]<d)i++;const t=(d-D[i])/(D[i+1]-D[i]);return [mix(pts[i][0],pts[i+1][0],t),mix(pts[i][1],pts[i+1][1],t)]})};
    const len=p=>p.slice(1).reduce((s,q,i)=>s+Math.hypot(q[0]-p[i][0],q[1]-p[i][1]),0),[a,b]=Q.corner,A=Q.land.slice(0,a+1),B=Q.land.slice(a),n1=Math.round(len(A)),n2=Math.round(len(B));
    const S=[...run(A,n1),...run(B,n2).slice(1)],L=[...run(Q.lake.slice(0,b+1),n1),...run(Q.lake.slice(b),n2).slice(1)],M=S.length,N=16;
    const blur=(v,n)=>{for(let k=0;k<n;k++)v=v.map((q,i)=>i&&i+1<M?(v[i-1]+2*q+v[i+1])/4:q);return v};
    // 水ぎわの線: 両方の線のまん中を通し、角を丸める
    // ends: 両はしで、もとの水ぎわがある所(0 = 陸側の線、1 = 湖側の線)。25m かけて寄せる
    const at2=i=>mix(mix(.5,Q.ends[0],1-smooth(i/25)),Q.ends[1],1-smooth((M-1-i)/25)),mid=S.map((p,i)=>[mix(p[0],L[i][0],at2(i)),mix(p[1],L[i][1],at2(i))]),mx=blur(mid.map(p=>p[0]),90),mz=blur(mid.map(p=>p[1]),90),line=mx.map((x,i)=>[x,mz[i]]);
    const away=(x,z)=>{let best=1e9,side=1;for(let i=0;i+1<M;i++){const p=line[i],u=line[i+1][0]-p[0],v=line[i+1][1]-p[1],t=Math.min(1,Math.max(0,((x-p[0])*u+(z-p[1])*v)/(u*u+v*v))),d=Math.hypot(x-p[0]-u*t,z-p[1]-v*t);if(d<best){best=d;side=Math.sign(u*(z-p[1])-v*(x-p[0]))}}return best*side};
    const top=S.map(p=>base(...p)),even=blur(top.map(y=>Math.max(y,Q.waterY+.5)),60),sg=Math.sign(away(...S[M>>1])),G=S.map((s,i)=>{
      const D=Math.max(1.5,sg*away(...s));
      return Array.from({length:N+1},(_,j)=>{
        const u=j/N,x=mix(s[0],L[i][0],u),z=mix(s[1],L[i][1],u),d=sg*away(x,z),f=Math.min(1,Math.max(0,d/D));
        let y=d>0?Q.waterY+(even[i]-Q.waterY)*(.65*f+.35*smooth(f)):Math.max(-1.9,Q.waterY+d*.3);
        y+=(top[i]-even[i])*(1-smooth(u/.4));                                    // 陸側の線では、もとの地面の高さにぴったり合わせる
        return [x,mix(base(x,z),y,j?smooth(Math.min(i,M-1-i)/7):0),z];           // 両はしの 7m でもとの岸へなじませる
      })});
    const F=[];for(let i=0;i+1<M;i++)for(let j=0;j<N;j++)F.push([G[i][j],G[i+1][j],G[i+1][j+1],G[i][j+1]]);
    cutOut(F.flatMap(q=>[[q[0],q[1],q[2]],[q[0],q[2],q[3]]]).map(q=>q.map(v=>[v[0],v[2]])));lay(F);
  }

  // ---- 駐車場の広場 ----
  if(spec.lot){
    const {pts,y:Y,box:[bx0,bz0,bx1,bz1]}=spec.lot;
    const inside=(x,z)=>{let c=false;for(let i=0,j=pts.length-1;i<pts.length;j=i++){const [a,b]=pts[i],[u,v]=pts[j];if((b>z)!==(v>z)&&x<(u-a)*(z-b)/(v-b)+a)c=!c}return c};
    const dist=(x,z)=>Math.min(...pts.map((a,i)=>{const b=pts[(i+1)%pts.length],u=b[0]-a[0],v=b[1]-a[1],t=Math.min(1,Math.max(0,((x-a[0])*u+(z-a[1])*v)/(u*u+v*v)));return Math.hypot(x-a[0]-u*t,z-a[1]-v*t)}));
    const X=lines([bx0,bx1,...pts.filter(p=>p[0]<-602).map(p=>p[0])],1.5),Z=lines([bz0,bz1,...pts.map(p=>p[1])],1.5),h=new Map(),q=[];
    const high=(x,z)=>{const k=x+','+z;if(!h.has(k)){const o=base(x,z),e=inside(x,z)?0:dist(x,z),y=e<.01?Y:Math.min(Math.max(o,Y-.72*e),Y+.72*e);h.set(k,mix(o,y,Math.min(1,Math.min(x-bx0,bx1-x,z-bz0,bz1-z)/2)))}return h.get(k)};
    for(let i=0;i+1<X.length;i++)for(let j=0;j+1<Z.length;j++){const c=[[X[i],Z[j]],[X[i+1],Z[j]],[X[i+1],Z[j+1]],[X[i],Z[j+1]]];if(c.some(p=>Math.abs(high(...p)-base(...p))>.03||inside(...p)))q.push(c)}
    const F=q.map(c=>c.map(([x,z])=>[x,high(x,z),z]));cutOut(q);lay(F);
  }

  // ---- 道 ----
  for(const R of spec.roads||[]){
    // 2m おきに並べなおし、角をならす
    let p=[];for(let i=0;i+1<R.line.length;i++){const a=R.line[i],b=R.line[i+1],n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/2));for(let k=0;k<n;k++)p.push(a.map((v,j)=>v+(b[j]-v)*k/n))}p.push(R.line.at(-1));
    for(let i=p.length-1;i>0;i--)if(Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1])<1.2&&p.length>2)p.splice(i===p.length-1?i-1:i,1);
    for(let n=0;n<6;n++)p=p.map((q,i)=>i&&i+1<p.length?q.map((v,j)=>(p[i-1][j]+2*v+p[i+1][j])/4):q);
    p=p.filter(q=>room(q[0],q[1])>.6);
    const M=p.length,fixed=p[0].length>2;let y=p.map(q=>fixed?q[2]:base(q[0],q[1]));
    for(let n=0;n<(fixed?4:18);n++)y=y.map((v,i)=>i&&i+1<M?(y[i-1]+2*v+y[i+1])/4:v);
    const dir=p.map((q,i)=>{const a=p[Math.max(0,i-1)],b=p[Math.min(M-1,i+1)],l=Math.hypot(b[0]-a[0],b[1]-a[1]);return [(b[0]-a[0])/l,(b[1]-a[1])/l]});
    const faces=[],bank=[],wallF=[],soil=[],plan=[],sections=[];
    for(let i=0;i<M;i++){
      const [cx,cz]=p[i],[ux,uz]=dir[i],Y=y[i],w=Math.min(1,smooth(R.blend[0]?i/R.blend[0]:1),smooth(R.blend[1]?(M-1-i)/R.blend[1]:1)),both=[];
      for(const s of [-1,1]){
        const P=o=>[cx-uz*s*o,cz+ux*s*o],H=o=>base(...P(o)),free=o=>room(...P(o))>.12;
        let f=R.half;while(f>.5&&!free(f))f-=.25;
        const cut=H(Math.min(f+.4,14))>Y+.05,k=cut?(R.soil?slope(cx,cz,s):3.2):-.65;let m=f+.15;
        while(m<16&&free(m+.25)&&(cut?Y+k*(m-f)<H(m):Y+k*(m-f)>H(m)))m+=.25;
        if(m>f+.16&&free(m+.25)){let a=m-.25,b=m;for(let n=0;n<7;n++){const c=(a+b)/2;if(cut?Y+k*(c-f)<H(c):Y+k*(c-f)>H(c))a=c;else b=c}m=b}   // ぶつかる所をくわしく(ふちが波打たないように)
        const last=!free(m+.25)?m:m;let e=last;while(e<last+1.5&&free(e+.25))e+=.25;
        const pt=(o,v)=>{const q=P(o);return [q[0],mix(H(o),v,w),q[1]]};
        both.push({s,cut,flat:pt(f,Y),mid:pt(last,H(last)),out:pt(Math.max(e,last+.05),H(Math.max(e,last+.05))),rise:(H(last)-Y)*w});
      }
      sections.push({c:[cx,mix(base(cx,cz),Y,w),cz],both});
    }
    p.forEach(([x,z])=>decks.push([x,z,R.half]));
    for(let i=0;i+1<M;i++){
      const A=sections[i],B=sections[i+1];
      for(const s of [0,1]){
        const a=A.both[s],b=B.both[s];
        faces.push([A.c,B.c,b.flat,a.flat]);
        const f=[a.flat,b.flat,b.mid,a.mid];(!R.soil&&a.cut&&b.cut&&Math.max(a.rise,b.rise)>.5?wallF:null)?.push(f);
        plan.push(faces.at(-1),f,[a.mid,b.mid,b.out,a.out]);
        if(R.soil)soil.push(...soilBank(f,a.rise,b.rise));
        else if(!wallF.includes(f)){   // 土手は 3 段に割る
          const g=(p,q,t)=>p.map((v,k)=>v+(q[k]-v)*t);for(let r=0;r<3;r++)bank.push([g(f[0],f[3],r/3),g(f[1],f[2],r/3),g(f[1],f[2],(r+1)/3),g(f[0],f[3],(r+1)/3)]);
        }
        bank.push([a.mid,b.mid,b.out,a.out]);
      }
    }
    const all=[...faces,...bank,...wallF,...soil],flat2=q=>q.map(v=>[v[0],v[2]]);
    cutOut(plan.flatMap(q=>[[q[0],q[1],q[2]],[q[0],q[2],q[3]]]).map(flat2));
    const m=put([...faces,...bank]);if(m)parts.push(m);const e=soil.length&&put(soil,{tint:earthTint});if(e)parts.push(e);keepY(all);seams.push(R.soil?plan:all);
    if(wallF.length){
      // 擁壁: 上のふちに 25cm の笠。明るさに少しむら
      const P=[],C=[];
      const quad=(q,c)=>{for(const v of [q[0],q[1],q[2],q[0],q[2],q[3]]){P.push(...v);const n=.92+.08*Math.sin(v[0]*1.7+v[2]*2.3)*Math.sin(v[1]*2.1+v[0]*.6);C.push(c[0]*n,c[1]*n,c[2]*n)}};
      for(const [a,b,c,d] of wallF){
        quad([a,b,c,d],[.37,.37,.345]);
        const lift=v=>[v[0],v[1]+.14,v[2]],back=(v,q)=>{const l=Math.hypot(v[0]-q[0],v[2]-q[2])||1;return [v[0]+(v[0]-q[0])/l*.25,v[1]+.14,v[2]+(v[2]-q[2])/l*.25]};
        if(d[1]-a[1]>.35||c[1]-b[1]>.35){quad([d,c,lift(c),lift(d)],[.44,.44,.41]);quad([lift(d),lift(c),back(c,b),back(d,a)],[.52,.52,.49]);const lo=v=>[v[0],v[1]-.5,v[2]];quad([back(d,a),back(c,b),lo(back(c,b)),lo(back(d,a))],[.37,.37,.345])}
      }
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('color',new T.Float32BufferAttribute(C,3));g.computeVertexNormals();
      const w=new T.Mesh(g,concrete);w.name='harunako-retaining';scenery.add(w);
      // 当たり判定は 80cm より高い所だけ
      const H=[];for(const q of wallF)if(Math.min(q[3][1]-q[0][1],q[2][1]-q[1][1])>.8)for(const v of [q[0],q[1],q[2],q[0],q[2],q[3]])H.push(...v);
      if(H.length){const hg=new T.BufferGeometry();hg.setAttribute('position',new T.Float32BufferAttribute(H,3));hg.computeVertexNormals();const h=new T.Mesh(hg,new T.MeshBasicMaterial({visible:false,side:T.DoubleSide}));h.name='harunako-retaining-hit';scenery.add(h);h.updateMatrixWorld(true);walls.push(h)}
    }
  }
  // ---- つなぎ目をならす ---- 決めた範囲を細かいますに割り、舗装の所(flat)は、まわりの高さ(pin)からなめらかに張る。外は、舗装のふちから元の斜面へ土手でつなぐ
  //  x,z: 範囲。road: 手前のふちを湖畔の道のふちに合わせる。foot: 舗装のふちの z、その先(bank の x から東だけ)は土手。k: 土手の傾き [西のはし, 東のはし, 変わり終わる x]
  for(const Q of spec.patch||[]){
    const pts=Q.flat,inside=(x,z)=>{let c=false;for(let i=0,j=pts.length-1;i<pts.length;j=i++){const [a,b]=pts[i],[u,v]=pts[j];if((b>z)!==(v>z)&&x<(u-a)*(z-b)/(v-b)+a)c=!c}return c};
    const dist=(x,z)=>Math.min(...pts.map((a,i)=>{const b=pts[(i+1)%pts.length],u=b[0]-a[0],v=b[1]-a[1],t=Math.min(1,Math.max(0,((x-a[0])*u+(z-a[1])*v)/(u*u+v*v)));return Math.hypot(x-a[0]-u*t,z-a[1]-v*t)}));
    const [x0,x1]=Q.x,[z0,z1]=Q.z,X=lines([x0,x1,...(Q.bank?[Q.bank]:[])],.5),foot=Q.foot??z1,J=Math.round((foot-z0)/.5),J2=Math.round((z1-foot)/.5);
    const edge=x=>{if(!Q.road)return z0;let a=z0,b=foot;for(let n=0;n<30;n++){const c=(a+b)/2;if(room(x,c)>.01)b=c;else a=c}return b};
    const G=X.map(x=>{const e=edge(x);return Array.from({length:J+J2+1},(_,j)=>[x,0,j<=J?mix(e,foot,j/J):mix(foot,z1,(j-J)/J2)])}),I=X.length,N=J+J2+1;
    const old=G.map(c=>c.map(p=>base(p[0],p[2]))),on=G.map(c=>c.map((p,j)=>inside(p[0],p[2])||dist(p[0],p[2])<.02||Q.road&&j===0)),pin=G.map((c,i)=>c.map((p,j)=>on[i][j]&&(j===0||i===0||!Q.road&&j===N-1)));
    if(Q.road)G.forEach((c,i)=>{old[i][0]=base(c[0][0],c[0][2]-.25)}),old[0][J]=old[0][J-1]=old[0][J-2];   // 道のふちの高さ
    const Y=old.map(c=>[...c]);{let t=0,n=0;pin.forEach((c,i)=>c.forEach((v,j)=>{if(v){t+=old[i][j];n++}}));on.forEach((c,i)=>c.forEach((v,j)=>{if(v&&!pin[i][j])Y[i][j]=t/n}))}
    for(let n=0;n<900;n++)for(let i=0;i<I;i++)for(let j=0;j<N;j++){if(!on[i][j]||pin[i][j])continue;let t=0,w=0;for(const [a,b] of [[i-1,j],[i+1,j],[i,j-1],[i,j+1]])if(on[a]?.[b]){const l=1/(Math.hypot(G[a][b][0]-G[i][j][0],G[a][b][2]-G[i][j][2])+.05);t+=Y[a][b]*l;w+=l}if(w)Y[i][j]=t/w}
    const edgeY=(x,z)=>{let t=0,w=0;for(let i=0;i<I;i++)for(let j=0;j<N;j++)if(on[i][j]){const d=(G[i][j][0]-x)**2+(G[i][j][2]-z)**2+.01,l=1/(d*d*d);t+=Y[i][j]*l;w+=l}return t/w};
    G.forEach((c,i)=>c.forEach((p,j)=>{
      if(on[i][j]){p[1]=Y[i][j];return}
      const [x,,z]=p,e=dist(x,z),f=edgeY(x,z),k=Q.k?mix(Q.k[0],Q.k[1],smooth((x-(Q.bank??x0))/(Q.k[2]-(Q.bank??x0)))):.72,y=Math.min(Math.max(old[i][j],f-k*e),f+k*e);
      const rim=Math.min(x1-x,j<=J&&Q.road?9:z1-z,Q.road?9:Math.min(x-x0,z-z0));p[1]=mix(old[i][j],y,Math.min(1,rim/1));
    }));
    const F=[];for(let i=0;i+1<I;i++)for(let j=0;j+1<N;j++){if(j>=J&&Q.bank&&X[i]<Q.bank-.01)continue;F.push([G[i][j],G[i+1][j],G[i+1][j+1],G[i][j+1]])}
    cutOut(F.map(q=>q.map(v=>[v[0],v[2]])));lay(F);
    for(let i=0;i<I;i++)for(let j=0;j<N;j+=2)if(on[i][j])decks.push([G[i][j][0],G[i][j][2],.2]);
  }
  // ---- 林の中の小さな穴(空が見えていた所) ---- [x, z, 半径]。まわりの地面の高さで、少し下に草の地面を敷く
  {const F=[];for(const [x,z,r] of spec.holes||[]){const n=Math.ceil(r*2/.6),h=(a,b)=>[a,Math.min(base(a,b),base(a+.5,b),base(a-.5,b),base(a,b+.5),base(a,b-.5))-.05,b];for(let i=0;i<n;i++)for(let j=0;j<n;j++){const a=x-r+i*.6,b=z-r+j*.6;F.push([h(a,b),h(a+.6,b),h(a+.6,b+.6),h(a,b+.6)])}}if(F.length)put(F)}
  skirt(seams);
  return {at,walls,onDeck:(x,z)=>decks.some(([a,b,r])=>Math.hypot(x-a,z-b)<r+.8),triangles:tris.length};
}
