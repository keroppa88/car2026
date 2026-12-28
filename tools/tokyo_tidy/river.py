# 橋の車道と歩道のすき間をふさぎ、橋のふちと川沿いの道に柵を付ける。江戸橋の南で低すぎた高架を上げる
# python3 tools/tokyo_tidy/river.py → map/nihonbashi-tidy.json の fill(足す歩道)・rails(柵 [種類, 折れ線])、map/nihonbashi-city.json の高架の高さ
import json, math, numpy as np
from shapely.geometry import Polygon, LineString, Point, box, MultiPolygon
from shapely.ops import unary_union, linemerge
from shapely.prepared import prep
from shapely.strtree import STRtree
C = json.load(open('map/nihonbashi-city.json')); T = json.load(open('map/nihonbashi-tidy.json'))
# ---- 高架 ---- 永代通りをまたぐ所の桁の下が 1.7m だった線を、隣の線と同じ高さに
H = C['highways']
def find(x, z): return next(h for h in H for q in (h['p'][0],) if math.hypot(q[0] - x, q[2] - z) < 1)
A, B = find(603.8, -565.4), next(h for h in H if math.hypot(h['p'][-1][0] - 603.8, h['p'][-1][2] + 565.4) < 1)
if A['p'][0][1] < 6:
    old = {(q[0], q[2]): q[1] for h in (A, B) for q in h['p']}
    for q in A['p']: q[1] = round(max(q[1], 6.7), 2)
    s = 0; P = B['p']; L = sum(math.dist((a[0], a[2]), (b[0], b[2])) for a, b in zip(P, P[1:])); n = [0]
    for a, b in zip(P, P[1:]): n.append(n[-1] + math.dist((a[0], a[2]), (b[0], b[2])))
    for q, v in zip(P, n): u = max(0, (v - 8) / (L - 8)); q[1] = round(max(q[1], 6.7 * (u * u * (3 - 2 * u) * .35 + u * .65)), 2)
    pts = [(q[0], q[2], q[1] - old[(q[0], q[2])]) for h in (A, B) for q in h['p']]; near = lambda x, z: min(pts, key=lambda p: math.hypot(p[0] - x, p[1] - z))
    for q in T['piers']:
        p = near(q[0], q[1])
        if math.hypot(p[0] - q[0], p[1] - q[1]) < 4: q[5] = round(q[5] + p[2], 2)
    for q in T['beams']:
        p = near(q[0], q[1])
        if math.hypot(p[0] - q[0], p[1] - q[1]) < 4: q[5] = round(q[5] + p[2], 2); q[6] = round(q[6] + p[2], 2)
    json.dump(C, open('map/nihonbashi-city.json', 'w'), ensure_ascii=False, separators=(',', ':')); print('高架を上げた: 最大', round(max(p[2] for p in pts), 1), 'm')
# ---- 橋 ----
poly = lambda q: Polygon(q['o'], [h for h in q.get('h') or [] if len(h) > 3]).buffer(0)
water = unary_union([poly(w) for w in C['water']] + [LineString(r['pts']).buffer(r['w'] / 2, cap_style='flat') for r in C['rivers']])
def width(r): return r.get('w') or (4.5 if r['lanes'] == 1 and not r.get('oneway') else r['lanes'] * 3.25)
def off(p, d):
    o = []
    for i, q in enumerate(p): a, b = p[max(i - 1, 0)], p[min(i + 1, len(p) - 1)]; l = math.hypot(b[0] - a[0], b[1] - a[1]) or 1; o.append((q[0] + (b[1] - a[1]) / l * d, q[1] - (b[0] - a[0]) / l * d))
    return o
deck = []
for r in C['roads']:
    if not r.get('bridge'): continue
    half = width(r) / 2
    if r.get('pair'): s, a, b = r['pair']['side'], half + 3.2, r['pair']['gap'] / 2 + .3; deck.append(LineString(off(r['pts'], s * (b - a) / 2)).buffer((a + b) / 2, cap_style='flat', join_style='mitre'))
    else: deck.append(LineString(r['pts']).buffer(half + 3, cap_style='flat', join_style='mitre'))
D = unary_union(deck); road = unary_union([poly(q) for q in T['carriage']] + [D]); walk = unary_union([poly(q) for q in T['pwalk']]); S0 = unary_union([road, walk])
zone = D.buffer(14); part = S0.intersection(zone.buffer(12)); fill = part.buffer(3.6, join_style='mitre').buffer(-3.6, join_style='mitre').difference(S0).intersection(zone).intersection(water.buffer(4))
fill = [g.buffer(.06, join_style='mitre') for g in getattr(fill, 'geoms', [fill]) if g.geom_type == 'Polygon' and g.area > .6 and g.buffer(-.12).area > .1]
T['fill'] = [{'o': [[round(v, 2) for v in p] for p in g.simplify(.05).exterior.coords[:-1]], 'h': []} for g in fill if not g.interiors] + [{'o': [[round(v, 2) for v in p] for p in g.simplify(.05).exterior.coords[:-1]], 'h': [[[round(v, 2) for v in p] for p in r.coords[:-1]] for r in g.interiors]} for g in fill if g.interiors]
print('橋の道', len(deck), 'ふさいだ すき間', len(fill), round(sum(g.area for g in fill)), '㎡')
# ---- 柵 ---- 道(車道・歩道)のふちで、すぐ外が水の所
S = unary_union([S0] + fill); W = prep(water); SP = prep(S); DZ = prep(D.buffer(9)); bl = [Polygon(b['p']).buffer(0) for b in C['buildings'] if len(b['p']) > 2]; BT = STRtree(bl)
nb = Point(406.4, -891).buffer(39); pal = box(-1640, -640, -1285, -265); rails = []; lens = [0, 0]
for g in getattr(S, 'geoms', [S]):
    for ring, sign in [(g.exterior, 1 if g.exterior.is_ccw else -1)] + [(r, 1 if r.is_ccw else -1) for r in g.interiors]:
        inner = ring is not g.exterior; L = LineString(ring.coords); 
        if L.distance(water) > 5: continue
        n = max(4, int(L.length / 1.0)); run = []; kind = None
        def flush():
            global run
        for i in range(n + 1):
            u = L.length * i / n; a, b = L.interpolate(max(0, u - .3)), L.interpolate(min(L.length, u + .3)); dx, dz = b.x - a.x, b.y - a.y; l = math.hypot(dx, dz) or 1; nx, nz = dz / l, -dx / l; p = L.interpolate(u)
            if SP.contains(Point(p.x + nx * .5, p.y + nz * .5)): nx, nz = -nx, -nz   # 外向き
            k = None
            if not SP.contains(Point(p.x + nx * .5, p.y + nz * .5)) and not nb.contains(p) and not pal.contains(p):
                for d in (.6, 1.6, 2.8, 4.2):
                    q = Point(p.x + nx * d, p.y + nz * d)
                    if d > .6 and SP.contains(q): break
                    if W.contains(q): k = 0 if d < 1.7 and W.contains(Point(p.x - nx * 1.2, p.y - nz * 1.2)) and DZ.contains(p) else 1; break
            if k is not None and len(BT.query(p, predicate='intersects')): k = None
            if k != kind or i == n:
                if kind is not None and len(run) > 2:
                    if k is not None or i == n: run.append((p.x - nx * .28, p.y - nz * .28))
                    q = LineString(run).simplify(.07); lens[kind] += q.length; rails.append([kind, [[round(v, 2) for v in c] for c in q.coords]])
                run = []; kind = k
            if k is not None: run.append((p.x - nx * .28, p.y - nz * .28))
T['rails'] = [r for r in rails if LineString(r[1]).length > 1.5]; print('柵 橋', round(lens[0]), 'm 川沿い', round(lens[1]), 'm 本数', len(T['rails']))
json.dump(T, open('map/nihonbashi-tidy.json', 'w'), ensure_ascii=False, separators=(',', ':'))
