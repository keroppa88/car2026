// Trees inside drawn outlines. 木の絵は樹種ごと(赤城山と同じ方式。picture/wakkanai/trees.webp)。近い木だけを描く。
// 街路樹のナナカマドは 16 種類(picture/wakkanai/rowans.webp、tools/trees/rowans.py)。林のます: 4-6 カエデ, 7-8 ミズナラ, 9 ハルニレ, 10-11 シラカンバ
import { assignSpecies, unlike, hash, lump, tally } from './tree-art.js?v=4';
import { treeGrove } from './tree-grove.js?v=1';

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
];

// 1 本ずつ場所の決まった木 [x, z, 高さ, 地面からの持ち上げ]。警察署の緑地と、標語の塔のわき。
const single=[[-3694.25,-35.9,5.4,0],[-3679.6,-32.95,5,0],[-3683.4,-26.95,5.6,0],[-3706,-45.6,6.2,0]];

// surveyed: x, z, height triples in decimetres for the larger drawn areas. Their
// spots were picked on open ground only, with crowns clear of roads, water and
// buildings. blocked skips any that a later building has covered.
export function groves(root,height,inside,surveyed,blocked,{art,rowanArt,sun,streets,taken}){
  let state=20261224;
  const random=()=>(state=Math.imul(16807,state)>>>0)/4294967296;
  const trees=[];
  for(const [[low,high],poly] of areas){
    const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[1]);
    const x0=Math.min(...xs),z0=Math.min(...zs),w=Math.max(...xs)-x0,d=Math.max(...zs)-z0;
    const placed=[];
    // Trunks stay half a metre inside the outline.
    const within=(x,z)=>inside(x,z,poly)&&[[.5,0],[-.5,0],[0,.5],[0,-.5]].every(([a,b])=>inside(x+a,z+b,poly));
    for(let n=Math.ceil(w*d*4);n>0;n--){
      const x=x0+random()*w,z=z0+random()*d;
      if(!within(x,z)||placed.some(([a,b])=>(a-x)**2+(b-z)**2<SPACING**2))continue;
      placed.push([x,z]);
      trees.push([x,height(x,z)-.25,z,low+random()*(high-low)]);
    }
  }
  for(let i=0;i<surveyed.length;i+=3){
    const x=surveyed[i]/10,z=surveyed[i+1]/10;
    if(!blocked(x,z,.4))trees.push([x,height(x,z)-.25,z,surveyed[i+2]/10]);
  }
  for(const [x,z,size,lift] of single)trees.push([x,height(x,z)-.2+lift,z,size]);
  // 元からある木: 場所と高さはそのまま。まわりに木が多いほど林の奥とみて下を暗くする
  const near=new Map(),key=(x,z)=>Math.floor(x/8)*65536+Math.floor(z/8);
  for(const [x,,z] of trees){const k=key(x,z);near.set(k,(near.get(k)||0)+1)}
  const list=trees.map(([x,y,z,size])=>{
    let n=0;for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)n+=near.get(key(x,z)+i*65536+j)||0;
    return {x,y,z,h:size*.93,crowd:n,deep:Math.min(.6,Math.max(0,n-7)*.045)};
  });
  assignSpecies(list,[
    {name:'カエデ',share:.27,cells:[[4,.34],[5,.33],[6,.33]]},
    {name:'ミズナラ',share:.27,cells:[[7,.7],[8,.3]],fit:t=>.4+Math.min(1,t.crowd/14)},
    {name:'ハルニレ',share:.34,cells:[[9,1]]},
    {name:'シラカンバ',share:.12,cells:[[10,.5],[11,.5]],fit:t=>.3+(lump(t.x,t.z,40,9)>.55?1:0)},
  ]);
  const rowans=streetRowans(streets,taken,(x,z)=>near.has(key(x,z)));
  unlike(list,{cells:[4,5,6,7,8,9,10,11],away:t=>t.crowd<7?0:99,edge:1,apart:16});
  const grove=treeGrove({art,trees:list,sun,name:'wakkanai-trees',reach:300,night:120});
  const avenue=treeGrove({art:rowanArt,trees:rowans,sun,name:'wakkanai-rowans',reach:300,night:120});
  root.add(grove.mesh,avenue.mesh);
  document.body.dataset.wakkanaiSpecies=JSON.stringify({...tally(list),ナナカマド:rowans.length});
  return (position,night)=>{grove.update(position,night);avenue.update(position,night)};
}

// 形ごとの背の高さ(低く広い木・細長い木・若い木)
const TALL=[1,1.06,1.12,.95,.84,1.05,1.02,.92,1.08,.96,.95,.88,.97,1.1,.82,.98];
// 街路樹のナナカマド(利用者の指示)。市街地の歩道の車道側に、とぎれとぎれの並木で。
// 出入口・横断歩道・電柱・街灯・店の前はあける
function streetRowans(streets,taken,wooded){
  const out=[],used=new Map(),key=(x,z)=>Math.floor(x/12)*65536+Math.floor(z/12);
  for(const r of streets.all){
    if(!r.heights||!(r.walk>=2)||r.w<3.2)continue;
    for(const side of [-1,1]){
      const h=r.heights[side];if(!h)continue;
      for(let t=5;t<r.len-5;t+=1.5){
        const cx=r.x+r.dx*t,cz=r.z+r.dz*t;
        if(lump(cx,cz,95,side>0?31:32)<.62)continue;          // 並木のある通りと、ない通り
        const o=r.w+.62,x=cx+r.dz*side*o,z=cz-r.dx*side*o,i=t/r.len*(h.length-1);
        let kerb=true;for(let k=-4;k<=4;k++)if(!(h[Math.round(i+k)]>.14))kerb=false;
        if(!kerb||!streets.curb.urban(x,z)||wooded(x,z))continue;
        let free=true;for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)for(const [u,v] of used.get(key(x,z)+a*65536+b)||[])if((u-x)**2+(v-z)**2<144)free=false;
        if(!free||taken(x,z))continue;
        const k=key(x,z);if(!used.has(k))used.set(k,[]);used.get(k).push([x,z]);
        // 60 m 以内に同じ形の木を置かない(16 種類。まわりで使っていない物から選ぶ)
        const near=new Map();for(let q=out.length-1;q>=0&&q>out.length-400;q--){const d=(out[q].x-x)**2+(out[q].z-z)**2,c=Math.floor(out[q].kind);if(d<3600)near.set(c,Math.min(d,near.get(c)??1e9))}
        let kind=0,most=-1;for(let c=0;c<16;c++){const v=(near.get(c)??3600)+hash(x+c*7.3,z,41)*900;if(v>most){most=v;kind=c}}
        out.push({x,z,y:0,h:(3.9+hash(x,z,3)*2.3)*TALL[kind],kind:kind+(hash(x,z,8)<.5?.5:0),kindOf:'ナナカマド',w:.86+hash(x,z,18)*.16});
      }
    }
  }
  for(const t of out)t.y=taken.ground(t.x,t.z)-.06;
  return out;
}
