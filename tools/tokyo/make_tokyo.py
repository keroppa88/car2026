# 東京マップ: TOKYO(日本橋, map/nihonbashi-*.json)を元に、赤で塗った所(cut_areas.py)を削った新しいマップを作る
# → map/tokyo-city.json, map/tokyo-bridges.json, map/tokyo-landmarks.json, map/tokyo-demo-route.json
# TOKYO の元のファイルは変えない。
import json, sys
from pathlib import Path
from shapely.geometry import Polygon, Point, LineString, MultiPolygon
from shapely.ops import unary_union
from shapely.prepared import prep
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).parent)); from cut_areas import CUT
C = unary_union([Polygon(p).buffer(0) for p in CUT]); PC = prep(C)
inC = lambda x, z: PC.contains(Point(x, z))
D = json.load(open(ROOT / 'map/nihonbashi-city.json'))
r2 = lambda v: round(float(v), 2)

# 走れる範囲 = 元の範囲 - 削る所(いちばん大きいかたまり)
A = Polygon(D['area']).difference(C); A = max(getattr(A, 'geoms', [A]), key=lambda g: g.area)
D['area'] = [[r2(x), r2(z)] for x, z in list(A.exterior.coords)[:-1]]

def cent(pts):
    P = Polygon(pts)
    if P.is_valid and P.area > 0: c = P.centroid; return c.x, c.y
    return sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
def keep_poly(pts): return not inC(*cent(pts))

# 線を削る所で切る(点ごとの値 per は境目で補間)。junctions(交差点の点の番号)も付けかえる
def cut_line(pts, per=(), junc=None):
    out = []; cur = None
    def start(): return {'pts': [], 'per': {k: [] for k in per}, 'j': []}
    for i, p in enumerate(pts):
        ins = not inC(p[0], p[1])
        if i > 0:
            a = pts[i - 1]; ains = not inC(a[0], a[1])
            if ins != ains:   # 境目の点を足す
                seg = LineString([a[:2], p[:2]]); X = seg.intersection(C.boundary)
                q = X if X.geom_type == 'Point' else (min(X.geoms, key=lambda g: g.distance(Point(a[:2]))) if not X.is_empty and hasattr(X, 'geoms') else None)
                if q is not None:
                    t = Point(a[:2]).distance(q) / max(seg.length, 1e-9)
                    if cur is None: cur = start()
                    cur['pts'].append([r2(q.x), r2(q.y)])
                    for k, arr in per.items(): cur['per'][k].append(round(arr[i - 1] + (arr[i] - arr[i - 1]) * t, 2))
                if ains and cur is not None: out.append(cur); cur = None
        if ins:
            if cur is None: cur = start()
            if junc and i in junc: cur['j'].append(len(cur['pts']))
            cur['pts'].append(list(p))
            for k, arr in per.items(): cur['per'][k].append(arr[i])
    if cur is not None: out.append(cur)
    return [o for o in out if len(o['pts']) >= 2 and LineString(o['pts']).length >= 2]

stat = {}
def lines(key, per_keys=(), use_j=False):
    new = []
    for r in D[key]:
        pieces = cut_line(r['pts'], {k: r[k] for k in per_keys if k in r and isinstance(r[k], list)}, set(r.get('junctions', [])) if use_j else None)
        for pc in pieces:
            o = dict(r); o['pts'] = pc['pts']
            for k, v in pc['per'].items(): o[k] = v
            if use_j: o['junctions'] = pc['j']
            new.append(o)
    stat[key] = (len(D[key]), len(new)); D[key] = new
lines('roads', use_j=True); lines('rails', ('hs',)); lines('elevated', ('hs',)); lines('rivers')

def polys(key, field='o'):
    new = []
    for w in D[key]:
        P = Polygon(w[field], [h for h in w.get('h', []) if len(h) >= 3]).buffer(0)
        if not P.intersects(C): new.append(w); continue
        R = P.difference(C)
        for g in getattr(R, 'geoms', [R]):
            if g.geom_type != 'Polygon' or g.area < 4: continue
            o = dict(w); o[field] = [[r2(x), r2(z)] for x, z in list(g.exterior.coords)[:-1]]
            if 'h' in w: o['h'] = [[[r2(x), r2(z)] for x, z in list(i.coords)[:-1]] for i in g.interiors]
            new.append(o)
    stat[key] = (len(D[key]), len(new)); D[key] = new
for k in ('water', 'parks', 'woods', 'beaches'): polys(k)
if D.get('palace') and len(D['palace']) > 3:
    R = Polygon(D['palace']).buffer(0).difference(C); g = max(getattr(R, 'geoms', [R]), key=lambda g: g.area) if not R.is_empty else None
    D['palace'] = [[r2(x), r2(z)] for x, z in list(g.exterior.coords)[:-1]] if g is not None and g.area > 100 else []
for k, f in (('buildings', 'p'), ('lots', 'o'), ('parking', 'o'), ('sites', 'o'), ('stationRoofs', 'o')):
    n0 = len(D[k]); D[k] = [b for b in D[k] if keep_poly(b[f])]; stat[k] = (n0, len(D[k]))
for k in ('trees', 'strips', 'medians'):
    n0 = len(D[k]); D[k] = [t for t in D[k] if not inC(t[0], t[1])]; stat[k] = (n0, len(D[k]))
D['arches'] = [a for a in D['arches'] if not (inC(*a['a']) and inC(*a['b']))]
n0 = len(D['viaducts']); D['viaducts'] = [v for v in D['viaducts'] if keep_poly([q[:2] for q in v['rings'][0]])]; stat['viaducts'] = (n0, len(D['viaducts']))
# 地図の外枠: 残った範囲 + 300m
x0, z0, x1, z1 = A.bounds; b0 = D['bounds']
D['bounds'] = [max(b0[0], r2(x0 - 300)), max(b0[1], r2(z0 - 300)), min(b0[2], r2(x1 + 300)), min(b0[3], r2(z1 + 300))]
json.dump(D, open(ROOT / 'map/tokyo-city.json', 'w'), ensure_ascii=False, separators=(',', ':'))

B = json.load(open(ROOT / 'map/nihonbashi-bridges.json')); n0 = len(B['bridges'])
B['bridges'] = [b for b in B['bridges'] if not b['fp'] or keep_poly(b['fp'][0])]; stat['bridges'] = (n0, len(B['bridges']))
json.dump(B, open(ROOT / 'map/tokyo-bridges.json', 'w'), ensure_ascii=False, separators=(',', ':'))
L = json.load(open(ROOT / 'map/nihonbashi-landmarks.json')); n0 = len(L['landmarks'])
L['landmarks'] = [l for l in L['landmarks'] if not l['fp'] or keep_poly(l['fp'][0])]; stat['landmarks'] = (n0, len(L['landmarks']))
json.dump(L, open(ROOT / 'map/tokyo-landmarks.json', 'w'), ensure_ascii=False, separators=(',', ':'))
R = json.load(open(ROOT / 'map/nihonbashi-demo-route.json'))
print('デモの道すじで削る所に入る点', sum(inC(x, z) for x, z in R['loop']), '/', len(R['loop']))
json.dump(R, open(ROOT / 'map/tokyo-demo-route.json', 'w'), ensure_ascii=False, separators=(',', ':'))
for k, v in stat.items(): print(k, v[0], '→', v[1])
print('走れる範囲', round(A.area / 1e6, 2), 'km²  外枠', D['bounds'])
