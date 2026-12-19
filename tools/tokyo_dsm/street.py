"""Generate Tokyo roadside furniture from nihonbashi-city.json (Shapely 2)."""
from collections import defaultdict
from math import atan2, cos, hypot, sin
from pathlib import Path
import json
import shapely as s
from review_crossings import review

root = Path(__file__).resolve().parents[2] / 'map'
data = json.loads((root / 'nihonbashi-city.json').read_text())
markings = review(data)
data.update(markings)
roads = data['roads']
lines = [s.LineString(r['pts']) for r in roads]
half = [r.get('w') or (4.5 if r['lanes']==1 and not r['oneway'] else r['lanes']*3.25) for r in roads]
half = [w/2 for w in half]
area = s.Polygon(data['area'])
s.prepare(area)
def polygons(items):
    return [s.Polygon(w['o'], w.get('h',[])).buffer(0) for w in items]
walk = s.STRtree(polygons(data['pwalk']))
road = s.STRtree([l.buffer(w+.24,cap_style='flat') for l,w in zip(lines,half)])
trees = s.STRtree(s.points(data['trees']))
avoid = polygons(data['water']+data['sites']) + [s.Polygon(b['p']) for b in data['buildings'] if not b.get('y0') and len(b['p'])>=3]
avoid += [s.Polygon(o).buffer(0) for o in data['pjunc']]
# Keep poles clear of the low runs of the replacement footbridges.
for x,z,u,v,a,b in [(-17.95,339.6,.59,-.81,14,15),(12.7,361.5,.59,-.81,18,14),
 (227.8,-94.6,.46,-.89,0,16),(261.3,-77,.46,-.89,0,16),(445.8,-1630,.326,.945,10.4,10.6),
 (483.1,-1645.7,.326,.945,9.45,8),(594.1,-817,.45,-.89,15,14),(637,-816,.45,-.89,16,14),
 (474.4,-2297,-.05,1,0,14.3),(513.1,-2295,.2,.98,0,15.8)]:
    avoid.append(s.LineString([(x-a*u,z-a*v),(x+b*u,z+b*v)]).buffer(1.3))
for x,z,a,w,h,*_ in data['crosswalks']:
    avoid.append(s.Polygon([(x+i*cos(a)+j*sin(a),z-i*sin(a)+j*cos(a))
                            for i,j in [(-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2)]]))
obstacles = s.STRtree(avoid)
occupied = defaultdict(list)
def near(x,z):
    for i in range(int(x//18)-1,int(x//18)+2):
        for j in range(int(z//18)-1,int(z//18)+2):
            yield from occupied.get((i,j),())
def reserve(x,z,kind):
    occupied[x//18,z//18].append((x,z,kind))
def clear(x,z,lamp=False):
    if not s.contains_xy(area,x,z): return False
    if any((x-u)**2+(z-v)**2 < ((15 if k=='l' else 6) if lamp else .65)**2 for u,v,k in near(x,z)): return False
    p=s.Point(x,z)
    return not (road.query(p,'intersects').size or obstacles.query(p,'dwithin',distance=.28).size or
                trees.query(p,'dwithin',distance=2.5 if lamp else .85).size)

# Local direction along an OSM way, including bends.
def tangent(line,d):
    a,b=line.interpolate(max(0,d-2)),line.interpolate(d+2)
    return atan2(b.x-a.x,b.y-a.y)
nodes=defaultdict(list)
for i,r in enumerate(roads):
    if r['bridge']: continue
    pts=r['pts']
    for j in r['junctions']:
        x,z=pts[j]
        for k in (j-1,j+1):
            if 0<=k<len(pts):
                a=atan2(x-pts[k][0],z-pts[k][1])
                nodes[x,z].append((i,a,k<j or not r['oneway']))
# Group the intersections of paired one-way carriageways for signal timing.
centres=[]
junctions=[]
for (x,z),arms in nodes.items():
    if len(arms)<3 or not any(abs(sin(a-b))>.6 for _,a,_ in arms for _,b,_ in arms): continue
    i,a,_=max(arms,key=lambda t:half[t[0]])
    junctions.append((x,z,a,arms,half[i]))
for x,z,a,arms,w in sorted(junctions,key=lambda j:-j[4]):
    if not any(hypot(x-u,z-v)<max(15,w+W+7) for u,v,_,W in centres):
        centres.append((x,z,a,w))
index=s.STRtree(s.points([(x,z) for x,z,_,_ in centres]))
def nearest(x,z):
    u,v,a,w=centres[index.nearest(s.Point(x,z))]
    # At the oblique Edo / Yasukuni junction the two carriageways'
    # headings straddle the automatic phase boundary. Group them together.
    if hypot(x-1298.44,z+2088.18)<27: a=1.40
    return hypot(x-u,z-v),a,w
ped,car,lamps=[],[],[]
targets=0
# Count each direction once. An OSM way may be split right on the crossing.
for x,z,a,width,depth,*_ in data['crosswalks']:
    nx,nz=cos(a),-sin(a)
    stripe=s.LineString([(x+side*nx*width/2,z+side*nz*width/2) for side in (-1,1)])
    counts=[0,0,0]
    for i in road.query(stripe,'intersects'):
        l=lines[i]
        d=l.project(s.Point(x,z))
        b=tangent(l,d)
        if abs(cos(a-b))<.8: continue
        p=l.interpolate(d)
        if abs((p.x-x)*nx+(p.y-z)*nz)>width/2+.8: continue
        slot=int(cos(a-b)>0) if roads[i]['oneway'] else 2
        counts[slot]=max(counts[slot],roads[i]['lanes'])
    if max(counts[0]+counts[1],counts[2])<3: continue
    targets+=1
    start=len(ped)
    dist,axis,w=nearest(x,z)
    phase=int(abs(cos(a-axis))<.707) if dist<30 else 0
    for sign in [-1,1]:
        def positions():
            for extra in [.65,1.25,2,3,4,5.5,.35,-.35,6.5]:
                for t in [1,-1]:
                    for shift in [.65,1.5,2.6,4,5.5,7]:
                        u=sign*(width/2+extra)
                        v=t*(depth/2+shift)
                        yield x+nx*u+sin(a)*v,z+nz*u+cos(a)*v
            # At skew junctions, search along the verge for the nearest
            # unobstructed footing rather than plant a mast in a turn lane.
            for extra in range(1,13):
                for shift in [0,1,-1,2,-2,3,-3,4,-4,6,-6,8,-8,10,-10]:
                    u=sign*(width/2+extra)
                    yield x+nx*u+sin(a)*shift,z+nz*u+cos(a)*shift
        for X,Z in positions():
            if clear(X,Z):
                ped.append([X,Z,atan2(x-X,z-Z),phase])
                reserve(X,Z,'p')
                break

    if len(ped)==start and (x,z)==(1283.39,-2090.61):
        # Yasukuni-dori at Edo-dori. The adjacent carriageway occupies
        # the end of the crossing. Use the outside corner in line with it.
        for extra in range(-19,-28,-1):
            for shift in [0,1,-1,2,-2,3,-3,4,-4,5,-5,6,-6,7,-7,8,-8,9,-9]:
                X=x+nx*(width/2+extra)+sin(a)*shift
                Z=z+nz*(width/2+extra)+cos(a)*shift
                if clear(X,Z):
                    ped.append([X,Z,atan2(x-X,z-Z),phase])
                    reserve(X,Z,'p')
                    break
            if len(ped)>start: break
    if len(ped)==start: print('no landing',x,z,width)
# Incoming arms only. Keep the mast on the left verge and the head above
# the approach, upstream of the junction and clear of the crossing paint.
for x,z,a,arms,w in sorted(junctions,key=lambda j:-j[4]):
    if not any(roads[i]['lanes']>=3 or roads[i]['kind'] in ('trunk','primary','secondary') for i,_,_ in arms): continue
    _,axis,_=nearest(x,z)
    for i,b,incoming in arms:
        if not incoming or roads[i]['kind']=='service': continue
        side=max((half[k] for k,c,_ in arms if abs(sin(b-c))>.55),default=3)
        tx,tz=sin(b),cos(b)
        def masts():
            for step in (1.5,3,5,7,9,12,15):
                for gap in (.7,1.4,2.3,3.5):
                    h=half[i]+gap
                    yield x-tx*(side+step)+tz*h,z-tz*(side+step)-tx*h,h
        for X,Z,h in masts():
            if not clear(X,Z): continue
            if any(hypot(X-u,Z-v)<24 and cos(b-c)>.77 for u,v,c,*_ in car): break
            car.append([X,Z,b,int(abs(cos(b-axis))<.707),min(4.2,h*.75) if roads[i]['oneway'] else min(3,h*.55)])
            reserve(X,Z,'c')
            break

# Symmetric spacing on broad streets. For undivided one-lane links choose
# the same compass side even if the next way has reversed node order.
for i in sorted(range(len(roads)),key=lambda k:-half[k]):
    r,l=roads[i],lines[i]
    if r['bridge'] or l.length<19: continue
    small=r['lanes']==1
    step=36 if small else 32
    n=max(1,round(l.length/step))
    mid=tangent(l,l.length/2)
    side=1 if r['oneway'] or (cos(mid) if abs(cos(mid))>.7 else sin(mid))>0 else -1
    for k in range(n):
        for sign in ([side] if small else [1,-1]):
            for offset in [0,3,-3,6,-6]:
                d=(k+.5+(sign*.23 if not small and half[i]<8 and l.length/n>=26 else 0))*l.length/n+offset
                if min(d,l.length-d)<4: continue
                p=l.interpolate(d)
                a=tangent(l,d)
                u,v=cos(a)*sign,-sin(a)*sign
                for gap in [.85,1.35,1.95,2.65]:
                    x,z=p.x+u*(half[i]+gap),p.y+v*(half[i]+gap)
                    if not clear(x,z,True): continue
                    if gap>1 and not walk.query(s.Point(x,z),'intersects').size: continue
                    lamps.append([x,z,atan2(-u,-v),5.5 if small else 8])
                    reserve(x,z,'l')
                    break
                else: continue
                break
def pack(rows):
    return [[round(x,2),round(z,2),round(a,4),*[round(v,2) for v in rest]] for x,z,a,*rest in rows]
print(len(lamps),len(ped),len(car),targets)
(root/'nihonbashi-street.json').write_text(json.dumps(dict(markings=markings,lamps=pack(lamps),ped=pack(ped),car=pack(car)),separators=(',',':'))+'\n')
