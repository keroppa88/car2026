"""Run from repository root with Shapely >=2.1 and numpy. Coordinates are metres."""
import gzip
import json
from pathlib import Path

import numpy as np
import shapely as s

folder = Path("map")
P = json.loads(Path("tools/wakkanai-quay.json").read_text())
line = s.LineString(P)
# The last leg returns across the base of the narrow cape pier.
# Union its footprint with the mainland, keeping the original wall path intact.
junction = s.LineString(P[84:86]).intersection(s.LineString(P[92:])).coords[0]
inner = s.LineString(P[85:87]).interpolate(8).coords[0]
coast = P[:85] + [junction] + P[92:85:-1] + [inner] + [
    [-6781,-5368],[-6728,-5354],[-6741,-5296],[-6770,-5304],
    [-6780,-5245],[-6771,-5243],[-6759,-5290],[-6691,-5273],[-6710,-5192],
]
outline = coast + [[-6704,-5120],[-6725,-5040],[-7100,-5040],[-7100,-5820],[-1350,-5820],[-1350,350],[-1696,350],[-1760,378]]
water = s.Polygon(outline)
assert water.is_valid
shore = s.LineString(coast)
h = np.array(json.loads(gzip.decompress((folder/"wakkanai-land.bin").read_bytes())))
X,Z = np.meshgrid(np.arange(-9600,9601,16),np.arange(-6400,6401,16))
X,Z = X.ravel(),Z.ravel()
wet = s.contains_xy(water,X,Z)
# Level the lip and eliminate the previous sloping beach below each straight wall.
near = s.contains_xy(shore.buffer(60),X,Z)
dist = s.distance(s.points(X[near],Z[near]),shore)
target = np.maximum(18,h[near])
h[near] = np.rint(18+(target-18)*np.clip((dist-23)/37,0,1)).astype(int)
dry = (h>0)&wet&~near
h[dry] = -30
edits = np.flatnonzero(near|dry)
# Clip both halves of all intersected 16 m squares separately. The clipped
# pavement uses the same diagonal and heights as the suspension ray grid.
path = s.LineString(coast + [[-6704,-5120],[-6725,-5040],[-7100,-5040]])
start = s.LineString([P[0],[-1760,378],[-1696,350]])
edges = s.union_all([path,start])
raised = (h>0)&wet
touched = raised | np.roll(raised,-1) | np.roll(raised,-1201) | np.roll(raised,-1202)
candidates = np.flatnonzero(s.contains_xy(edges.buffer(24),X,Z)|touched)
cells = []
land = []
coping = []
rim = line.buffer(1.15,join_style="mitre",cap_style="flat")
def append_faces(out, shape):
    for poly in s.get_parts(shape):
        if poly.area < 1e-7:
            continue
        for triangle in s.constrained_delaunay_triangles(poly).geoms:
            pts = list(triangle.exterior.coords)[:3]
            if triangle.exterior.is_ccw:
                pts.reverse()
            for p in pts:
                out.extend(round(c,4) for c in p)

for k in candidates:
    x,z = int(X[k]),int(Z[k])
    cell = s.box(x,z,x+16,z+16)
    if not cell.intersects(water):
        continue
    cells.append(int(k))
    if water.covers(cell):
        continue
    for t in [[(x,z),(x,z+16),(x+16,z)],[(x+16,z),(x,z+16),(x+16,z+16)]]:
        dry_part = s.Polygon(t).difference(water)
        append_faces(land,dry_part)
        append_faces(coping,dry_part.intersection(rim))

# Wall segments are kept straight, including both sides of the cape pier.
def barrier(shape, height):
    deck = []
    append_faces(deck,shape)
    return [height, list(shape.exterior.coords),deck]

structures = []
for key,(width,pts) in json.loads(Path("tools/wakkanai-breakwaters.json").read_text()).items():
    footprint = (s.LineString(pts).buffer(width/2,cap_style="flat",join_style="mitre")
                 if width else s.Polygon(pts).buffer(0))
    height = 2.5 if key.startswith("144514") else 1.9 if footprint.length>210 else 1.1
    for part in s.get_parts(footprint.intersection(water)):
        if part.area>0.1:
            structures.append(barrier(part,height))
# Mark vertices on the landward side for a smooth transition to concrete.
paved = np.flatnonzero(s.contains_xy(shore.buffer(26),X,Z))
result = dict(paved=paved.tolist(),points=P,water=outline,structures=structures,edge=coast,edits=edits.tolist(),levels=h[edits].tolist(),
              cells=cells,land=land,coping=coping)
blob = gzip.compress(json.dumps(result,separators=(',',':')).encode(),mtime=0)
(folder/"wakkanai-quay.bin").write_bytes(blob)
print(len(cells),len(land)//6,len(coping)//6,len(blob))
