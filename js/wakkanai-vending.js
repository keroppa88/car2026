// 声問の浜の空き地に立つ、赤い飲み物の自動販売機。夜は商品の窓が光る。
import * as T from '../lib/three.module.js';

const X=1304.1,Z=-1439.5,YAW=.184,W=1.12,H=1.86,D=.76;   // 指定の赤い所の真ん中。正面は道のある南
const local=(u,v)=>[X+u*Math.cos(YAW)+v*Math.sin(YAW),Z-u*Math.sin(YAW)+v*Math.cos(YAW)];
export const glowAt=[...local(0,D/2+1),4.6];   // 夜、正面の草に光が届く所
// 電気の線(指定された線)。終わりの電柱は、機械の左うしろ
const line=[[1271.75,-1324.25],[1265,-1365.25],[1273.25,-1427.25],[1302,-1440.5]];
const [PX,PZ]=line[line.length-1];
const PU=(PX-X)*Math.cos(YAW)-(PZ-Z)*Math.sin(YAW),PV=(PX-X)*Math.sin(YAW)+(PZ-Z)*Math.cos(YAW);
export const vending={line};

// 正面の絵。lit は夜の光り方: 商品の後ろの白い面が明るく、手前の商品は暗めに残る
function front(){
  const make=()=>{const c=document.createElement('canvas');c.width=512;c.height=866;return c};
  const canvas=make(),lit=make(),c=canvas.getContext('2d'),g=lit.getContext('2d');
  const fill=(k,color,x,y,w,h)=>{k.fillStyle=color;k.fillRect(x,y,w,h)};
  fill(g,'#000',0,0,512,866);
  fill(c,'#cf1b24',0,0,512,866);
  fill(c,'#e9ecec',14,10,484,14);
  // 商品の窓: 上半分いっぱいの白
  fill(c,'#fbfcfc',22,30,468,384);fill(g,'#ffffff',22,30,468,384);
  const drinks=['#4a2016','#c8262b','#3a8f3f','#e07b22','#2b6fb8','#e9c23a','#7a4fa0','#8fb8c8','#2d2a28','#d8a878','#d64a7a','#4c9a86'];
  for(let row=0;row<3;row++){
    const base=146+row*122;
    for(let i=0;i<10;i++){
      const x=34+i*45,bottle=row===0?i<2:row===1?i<2||i>7:i<1,tall=bottle?96:62,color=drinks[(i*5+row*4+Math.floor(i/2))%12];
      const body=(k,tint,cap,label)=>{
        fill(k,tint,x,base-tall+(bottle?22:0),30,tall-(bottle?22:0));
        if(bottle){fill(k,tint,x+8,base-tall+8,14,16);fill(k,cap,x+9,base-tall,12,9)}
        else fill(k,cap,x+2,base-tall-3,26,4);
        fill(k,label,x+5,base-tall*.5,20,tall*.2);
      };
      body(c,color,'#dfe3e4','rgba(255,255,255,.62)');
      g.globalAlpha=.42;body(g,color,'#dfe3e4','rgba(255,255,255,.62)');g.globalAlpha=1;
    }
    fill(c,'#c3c9cc',22,base+4,468,20);fill(g,'#3c4144',22,base+4,468,20);
    fill(c,'#2f7fbd',30,base+5,452,6);fill(g,'#2a6fa6',30,base+5,452,6);
    for(let i=0;i<10;i++){fill(c,'#23272b',36+i*45,base+14,26,7);fill(g,i%4===3?'#c22b22':'#1d5fa8',44+i*45,base+15,10,5)}
  }
  // 下半分: 左の広告、右のお金を入れる所、取り出し口
  fill(c,'#b3141d',26,434,236,132);
  c.fillStyle='#fff';c.textAlign='center';c.textBaseline='middle';
  c.font='900 44px sans-serif';c.fillText('つめた〜い',144,482,212);
  c.font='700 26px sans-serif';c.fillText('お飲みもの',144,534,212);
  fill(c,'#1f2326',308,428,72,28);fill(g,'#d2281e',316,434,40,14);fill(c,'#e0382c',316,434,40,14);
  fill(c,'#3b4146',386,420,82,52);
  c.fillStyle='#aab0b3';c.beginPath();c.arc(442,446,16,0,7);c.fill();
  fill(c,'#8d9396',474,434,24,48);
  fill(c,'#55595c',312,482,58,48);fill(c,'#d5d8d9',326,498,30,14);
  fill(c,'#e8e9e4',392,486,66,14);
  fill(c,'#24272a',92,668,336,88);fill(c,'#5a6065',98,692,324,58);fill(c,'#9aa0a4',98,668,324,10);
  fill(c,'#e9f2ea',36,674,40,40);fill(c,'#2f8a4f',42,680,28,28);
  fill(c,'#8f8f92',454,664,42,30);
  fill(c,'#7f1016',0,836,512,30);fill(c,'#2a1012',96,822,320,14);
  return [canvas,lit].map(k=>{const t=new T.CanvasTexture(k);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t});
}

// 草を生やす所(指定された6つの形)
export const grassAreas=[
  [[1314.5,-1433],[1309.75,-1436.25],[1307.75,-1437.75],[1303.75,-1438.5],[1300,-1439.25],[1298.5,-1442.5],[1294.75,-1443.5],[1305.5,-1447.5],[1312.25,-1443.5],[1319.25,-1439.5],[1318.75,-1433.5]],
  [[1290.75,-1445],[1287,-1440.25],[1288.5,-1437.25],[1287,-1432.5],[1283,-1429.25],[1282.25,-1426],[1280.5,-1424.5],[1279.25,-1433.75],[1284.75,-1441],[1286.25,-1445]],
  [[1297.25,-1437.25],[1301.75,-1432],[1299,-1425.5],[1300.5,-1419],[1298,-1404.5],[1295.5,-1410],[1292.25,-1417.5],[1296.75,-1426.75],[1296.75,-1434.25]],
  [[1299.25,-1451.25],[1295.25,-1447.5],[1288.75,-1451],[1297.75,-1458]],
  [[1303,-1426.5],[1304,-1410.25],[1308.75,-1395.75],[1309.5,-1396],[1308.75,-1404.25],[1308.5,-1419.25]],
  [[1319.25,-1427.75],[1332.5,-1422.5],[1331,-1411],[1329.25,-1411.75],[1326.75,-1419],[1322.5,-1419]],
];
// その中に草の株を並べる [x, z, 背の高さの倍率]
export function vendingGrass(){
  let seed=771;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296),spots=[];
  const inside=(x,z,ring)=>{
    let hit=false;
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){
      const [a,b]=ring[i],[c,d]=ring[j];
      if((b>z)!==(d>z)&&x<a+(c-a)*(z-b)/(d-b))hit=!hit;
    }
    return hit;
  };
  for(const ring of grassAreas){
    const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);
    for(let x=Math.min(...xs);x<=Math.max(...xs);x+=.52)for(let z=Math.min(...zs);z<=Math.max(...zs);z+=.52){
      const a=x+(rnd()-.5)*.5,b=z+(rnd()-.5)*.5;
      if(!inside(a,b,ring)||rnd()<.2)continue;
      const c=Math.cos(YAW),s=Math.sin(YAW),u=(a-X)*c-(b-Z)*s,v=(a-X)*s+(b-Z)*c;
      if(u>-W/2-.12&&u<W/2+.12&&Math.abs(v)<D/2+.12)continue;   // 機械の下
      spots.push([a,b,.5+rnd()*.25]);
    }
  }
  return spots;
}

export function vendingMachine(root,height){
  const y=height(X,Z),group=new T.Group();
  group.position.set(X,y,Z);group.rotation.y=YAW;
  const box=(w,h,d,color,px,py,pz)=>{
    const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshLambertMaterial({color}));
    m.position.set(px,py,pz);group.add(m);return m;
  };
  box(W+.16,.4,1.1,0x9b9a93,0,-.18,.04);       // コンクリートの土台。地面から 2 cm だけ出る薄い板
  const foot=.02;
  box(W,H,D,0xc51f2a,0,foot+H/2,0);
  // 電柱に付いた電力計と開閉器の箱、そこから地面へ下りる管
  box(.28,.36,.17,0xd8d6c8,PU+.02,2.02,PV+.2);
  box(.17,.17,.04,0x3b4247,PU+.02,2.06,PV+.3);
  box(.3,.42,.18,0xb9b39c,PU,1.5,PV+.2);
  box(.05,1.3,.05,0x55595c,PU-.08,.66,PV+.14);
  // 電柱からの引き込み線。太い線で、機械の裏側の右下(裏から見て右)へ入る
  const EU=-W/2+.14,EV=-D/2,cable=new T.CatmullRomCurve3([[PU+.1,2.55,PV+.06],[PU+.55,1.5,PV+.3],[EU-.22,.62,EV-.42],[EU,.3,EV-.16],[EU,.27,EV+.02]].map(p=>new T.Vector3(...p)),false,'centripetal');
  group.add(new T.Mesh(new T.TubeGeometry(cable,28,.024,7),new T.MeshLambertMaterial({color:0x1d2023})));
  box(.13,.13,.05,0x2b2f32,EU,.27,EV-.02);

  const [map,lit]=front();
  const face=new T.MeshLambertMaterial({map,emissive:0xffffff,emissiveMap:lit,emissiveIntensity:0});
  const panel=new T.Mesh(new T.PlaneGeometry(W-.04,H-.04),face);
  panel.position.set(0,foot+H/2,D/2+.012);group.add(panel);
  // 前の地面に落ちる光
  const cv=document.createElement('canvas');cv.width=cv.height=128;
  const c=cv.getContext('2d'),img=c.createImageData(128,128);
  for(let y=0,p=0;y<128;y++)for(let x=0;x<128;x++){   // ふちに向かって 0 まで薄れる
    const d=Math.hypot((x-63.5)/62,(y-34)/(y<34?32:91)),a=Math.max(0,1-d);
    img.data[p++]=224;img.data[p++]=238;img.data[p++]=255;img.data[p++]=235*a*a*(1.4-.4*a);
  }
  c.putImageData(img,0,0);
  const pool=new T.PlaneGeometry(9,7,9,7).rotateX(-Math.PI/2).translate(0,0,D/2+3.5-1.7);
  const at=pool.attributes.position;
  for(let i=0;i<at.count;i++){
    const u=at.getX(i),v=at.getZ(i),[px,pz]=local(u,v);
    at.setY(i,height(px,pz)-y+.012);
  }
  const glow=new T.Mesh(pool,new T.MeshBasicMaterial({map:new T.CanvasTexture(cv),depthWrite:false,
    blending:T.AdditiveBlending,opacity:.42,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
  glow.visible=false;glow.renderOrder=.6;group.add(glow);   // 地面(.5)のあと、草(.7)より先に描く
  root.add(group);
  let was=null;
  return {
    blocked:(x,z,r=0)=>{
      if(Math.abs(x-X)>3+r||Math.abs(z-Z)>3+r)return false;
      const c=Math.cos(YAW),s=Math.sin(YAW),u=(x-X)*c-(z-Z)*s,v=(x-X)*s+(z-Z)*c;
      return u>-W/2-r&&u<W/2+r&&Math.abs(v)<D/2+r||Math.hypot(x-PX,z-PZ)<.2+r;
    },
    update(camera,night){
      group.visible=camera.position.distanceToSquared(group.position)<700**2;
      if(night===was)return;
      was=night;glow.visible=night;face.emissiveIntensity=night?1:0;
    },
  };
}
