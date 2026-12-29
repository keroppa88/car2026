"""意味のない線をなくす → map/nihonbashi-tidy.json の lines
  1. 交差点の広い所の真ん中に、前後の続きがなく残っている 1〜2 本の破線・短い黄色・短い外側線
  2. 3 本以上重なったり交わったりしている黄色の中央線(長い方だけ残す)と、それにかぶる破線
  3. 囲んで指示された所(AREAS)の線
順番: leftover.py のあと、bake.py の前。何度実行してもよい"""
import warnings; warnings.filterwarnings('ignore')
from common import *
from carriage import Rays
from scipy.spatial import cKDTree
from collections import Counter
C,T=load('nihonbashi-city.json'),load('nihonbashi-tidy.json')
L=[(t,np.reshape(l,(-1,2))) for t,l in T['lines']]; print(Counter(t for t,_ in L), T.keys())
D=[i for i,(t,_) in enumerate(L) if t==0]
P0=np.array([L[i][1][0] for i in D]);P1=np.array([L[i][1][-1] for i in D]);d0=np.array([(q[1]-q[0])/np.hypot(*(q[1]-q[0])) for q in (L[i][1] for i in D)]);d1=np.array([(q[-1]-q[-2])/np.hypot(*(q[-1]-q[-2])) for q in (L[i][1] for i in D)])
t=cKDTree(P0); nx=np.full(len(D),-1)
for i,(p,d) in enumerate(zip(P1,d1)):
    best=9
    for j in t.query_ball_point(p,7.5):
        v=P0[j]-p; a=v@d; 
        if j!=i and 3<a<7.5 and abs(v@np.array([d[1],-d[0]]))<.7 and d@d0[j]>.95 and a<best: best=a; nx[i]=j
pv=np.full(len(D),-1); 
for i,j in enumerate(nx):
    if j>=0: pv[j]=i
ch=[]; 
for i in range(len(D)):
    if pv[i]<0:
        c=[i]
        while nx[c[-1]]>=0 and len(c)<999: c.append(nx[c[-1]])
        ch.append(c)
print('破線',len(D),'つながり',len(ch),Counter(min(len(c),8) for c in ch))
drop=set(T['drop']);R=C['roads']
for k,(p,_) in T['roadPts'].items(): R[int(k)]['pts']=p
poly=lambda w: shape(w['o'],w.get('h'))
med=[]
for (x,z,a,l,w),h in zip(C['medians'],C['medianH']):
    if h and h[0]: tt=np.array([math.sin(a),math.cos(a)]);n=np.array([tt[1],-tt[0]]);c=np.array([x,z]);med.append(Polygon([c+tt*l/2+n*w/2,c+tt*l/2-n*w/2,c-tt*l/2-n*w/2,c-tt*l/2+n*w/2]))
solid=unary_union([g for g in [poly(w) for w in T['pwalk']+(T.get('fill') or [])]+med+[poly(b) for b in T['beds']] if not g.is_empty]); wall=None
# 道の点(2m ごと)
rp,rd,rw,ri=[],[],[],[]
for i,r in enumerate(R):
    if i in drop or len(r['pts'])<2: continue
    q,s=resample([p[:2] for p in r['pts']],2.0)
    if len(q)<2: continue
    d=np.gradient(q,axis=0);d/=np.maximum(np.hypot(*d.T),1e-9)[:,None]; rp.append(q);rd.append(d);rw+= [width(r)]*len(q);ri+=[i]*len(q)
rp=np.concatenate(rp);rd=np.concatenate(rd);rw=np.array(rw);ri=np.array(ri);RT=cKDTree(rp)
road=unary_union([poly(w) for w in T['carriage']]);wall=Rays(unary_union([solid.boundary,road.boundary]))
M=(P0+P1)/2;V=P1-P0;V/=np.hypot(*V.T)[:,None];N=np.stack([V[:,1],-V[:,0]],1)
free=np.minimum(wall.hit(M,N,40),40)+np.minimum(wall.hit(M,-N,40),40)
def expect(m,v):
    n=np.array([v[1],-v[0]]); near=RT.query_ball_point(m,26); w={}
    for k in near:
        e=rp[k]-m
        if abs(e@v)<2.2 and abs(rd[k]@v)>.93: w[ri[k]]=rw[k]
    return sum(w.values())
clen=np.zeros(len(D),int)
for c in ch: clen[c]=len(c)
E=np.concatenate([P0,P1]);ED=np.concatenate([-V,V]);EI=np.concatenate([np.arange(len(D))]*2);ET=cKDTree(E)   # 端と、外へ向く向き
def goes_on(p,d,me,cl):   # 端 p の先に、向きのそろった線が続くか(つながりが 3 本以上の線だけ)
    for k in ET.query_ball_point(p,7.6):
        j=EI[k]
        if j in me or cl[j]<3: continue
        v=E[k]-p;a=v@d;b=abs(v@np.array([d[1],-d[0]]))
        if a>0 and -ED[k]@d>.92 and b<.5+.22*a: return True
    return False
cont=np.zeros(len(D),bool);opened=np.zeros(len(D),bool)
for c in ch:
    if len(c)>2 or goes_on(P0[c[0]],-V[c[0]],set(c),clen) or goes_on(P1[c[-1]],V[c[-1]],set(c),clen): cont[c]=True
    elif all(free[i]>expect(M[i],V[i])*1.35+4 for i in c): opened[c]=True
MT=cKDTree(M)
def beside(i):   # すぐ横に、平行な続きの線がある(車線の 1 本)
    for j in MT.query_ball_point(M[i],6.5):
        if j!=i and cont[j] and abs(V[j]@V[i])>.965:
            v=M[j]-M[i]
            if abs(v@V[i])<4.5 and 1.5<abs(v@N[i])<4.6 or abs(v@V[i])<9 and abs(v@N[i])<1.5: return True
    return False
edge=unary_union([solid.boundary,road.boundary]);shapely.prepare(edge);0
other=[];Y=[i for i,(t,_) in enumerate(L) if t==2 and len(L[i][1])>1];YT=STRtree([LineString(L[i][1]) for i in Y])
for i,(t,q) in enumerate(L):
    if t==0 or len(q)<2: continue
    g=LineString(q);ln=g.length
    if not 1<ln<=26: continue
    v=(q[-1]-q[0])/max(np.hypot(*(q[-1]-q[0])),1e-6);m=np.array(g.interpolate(.5,True).coords[0]);n=np.array([[v[1],-v[0]]]);a,b=[min(wall.hit(m[None],k*n,40)[0],40) for k in(1,-1)];e=expect(m,v)
    ends=[Point(q[0]-v*6).distance(solid),Point(q[-1]+v*6).distance(solid),Point(q[0]).distance(solid),Point(q[-1]).distance(solid)]
    if t==1 and g.distance(edge)>2.5 and min(a,b)>5: other.append(i)
    if t==2 and a+b>e*1.35+6 and min(ends)>2.5 and not any(LineString(L[Y[k]][1]).length>26 and abs(((L[Y[k]][1][-1]-L[Y[k]][1][0])/LineString(L[Y[k]][1]).length)@v)>.93 for k in YT.query(g.buffer(9),predicate='intersects')): other.append(i)
gone=set(other)
def yellow(i,want):   # 横 14m 以内に平行な黄色があるか(want: 残す黄色か、なくす黄色か)
    for k in YT.query(LineString([M[i]-N[i]*14,M[i]+N[i]*14]).buffer(1.5,cap_style='flat'),predicate='intersects'):
        q=L[Y[k]][1];v=(q[-1]-q[0])/max(np.hypot(*(q[-1]-q[0])),1e-6)
        if abs(v@V[i])>.95 and (Y[k] in gone)==want: return True
    return False
cand=[]
for c in ch:
    if opened[c].all() and not any(beside(i) or yellow(i,False) for i in c) or len(c)<3 and all(yellow(i,True) for i in c): cand+=[(i,0,0) for i in c]
# 重なる黄色: 二重線(0.44m)の相方でない黄色が 3m 以内を通る所は、長い方だけにする
yl=[LineString(L[k][1]) for k in Y];pair={}
for a in range(len(Y)):
    for b in YT.query(yl[a].buffer(.6),predicate='intersects'):
        if b!=a and yl[a].buffer(.62).contains(yl[b]) and yl[b].buffer(.62).contains(yl[a]): pair[a]=b
unit=[(a,pair[a]) if a in pair and pair.get(pair[a])==a else (a,) for a in range(len(Y)) if not(a in pair and pair.get(pair[a])==a and pair[a]<a)]
unit=[u for u in unit if not any(Y[a] in gone for a in u)];ug=[yl[u[0]] for u in unit];UT=STRtree(ug);alive={k:[yl[a] for a in u] for k,u in enumerate(unit)};trim={}
for a in sorted(range(len(unit)),key=lambda k:(-round(ug[k].length),k)):
    if a not in alive: continue
    for b in UT.query(ug[a].buffer(4.6),predicate='intersects'):
        if b==a or b not in alive or (round(ug[b].length),-b)>(round(ug[a].length),-a): continue
        near=alive[a][0].buffer(4.6);old=alive[b][0].length;g=alive[b][0].difference(near)
        if old-g.length<8 and not any(p.intersects(q) for p in alive[a] for q in alive[b]): continue   # 端が触れるだけ
        keep=[]
        for h in alive[b]:
            g=h.difference(near);g=[q for q in getattr(g,'geoms',[g]) if q.length>=12]; keep.append(max(g,key=lambda q:q.length) if g else None)
        trim[b]=1
        if None in keep: del alive[b]
        else: alive[b]=keep
flat_=[g for v in alive.values() for g in v]
yfin=STRtree(flat_); on=[]
for i in range(len(D)):
    k=yfin.query(LineString([P0[i],P1[i]]),predicate='dwithin',distance=.75)
    if len(k): on.append(i)
print('削る黄色',len(trim),'黄色にかぶる破線',len(on),[tuple(M[i].round().astype(int).tolist()) for i in on[::12]])
cand+=[(i,0,0) for i in on if i not in {c[0] for c in cand}]
# 囲んで指示された所(半分以上が中に入っている線)
AREAS=[Polygon([[7.5,-1291.5],[-9,-1292.25],[-12,-1289],[-2.75,-1274],[12,-1282.25],[11.75,-1287.75]])]
bad=gone|{D[c[0]] for c in cand};asked=[i for i,(t,q) in enumerate(L) if len(q)>1 and any(a.intersection(LineString(q)).length>.5*LineString(q).length for a in AREAS)]
print('指示の所',len(asked),'うち自動でも見つけた',sum(i in bad for i in asked));bad|=set(asked)
flat2=lambda q:[round(float(v),2) for p in q for v in p]
out=[[t,T['lines'][i][1]] for i,(t,q) in enumerate(L) if t!=2 and i not in bad]+[[2,flat2(g.coords)] for g in flat_]
print('線',len(L),'→',len(out)); T['lines']=out; (ROOT/'map/nihonbashi-tidy.json').write_text(json.dumps(T,ensure_ascii=False,separators=(',',':')))
