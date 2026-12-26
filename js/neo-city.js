import {loadArt,artMesh,hash} from './tree-art.js?v=4';
import {grassTufts} from './grass-tufts.js?v=1';
import * as T from '../lib/three.module.js';

// One shared colour / night atlas. Tiles 0..15 are shopfronts, 16..31 signs.
// Additional horizontal sign tiles, shared by shop fascias and roadside boards.
const chains={
  3:['グリルひまわり','洋食こまち','ダイニング楓','キッチン銀河','珈琲館 つばき','ステーキ牧場','とんかつ松乃家','和食処 白鷺','中華食堂 東風','レストラン 森の木','焼肉あおば','麺処 六番街'],
  4:['みどり食品館','フレッシュ大野','サンマート','食品スーパー紀ノ原','ディスカウント 紅屋','生鮮市場すずらん'],
  5:['東都自動車','モーターズ青山','中央オート','北野カーランド','城南自販'],
  6:['さくら内科','藤田クリニック','みやざき歯科','和田眼科','けやき整形外科'],
  7:['中央総合病院','城西病院','青葉医療センター','東光病院'],
  8:['さくら薬局','ドラッグなごみ','くすりの丸福','サンライズ薬局','ドラッグ富士'],
  9:['ベーカリー麦','パンの樹','石窯パン 赤れんが'],
  10:['美容室 凪','理容ナカムラ','ヘアサロン 風'],
  11:['珈琲と洋食','喫茶ポプラ','カフェ日和'],
  12:['鈴木モータース','丸八整備工場','金子鈑金塗装','青空車検','三友自動車','関東タイヤ'],
  13:['東部運輸','城南倉庫','東洋物流','京浜配送センター','日進運送','北多摩ロジス','谷口通運'],
  14:['青葉信用金庫','東京西部銀行','東和信金'],
  15:['手打そば','うどん 一福']
};
const signs=Object.values(chains).flat();
const palette=[0x943d31,0x315e45,0x364969,0xb26121,0x6e4358,0x38727a,0x703a22,0x385d87,0x8a792e,0xb43237,0x474348];
const signColour=i=>palette[(i*7+Math.floor(i/11)*3)%palette.length];
function frontage(){
  const canvas=()=>Object.assign(document.createElement('canvas'),{width:2048,height:4096});
  const day=canvas(),night=canvas(),g=day.getContext('2d'),light=night.getContext('2d');
  light.fillStyle='#000';light.fillRect(0,0,2048,4096);
  const brands=[
    ['FamilyMart','#008dd1','#00a960'],['LAWSON','#1463ac','#f1f6ff'],['7 ELEVEN','#098656','#e84128'],
    ['グリル ひまわり','#9c332b','#e5ab4c'],['みどり食品館','#238053','#ffc158'],['東都自動車','#c63133','#f9f9f4'],
    ['さくら内科','#238d91','#e6f5ea'],['中央総合病院','#23698a','#e4f2fb'],['さくら薬局','#53915e','#eaf2ce'],
    ['ベーカリー 麦','#945634','#f8dcac'],['美容室 凪','#41484f','#ece9e5'],['珈琲と洋食','#514334','#bc9168'],
    ['鈴木モータース','#274b78','#fcdf63'],['東部運輸','#27537c','#dce6ee'],['青葉信用金庫','#2c7373','#eceee8'],['手打そば','#3d4138','#d9c59d']
  ];
  let seed=163; const rnd=()=>((seed=Math.imul(seed,16807)>>>0)/4294967296);
  for(let i=0;i<64;i++){
    const ox=i%8*256,oy=(i>>3)*256;
    const rect=(x,y,w,h,c,e=0)=>{g.fillStyle=c;g.fillRect(ox+x,oy+y,w,h);
      light.fillStyle='rgb('+e+','+e+','+Math.floor(e*.86)+')';light.fillRect(ox+x,oy+y,w,h)};
    const [name,col,stripe]=brands[i%16];
    if(i<16){
      rect(0,0,256,256,'#393e40');
      for(let j=0;j<4;j++){
        const x=j*64+3;
        rect(x,4,58,242,'#526169',65);
        rect(x,10,58,12,'#f6f2d6',245);
        if(i<5||i===8||i===9){
          for(let y=92;y<222;y+=40){
            rect(x,y,58,8,'#bdb7a0',75);
            for(let t=0;t<7;t++)rect(x+t*8,y-19,7,18,['#e6dbbb','#ba5845','#deb25e','#839267'][rnd()*4|0],80);
          }
        }else {rect(x,60,58,5,stripe,75);rect(x,178,58,60,'#434a4c',18)}
        if(j===1){rect(x+4,27,50,212,'#435052',45);rect(x+39,108,4,56,'#cccfc9');rect(x+9,55,26,32,'#e2dfd2',140)}
        if(j===3&&i!==5){rect(x+5,55,28,65,col,105);rect(x+7,60,24,12,'#eddbb7',128)}
        rect(x,32,58,4,'#33383d');
      }
    }else if(i<32){
      const white=i===16||i===18;
      rect(0,0,256,256,white?'#faf9ef':col,white?145:31);
      rect(0,6,256,30,i===18?'#ef8223':stripe,48);
      rect(0,216,256,32,col,52);
      if(i===18)rect(0,182,256,26,stripe,60);
      if(i===17)rect(0,210,256,14,'#fff',160);
      for(const c of [g,light]){
        c.save();c.translate(ox+128,oy+126);c.scale(1,3.4);c.font='bold 32px sans-serif';
        c.textAlign='center';c.textBaseline='middle';c.fillStyle=white?(c===g?col:'#222'):'#fff';
        c.fillText(name,0,1,226);c.restore();
      }
    }else if(i<60){
      const office=i>=48;
      rect(0,0,256,256,'#fbfaf7');
      for(let j=9;j<256;j+=16)rect(0,j,256,1,'#e3e1da');
      const x=office?5:32+i%4*9,y=office?40:49+i%3*9,w=256-2*x,h=office?146:104;
      rect(x-5,y-6,w+10,h+16,'#747575');
      const lit=i%9===0||i===33;
      rect(x,y,w,h,office?'#506272':'#45525e',lit?177:0);
      rect(x,y,w,h*.27,office?'#768997':'#5d6971',lit?135:0);
      if(!office&&i%3)rect(x,y,w*.24,h,'#999d99',lit?108:0);
      rect(125,y,6,h,'#33383d');
      rect(x-6,y+h+5,w+12,5,'#cfcfcf');
      if(i%5===0)for(let j=0;j<6;j++)rect(x,y+j*7,w,3,'#a4a8a6',lit?55:0);
    }else if(i===60){
      rect(0,0,256,256,'#aeaead');
      for(let y=3;y<256;y+=8)rect(0,y,256,2,'#777a78');
    }else if(i===61){
      rect(0,0,256,256,'#f3f1ea');
      rect(99,32,58,192,'#b62130',75);rect(32,99,192,58,'#b62130',75);
    }else if(i===62){
      rect(0,0,256,256,'#6a5241');
      for(let x=0;x<256;x+=11)rect(x,0,3,256,'#322f2e');
    }else rect(0,0,256,256,'#fff',248);
  }
  // The 12 blue panels use spare tiles in the shop atlas. Small lettering is
  // deliberately rasterised at 120x54, leaving the arrows easy to recognise.
  const through=['三鷹','桜台','鎌倉通り','高井戸','青山通り','中央公園','緑ヶ丘','南大通り','東工業団地','臨港通り','大川大橋','田園通り'];
  const local=['駅西通り','桜並木','寺町','住宅街','西青山','公園西口','団地西','南町','工場西','配送センター','川西','田園地区'];
  for(let i=0;i<12;i++){
    const t=document.createElement('canvas');t.width=120;t.height=54;
    const c=t.getContext('2d');c.fillStyle='#185498';c.fillRect(0,0,120,54);
    c.strokeStyle='#dae9e8';c.lineWidth=1;c.strokeRect(2.5,2.5,115,49);
    c.fillStyle='#fff';c.font='bold 11px sans-serif';c.textAlign='center';
    c.fillText(through[i],84,14,59);c.fillText(local[i],27,24,42);
    c.lineWidth=3;c.beginPath();c.moveTo(67,47);c.lineTo(67,19);c.moveTo(61,25);c.lineTo(67,19);c.lineTo(73,25);
    c.moveTo(67,34);c.lineTo(18,34);c.moveTo(24,28);c.lineTo(18,34);c.lineTo(24,40);c.stroke();
    c.font='8px sans-serif';c.fillText('50 m',95,43);
    if(i===9){
      c.fillStyle='#87442c';c.fillRect(0,0,120,54);c.fillStyle='#fff3cf';
      c.font='bold 16px sans-serif';c.textAlign='center';c.fillText('ドライブイン',60,22,110);
      c.font='bold 19px sans-serif';c.fillText('み の り',60,46,95);
    }
    const tile=19+i,x=tile%8*256,y=(tile>>3)*256;
    g.drawImage(t,x,y,256,256);light.fillStyle='#222';light.fillRect(x,y,256,256);
  }
  for(const c of [g,light]){
    const x=768,y=768;
    c.fillStyle=c===g?'#273953':'#202020';c.fillRect(x,y,256,256);
    c.fillStyle='#fff';c.font='bold 42px sans-serif';c.textAlign='center';
    c.fillText('警 察 署',x+128,y+119);c.font='bold 26px sans-serif';c.fillText('POLICE',x+128,y+179);
  }
  signs.forEach((name,i)=>{
    const x=i%4*512,y=2048+Math.floor(i/4)*128;
    const color='#'+signColour(i).toString(16).padStart(6,'0'),pale=i%3===1;
    for(const c of [g,light]){
      c.save();c.translate(x,y);
      c.fillStyle=c===g?(pale?'#fff8df':color):(pale?'#aaa':'#262626');c.fillRect(0,0,512,128);
      c.fillStyle=c===g?(pale?color:'#fff7df'):(pale?'#222':'#fff');
      if(i%3){c.fillRect(0,9,512,5);c.fillRect(0,112,512,5)}
      c.textAlign='center';c.textBaseline='middle';c.translate(256,65);c.scale(1,1.5);
      c.font='bold 54px '+(i%2?'sans-serif':'serif');c.fillText(name,0,0,460);c.restore();
    }
  });
  const map=new T.CanvasTexture(day),emissiveMap=new T.CanvasTexture(night);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return new T.MeshLambertMaterial({map,emissiveMap,emissive:0xffe4b3,emissiveIntensity:0,vertexColors:true,side:T.DoubleSide});
}

export function createNeoCity(scene,course,tape=false,maxTextureSize=7200){
  const {axis,seam}=course,P=seam.offset.x,start=seam.startX;
  const group=new T.Group();scene.add(group);
  const wrap=x=>x-P*Math.floor((x-start)/P);
  let seed=10872;
  const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const pick=a=>a[Math.floor(rand()*a.length)];
  const walls=[0xf0eae0,0xe0d5bd,0xb4b6b6,0xe2e2dc,0xc1b3a3,0xb58c74,0x807978];
  const roofs=[0x4b5057,0x3d4652,0x5a4a3e,0x2f3237,0x6b6f73,0x475d67];
  const grey=0x636970,white=0xf5f3e9,glass=0x394653;
  const batches=new Map(),blocks=new Map(),occupied=new Map();
  const colour=new T.Color(),plain=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),atlas=frontage();
  // The sky horizon can be nearly white. Limit haze on elevated geometry
  // after output encoding, leaving the road surface and darker night fog alone.
  for(const material of [plain,atlas]){
    material.onBeforeCompile=shader=>{
      shader.vertexShader='varying float cityHeight;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\n cityHeight = position.y;');
      const haze=T.ShaderChunk.fog_fragment.replace('fogColor, fogFactor',
        'mix(fogColor, min(fogColor, vec3(0.68,0.70,0.73)), smoothstep(0.1,1.6,cityHeight)), fogFactor');
      shader.fragmentShader='varying float cityHeight;\n'+shader.fragmentShader.replace('#include <fog_fragment>',haze);
    };
  }
  // Bake the fixed afternoon sun once. Repeat in route space across the loop seam.
  const daylight={value:1}, fieldTime={value:0};
  let shade;
  if(tape){
    const cv=document.createElement('canvas');
    cv.width=Math.min(maxTextureSize,7200);cv.height=384;
    shade=cv.getContext('2d');
    shade.fillStyle='#fff';shade.fillRect(0,0,cv.width,cv.height);
    shade.setTransform(cv.width/P,0,0,.75,-start*cv.width/P,192);
    shade.fillStyle='#242424';
    const shadow=new T.CanvasTexture(cv);
    shadow.flipY=false;shadow.wrapS=T.RepeatWrapping;
    // Mipmapped, world-anchored aggregate and weathering, independent of district RNG.
    const pixels=new Uint8Array(256*256);
    let state=17;
    for(let i=0;i<pixels.length;i++)pixels[i]=(state=Math.imul(state,1664525)+1013904223|0)>>>24;
    const grit=new T.DataTexture(pixels,256,256,T.RedFormat);
    grit.wrapS=grit.wrapT=T.RepeatWrapping;
    grit.generateMipmaps=true;grit.minFilter=T.LinearMipMapLinearFilter;grit.magFilter=T.LinearFilter;grit.needsUpdate=true;
    for(const mat of [plain,atlas]){
      const base=mat.onBeforeCompile;
      mat.onBeforeCompile=shader=>{
        base(shader);
        Object.assign(shader.uniforms,{townShade:{value:shadow},grit:{value:grit},daylight,
          loopUV:{value:new T.Vector2(start,P)}});
        shader.vertexShader='varying vec3 townPos;\n'+shader.vertexShader.replace('cityHeight = position.y;', 'cityHeight = position.y; townPos = position;');
        shader.fragmentShader=`
          varying vec3 townPos;
          uniform sampler2D townShade, grit;
          uniform vec2 loopUV;
          uniform float daylight;
        `+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 uvTown=townPos.xz;
          if(townPos.y<.12){
            float light=texture2D(townShade,vec2((uvTown.x-loopUV.x)/loopUV.y,.5+uvTown.y/512.)).r;
            diffuseColor.rgb*=mix(vec3(1.),vec3(.41,.51,.64),daylight*(1.-light));
            float aggregate=texture2D(grit,uvTown/9.).r-.5;
            float wear=texture2D(grit,uvTown/288.).r-.5;
            diffuseColor.rgb*=.92+.44*aggregate+.24*wear;
            // 草地: 一色に見えないように、葉の細かい明暗と、枯れかけのむら
            float lawn=smoothstep(.02,.07,vColor.g-max(vColor.r,vColor.b*1.15));
            if(lawn>0.){
              float blade=texture2D(grit,uvTown/vec2(5.,13.)).r-.5,patchy=texture2D(grit,uvTown/760.).r*.6+texture2D(grit,uvTown/210.).r*.4-.5;
              diffuseColor.rgb*=mix(vec3(1.),vec3(.80,.80,.72)*(1.+.55*blade+.9*patchy)*(1.+vec3(.22,.05,-.05)*smoothstep(0.,.3,patchy)),lawn);
            }
          }else{
            float stain=texture2D(grit,(uvTown+vec2(0.,townPos.y))/144.).r;
            diffuseColor.rgb*=(.7+.3*smoothstep(.1,3.7,townPos.y))*(.955+.09*stain);
          }
        `);
      };
    }
    // A single transparent layer for subtle video noise and lens falloff.
    const veil=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      transparent:true,depthTest:false,depthWrite:false,
      uniforms:{fieldTime,grit:{value:grit}},
      vertexShader:`varying vec2 p;void main(){p=position.xy;gl_Position=vec4(p,0.,1.);}`,
      fragmentShader:`varying vec2 p;uniform sampler2D grit;uniform float fieldTime;
        void main(){
          float n=texture2D(grit,(gl_FragCoord.xy+vec2(73.,47.)*fieldTime)/256.).r;
          float edge=.072*dot(p,p);
          float a=.026*abs(n-.5)*2.+edge;
          gl_FragColor=vec4(vec3(.026*max(0.,2.*n-1.)/max(.001,a)),a);
        }`
    }));
    veil.frustumCulled=false;veil.renderOrder=10000;group.add(veil);
  }
  function castFootprint(corners,h){
    const dx=-h*.5,dz=-h*66/68;
    for(const off of [0,...(X<start+100?[P]:X>start+P-100?[-P]:[])]){
      for(let i=0;i<4;i++){
        const [x,,z]=corners[i], [u,,v]=corners[(i+1)%4];
        shade.beginPath();shade.moveTo(x+off,z);shade.lineTo(u+off,v);
        shade.lineTo(u+off+dx,v+dz);shade.lineTo(x+off+dx,z+dz);shade.closePath();shade.fill();
      }
    }
  }
  let X,Z,C,S;
  function frame(x,z,a=0){X=x;Z=z;C=Math.cos(a);S=Math.sin(a)}
  function point(x,y,z){return [X+C*x-S*z,y,Z+S*x+C*z]}
  function face(a,b,c,d,tint,tile=-1){
    const k=Math.floor((X-start)/150)*100+Math.floor(Z/150)*2+Number(tile>=0);
    let q=batches.get(k);
    if(!q)batches.set(k,q={pos:[],rgb:[],uv:[],idx:[]});
    const i=q.pos.length/3;
    q.pos.push(...a,...b,...c,...d);
    colour.set(tint);
    for(let j=0;j<4;j++)q.rgb.push(colour.r,colour.g,colour.b);
    if(tile>=0){
      const panel=tile>=64,id=panel?tile-64:tile;
      const cols=panel?4:8,rows=panel?32:16;
      const u=(id%cols+.009)/cols,v=(panel ? .5:1)-(Math.floor(id/cols)+.991)/rows;
      const r=u+.982/cols,t=v+.982/rows;
      q.uv.push(u,v,r,v,r,t,u,t);
    }
    q.idx.push(i,i+1,i+2,i,i+2,i+3);
  }
  // 草地(緑の平らな面)と、その上の小道などを覚えておく。草の株を生やす所を決めるため
  const lawns=[],overs=new Map();
  function flat(x,z,w,d,y,col){
    if(y>.05&&y<.12&&w>2&&d>1){
      const g=col>>8&255,q={y,w:w/2,d:d/2,C,S,at:point(x,0,z)};
      if(g>(col>>16&255)+8&&g>(col&255)+30&&y<.08)lawns.push(q);
      else{const n=Math.ceil(Math.hypot(w,d)/2/24)+1,i=Math.floor(q.at[0]/24),j=Math.floor(q.at[2]/24);for(let a=-n;a<=n;a++)for(let b=-n;b<=n;b++){const k=(i+a)*4096+j+b;if(!overs.has(k))overs.set(k,[]);overs.get(k).push(q)}}
    }
    face(point(x-w/2,y,z+d/2),point(x+w/2,y,z+d/2),point(x+w/2,y,z-d/2),point(x-w/2,y,z-d/2),col);
  }
  function front(x,y,z,w,h,col,tile=-1){
    face(point(x+w/2,y,z),point(x-w/2,y,z),point(x-w/2,y+h,z),point(x+w/2,y+h,z),col,tile);
  }
  function box(x,y,z,w,h,d,col){
    const l=x-w/2,r=x+w/2,f=z-d/2,b=z+d/2;
    const a=point(l,y,f),e=point(r,y,f),j=point(r,y,b),k=point(l,y,b);
    const A=point(l,y+h,f),E=point(r,y+h,f),J=point(r,y+h,b),K=point(l,y+h,b);
    if(shade&&y<.4&&h>1&&w>1&&d>1)castFootprint([a,e,j,k],h);
    face(e,a,A,E,col);face(k,j,J,K,col);face(a,k,K,A,col);face(j,e,E,J,col);face(A,K,J,E,col);
  }
  function cells(map,x,z,r,fn){
    for(let i=Math.floor((x-r)/32);i<=Math.floor((x+r)/32);i++)
      for(let j=Math.floor((z-r)/32);j<=Math.floor((z+r)/32);j++){
        const key=i*128+j;
        let list=map.get(key);
        if(!list)map.set(key,list=[]);
        if(fn(list))return true;
      }
    return false;
  }
  function record(x,z,w,d,map=blocks){
    const [raw,,b]=point(x,0,z),a=wrap(raw),obj={a,b,c:C,s:S,w:w/2,d:d/2,owner:map===paving?owner:null};
    for(const delta of [0,...(a<start+65?[P]:a>start+P-65?[-P]:[])]){
      const entry={...obj,a:a+delta};
      cells(map,entry.a,b,Math.hypot(w,d)/2+3,list=>{list.push(entry)});
    }
  }
  function hit(map,x,z,r){
    return cells(map,x,z,0,list=>list.some(o=>{
      const dx=x-o.a,dz=z-o.b;
      return Math.abs(dx*o.c+dz*o.s)<o.w+r&&Math.abs(dz*o.c-dx*o.s)<o.d+r;
    }));
  }

  // Streets are continuous curves in the same coordinate system as the main route.
  const roads=[], junctions=[];
  const rivers=[[12480,12660],[13600,13628]];
  const river=(x,m=0)=>rivers.find(([l,r])=>x>=l-m&&x<=r+m);
  const port=x=>x>=11040&&x<=11820;
  const paving=new Map(),paint=[],lamps=[];
  let owner=null;
  function otherRoad(x,z,road,pad){
    x=wrap(x);
    return cells(paving,x,z,0,list=>list.some(o=>{
      const dx=x-o.a,dz=z-o.b;
      return o.owner!==road&&Math.abs(dx*o.c+dz*o.s)<o.w+pad&&Math.abs(dz*o.c-dx*o.s)<o.d+pad;
    }));
  }
  const links=[];
  const access=(x,z)=>links.some(j=>Math.abs(x-j.x)<9&&z>=j.min-8&&z<=j.max+8);
  function road(fn,length,width,zone,main=false){
    const pts=[],count=Math.ceil(length/4);
    let distance=0;
    for(let i=0;i<=count;i++){
      const [x,z]=fn(i/count),prev=pts.at(-1);
      if(prev)distance+=Math.hypot(x-prev.x,z-prev.z);
      pts.push({x,z,distance});
    }
    const walk=main?3.1:width>4?2.35:1.25;
    const edge=width+walk;
    function at(s){
      let l=0,h=count;
      while(l+1<h){const m=(l+h)>>1;if(pts[m].distance<s)l=m;else h=m}
      const a=pts[l],b=pts[h],t=(s-a.distance)/(b.distance-a.distance);
      return [a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t,Math.atan2(b.z-a.z,b.x-a.x)];
    }
    const rd={distance,at,edge,zone,main,width};
    roads.push(rd);owner=rd;
    for(let i=1;i<=count;i++){
      const p=pts[i],a=pts[i-1];
      frame(...at((p.distance+a.distance)/2));
      record(0,0,p.distance-a.distance+.12,2*width,paving);
    }
    paint.push(()=>{
    const runs=[[],[]];
    const finish=run=>{
      if(run.length>=10){
        for(const {a,p,v,rail} of run){
          const A=a.cross(v),B=p.cross(v),dx=B[0]-A[0],dz=B[2]-A[2],len=Math.hypot(dx,dz);
          frame((A[0]+B[0])/2,(A[2]+B[2])/2,Math.atan2(dz,dx));
          const col=rail?0xdeddd5:0x495e56;
          box(-len/2,0,0,.11,rail? .86:1.08,.11,col);
          for(const y of rail?[.44]:[.32,.66,1.02]){
            front(0,y,0,len+.025,rail? .32:.07,col);
            flat(0,0,len+.025,.085,y+(rail? .32:.07),col);
          }
          record(0,0,len,.14);
        }
        box(run.at(-1).len/2,0,0,.11,run[0].rail? .86:1.08,.11,grey);
      }
      run.length=0;
    };
    for(let i=0;i<=count;i++){
      const a=pts[Math.max(0,i-1)],b=pts[Math.min(count,i+1)],p=pts[i];
      frame(p.x,p.z,Math.atan2(b.z-a.z,b.x-a.x));
      p.cross=v=>[p.x-v*p.s,0,p.z+v*p.c];p.s=S;p.c=C;
      if(!i)continue;
      const mid=(a.distance+p.distance)/2;
      frame(...at(mid));record(0,0,p.distance-a.distance+.15,2*edge,occupied);
      function band(l,r,y,col){
        const ps=[a.cross(r),p.cross(r),p.cross(l),a.cross(l)];
        for(const pt of ps)pt[1]=y;
        face(...ps,col);
      }
      const span=river(X,4),sea=main&&port(X);
      if(span||sea){
        band(-edge,edge,.018,0x92969a);
        for(const side of [-1,1]){
          if(!span&&side>0)continue;
          const v=side*(edge-.19),len=p.distance-a.distance+.15;
          box(0,-3,v,len,3.2,.32,0x858988);
          for(const h of [.38,.73,1.08])box(0,h,v,len,.09,.085,0x45636a);
          box(0,.16,v,.12,1,.12,grey);
          record(0,v,len,.3);
          if(main&&span&&span[1]-span[0]>100&&i%8===0){
            lamps.push([X,Z,Math.atan2(S,C),side*4]);
            box(0,0,side*8.3,.24,8,.24,grey);record(0,side*8.3,.25,.25);
            box(0,8,side*6.9,.22,.16,3.1,grey);
            box(0,7.83,side*5.5,.54,.18,1.25,white);
          }
        }
      }
      let openSides=0;
      band(-width,width,main ? .038 : .032,main?0x53585d:0x626567);
      for(const side of [-1,1]){
        const v=side*width,run=runs[(side+1)/2];
        const blocked=(u,pad)=>{
          const [x,,z]=point(0,0,u);
          return otherRoad(x,z,rd,pad);
        };
        const gap=blocked(v,1.9)||blocked(v-side*.5,1.9);
        if(gap)openSides++;
        const walkGap=gap||blocked(v+side*walk,2);
        const field=X>12740&&X<13840,park=side<0&&X>6330&&X<6800;
        const style=Math.floor((mid+side*93)/230)%5;
        const waterfront=!!span||sea&&side<0;
        const rail=waterfront||field||(!park&&style===1);
        const protect=waterfront||(main?(field||park||style===1||style===3):distance>300&&(mid<160||style===1||style===3));
        if(walkGap||!protect||blocked(v+side*.20,4)||
           main&&([1430,4940,7410].some(x=>Math.abs(X-x)<17)||X>13008&&X<13093||
           park&&Math.abs((X-6330)%100-50)<5||field&&!waterfront&&Math.abs(X%180-150)<6)||
           run.length&&run[0].rail!==rail){
          finish(run);frame(...at(mid));
        }else run.push({a,p,v:v+side*.20,rail,len:p.distance-a.distance});
        if(!gap)band(v-side*.57,v-side*.44,.055,white);
        if(walkGap)continue;
        band(v-side*.24,v,.054,0x484c50);
        band(v,v+side*walk,.046,main?0xb1afa8:0xa7a59d);
        band(v,v+side*.19,.052,0xd5d3c9);
      }
      if(openSides<2&&(main||width>4&&i%3===0))
        band(-.075,.075,.056,main?0xeeb14d:0xf3f2e2);
    }
    runs.forEach(finish);
    });
  }
  // Twelve district loops per side. Each has a T entry and a long, shallow merge.
  for(const side of [-1,1])for(let i=0;i<12;i++){
    if(i===9&&side<0)continue;
    const x0=65+i*1200+(side<0?0:230);
    const zone=[0,1,2,3,1,2,0,3,3,0,1,2][i];
    const depth=[153,182,155,170][zone],w=[2.55,5.2,2.35,4.5][zone];
    const R=42;
    junctions.push({x:x0,side,w});
    // Both sides share block boundaries. Match the return curve at the far end.
    const residential=[0,1,2,3,6].includes(i);
    const offsets=residential?[389,474,572,681,765,866,948]:[421,620,836];
    if(residential)offsets.push(...(side<0?[182,246]:[1050,1142]));
    for(const offset of offsets){
      const x=i*1200+offset,u=x-x0,z=axis(x);
      const t=Math.max(0,(u-700)/375);
      const end=axis(x0)+(axis(x)-axis(x0))*Math.min(1,u/150)+side*depth*(1-t*t*(3-2*t));
      if([1430,4940,7410].some(p=>Math.abs(p-x)<22))continue;
      if(river(x,55)||x>6300&&x<6840&&side<0||x>12680||x>11000&&x<12100)continue;
      links.push({x,z,end,min:Math.min(z,end),max:Math.max(z,end),zone:i});
      junctions.push({x,side,w:2.45,minor:true});
    }
    for(let x=x0+981;x<=x0+1090;x+=5)junctions.push({x:wrap(x),side,w,merge:true});
    road(t=>{
      const s=t*(depth-R+R*Math.PI/2+1075-R);
      let u,v;
      if(s<depth-R){u=0;v=s}
      else if(s<depth-R+R*Math.PI/2){
        const a=(s-depth+R)/R;
        u=R*(1-Math.cos(a));v=depth-R+R*Math.sin(a);
      }else{
        u=R+s-(depth-R+R*Math.PI/2);
        const a=Math.max(0,(u-700)/375);
        v=depth*(1-a*a*(3-2*a));
      }
      return [x0+u,axis(x0)+side*v+(axis(x0+u)-axis(x0))*Math.min(1,u/150)];
    },depth+1150,w,i+(side<0?0:12));
  }
  for(const j of links)road(t=>[j.x,j.z+(j.end-j.z)*t],j.max-j.min,2.45,j.zone);
  road(t=>[start+P*t,axis(start+P*t)],P,6,-1,true);
  owner=null;
  paint.forEach(draw=>draw());paint.length=0;paving.clear();
  // Driveway and building reservations use oriented rectangles, including around the seam.
  function fits(w,d,edge){
    const [raw,,z]=point(0,0,edge+d/2),x=wrap(raw);
    return !cells(occupied,x,z,Math.hypot(w,d)/2,list=>list.some(o=>{
      const a=x-o.a,b=z-o.b,co=Math.abs(C*o.c+S*o.s),si=Math.abs(C*o.s-S*o.c);
      return Math.abs(a*C+b*S)<w/2+co*o.w+si*o.d&&Math.abs(b*C-a*S)<d/2+co*o.d+si*o.w&&
        Math.abs(a*o.c+b*o.s)<o.w+(co*w+si*d)/2&&Math.abs(b*o.c-a*o.s)<o.d+(co*d+si*w)/2;
    }));
  }
  const green=[0x507643,0x457342,0x63883e,0x325d42,0x709546];
  const trees=[];
  function tree(x,z,h=5){
    const [u,,v]=point(x,0,z);
    if(shade){
      shade.beginPath();shade.ellipse(u-.34*h,v-.68*h,h*.39,h*.44,0,0,2*Math.PI);shade.fill();
    }
    trees.push([u,.04,v,h]);record(x,z,.32,.32);
  }
  // Shared mesh batches, no separate objects or light sources per parked vehicle.
  function car(x,z){
    const kind=pick(['saloon','saloon','compact','wagon','van','kei']);
    const van=kind==='van'||kind==='kei',small=kind==='kei'||kind==='compact';
    const paint=pick([0xe6e7e1,0xf2f0e7,0xbac0c4,0xbfc1bb,0x6b7883,0x313d54,0x803637,0x31373b,0x3f625d,0x9cafba]);
    const base=[X,Z,Math.atan2(S,C)],origin=point(x,0,z);
    frame(origin[0],origin[2],base[2]+(rand()<.34?Math.PI:0));
    const w=kind==='kei'?.735:small ? .81:.875, l=kind==='kei'?1.68:small?1.92:2.23;
    const belt=van?1.09:.93,H=van?1.91:small?1.54:1.49;
    const nose=van?-.79:-.59,tail=kind==='saloon'?.67:.93;
    const f=nose*l,b=tail*l,F=f+(van ? .33:.7),B=b-(kind==='saloon'?.54:.24);
    const dark=0x26292b,trim=0x4c5253;
    box(0,.32,0,2*w,belt-.32,2*l,paint);
    box(0,.245,0,w*1.91,.13,2*l-.18,dark);
    box(0,H-.035,(F+B)/2,1.69*w,.084,B-F,paint);
    for(const sign of [-1,1]){
      const side=(y,u)=>point(sign*(y===H ? .83:.98)*w,y,u);
      face(side(belt,f),side(belt,b),side(H,B),side(H,F),0x344555);
      for(const [u,v] of [[f,F],[.17,.17],[b,B]]){
        face(side(belt,u-.055),side(belt,u+.055),side(H,v+.055),side(H,v-.055),u===.17?dark:paint);
      }
      box(sign*(w+.052),belt+.04,f+.28,.19,.13,.175,paint);
      box(sign*w,belt-.14,.02,.025,.042,.19,trim);
      const low=sign<0?f:b,high=sign<0?F:B;
      face(point(-.98*w,belt,low),point(.98*w,belt,low),point(.83*w,H,high),point(-.83*w,H,high),sign<0?0x506675:0x394855);
      box(0,.38,sign*l,w*1.95,.145,.09,trim);
      front(0,.58,sign*(l+.01),w*.91,.19,sign<0?dark:paint);
      front(0,.415,sign*(l+.057),.39,.18,kind==='kei'?0xe9b738:0xe9e9df);
      for(const j of [-1,1]){
        front(j*w*.7,belt-.25,sign*(l+.018),w*.5,.165,sign<0?0xdee5e5:0xb32b29);
        front(j*w*.88,belt-.25,sign*(l+.022),.077,.118,0xe59933);
        const zc=j*l*.62;
        for(let i=0;i<10;i++){
          const rim=(k,r,dx)=>point(sign*(w+dx),.405+r*Math.sin(k*Math.PI/5),zc+r*Math.cos(k*Math.PI/5));
          const p=rim(i,.298,.028),q=rim(i+1,.298,.028);
          face(p,q,rim(i+1,.165,.029),rim(i,.165,.029),0x202124);
          face(p,q,rim(i+1,.298,-.14),rim(i,.298,-.14),0x222527);
          const mid=rim(i,0,.033);
          face(rim(i,.165,.03),rim(i+1,.165,.03),mid,mid,i%2?0xb4b6ba:0x808589);
        }
      }
    }
    record(0,0,2*w,2*l+.08);
    frame(...base);
  }
  function roof(x,y,z,w,d,rise,col){
    const a=point(x-w/2,y,z-d/2),b=point(x+w/2,y,z-d/2),c=point(x+w/2,y,z+d/2),e=point(x-w/2,y,z+d/2);
    const l=point(x-w/2,y+rise,z),r=point(x+w/2,y+rise,z);
    face(a,l,r,b,col);face(l,e,c,r,col);
    face(e,l,a,a,col);face(b,r,c,c,col);
  }
  // Keep the pitched houses, car bays and perimeter walls from nihon-town's cHouse layout.
  function house(w,d,style){
    const [wall,top]=[[pick(walls),pick(roofs)],[0xf5e4c8,0x96503c],[0xe3e3de,0x575c61],
      [0xa09589,0x413f3d],[0xafaa95,0x464a50],[0x908671,0x614b40]][style];
    const hw=Math.min(w-4.5,10.8),hd=Math.min(d-7,10),x=1.55,z=5.7;
    const old=style>=4,empty=style===5,H=old&&rand()<.5?3.4:6.1;
    flat(0,d/2,w,d,.067,old?0x83915d:0xb1b0a6);
    box(x,.08,z+hd/2,hw,H,hd,wall);record(x,z+hd/2,hw,hd);
    box(x,.08,z+hd/2,hw+.06,.42,hd+.06,0x888783);
    if(style===2||style===3){
      box(x,H,z+hd/2,hw+.35,.37,hd+.38,top);
      box(x+hw*.22,3.2,z-.48,hw*.49,3.1,1.25,style===2?0x858583:0xe5d9c3);
    }else{
      roof(x,H,z+hd/2,hw+1,hd+1,old?1.5:2.3,top);
      if(style===1)roof(x,3,z-.3,3,2,1.2,top);
      if(old)box(x,2.83,z-.25,hw+.5,.2,1.2,top);
    }
    for(let i=0;i<(H>5?2:1);i++){
      for(const side of [-1,1]){
        const u=x+side*hw*.29,f=z-(i&&side===1&&(style===2||style===3)?1.13:.04);
        front(u,.92+i*2.98,f,hw*.235,1.35,glass);
        front(u,.96+i*2.98,f-.03,hw*.22,1.26,empty?0x77736a:0xadbcc1,empty?60:rand()<.14?63:-1);
        front(u,.96+i*2.98,f-.048,.06,1.26,grey);
        if(empty)for(let j=0;j<2;j++)box(u,1.1+j*.68+i*2.98,f-.09,hw*.25,.15,.06,0x66513e);
      }
      for(const u of [-1,1])box(x+u*hw/2,1.2+i*3,z+hd*.6,.05,1.05,1.6,glass);
    }
    front(x,.12,z-.03,1.12,2.38,0x765841,62);
    box(x,2.56,z-.35,1.8,.13,.83,top);
    if(!old&&style!==2&&rand()<.6)box(x+1.8,3.15,z-.52,hw*.56,.78,.94,wall);
    const drive=-w/2+1.85;
    flat(x,z-.23,hw+.37,.9,.082,0x7d817a);
    flat(drive,3.1,3.3,5.8,.09,0xc0bfb7);
    if(!empty&&rand()<.59)car(drive,3.05);
    for(const [a,b] of [[-w/2+3.6,x-.78],[x+.78,w/2]]){
      if(b-a<.25)continue;
      box((a+b)/2,.09,.32,b-a,1,.29,old?0x77766f:0xb3aca1);record((a+b)/2,.32,b-a,.3);
      if(rand()<.65)box((a+b)/2,1.02,.43,b-a,.4,.59,pick(green));
    }
    const masonry=old?0x77766f:0xb3aca1;
    for(const side of [-1,1]){
      const u=side*(w/2-.09);
      box(u,.07,d/2,.18,old?1.22:.93,d-.25,masonry);record(u,d/2,.18,d-.25);
    }
    box(0,.07,d-.14,w,1.12,.18,masonry);record(0,d-.14,w,.18);
    if(empty||rand()<.55)tree(w/2-1.25,2.3,empty?5.4:3.3);
    if(empty)for(let i=0;i<10;i++)box(rand()*w-w/2,.08,1+rand()*3,.64,.3+rand()*.52,.68,pick(green));
  }

  const usedNames=new Map();
  function signFor(id){
    if(id<3)return 16+id;
    const names=chains[id];
    let cursor=usedNames.get(id)??Math.floor(rand()*names.length);
    usedNames.set(id,cursor+1);
    return 64+signs.indexOf(names[cursor%names.length]);
  }
  function store(w,d,id){
    const sign=w===47&&id===3?28:signFor(id),variant=(sign-64)%4;
    const industrial=id===12||id===13,small=id<3;
    const depth=small?10:industrial?d*.57:d*.48;
    const f=d-depth-1,bw=w-(small?5:3.4),h=small?4.5:industrial?8:id===4?6.4:5;
    const accent=sign===28?0x87442c:small?[0x159657,0x166aa3,0xe1772a,0x9e4036,0x287859,0xbc3031,0x4c999b,0x52757c,0x448b59][id]:signColour(sign-64);
    flat(0,d/2,w,d,.072,0x78797a);
    box(0,.1,f+depth/2,bw,h,depth,industrial?0xadb6ba:pick(walls));
    record(0,f+depth/2,bw,depth);
    box(0,h,f+depth/2,bw+.42,.31,depth+.4,grey);
    // Paired vending machines from the original convenience forecourt.
    if(small)for(let i=0;i<2;i++){
      const u=-bw/2-1.1-i*1.2;
      box(u,.15,f+.6,1,1.8,.8,i?0xc23b2e:0xd8dfe6);
      front(u,1,f+.19,.8,.8,white,63);
      for(let row=0;row<3;row++)for(let can=0;can<6;can++)
        front(u-.32+.13*can,1.09+row*.24,f+.17,.092,.15,[0x255594,0xc62b26,0xe1c268][(row+can)%3]);
      front(u,.43,f+.17,.64,.17,glass);record(u,f+.6,1,.8);
    }
    if(id===3){
      if(variant===0||variant===2)roof(0,h+.22,f+depth/2,bw+.8,depth+.9,variant===0?2.5:1.35,accent);
      if(variant===1)box(-bw*.29,h,f+3,6,2.7,6,accent);
      if(variant===3)for(let b=-1;b<=1;b++)box(b*7,3.3,f-.65,6.85,.32,1.5,accent);
    }
    const n=Math.floor(bw/(industrial?5.7:5));
    for(let j=0;j<n;j++){
      const x=(j+.5-n/2)*bw/n;
      if(industrial){
        front(x,.15,f-.06,4.3,4.7,j%3?white:0x454950,j%3?60:-1);
        box(x,5.45,f-.04,3.5,.88,.11,glass);
        if(j%3===0&&id===13){
          box(x,.78,f-4.2,2.6,3,7.6,0xe0dfd9);box(x,.48,f-8.9,2.5,2.6,2,accent);
          front(x,1.77,f-9.92,2.25,1,glass);
          for(let k=0;k<3;k++)box(x,.1,f-2-3*k,2.72,.85,.78,0x24282b);
          record(x,f-5,2.7,10);
        }
        if(id===12&&!j)car(x,f-2.8);
      }else{
        front(x,.31,f-.04,bw/n-.16,h-1.76,id===5?0xb7def2:white,id);
        box(x-bw/n*.5,.1,f-.08,.15,h-.6,.15,white);
      }
    }
    box(0,h-1.31,f-.28,bw+.32,1.18,.62,accent);
    front(0,h-1.3,f-.61,small?bw:Math.min(id===3?8.5:11,bw*.72),1.16,white,sign);
    if(industrial){
      box(0,5.04,f-1.44,bw,.25,3,grey);
      for(let k=0;k<3;k++)box(k*3-3,h+.2,f+5,2,1.1,2,0x939797);
    }else{
      for(let x=-bw/2+1;x<bw/2-2;x+=2.75){
        flat(x,f-3.45,.095,5,.09,white);
        if((id===5||rand()<.43)&&Math.abs(x+1.37)>2)car(x+1.37,f-3.5);
      }
      const u=(small||rand()<.5?1:-1)*(w/2-1.24);
      box(u,0,1.8,.23,6.3,.23,0x868990);record(u,1.8,.25,.25);
      box(u,5.7,1.8,.36,1.52,2.7,accent);
      for(const dir of [-1,1]){
        const [a,,b]=point(u+dir*.19,0,1.8);
        const save=[X,Z,Math.atan2(S,C)];frame(a,b,save[2]+dir*Math.PI/2);
        front(0,5.74,0,2.62,1.44,white,sign);frame(...save);
      }
    }
  }
  function building(w,d,type){
    const office=type==='office'||type==='tower',mall=type==='mixed',hospital=type==='hospital',estate=type==='estate';
    const levels=type==='tower'?pick([14,17,20]):estate?pick([8,10,11]):hospital?6:office?pick([5,7,8]):type==='apt'?pick([2,3]):pick([4,5,6]);
    const col=hospital?0xf2f2e9:office?pick([0x97adbc,0xd4dadc,0x78828b]):pick(walls);
    const f=hospital?9:estate?6:office?4:2.65+rand()*2,bw=w-2.8,bd=d-f-1.4,h=levels*3.18;
    flat(0,d/2,w,d,.067,estate?0x839564:0xaaa9a6);
    flat(0,f-.36,bw+.65,1.04,.085,0x767778);
    box(0,.08,f+bd/2,bw,h,bd,col);record(0,f+bd/2,bw,bd);
    box(0,h,f+bd/2,bw+.33,.41,bd+.33,grey);
    box(-bw*.18,h+.35,f+bd*.6,bw*.36,2.1,bd*.44,col);
    const n=Math.max(2,Math.floor(bw/(office?4.8:4.15)));
    const shop=mall?tenant:hospital?7:6;
    for(let k=0;k<levels;k++){
      const y=.1+k*3.18;
      for(let j=0;j<n;j++){
        const x=(j+.5-n/2)*bw/n,door=j===Math.floor(n/2);
        if(!k&&(mall||hospital||office||door)){
          front(x,y,f-.045,bw/n-.18,2.73,white,mall||hospital?shop:14);
        }else if(!k&&Math.abs(x)<5)continue;
        else front(x,y,f-.045,bw/n-.02,3.16,col,(office?48:32)+Math.floor(rand()*(office?12:16)));
      }
      if(k&&office){
        box(0,y-.09,f-.08,bw+.07,.15,.26,0x646f79);
      }
      if(k&&!office&&!hospital&&(estate||type==='apt'||k%3!==0)){
        // External gallery and stair tower from the original cApartment.
        box(0,y,f-.56,bw,.16,1.18,0xc2c2bb);
        box(0,y+.13,f-1.1,bw,.88,.12,estate?0xe6e6dc:0x929799);
      }
      for(const side of [-1,1]){
        box(side*bw/2,y+1.04,f+bd*.54,.065,1.17,office?bd*.79:2.2,glass);
      }
    }
    if(mall||hospital)front(0,2.45,f-.09,Math.min(10,bw),.87,white,signFor(shop));
    if(hospital){
      front(0,h-3.8,f-.08,3.5,3.5,white,61);
      box(0,3.4,f-2.5,14,.35,5,0x7f9caa);
      for(const side of [-1,1])box(side*6,0,f-4.7,.32,3.5,.32,white);
    }else if(!office&&!mall){
      box(-bw*.33,.1,f-.79,2.1,h+.52,1.6,col);record(-bw*.33,f-.79,2.1,1.6);
      front(-bw*.33,.15,f-1.61,1.38,2.24,glass);
    }
    if(estate||office)for(const side of [-1,1])tree(side*(bw/2-1),1.6,6.2);
  }
  function park(w,d,temple){
    flat(0,d/2,w,d,.071,temple?0xb2a997:0x809654);
    flat(0,d/2,3.5,d,.082,0xbeb29e);
    for(let j=0;j<9;j++)tree((j%2?1:-1)*(w/2-2-rand()*3),2+j*d/11,6+rand()*5);
    if(temple){
      const z=d*.63;
      box(0,.1,z,16,1.1,11,0x938d84);box(0,1.2,z,14,4.6,9,0xcdbda2);record(0,z,16,11);
      front(0,1.3,z-4.55,10,3.9,white,62);
      for(let j=-3;j<=3;j++)box(j*2.35,1,z-5,.34,5,.35,0x683f32);
      for(let j=0;j<4;j++)box(0,.1+j*.25,z-6.5+j*.35,5,.26,1,0x918e8a);
      for(let j=0;j<2;j++){
        box(0,5.56+j*1.23,z,19-j*3,.39,13-j*2,0x484846);
        roof(0,5.92+j*1.23,z,19-j*3,13-j*2,2.8,0x454748);
      }
      for(const a of [-2,2]){box(a,0,2,.41,3.8,.45,0x694231);record(a,2,.41,.45)}
      roof(0,3.6,2,6.7,3,1.4,0x43464b);
      box(4,0,2,.66,2.7,.6,0x8f8c84);
    }else{
      flat(0,d*.55,w,2,.089,0xbeb29e);
      for(const x of [-7,7]){
        box(x,.32,5,3,.17,.61,0x825a42);box(x,.46,5.3,3,.61,.12,0x825a42);
        for(const u of [-1,1])box(x+u,0,5,.15,.41,.51,grey);
      }
      for(let i=0;i<6;i++)tree((rand()-.5)*w*.6,d*.63+rand()*5,7+rand()*4);
    }
  }
  function fuel(w,d){
    flat(0,d/2,w,d,.074,0xb8b8b1);
    box(0,.08,d-4,w-2,4,7,white);record(0,d-4,w-2,7);
    front(0,.32,d-7.54,13,2.7,white,5);
    box(0,5.24,9,w-3,.6,15,0xd45024);box(0,5.1,9,w-3,.16,15,white);
    for(const x of [-7,0,7]){
      box(x,0,9,.52,5.2,.52,white);box(x,.12,8,.86,1.61,.91,0xc9412b);
      front(x,.86,7.53,.66,.48,glass);record(x,8.5,1,2);
    }
  }

  function precinct(w,d){
    const bw=w-5,f=10;
    flat(0,d/2,w,d,.073,0x929495);
    box(0,.08,f+8,bw,12.7,16,0xb5aa9e);record(0,f+8,bw,16);
    box(0,12.75,f+8,bw+.5,.51,16.5,grey);
    for(let j=0;j<4;j++)for(let i=-3;i<=3;i++)
      front(i*4,j*3.14+.15,f-.05,3.96,3.12,0xd6cdc2,j===0&&!i?14:49);
    box(0,3.05,f-1.4,8,.36,3.1,0x424a54);
    front(0,3.41,f-.08,5.5,1.55,white,31);
    for(const x of [-3.7,3.7]){
      box(x,0,f-2.8,.2,3.22,.22,grey);
      front(x,2.53,f-2.93,.28,.37,0xef2222,63);
    }
    for(const x of [-11,-8,9]){
      box(x,.3,5,1.84,.45,4.42,0x24262b);box(x,.75,5,1.84,.34,4.42,white);
      box(x,1.09,5,1.56,.54,2.77,glass);box(x,1.63,5,1.63,.1,2.84,white);
      box(x,1.74,5,1.2,.17,.32,0xad1520);record(x,5,1.85,4.42);
      for(const u of [-.65,.65])front(x+u,.78,2.78,.47,.16,white);
    }
    box(7,12.9,18,.15,7,.15,grey);
    for(let y=15;y<=19;y++)box(7,y,18,1,.08,.08,grey);
  }
  function opening(x,side){
    if(river(x,32)||port(x)&&side<0)return 'water';
    return side<0&&x>6330&&x<6800?'green':x>12740&&x<13840?'farm':'';
  }
  // A long public garden adjoining the avenue and cultivated plots at the fringe.
  for(const side of [-1,1])for(const [begin,end] of [[6330,6800],[12740,13840]]){
    if(!opening(begin+1,side))continue;
    for(let x=begin+10;x<end-10;x+=20){
      const field=begin>10000;
      if(river(x,25)||field&&side>0&&Math.abs(x-13050)<45)continue;
      frame(x,axis(x),Math.atan2(axis(x+1)-axis(x-1),2)+(side<0?Math.PI:0));
      const deep=field?84:92;
      if(!fits(17,deep,12))continue;
      record(0,12+deep/2,17,deep,occupied);
      if(field){
        flat(0,54,19.8,83,.072,pick([0x97afa1,0x98b9b0,0x849849,0xadb461]));
        for(let j=-8;j<=8;j+=2)flat(j,54,1.34,81,.1,pick([0x718840,0x738a38,0x728449]));
        if(x%180===150){
          box(0,0,48,11,3.6,10,0xb9b5a9);roof(0,3.6,48,12,11,1.5,pick([0x804635,0x486482,0x69695c]));
          box(6,0,35,4,2.45,3.2,0x80796a);box(6,2.45,35,4.5,.16,3.6,0x864633);record(6,35,4,3.2);
          front(0,.12,42.95,6,3.18,white,60);record(0,48,11,10);
        }

      }else{
        flat(0,58,20,91,.07,0x83975f);
        flat(0,19,20.4,3.4,.102,0xc1ad90);
        for(const z of [12,24,72,88])for(const u of [-5,5])tree(u,z,7+rand()*5);
        if((x-begin)%100!==50){

          box(0,.18,11,18,.86,1.22,0x3c6c39);
          box(0,.45,16.8,3,.17,.8,0x81583c);box(0,.59,16.5,3,.6,.14,0x81583c);
        }else{
          flat(0,34,3.4,50,.112,0xb6a78f);
          for(const a of [-3,3])box(a,0,10,1,1.4,1,0x827e76);
        }
      }
    }
  }
  const districts=[
    ['mixed','shop','apt','house','restaurant','flat'],
    ['house','house','apt','house','clinic','park'],
    ['old','old','shop','temple','apt','house'],
    ['flat','mixed','apt','clinic','flat','food'],
    ['office','office','mixed','office','shop','hospital'],
    ['park','house','clinic','restaurant','flat','park'],
    ['estate','estate','park','estate','food','mixed'],
    ['fuel','food','dealer','restaurant','shop','drug'],
    ['works','works','apt','depot','old','works'],
    ['depot','depot','works','fuel','depot','shop'],
    ['dealer','food','restaurant','drug','works','shop'],
    ['house','apt','mixed','old','house','flat']
  ];
  const sizes={police:[35,28],yard:[23,19],shed:[27,21],estate:[47,25],house:[15,17],old:[14,17],tower:[36,32],office:[24,23],mixed:[20,19],flat:[23,20],apt:[19,15],
    shop:[28,23],restaurant:[33,25],food:[42,31],dealer:[35,27],drug:[31,25],clinic:[24,21],hospital:[41,31],
    depot:[48,34],works:[28,23],fuel:[32,24],park:[42,35],temple:[34,30]};
  const ids={restaurant:3,food:4,dealer:5,clinic:6,drug:8,works:12,depot:13};
  // Enforce separation using the actual business, even inside mixed-use buildings.
  const outlets=new Map(),lastSide=new Map();
  let tenant=9,brand=1;
  function category(type){
    if(type==='mixed')return ({9:'baker',10:'hair',11:'restaurant',14:'bank',15:'restaurant'})[tenant];
    if(type==='hospital')return 'clinic';
    if(type==='police')return 'police';
    return type in ids||type==='shop'||type==='fuel'||type==='temple'?type:null;
  }
  function allowed(key,x,z,side){
    if(!key)return true;
    const radius=({police:1400,shop:255,restaurant:180,food:230,fuel:280,clinic:190,drug:220,temple:370,depot:82,works:90})[key]||120;
    if(lastSide.get(key)===side&&rand()<.88)return false;
    return !(outlets.get(key)||[]).some(([u,v])=>{
      const dx=Math.abs(x-u);
      return Math.hypot(Math.min(dx,P-dx),z-v)<radius;
    });
  }
  function note(key,x,z,side){
    if(!key)return;
    if(!outlets.has(key))outlets.set(key,[]);
    outlets.get(key).push([wrap(x),z]);lastSide.set(key,side);
  }
  note('shop',-5,10,1);
  function lot(type,w,d,zone){
    if(type==='police')precinct(w,d);
    else if(type==='house'||type==='old')house(w,d,type==='old'?(rand()<.18?5:4):rand()*4|0);
    else if(type==='temple'||type==='park')park(w,d,type==='temple');
    else if(type==='yard'){
      flat(0,d/2,w,d,.078,0x85827c);
      for(let i=-3;i<=3;i++){
        flat(i*3-1.4,d-4,.11,5,.092,white);
        if(rand()<.62)car(i*3,d-4);
      }
      for(const k of [-1,1])tree(k*9,3,5);
    }else if(type==='shed'){
      box(0,.08,12,23,6.7,15,0xb7bcbe);record(0,12,23,15);
      roof(0,6.78,12,24,15.5,1.6,pick(roofs));
      for(const u of [-7,0,7])front(u,.15,4.46,5,4.4,white,60);
    }else if(type==='fuel')fuel(w,d);
    else if(type==='shop')store(w,d,brand++%3);
    else if(type in ids)store(w,d,ids[type]);
    else building(w,d,type);
  }
  const chunks=[];
  function flush(){
    for(const q of batches.values()){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(q.pos,3));
      g.setAttribute('color',new T.Float32BufferAttribute(q.rgb,3));
      if(q.uv.length)g.setAttribute('uv',new T.Float32BufferAttribute(q.uv,2));
      g.setIndex(q.idx);g.computeVertexNormals();g.computeBoundingSphere();
      const m=new T.Mesh(g,q.uv.length?atlas:plain);
      chunks.push(m);group.add(m);
    }
    batches.clear();
  }
  // A parking court facing the arterial at the original starting coordinates.
  frame(-5,10);record(0,12,31,24,occupied);store(30,24,0);
  // Isolated roadside diner with a wide parking apron.
  for(const x of [13050,13035,13065]){
    frame(x,axis(x),Math.atan2(axis(x+1)-axis(x-1),2));
    if(!fits(48,32,10))continue;
    const [u,,v]=point(0,0,10);
    frame(u,v,Math.atan2(S,C));record(0,16,48,32,occupied);
    store(47,32,3);
    box(-19,0,3,.28,6,.28,grey);record(-19,3,.3,.3);
    box(-19,4,3,6,2.6,.32,grey);front(-19,4,2.82,6,2.6,white,28);
    break;
  }
  const overpasses=[1430,4940,7410];
  for(const x of overpasses){
    frame(x,axis(x),Math.atan2(axis(x+1)-axis(x-1),2));
    const col=0x99b3b4;
    box(0,5.44,0,3.1,.55,20,col);
    for(const s of [-1,1]){
      box(s*1.46,5.98,0,.16,.27,20,col);
      box(s*1.46,7.05,0,.13,.1,20,col);
      for(let k=-10;k<=10;k++)box(s*1.46,6.23,k,.08,.85,.08,col);
      box(0,0,s*8,.83,5.5,.77,grey);record(0,s*8,.85,.8);
      for(let j=0;j<31;j++){
        const u=s*(1.5+j*.35),y=5.8-j*.185;
        box(u,y,s*8,.36,.21,2.1,0xa9aeab);
        for(const sign of [-1,1])box(u,y,s*8+sign,.36,1.13,.1,col);
      }
      record(s*6.8,s*8,11,2.1);
    }
  }
  for(const j of junctions){
    if(j.merge)continue;
    if(j.minor){
      frame(j.x,axis(j.x));
      // Keep the stop line on the approaching half of the narrow street.
      flat(-j.side*1.17,j.side*11,2.16,.34,.085,white);
      continue;
    }
    const x=j.x;
    frame(x,axis(x),Math.atan2(axis(x+1)-axis(x-1),2));
    for(const sign of [-1,1]){
      const u=sign*(j.w+3.6);
      for(let i=-5;i<=5;i++)flat(u,i*1.02,3.1,.46,.082,white);
      flat(u+sign*2.8,-sign*2.92,.35,5.1,.089,white);
      const x1=sign*(j.w+6.6),z1=sign*7.3;
      box(x1,0,z1,.2,6.43,.2,grey);record(x1,z1,.22,.22);
      box(x1,5.86,sign*5.1,.13,.14,4.45,grey);
      box(x1,5.18,sign*3.44,.42,.69,1.93,0x323c42);
      for(let k=-1;k<=1;k++)box(x1+sign*.21,5.31,sign*(3.44+k*.58),.14,.38,.38,k===-1?0x32dd9c:0x20272a);
    }
    frame(x,axis(x));
    // Flare the side street at the curb, keeping the radius inside the reserved corner.
    for(const side of [-1,1]){
      const bend=t=>point(side*(j.w+2.8-2.8*Math.sin(t)),.064,j.side*(8.8-2.8*Math.cos(t)));
      for(let k=0;k<6;k++){
        const a=bend(k*Math.PI/12),b=bend((k+1)*Math.PI/12);
        const o=point(side*j.w,.064,j.side*6);
        face(a,b,o,o,0x626567);
      }
    }
    for(let i=-j.w+.6;i<j.w;i+=1)flat(i,j.side*10,.48,2.8,.086,white);
    flat(j.side*j.w*.48,j.side*12.6,j.w*.9,.3,.09,white);
    box(-j.side*(j.w+2.2),0,j.side*7.6,.18,5.9,.18,grey);
    box(-j.side*2,5.5,j.side*7.6,j.w+.8,.13,.15,grey);
    box(0,4.79,j.side*7.6,1.86,.7,.32,0x353838);
    box(j.side*.57,4.93,j.side*7.79,.38,.4,.07,0xf23426);
  }
  // Advance direction signs on the left approaches to real T junctions.
  for(let i=0;i<12;i++){
    if(i===9)continue;
    const x=1200*i+15,z=axis(x),a=Math.atan2(axis(x+1)-axis(x-1),2);
    frame(x,z,a);
    box(0,0,-7.8,.24,7.25,.24,grey);record(0,-7.8,.25,.25);
    for(const y of [5.8,7.04])box(0,y,-5.65,.18,.16,4.6,grey);
    const [u,,v]=point(0,0,-4.45);
    frame(u,v,a-Math.PI/2);
    box(0,5.42,0,4.65,2.08,.18,0x7b8589);
    front(0,5.42,-.105,4.65,2.08,white,19+i);
  }
  // Roadside furniture, with wires following the bend and an open junction mouth.
  for(const rd of roads){
    const {main,distance,edge,at,zone,width}=rd;
    const poles=[];
    const u=width+.74,side=main?-1:1;
    if(distance>250)for(let s=19;s<distance-8;s+=31){
      for(const delta of [0,-4,4,-8,8,-12,12]){
        const t=s+delta;
        if(t<5||t>distance-4||poles.length&&t-poles.at(-1)<18)continue;
        frame(...at(t));
        if(river(X,12)||port(X)||X>12680&&X<13840)continue;
        if(main?junctions.some(j=>j.side===side&&Math.abs(j.x-X)<j.w+5)||overpasses.some(x=>Math.abs(x-X)<14)
          :access(X,Z)||Math.abs(Z-axis(X))<22||t>distance-155)continue;
        const [x,,z]=point(0,0,u*side);
        if(hit(blocks,wrap(x),z,.30))continue;
        poles.push(t);break;
      }
    }
    let prev=null;
    for(let i=0;i<poles.length;i++){
      const s=poles[i];
      if(i===0||s-poles[i-1]>68)prev=null;
      if(!prev&&(i+2>=poles.length||poles[i+1]-s>68||poles[i+2]-poles[i+1]>68))continue;
      frame(...at(s));
      box(0,0,u*side,.21,9,.21,0x818587);record(0,u*side,.24,.24);
      box(0,7.85,u*side,.14,.12,1.8,grey);
      if(main||width>4){
        lamps.push([X,Z,Math.atan2(S,C),side*(width-2.8)]);
        box(0,6.95,side*(u-1.12),.12,.12,2.33,grey);
        box(0,6.75,side*(u-2.25),.54,.23,.91,white);
        front(0,6.74,side*(u-2.25)-.47,.53,.18,white,63);
        front(0,6.74,side*(u-2.25)+.47,.53,.18,white,63);
      }
      const end=[-.58,0,.58].map(v=>point(0,7.98,u*side+v));
      if(main&&i===0&&distance-poles.at(-1)+s<68){
        const [x,z,a]=at(poles.at(-1));
        prev=[-.58,0,.58].map(v=>[x-P-Math.sin(a)*(u*side+v),7.98,z+Math.cos(a)*(u*side+v)]);
      }
      if(prev)end.forEach((target,j)=>{
        const start=prev[j];
        let a=start;
        for(let k=1;k<=6;k++){
          const t=k/6,b=[start[0]+(target[0]-start[0])*t,7.98-1.9*t*(1-t),start[2]+(target[2]-start[2])*t];
          face(a,b,[b[0],b[1]+.045,b[2]],[a[0],a[1]+.045,a[2]],0x333637);a=b;
        }
      });
      prev=end;
    }
    for(let s=12;s<distance;s+=12.5){
      frame(...at(s));
      if(river(X,18)||port(X)||access(X,Z)||X>12680&&X<13840){prev=null;continue}
      if(main?junctions.some(j=>Math.abs(j.x-X)<j.w+6)||overpasses.some(x=>Math.abs(x-X)<15):Math.abs(Z-axis(X))<22||s>distance-155)continue;
      if(main&&[1,4,5,6,11].includes(Math.floor(X/1200))||!main&&[1,5,6,11].includes(zone%12))
        for(const side of [-1,1])tree(0,side*(edge-.46),5.6+rand()*2.8);
    }
  }
  flush();
  // Reserve entire plots before construction, so corners and merge areas remain clear.
  for(const rd of [...roads].reverse()){
    const {at,main,edge,distance,zone}=rd;
    for(const side of [-1,1]){
      let s=main?1:13, count=0, previous=null;
      while(s<distance-9){
        const q=at(s),x=(q[0]+P)%P, district=main?Math.floor(x/1200):zone%12;
        if(river(x,48)||port(x)&&q[1]<axis(x)||x>12700&&x<13740&&(!main||x<13650)){s+=12;continue}
        if(main&&opening(x,side)){s+=8;continue}
        const t=x%1200,blend=t<165&&rand()<(165-t)/330?-1:t>1035&&rand()<(t-1035)/330?1:0;
        let type=pick(districts[(district+12+blend)%12]);
        if(!main){
          if(district===4)type=pick(['mixed','office','flat','apt']);
          if(district===1||district===11)type='house';
          if(district===2)type=count%10===4?'temple':'old';
          if(district===5)type=pick(['park','park','house','apt']);
          if(district===8||district===9)type=pick(['works','depot','depot']);
        }
        if(main&&x>=4860&&x<5190)type='tower';
        if(main&&x>230&&x<280)type='clinic';
        if(main&&x>760&&x<815)type='hospital';
        if(main&&side>0&&[0,3,7,10].includes(district)&&x%1200>465&&x%1200<540)type='police';
        if(x>9840&&x<12150){
          if(rand()<.34){s+=28;continue}
          type=pick(['shed','depot','yard','shed','works']);
        }
        if(x>=12150&&x<12480)type=pick(['shed','yard','old']);
        if(x>13740){
          const f=(x-13740)/660;
          if(rand()>.26+f){s+=19;continue}
          type=rand()<f*f?pick(districts[0]):pick(['old','house','house','shed']);
        }
        const direction=main?side:side*(zone<12?1:-1);
        let key;
        for(let attempt=0;attempt<8;attempt++){
          if(type==='mixed')tenant=pick([9,10,11,14,15]);
          key=category(type);
          if((!key||previous!==key)&&allowed(key,wrap(q[0]),q[1],direction))break;
          type=attempt>=5?(district===8||district===9?pick(['yard','shed']):pick(['apt','house','flat'])):pick(districts[district]);
        }
        let [w,d]=sizes[type];
        if(type==='house'||type==='old')w+=rand()*3-1;
        if(s+w>distance)break;
        const [u,v,a]=at(s+w/2);
        frame(u,v,a+(side<0?Math.PI:0));
        const margin=edge+.56;
        if(!fits(w,d,margin)){s+=4;continue}
        const origin=point(0,0,margin);
        frame(origin[0],origin[2],Math.atan2(S,C));
        record(0,d/2,w,d,occupied);
        previous=key;note(key,X,Z,direction);
        lot(type,w,d,district);count++;
        s+=w+1+rand()*2;
        if(count%60===0)flush();
      }
      if(distance>250)flush();
    }
  }
  flush();
  // Low-cost second and third rows. Real footprints keep intersections, bends and
  // branch roads clear; broad window bands stand in for individual rooms.
  for(const side of [-1,1])for(const distance of [49,79,108,139,174,211,245]){
    let built=0;
    for(let x=start+14;x<start+P-14;){
      const district=Math.floor((x+P)%P/1200);
      if(river(x,27)||side<0&&port(x)||x>12660&&x<13860||x>9800&&x<12480&&distance<170){x+=22;continue}
      if(opening(x,side)&&distance<110){x+=22;continue}
      const industrial=district===8||district===9||district===10,urban=[3,4,6].includes(district);
      const w=industrial?22+rand()*12:urban?14+rand()*14:9+rand()*8;
      const d=industrial?18:13;
      const z=axis(x)+side*(distance+rand()*5);
      const a=Math.atan2(axis(x+3)-axis(x-3),6)+(side<0?Math.PI:0);
      frame(x,z,a);
      if(!fits(w+1,d+1,-.5)){x+=7;continue}
      record(0,d/2,w,d,occupied);
      if(district===5&&rand()<.42){
        tree(0,5,10);tree(w*.34,8,7);
      }else{
        const floors=industrial?2:urban?4+Math.floor(rand()*6):rand()<.24?4:2;
        const h=floors*3.05,col=industrial?0xa2aab1:pick(walls);
        box(0,0,d/2,w,h,d,col);record(0,d/2,w,d);
        if(floors===2&&!industrial)roof(0,h,d/2,w+.64,d+.65,1.9,pick(roofs));
        else box(w*.21,h,d*.57,w*.33,1.8,5,grey);
        for(let j=0;j<floors;j++){
          const y=.98+j*3.05;
          const tint=rand()<.18?0x8a918d:0x475462;
          for(const end of [-.055,d+.055]){
            front(0,y,end,w*.68,1.14,tint);
            front(0,y,end+(end<0?-.02:.02),w*.11,1.16,col);
          }
          if(j%2===0)for(const k of [-1,1]){
            const u=k*(w/2+.04);
            face(point(u,y,3),point(u,y,d-3),point(u,y+1.2,d-3),point(u,y+1.2,3),tint);
          }
        }
        if(rand()<.29)tree(-w*.35,-.2,6+rand()*3);
      }
      x+=w+2+rand()*5;
      if(++built%150===0)flush();
    }
    flush();
  }

  // Continuous banks. Water sits below the deck and never covers the carriageway.
  for(let x=start;x<start+P;x+=4){
    frame(x+2,0);
    if(river(x+2))continue;
    const coast=port(x+2),bank=coast?axis(x+2)-8:-380;
    flat(0,(380+bank)/2,4.01,380-bank,0,coast?0x858782:0x83975f);
    if(coast)box(0,-3,bank+.5,4.02,3,1.4,0x848886);
  }
  for(const [l,r,sea] of [...rivers,[11040,11820,true]]){
    for(let x=l;x<r;x+=12){
      const w=Math.min(12,r-x);
      frame(x+w/2,0);
      flat(0,sea?-200:0,w+.02,sea?510:900,-2.16,sea?0x387995:0x54898c);
      for(let k=0;k<38;k++){
        const z=sea?-60-rand()*255:rand()*640-320;
        flat(0,z,w*rand(),.14+rand()*.32,-2.1,pick([0x81a9af,0x74a0ab,0x478692]));
      }
    }
    for(const x of [l,r]){
      frame(x,0);box(0,-3,sea?-190:0,1,3,sea?365:760,0x8d908c);
    }
  }
  for(const x of [11140,11560,11610]){
    frame(x,-143);
    box(0,-3,0,48,4,28,0x717b81);
    for(const side of [-1,1])box(side*7,1,0,1.6,26,2,0xad5038);
    box(0,26,0,48,1.7,2.2,0xbf593d);
    box(6,27,0,1.2,10,1.4,white);
    for(const u of [-22,21])face(point(u,27,0),point(u+1,27,0),point(6,37,0),point(5,37,0),grey);
    for(let i=-2;i<=2;i++)box(i*8,1,7,7.7,3+3*(i&1),4,pick([0x3e627b,0x934634,0xb2aaa0]));
  }
  frame(11350,-105);
  box(0,-2.3,0,69,4.5,13,0x283946);box(22,2,0,14,8,11,white);
  box(22,8.5,0,15,1,11.5,glass);box(25,10,0,3,4,4,0x9d402e);
  for(let j=-3;j<=1;j++)box(j*9,2,0,8.6,5,10,j%2?0x994936:0x456a80);
  for(let x=start;x<start+P;x+=150){
    frame(x+75,0);
    for(const side of [-1,1]){
      if(x>=10950&&x<11850&&side<0||river(x+75,80))continue;
      if(x<12000&&x>300)for(let j=0;j<9;j++)tree(j*16-64,side*(262+rand()*19),11+rand()*8);
      if(x<12300)for(let j=0;j<5;j++)box(j*30-60,0,side*(292+rand()*10),22,7+rand()*12,17,pick(walls));
      if(x>3350&&x<5800&&rand()<.45)
        for(let j=0;j<4;j++)box(j*31-54,0,side*227,27,40+rand()*61,30,0x8495a3);
    }
  }
  flush();
  // A continuous ridge beyond the playable corridor, including across the seam.
  // One shared canopy texture. Soft layers of broadleaf crowns, no tree instances.
  function canopyMap(){
    const cv=document.createElement('canvas'),w=cv.width=1024,h=cv.height=128;
    const ctx=cv.getContext('2d');
    let state=815;
    const noise=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
    const crown=(x,y,r,b)=>{
      ctx.fillStyle='rgb('+b+','+b+','+b+')';
      ctx.beginPath();ctx.ellipse(x,y,r,r*(.68+noise()*.56),0,0,Math.PI*2);ctx.fill();
    };
    ctx.fillStyle='#aaa';ctx.fillRect(0,16,w,h-16);
    for(let row=0;row<17;row++){
      const phase=noise()*6.28;
      for(let i=0;i<w;i+=5){
        const x=i+noise()*3,t=x*Math.PI*2/w;
        const y=10+row*8+(row?6:1.7)*Math.sin(t*6+phase)+noise()*3;
        const b=Math.floor(181-2*row+23*Math.sin(4*t+row*.4)+16*Math.cos(11*t-row*.8)+noise()*40);
        const size=4+noise()*4;
        for(const u of [x,x<w/2?x+w:x-w]){
          if(u < -12 || u>w+12)continue;
          crown(u,y+3,size+1,b-45);
          crown(u,y,size,b);
          crown(u-2,y-size*.54,size*.45,b+23);
        }
      }
    }
    const texture=new T.CanvasTexture(cv);
    texture.wrapS=T.RepeatWrapping;
    return texture;
  }
  const canopy=canopyMap(),hills=[],nightHill=new T.Color(0x222a31);
  for(const far of [false,true]){
    const day=new T.Color(far?0x708891:0x496a5d);
    const material=new T.MeshBasicMaterial({map:canopy,alphaTest:.45,color:day,
      side:T.DoubleSide,fog:false,toneMapped:false});
    hills.push({material,day});
    for(const side of [-1,1]){
      const pos=[],uv=[],idx=[];
      for(let x=11800;x<=14904;x+=8){
        const fade=T.MathUtils.smoothstep(x,11800,12380)*(1-T.MathUtils.smoothstep(x,14100,14900));
        const u=x+side*152+(far?358:0);
        const h=fade*(far?1.64:1)*(24+7*Math.sin(u*.008)+3.2*Math.sin(u*.015)+1.15*Math.cos(u*.024));
        const z=side*(far?435:299),i=pos.length/3;
        pos.push(x,-3,z,x,h+fade*1.6,z);
        const s=u/(far?621:474)+.07*Math.sin(u*.012);
        uv.push(s,0,s,1);
        if(i)idx.push(i-2,i,i+1,i-2,i+1,i-1);
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      g.setIndex(idx);g.computeBoundingSphere();
      const m=new T.Mesh(g,material);m.userData.ridge=true;
      chunks.push(m);group.add(m);
    }
  }
  // 木: 樹種ごとの絵(赤城山と共用)と、街路樹向きの丸い木(稚内のナナカマドと共用)。380 m ごとに分けて描く
  const groves=[],sun=new T.Vector3(-.47,.70,.53).normalize();
  const forest=Promise.all([loadArt('picture/akagi/trees.webp?v=11'),loadArt('picture/wakkanai/rowans.webp?v=1')]).then(arts=>{
    const groups=new Map(),used=new Map(),cells=[[0,1,4,7,8,10,6,5,11,3],[1,3,5,6,8,10,11,14]];
    for(const [x,y,z,h] of trees){
      const small=h<7||hash(x,z,1)<.25?1:0,list=cells[small];
      // となりの木と同じ絵にしない
      const near=new Set();for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)for(const o of used.get((Math.floor(x/16)+a)*4096+Math.floor(z/16)+b)||[])if(o[2]===small&&Math.hypot(o[0]-x,o[1]-z)<16)near.add(o[3]);
      let kind=list[0];for(let n=0;n<8;n++){kind=list[Math.floor(hash(x,z,20+n)*list.length)];if(!near.has(kind))break}
      const c=Math.floor(x/16)*4096+Math.floor(z/16);if(!used.has(c))used.set(c,[]);used.get(c).push([x,z,small,kind]);
      const key=Math.floor(x/380)*2+small;if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push({x,y:y-.04,z,size:h*.98/arts[small].box[kind][3],w:.9+hash(x,z,2)*.18,kind:kind+(hash(x,z,3)<.5?.5:0),tone:.92+hash(x,z,4)*.2,deep:0});
    }
    for(const [key,list] of groups){
      const g=artMesh(arts[key&1],sun,list.length,'neo-street-trees');list.forEach((t,i)=>g.set(i,t,t.size));g.done();
      const c=new T.Vector3();for(const t of list)c.add(new T.Vector3(t.x,4,t.z));c.divideScalar(list.length);
      g.mesh.boundingSphere=new T.Sphere(c,Math.max(...list.map(t=>Math.hypot(t.x-c.x,t.z-c.z)))+14);g.mesh.frustumCulled=true;
      groves.push(g.shape);chunks.push(g.mesh);group.add(g.mesh);
    }
  }).catch(e=>console.warn('[neo] trees',e));
  // 草地に短い草の株。ふちに多め。小道・建物・木の根元には生やさない
  const spots=[];
  for(const q of lawns)for(let n=Math.min(150,Math.ceil(q.w*q.d*4*.09));n>0;n--){
    const k=n*7.31,rim=hash(q.at[0],k,1)<.35,side=hash(q.at[2],k,2)<.5?-1:1;
    let a=(hash(q.at[0],k,3)*2-1)*q.w,b=(hash(q.at[2],k,4)*2-1)*q.d;if(rim){if(hash(q.at[0],k,5)<.5)a=side*(q.w-.15);else b=side*(q.d-.15)}
    const x=q.at[0]+a*q.C-b*q.S,z=q.at[2]+a*q.S+b*q.C;
    if((overs.get(Math.floor(x/24)*4096+Math.floor(z/24))||[]).some(o=>{const u=x-o.at[0],v=z-o.at[2];return o.y>q.y&&Math.abs(u*o.C+v*o.S)<o.w+.2&&Math.abs(v*o.C-u*o.S)<o.d+.2})||hit(blocks,wrap(x),z,.25))continue;
    const spot=[x,q.y-.02,z,hash(x,z,6)*3.14,.3+hash(x,z,7)*.4,.10+hash(x,z,8)*.17];spots.push(spot);
    if(x<start+120)spots.push([x+P,...spot.slice(1)]);else if(x>start+P-120)spots.push([x-P,...spot.slice(1)]);
  }
  // 歩道のすぐ外の細い草地(敷地との間)にも、まばらに
  for(const rd of roads)if(rd.main)for(let t=1;t<rd.distance-1;t+=.8)for(const side of [-1,1]){
    if(hash(t,side,31)>.42)continue;
    const [u,v,g]=rd.at(t),o=side*(rd.edge+.15+hash(t,side,32)*1.1),x=u-Math.sin(g)*o,z=v+Math.cos(g)*o;
    if((overs.get(Math.floor(x/24)*4096+Math.floor(z/24))||[]).some(q=>{const a=x-q.at[0],b=z-q.at[2];return Math.abs(a*q.C+b*q.S)<q.w+.15&&Math.abs(b*q.C-a*q.S)<q.d+.15}))continue;
    const m=wrap(x);if(hit(paving,m,z,2.6)||hit(blocks,m,z,.25)||river(m,8)||port(m))continue;
    spots.push([m,-.01,z,hash(m,z,6)*3.14,.3+hash(m,z,7)*.4,.10+hash(m,z,8)*.17]);
  }
  const tufts=grassTufts({spots,name:'neo-lawn-tufts',reach:75,night:30,cap:1600});group.add(tufts.mesh);
  // Soft pools on the pavement share one texture and one instanced draw.
  const cv=document.createElement('canvas');cv.width=cv.height=128;
  const ctx=cv.getContext('2d'),grad=ctx.createRadialGradient(64,64,0,64,64,64);
  grad.addColorStop(0,'#fff');grad.addColorStop(.46,'#ffffff87');grad.addColorStop(1,'#ffffff00');
  ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);
  const pools=new T.InstancedMesh(new T.PlaneGeometry(32,15).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:new T.CanvasTexture(cv),color:0xffe3a9,opacity:.44,
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:false}),lamps.length);
  const matrix=new T.Matrix4();
  pools.frustumCulled=false;group.add(pools);
  return {group,forest,
    isBlocked(x,z,r){
      const u=wrap(x);
      if(port(u)&&z<axis(u)-9)return true;
      if(river(u)&&!hit(occupied,u,z,.03))return true;
      return Math.abs(z)>255||hit(blocks,wrap(x),z,r);
    },
    update(camera,hidden,night,dt,dusk=night?1:0){
      for(const {material,day} of hills)material.color.copy(day).lerp(nightHill,T.MathUtils.clamp(dusk,0,1));
      daylight.value=night?0:1-dusk;
      fieldTime.value=Math.floor(performance.now()*.024)%256;
      atlas.emissiveIntensity=night ? .94 : 0;
      const p=camera.position;
      for(const v of groves)v.value=night?.35:1;
      const lap=p.x-wrap(p.x);tufts.update({x:p.x-lap,z:p.z},night);tufts.mesh.position.x=lap;if(hidden)tufts.mesh.visible=false;
      pools.visible=night&&!hidden;
      if(pools.visible){
        let n=0;
        for(const [x,z,a,v] of lamps){
          const u=x+P*Math.round((p.x-x)/P);
          if((u-p.x)**2+(z-p.z)**2>280**2)continue;
          matrix.makeRotationY(-a).setPosition(u-Math.sin(a)*v,.106,z+Math.cos(a)*v);
          pools.setMatrixAt(n++,matrix);
        }
        pools.count=n;pools.instanceMatrix.needsUpdate=true;
      }
      for(const m of chunks){
        const sphere=m.boundingSphere||m.geometry.boundingSphere;
        m.position.x=P*Math.round((p.x-sphere.center.x)/P);
        m.visible=hidden||m.userData.ridge||Math.hypot(p.x-sphere.center.x-m.position.x,p.z-sphere.center.z)<415+sphere.radius;
      }
    }
  };
}

