// 稚内: 電柱の集まりすぎをならす。並べ終わった電柱と電線(edges)を受け取り、いらない柱に cut を付ける。
//  1. 教習所のコースの中はなくす
//  2. そばに建物がなく、ほかの線と並んでいるだけの柱を抜く(抜くと線が途切れる所と、いなかの 1 本道の線は残す)
//  3. 角などで 16 m より近い柱は 1 本にまとめ、電線をつなぎ直す
const CELL=64,CLOSE=16,NEAR=60,HOME=35;
const school=[[3960,-279],[4188,-337],[4201,-238],[3990,-183]];   // 教習所
const within=(x,z,ring)=>{let hit=false;ring.forEach(([a,b],i)=>{const [c,d]=ring[(i+1)%ring.length];if((b>z)!==(d>z)&&x<a+(c-a)*(z-b)/(d-b))hit=!hit});return hit};
const id=(x,z)=>Math.floor(x/CELL)*4096+Math.floor(z/CELL);

// houses: [x, z, 幅, 奥行き](0.1 m) / fits(a,b): その間に電線を張れるか / fixed(p): 動かさない柱
export function thinPoles(poles,edges,houses,gone,fits,fixed){
  const live=new Set(poles.filter(p=>p.links.size&&!gone(p))),net=new Map(),grid=new Map(),homes=new Map();
  for(const p of live){net.set(p,new Map());const k=id(p.x,p.z);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(p)}
  for(const e of edges)if(live.has(e.a)&&live.has(e.b)){net.get(e.a).set(e.b,e.cross);net.get(e.b).set(e.a,e.cross)}
  for(const h of houses){const k=id(h[0]/10,h[1]/10);if(!homes.has(k))homes.set(k,[]);homes.get(k).push(h)}
  const around=(map,x,z)=>{const out=[],k=id(x,z);for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){const l=map.get(k+i*4096+j);if(l)out.push(...l)}return out};
  const cut=p=>{p.cut=true;live.delete(p);for(const q of net.get(p).keys())net.get(q).delete(p);net.delete(p)};
  const held=p=>p.keep||fixed(p)||[...net.get(p).keys()].some(q=>q.keep);

  const wired=new Set([...live].filter(p=>net.get(p).size));
  for(const p of [...live])if(!p.keep&&within(p.x,p.z,school))cut(p);

  const serves=p=>around(homes,p.x,p.z).some(h=>Math.hypot(h[0]/10-p.x,h[1]/10-p.z)<HOME+Math.max(h[2],h[3])/20);
  const idle=new Set([...live].filter(p=>!held(p)&&!serves(p)));
  const crowd=p=>{   // 60 m 以内の、自分の線の前後 2 本を除いた柱の数
    const own=new Set([p]);for(const q of net.get(p).keys()){own.add(q);for(const r of net.get(q).keys())own.add(r)}
    return around(grid,p.x,p.z).filter(q=>live.has(q)&&!own.has(q)&&Math.hypot(q.x-p.x,q.z-p.z)<NEAR).length;
  };
  const spare=p=>{   // 抜いても、となりの柱どうしがつながったままか
    const [first,...rest]=net.get(p).keys();if(!rest.length)return true;
    const seen=new Set([p,first]),queue=[first],want=new Set(rest);
    for(let i=0;i<queue.length&&i<400;i++)for(const q of net.get(queue[i]).keys())if(!seen.has(q)){seen.add(q);queue.push(q);want.delete(q);if(!want.size)return true}
    return false;
  };
  const order=[...idle].sort((a,b)=>(b.row||0)-(a.row||0)||(a.w||0)-(b.w||0));
  for(let again=true,n=0;again&&n<40;n++){
    again=false;
    for(const p of order)if(live.has(p)&&crowd(p)>=2&&spare(p)){cut(p);again=true}
  }

  const pairs=[];
  for(const p of live)for(const q of around(grid,p.x,p.z))if(live.has(q)&&(p.x<q.x||p.x===q.x&&p.z<q.z)){const d=Math.hypot(p.x-q.x,p.z-q.z);if(d<CLOSE)pairs.push([d,p,q])}
  pairs.sort((a,b)=>a[0]-b[0]);
  for(const [,p,q] of pairs){
    if(!live.has(p)||!live.has(q))continue;
    const size=x=>net.get(x).size+(x.w||0)*.2;
    for(const [r,s] of size(p)<size(q)?[[p,q],[q,p]]:[[q,p],[p,q]]){   // r をなくして s にまとめる
      if(held(r))continue;
      const move=[...net.get(r)].filter(([n])=>n!==s&&!net.get(s).has(n));
      if(!move.every(([n])=>fits(s,n)))continue;
      cut(r);
      for(const [n,cross] of move){const dx=n.x-s.x,dz=n.z-s.z,c=cross||Math.abs(dx*s.nx+dz*s.nz)>.65*Math.hypot(dx,dz);net.get(s).set(n,c);net.get(n).set(s,c)}
      break;
    }
  }
  // 建物のそばでもなく、2 本以下で取り残された線はなくす
  for(const p of [...live]){
    if(!live.has(p)||!idle.has(p))continue;
    const part=new Set([p]);for(const q of part){for(const r of net.get(q).keys())part.add(r);if(part.size>2)break}
    if(part.size<3&&[...part].every(q=>idle.has(q)))for(const q of part)cut(q);
  }
  for(const p of [...live])if(wired.has(p)&&!net.get(p).size&&!held(p))cut(p);   // 電線のなくなった柱
  const out=[],done=new Set();
  for(const [p,links] of net){done.add(p);for(const [q,cross] of links)if(!done.has(q))out.push({a:p,b:q,cross})}
  return out;
}
