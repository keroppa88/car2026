"""湘南 2026-12-23 の指示:
水色の線 = 1〜1.5 車線(幅 4.5m)の白線のない道路。線を目安に、道路どうしをなめらかにつなぐ(端は近くの道路へつなぐ)。
黄緑の塗り = 草地(lawns)。
赤の範囲(paint/polys_dec23b.txt)で道路を外したときに残った街路樹とその植え込みの帯も外す。
python3 tools/shonan/add_roads_20261223.py → build_surfaces.py"""
import json, math
from pathlib import Path
from shapely.geometry import LineString, Point, MultiLineString
from shapely.ops import unary_union, linemerge, nearest_points
from matplotlib.path import Path as MP
ROOT = Path(__file__).resolve().parents[2]
FILE = ROOT / 'map/shonan-city.json'
d = json.loads(FILE.read_text()); R = d['roads']
paint = json.loads((ROOT / 'tools/shonan/paint/roads_20261223.json').read_text())
SNAP_NEW, SNAP_OLD = 6.0, 8.0

# 1) 外した範囲に残った街路樹・植え込みの帯
polys = [MP([tuple(map(float, p.split(','))) for p in l.split()]) for l in (ROOT / 'tools/shonan/paint/polys_dec23b.txt').read_text().splitlines() if l.strip()]
ins = lambda q: any(P.contains_point(q[:2]) for P in polys)
n0, m0 = len(d['trees']), len(d['strips'])
d['trees'] = [t for t in d['trees'] if not ins(t)]; d['strips'] = [s for s in d['strips'] if not ins(s)]
print('街路樹', n0 - len(d['trees']), '帯', m0 - len(d['strips']))

# 2) 草地
d['lawns'] = d.get('lawns', [])
for s in paint:
    if s['col'] == '黄緑': d['lawns'].append({'o': s['pts']})
print('草地', sum(s['col'] == '黄緑' for s in paint))

# 3) 水色の線 → 道路
lines = []
for s in paint:
    if s['col'] != '水色': continue
    p = [tuple(q) for q in s['pts']]
    if s['closed']: p = p + [p[0]]
    lines.append(p)
old = [LineString(r['pts']) for r in R]
links = []   # (新しい点, 既存の道路の番号)
for i, p in enumerate(lines):
    for k in (0, -1):
        e = Point(p[k])
        if len(p) > 2 and p[0] == p[-1]: continue
        others = [LineString(q) for j, q in enumerate(lines) if j != i] + [LineString(p[1:] if k == 0 else p[:-1])] if len(p) > 2 else [LineString(q) for j, q in enumerate(lines) if j != i]
        best = min(((g.distance(e), g) for g in others), key=lambda t: t[0], default=(1e9, None))
        if 0 < best[0] < SNAP_NEW:
            q = nearest_points(e, best[1])[1]; p[k] = (q.x, q.y); continue
        if best[0] == 0: continue
        ob = min(((g.distance(e), j) for j, g in enumerate(old)), key=lambda t: t[0])
        if ob[0] < SNAP_OLD:
            q = nearest_points(e, old[ob[1]])[1]; p[k] = (round(q.x, 2), round(q.y, 2)); links.append((p[k], ob[1]))
net = unary_union([LineString(p) for p in lines])
edges = list(linemerge(net).geoms) if net.geom_type != 'LineString' else [net]
edges = [e for e in (linemerge(net).geoms if linemerge(net).geom_type == 'MultiLineString' else [linemerge(net)])]
key = lambda q: (round(q[0], 2), round(q[1], 2))
deg = {}
for e in edges:
    c = list(e.coords)
    for q in (c[0], c[-1]): deg[key(q)] = deg.get(key(q), 0) + 1
linked = {key(q) for q, _ in links}

def chaikin(c, it=3):   # 両端は動かさずに角を丸める
    for _ in range(it):
        out = [c[0]]
        for a, b in zip(c, c[1:]):
            out += [(a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25), (a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75)]
        out.append(c[-1]); c = out
    # 細かすぎる点を間引く(1.5m 以上の間隔)
    keep = [c[0]]
    for q in c[1:-1]:
        if math.dist(q, keep[-1]) >= 1.5: keep.append(q)
    keep.append(c[-1]); return keep

new = []
for e in edges:
    c = list(e.coords)
    if e.is_ring:   # 交差点のない輪: どこか 1 点で切って扱う
        pass
    c = chaikin(c)
    pts = [[round(x, 2), round(z, 2)] for x, z in c]
    js = [i for i in (0, len(pts) - 1) if deg.get(key(pts[i]), 0) > 1 or key(pts[i]) in linked]
    new.append({'pts': pts, 'lanes': 1, 'oneway': False, 'kind': 'service', 'bridge': False, 'name': '', 'junctions': sorted(set(js)), 'sw': [0, 0], 'noLines': True})

# 4) 既存の道路の、つないだ所に点を入れて交差点にする
for q, j in links:
    r = R[j]; p = r['pts']; L = LineString(p); s = L.project(Point(q))
    acc, at = 0, None
    for i in range(len(p) - 1):
        l = math.dist(p[i], p[i + 1])
        if acc + l >= s - 1e-6: at = i; break
        acc += l
    if at is None: at = len(p) - 2
    if math.dist(p[at], q) < 0.5: idx = at; p[at] = list(q)
    elif math.dist(p[at + 1], q) < 0.5: idx = at + 1; p[at + 1] = list(q)
    else:
        idx = at + 1; p.insert(idx, list(q)); r['junctions'] = [k + 1 if k >= idx else k for k in r['junctions']]
    if idx not in r['junctions']: r['junctions'] = sorted(r['junctions'] + [idx])
print('新しい道路', len(new), '本', round(sum(LineString(r['pts']).length for r in new)), 'm  既存へつないだ', len(links))
R.extend(new)
FILE.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
