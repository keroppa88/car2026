// 稚内の木(利用者の指示)
//   市街地の街路樹と、1 本だけで立つ木 = ナナカマド(もらった絵を切り抜いた 16 種類と、その縦横・幹の長さを変えたアレンジ 16 種類。tools/trees/rowans.py)。ふつう 3.5〜4.5 m。街路樹はどれもこの大きさで、根元が歩道の土に収まる細い株だけ。街路樹でない木はたまに 6 m まで。8 m の巨木は使わない。建物が間近(4.5 m 以内)の街路樹は 2.3〜2.9 m
//   公園などで密集している木、山際から 20 m まで = 赤城山と同じ木。背は元の 7 割、幹は細くせず横へ茂らせ、枝が低い所から出る絵だけを使う
//   下草(低木・ササ)は、川の土手と山の近くの緑地だけ
import { unlike, hash, lump } from './tree-art.js?v=5';
import { treeGrove } from './tree-grove.js?v=3';
import { grassTufts, picture, rnd, ink } from './grass-tufts.js?v=2';
import * as T from '../lib/three.module.js';

const SPACING=3.3;
// [lowest, highest] tree in metres, then the outline.
const areas=[
  // Both sides of the crematorium car park
  [[7,10],[[-479.75,3201.25],[-503.5,3237.75],[-495,3243.75],[-471.5,3206.5]]],
  [[7,10],[[-419.75,3241.5],[-444.25,3278.75],[-436.75,3283.75],[-412.5,3247]]],
  // Corner lawn
  [[5,7],[[-4177.25,-2068.75],[-4195.25,-2065.5],[-4197.75,-2064.75],[-4197.5,-2083],[-4201.5,-2083],[-4201,-2059.75],[-4176.5,-2064.5]]],
  // River banks
  [[7,11],[[-1665.75,596.75],[-1674.5,613],[-1687.75,627.75],[-1705.25,637.75],[-1727.5,645],[-1725.25,658.5],[-1692.25,645.75],[-1669.25,626],[-1656.75,605.5],[-1656,597.5]]],
  [[7,10],[[-1751.75,655.5],[-1770.5,661.25],[-1790.75,662.5],[-1807.25,667.5],[-1813.75,672.5],[-1826.5,678.25],[-1824.75,683.5],[-1810.5,680],[-1797,671],[-1778.25,670.25],[-1760.25,667.5],[-1750.5,663.75]]],
  [[5,8],[[-2672.25,446.75],[-2670.5,456],[-2664.5,464.25],[-2655,469.5],[-2638.75,477.25],[-2637.75,474],[-2649,468.25],[-2661,461.25],[-2666.25,457.25]]],
  [[5,8],[[-2653.75,427],[-2655,437.75],[-2653.5,444],[-2649,452.25],[-2641,459.5],[-2647.5,458],[-2656,451.5],[-2660.5,442],[-2659,434.25],[-2658.75,427.5]]],
  // Foot of the western hill
  [[7,10],[[-4604.25,-2185.25],[-4593.25,-2148],[-4556.75,-2155.75],[-4560.25,-2209.25],[-4551.5,-2196.25],[-4548.75,-2147.75],[-4598.25,-2138],[-4616,-2205.5]]],
  [[6,9],[[-4571.25,-2243.5],[-4569.5,-2261.25],[-4596.75,-2237.75]]],
  [[6,9],[[-5349.25,-3689],[-5345.25,-3691.5],[-5349.75,-3698.75],[-5350,-3717.75],[-5356,-3727.25],[-5356.25,-3703]]],
  [[6,9],[[-5357,-3659.75],[-5344.75,-3662.75],[-5361,-3696],[-5363.5,-3707.5],[-5362.25,-3729.75],[-5368.25,-3726.75],[-5370.75,-3703.25],[-5362,-3679.75]]],
  // Shrine
  [[8,12],[[-6340,-5187.25],[-6334.75,-5191.5],[-6356.25,-5218.25],[-6387,-5192.25],[-6378.5,-5183],[-6376,-5186],[-6380.75,-5192.25],[-6358,-5211.25]]],
  // 声問の浜の空き地のまわり
  [[4.5,7],[[1253.5,-1329.5],[1281,-1347],[1269.75,-1331.5],[1246.25,-1318.25]]],
  [[4.5,7],[[1300.25,-1346],[1317.75,-1366.5],[1313.5,-1342.5]]],
  [[4.5,7],[[1279,-1339],[1289.25,-1348],[1303.25,-1340.25]]],
  [[4.5,7],[[1335.75,-1371],[1357.25,-1353.75],[1371,-1370]]],
  // 大河原侯爵別邸のまわり(黄緑の線)。三つめが true: 道と建物をよける
  [[10,14],[[-5708.25,2455.75],[-5712.75,2449],[-5708.5,2445.5],[-5698.25,2444],[-5688.25,2442.25],[-5679.5,2431.25],[-5671.25,2423],[-5667,2414.25],[-5658.75,2414.25],[-5657,2424.75],[-5664.25,2429.75],[-5684.5,2449.25],[-5697,2451.5]],true],
  [[9,13],[[-5697.5,2480.75],[-5700,2476],[-5718.25,2470.25],[-5725,2463.5],[-5727.5,2455],[-5736.75,2448.5],[-5748.75,2441.5],[-5761.5,2437.25],[-5763,2445.25],[-5752.5,2455],[-5738.25,2465.5],[-5725.75,2479.5]],true],
  [[10,14],[[-5608.5,2429.25],[-5623.75,2433.5],[-5634.25,2432],[-5635.75,2435.5],[-5615,2440],[-5597.75,2431.75],[-5595,2402.5],[-5608.75,2384],[-5627.5,2385],[-5645,2365.5],[-5657.75,2332.25],[-5688.5,2311.75],[-5682,2329],[-5661,2341.5],[-5651.75,2377.75],[-5635.75,2390.25],[-5609.25,2396],[-5602.25,2408.5]],true],
  [[9,13],[[-5678.5,2348],[-5694.5,2338.75],[-5722,2328.75],[-5748.25,2323.25],[-5765.75,2348],[-5762.75,2366.5],[-5752,2361.25],[-5748.75,2348],[-5736.25,2333.25],[-5715.25,2341.25],[-5687,2349.5]],true],
  // 市街地の空き地 6 か所(黄緑の塗り、2026-12-31)。四つめが true: まばらに(間は 7 m 以上、ところどころ抜く)
  [[6.5,10],[[-2770.75,124.75],[-2770.75,145.5],[-2579,144.25],[-2576.25,124.75]],true,true],
  [[6.5,10],[[-2523,133],[-2534.75,164.5],[-2471.75,163.5]],true,true],
  [[6.5,10],[[-2352.25,155.75],[-2332.75,172.25],[-2243.25,173.25],[-2253,154.75],[-2270.5,147],[-2344.5,146.5]],true,true],
  [[6.5,10],[[-2214.5,140.25],[-2217,160.75],[-2185.25,157.5]],true,true],
  [[6.5,10],[[-2117,155.75],[-2048.25,156],[-2050,163.75],[-2128.25,161.5]],true,true],
  [[6.5,10],[[-2034.25,154.5],[-2028,143.5],[-1989.25,138.25],[-1981.5,108.25],[-1940,106.25],[-1930.25,138.5],[-1867,140.25],[-1866.5,173.25],[-1888,144.75],[-1928.25,152.75],[-1947.5,163],[-1960,142.75],[-2032.5,163.75]],true,true],
];

// 1 本ずつ場所の決まった木 [x, z, 高さ, 地面からの持ち上げ]。警察署の緑地と、標語の塔のわき。
const single=[[-3694.25,-35.9,5.4,0],[-3679.6,-32.95,5,0],[-3683.4,-26.95,5.6,0],[-3706,-45.6,6.2,0]];

// 木を大きくする所 [倍率, 形](塗ってもらった形のまま。2026-12-29): 声問の浜の空き地のまわり
const larger=[[1.4,[[1247,-1331.25],[1247.5,-1322.5],[1255.25,-1322.5],[1275.5,-1336],[1308.25,-1340],[1316.5,-1345.75],[1325.75,-1356.5],[1357,-1355.25],[1372,-1358.25],[1380.75,-1375.5],[1340.25,-1381.5],[1305.5,-1374.25],[1265.5,-1350.75]]],
  [1.4,[[1243,-1322.5],[1247.5,-1322.5],[1252,-1322.5],[1252,-1315],[1243,-1315]]]];   // そのすぐ外の 1 本

// 赤城山の絵のうち、低い所から枝分かれして茂る物: [ます, 割合](0・4 コナラ形, 6 クリ, 3・7・10 カエデ, 11 サワグルミ, 9 シラカンバ)
const LOW=[[10,20],[7,18],[0,16],[6,15],[4,12],[3,8],[11,6],[9,5]],LOW_ALL=LOW.reduce((n,c)=>n+c[1],0);
const lowKind=(x,z)=>{let r=hash(x,z,31)*LOW_ALL;for(const [c,w] of LOW)if((r-=w)<0)return c;return 10};
// 稚内駅の西の公園: 幹を根元から 1.5 m 伸ばす
const stationPark=(x,z)=>x>-4205&&x<-4152&&z>-2195&&z<-2055;
const SHORT=.70,flip=(x,z)=>hash(x,z,8)<.5?.5:0;

// ナナカマドの絵(16 からはアレンジ版): ふつうの大きさ / 大きめ(〜6 m)/ 街路樹(根元の幅が 30 cm までの株)
const COMMON=[0,1,2,3,4,5,6,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27],TALL=[7,28,29,30],STREET=[0,1,2,3,5,7,9,10,11,13,14,16,17,19,20,22,24,27,28,30];

// surveyed: x, z, height triples in decimetres for the larger drawn areas. Their
// spots were picked on open ground only, with crowns clear of roads, water and
// buildings. blocked skips any that a later building has covered.
export function groves(root,height,inside,surveyed,blocked,{parkArt,rowanArt,rowanArt2,sun,streets,taken,hillside,town,wild,hard,banks,sasa=[]}){
  let state=20261224;
  const random=()=>(state=Math.imul(16807,state)>>>0)/4294967296;
  const trees=[];
  for(const [[low,high],poly,avoid,sparse] of areas){
    const gap=sparse?7:SPACING;
    const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[1]);
    const x0=Math.min(...xs),z0=Math.min(...zs),w=Math.max(...xs)-x0,d=Math.max(...zs)-z0;
    const placed=[];
    // Trunks stay half a metre inside the outline.
    const within=(x,z)=>inside(x,z,poly)&&[[.5,0],[-.5,0],[0,.5],[0,-.5]].every(([a,b])=>inside(x+a,z+b,poly));
    for(let n=Math.ceil(w*d*4);n>0;n--){
      const x=x0+random()*w,z=z0+random()*d;
      if(!within(x,z)||placed.some(([a,b])=>(a-x)**2+(b-z)**2<gap**2))continue;
      placed.push([x,z]);
      if(avoid&&(blocked(x,z,1.5)||!streets.clear(x,z)))continue;
      if(sparse&&(hard(x,z)||hash(x,z,91)<.12+.40*lump(x,z,26,92)))continue;   // 固まりと空きを作る。舗装の上には生やさない
      trees.push([x,height(x,z)-.25,z,low+random()*(high-low),sparse]);
    }
  }
  for(let i=0;i<surveyed.length;i+=3){
    const x=surveyed[i]/10,z=surveyed[i+1]/10;
    if(!blocked(x,z,.4))trees.push([x,height(x,z)-.25,z,surveyed[i+2]/10]);
  }
  for(const [x,z,size,lift] of single)trees.push([x,height(x,z)-.2+lift,z,size]);
  // まわり 1 ますに仲間が少なければ「単独の木」
  const near=new Map(),key=(x,z)=>Math.floor(x/12)*65536+Math.floor(z/12);
  for(const t of trees){const k=key(t[0],t[2]);if(!near.has(k))near.set(k,[]);near.get(k).push(t)}
  const crowd=(x,z,r)=>{let n=0;for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(const t of near.get(key(x,z)+i*65536+j)||[])if((t[0]-x)**2+(t[2]-z)**2<r*r)n++;return n};
  const park=[],rowans=[];
  for(const [x,y,z,size] of trees){
    if(crowd(x,z,11)<=2&&town(x,z)&&!hillside(x,z))rowans.push({x,y:y+.17,z});
    else{const h=size*SHORT;park.push({x,y,z,h,kind:lowKind(x,z)+flip(x,z),w:1.14+hash(x,z,18)*.24,stem:stationPark(x,z)?1.5:0,lone:crowd(x,z,8),deep:Math.min(.35,Math.max(0,crowd(x,z,11)-6)*.03)})}
  }
  // 幹が見えるふちの木は、となりと同じ絵にしない
  unlike(park,{cells:LOW.map(c=>c[0]),twins:[[0,4]],away:t=>t.lone<5?0:99,edge:1,apart:15});
  for(const t of along(streets,taken,near,key))(t.hill?park:rowans).push(t);
  const spots=new Map();
  for(const t of rowans)dressRowan(t,spots);
  const low=rowans.concat(park.filter(t=>t.street)),pads=low.filter(t=>t.street);
  for(const t of park)if(t.street){t.h=t.tight?small(t.x,t.z):3.4+hash(t.x,t.z,3)*1.8;t.kind=lowKind(t.x,t.z)+flip(t.x,t.z);t.w=1.08+hash(t.x,t.z,18)*.2}
  for(const [k,poly] of larger)for(const t of park.concat(rowans))if(inside(t.x,t.z,poly))t.h*=k;
  const woods=treeGrove({art:parkArt,trees:park,sun,name:'wakkanai-trees',reach:300,night:120});
  const arranged=rowans.filter(t=>t.kind>=16);for(const t of arranged)t.kind-=16;
  const avenue=treeGrove({art:rowanArt,trees:rowans.filter(t=>!arranged.includes(t)),sun,name:'wakkanai-rowans',reach:300,night:120,tone:.88});
  const avenue2=treeGrove({art:rowanArt2,trees:arranged,sun,name:'wakkanai-rowans-b',reach:300,night:120,tone:.88});
  // 下草: 川の土手と、山の近くの緑地。かたまって生える
  const brush=[],grow=(x,z,tall)=>{
    if(!wild(x,z)||blocked(x,z,.7)||!streets.clear(x,z))return;
    const sasa=hash(x,z,51)<.62;brush.push({x,z,y:height(x,z)-.08,h:(sasa?.45+hash(x,z,52)*.55:.7+hash(x,z,52)*.9)*tall,kind:(sasa?14:12)+Math.floor(hash(x,z,53)*2)+flip(x,z),w:1.05+hash(x,z,54)*.35,deep:0});
  };
  for(const t of park)if(!t.street&&(banks.has(t.x,t.z)||hillside(t.x,t.z,300)))for(let n=0;n<2;n++){const a=hash(t.x,t.z,55+n)*6.28,d=1.2+hash(t.x,t.z,57+n)*4;if(hash(t.x,t.z,59+n)<.62)grow(t.x+Math.cos(a)*d,t.z+Math.sin(a)*d,1)}
  for(const [cx,cz] of banks.cells)for(let n=0;n<8;n++){const x=cx+(hash(cx,cz,n)-.5)*16,z=cz+(hash(cz,cx,n+20)-.5)*16;if(lump(x,z,11,61)>.57)grow(x,z,.85)}
  // ササやぶ(神社のまわり): 囲みの中いっぱいに。参道と建物のまわりはあける
  for(const {plot,clear} of sasa){
    const xs=plot.map(p=>p[0]),zs=plot.map(p=>p[1]);
    for(let gx=Math.min(...xs);gx<Math.max(...xs);gx+=1.15)for(let gz=Math.min(...zs);gz<Math.max(...zs);gz+=1.15){
      const x=gx+(hash(gx,gz,81)-.5)*1.1,z=gz+(hash(gx,gz,82)-.5)*1.1;
      if(!inside(x,z,plot)||clear(x,z)||!wild(x,z)||blocked(x,z,.5)||hash(gx,gz,83)>.45+.5*lump(x,z,9,84))continue;
      brush.push({x,z,y:height(x,z)-.1,h:.62+hash(gx,gz,85)*.55,kind:14+Math.floor(hash(gx,gz,86)*2)+flip(x,z),w:1.05+hash(gx,gz,87)*.35,deep:0});
    }
  }
  const under=treeGrove({art:parkArt,trees:brush,sun,name:'wakkanai-brush',reach:140,night:55,cap:1400,tone:.86,whole:false});
  // 木の根元: 歩道の中の四角い土と草
  const pad=grassTufts({spots:pads.map(t=>[t.x,t.y+.095,t.z,t.turn,1.25,1]),name:'wakkanai-tree-pads',reach:90,night:0,cap:260,geometry:padShape(),map:padMap()});
  const foot=[];for(const t of pads)for(let n=0;n<5;n++){const a=hash(t.x,t.z,60+n)*6.28,d=.12+hash(t.x,t.z,70+n)*.42;foot.push([t.x+Math.cos(a)*d,t.y+.07,t.z+Math.sin(a)*d,a,.34+hash(t.x,t.z,80+n)*.3,.12+hash(t.x,t.z,90+n)*.2])}
  const blades=grassTufts({spots:foot,name:'wakkanai-tree-grass',reach:75,night:0,cap:900});
  root.add(woods.mesh,avenue.mesh,avenue2.mesh,under.mesh,pad.mesh,blades.mesh);
  document.body.dataset.wakkanaiTrees=JSON.stringify({park:park.length,rowans:rowans.length,street:pads.length,tight:pads.filter(t=>t.tight).length,hill:pads.filter(t=>t.hill).length,brush:brush.length,top:Math.max(...rowans.map(t=>t.h)).toFixed(1),tall:rowans.filter(t=>t.h>4.7&&t.h<=6.5).length});
  return (position,night)=>{for(const g of [woods,avenue,avenue2,under,pad,blades])g.update(position,night)};
}

// 建物が間近の街路樹の高さ
const small=(x,z)=>2.3+hash(x,z,3)*.6;
// 大きさと絵。近く(70 m)に同じ絵をなるべく置かない
function dressRowan(t,spots){
  const {x,z}=t,r=hash(x,z,40),tall=!t.street&&r<.12,list=t.street?STREET:tall?TALL:COMMON;
  t.h=t.tight?small(x,z):tall?4.9+hash(x,z,3)*1.1:3.4+hash(x,z,3)*1.15;
  const i=Math.floor(x/70),j=Math.floor(z/70),used=new Map();
  for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)for(const o of spots.get((i+a)*65536+j+b)||[]){const d=(o[0]-x)**2+(o[1]-z)**2;if(d<4900)used.set(o[2],Math.min(d,used.get(o[2])??1e9))}
  let kind=list[0],most=-1;for(const c of list){const v=(used.get(c)??4900)+hash(x+c*7.3,z,41)*2600;if(v>most){most=v;kind=c}}
  const k=i*65536+j;if(!spots.has(k))spots.set(k,[]);spots.get(k).push([x,z,kind]);
  t.kind=kind+flip(x,z);t.w=(tall?1.04:.94)+hash(x,z,18)*.16;
}

// 街路樹: 市街地の歩道の車道側に、とぎれとぎれに。間かくはそろえない。出入口・横断歩道・電柱・街灯・店の前はあける
function along(streets,taken,near,key){
  const out=[],used=new Map(),cell=(x,z)=>Math.floor(x/14)*65536+Math.floor(z/14);
  for(const r of streets.all){
    if(!r.heights||!(r.walk>=2)||r.w<3.2)continue;
    for(const side of [-1,1]){
      const h=r.heights[side];if(!h)continue;
      for(let t=5,gap=0;t<r.len-5;t+=1.5){
        const cx=r.x+r.dx*t,cz=r.z+r.dz*t,grown=lump(cx,cz,110,side>0?31:32);
        if(grown<.56)continue;                                   // 並木のある通りと、ない通り
        const o=r.w+.68,x=cx+r.dz*side*o,z=cz-r.dx*side*o,i=t/r.len*(h.length-1);
        const hill=taken.hillside(x,z);if(hill&&grown<.70)continue;   // 山に近い住宅地は少なめ(赤城山の木)
        let kerb=true;for(let k=-3;k<=3;k++)if(!(h[Math.round(i+k)]>.14))kerb=false;
        if(!kerb||!streets.curb.urban(x,z)||(near.get(key(x,z))||[]).some(t=>!t[4]))continue;
        const room=13+hash(Math.round(cx/9),Math.round(cz/9),9)*15;let free=true;
        for(let a=-2;a<3;a++)for(let b=-2;b<3;b++)for(const [u,v] of used.get(cell(x,z)+a*65536+b)||[])if((u-x)**2+(v-z)**2<room*room)free=false;
        if(!free||taken(x,z))continue;
        // 足元が車道より低い所: 両側とも低ければ橋の上なので植えない(橋の下の地面から歩道を突き抜けていた)。片側だけなら川沿いの道なので、歩道の高さに立てる
        const low=(s,on)=>{const px=cx+r.dx*on,pz=cz+r.dz*on,at=o=>taken.ground(px+r.dz*s*o,pz-r.dx*s*o),deck=at(r.w-.4);return at(r.w+.68)<deck-.35||at(r.w+1.9)<deck-.35};
        if([0,-2.4,2.4].some(on=>low(side,on)&&low(-side,on)))continue;
        const deck=taken.ground(cx+r.dz*side*(r.w-.4),cz-r.dx*side*(r.w-.4))+.14,own=taken.ground(x,z),y=(own<deck-.3?deck:own)-.06;
        const k=cell(x,z);if(!used.has(k))used.set(k,[]);used.get(k).push([x,z]);
        out.push({x,z,y,street:true,hill,tight:taken.tight(x,z),turn:Math.atan2(r.dz,r.dx)});
      }
    }
  }
  return out;
}

// 根元の土と草(上から見た絵)
let ground=null;
function padMap(){
  return ground??=picture(c=>{
    for(let k=0;k<1500;k++){const x=rnd()*2-1,y=rnd()*2-1,e=Math.max(Math.abs(x),Math.abs(y));if(e>.80+rnd()*.17)continue;
      c.fillStyle=rnd()<.24&&k<900?'rgb('+[118,104,78].map(v=>Math.round(v*(.8+rnd()*.3)))+')':ink(.80+rnd()*.16);c.beginPath();c.ellipse(64+x*62,64+y*62,2+rnd()*4,1.2+rnd()*2.4,rnd()*3,0,7);c.fill()}
  });
}
function padShape(){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([-.5,0,.5,.5,0,.5,.5,0,-.5,-.5,0,-.5],3));g.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1,0,1],2));g.setAttribute('normal',new T.Float32BufferAttribute([0,1,0,0,1,0,0,1,0,0,1,0],3));g.setIndex([0,1,2,0,2,3]);return g;
}
