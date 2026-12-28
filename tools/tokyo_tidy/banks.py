"""川岸の柵: 人や車が近づける川・掘の岸で、柵も建物の壁もない所に全部付ける → map/nihonbashi-tidy.json の rails(種類 1)
順番: bridges.py のあと、bake.py の前。何度実行しても同じ(前に足した分 bankRails 本を外してからやり直す)"""
from common import *
import shapely.ops
C, T = load('nihonbashi-city.json'), load('nihonbashi-tidy.json')
if T.get('bankRails'): T['rails'] = T['rails'][:-T['bankRails']]
LINES = [[(1061.75, -443.25), (1081.25, -417), (1079.5, -411.25), (1058.5, -391.25), (1053.75, -390.25), (1043, -377)]]   # 線でもらった所(2026-12-28)
poly = lambda q: shape(q['o'], q.get('h')); hw = lambda r: (r.get('w') or width(r)) / 2
water = unary_union([poly(w) for w in C['water'] if len(w['o']) > 2 and not w.get('sea') and Polygon(w['o']).buffer(0).area > 1500] + [LineString(r['pts']).buffer(r['w'] / 2, cap_style='flat') for r in C['rivers']]).buffer(.05).buffer(-.05)
area = Polygon(C['area']).buffer(45); drop = set(T['drop'])
walk = [poly(w) for w in T['pwalk'] + (T.get('fill') or [])]; road = [poly(w) for w in T['carriage']]
deck = unary_union([g for g in walk + road if g.intersects(water)] + [LineString(r['pts']).buffer(hw(r) + 3, cap_style='flat', join_style='mitre') for i, r in enumerate(C['roads']) if r['bridge'] and i not in drop] + [Polygon(d['o']) for d in C.get('decks', [])])
S = STRtree([poly({'o': b['p']}) for b in C['buildings'] if len(b['p']) > 2]); L0 = load('nihonbashi-landmarks.json')['landmarks']; big = STRtree([Polygon(r).buffer(0) for l in L0 for r in l['fp'] if len(r) > 2])
have = unary_union([LineString(l) for _, l in T['rails'] if len(l) > 1]).buffer(2.2); keep = unary_union([Point(406.4, -891).buffer(42), box(-1700, -720, -1230, -200)])   # 日本橋の橋のたもと・皇居の二重橋のまわりは、別に作ってある
edge = unary_union([water]).boundary.intersection(area).difference(have).difference(keep); made = []; n = 0
road_near = unary_union(walk + road)
for l in getattr(shapely.ops.linemerge(edge) if edge.geom_type != 'LineString' else edge, 'geoms', [edge]):
    if l.length < 2: continue
    k = max(2, int(l.length / 1.5) + 1); s = np.linspace(0, l.length, k); p = shapely.get_coordinates(shapely.line_interpolate_point(l, s)); a, b = shapely.get_coordinates(shapely.line_interpolate_point(l, np.maximum(0, s - .5))), shapely.get_coordinates(shapely.line_interpolate_point(l, np.minimum(l.length, s + .5)))
    d = b - a; d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]; m = np.stack([d[:, 1], -d[:, 0]], 1); wet = shapely.contains_xy(water, *(p + m * .6).T); m[wet] *= -1; q = p + m * .35   # 陸の側へ 35cm
    land = ~shapely.contains_xy(water, *(p + m * 1.2).T) & ~shapely.contains_xy(deck, *(p - m * .8).T)   # 岸のすぐ先の水の上に橋がかかる所はあけておく
    for tree in (S, big): land[tree.query(shapely.points(q), predicate='dwithin', distance=.7)[0]] = False   # 建物の壁がそのまま岸
    e = np.flatnonzero(np.diff(np.concatenate([[0], land.astype(int), [0]])))
    for x, y in zip(e[::2], e[1::2]):
        if s[y - 1] - s[x] < 3: continue
        made.append(LineString(q[x:y]).simplify(.12))
hand = [LineString(l) for l in LINES]; H = unary_union(hand).buffer(3); made = [g for l in made for g in getattr(l.difference(H), 'geoms', [l.difference(H)]) if g.length > 2] + hand
# 柵のはしが、橋の手すりや隣の柵のはしの近く(4.5m まで)にある時は、すき間が空かないようにつなぐ(車道はまたがない)
cars = unary_union(road); old = [LineString(l) for _, l in T['rails'] if len(l) > 1]; tree = STRtree(old); joined = 0
for i, l in enumerate(made):
    c = list(l.coords)
    if len(c) < 2 or c[0] == c[-1]: continue
    for end in (0, -1):
        p = Point(c[end]); near = [(old[j].distance(p), shapely.ops.nearest_points(old[j], p)[0]) for j in tree.query(p.buffer(4.5))] + [(Point(q).distance(p), Point(q)) for k, m in enumerate(made) if k != i for q in (m.coords[0], m.coords[-1])]
        d, q = min(near, key=lambda t: t[0], default=(9, None))
        if .15 < d < 4.5 and not LineString([p, q]).intersects(cars): c.insert(0, (q.x, q.y)) if end == 0 else c.append((q.x, q.y)); joined += 1
    made[i] = LineString(c)
print('つないだはし', joined)
R = [[1, [[round(x, 2), round(z, 2)] for x, z in l.coords]] for l in made]; T['rails'] += R; T['bankRails'] = len(R)
(ROOT / 'map/nihonbashi-tidy.json').write_text(json.dumps(T, ensure_ascii=False, separators=(',', ':'))); print('足した川岸の柵', len(R), '本', round(sum(l.length for l in made)), 'm')
