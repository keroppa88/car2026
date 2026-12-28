"""東京駅のまわり(2026-12-28 の絵): 線路のあいだの 3 棟のビル(グレー)と、線路の穴をふさぐ板 → map/nihonbashi-city.json・nihonbashi-tidy.json
順番: traffic.py・edits.py のあと、bake.py の前。何度実行しても同じ(前に足した分を外してからやり直す)"""
from common import *
import shapely
C, T = load('nihonbashi-city.json'), load('nihonbashi-tidy.json')
# 絵のとおりの形。階数 × 4m(地面から)
BLD = [(6, [(-383, -190.5), (-366.5, -182.75), (-339.25, -231), (-358.75, -240.5)]), (5, [(-336.25, -277.5), (-355, -243.25), (-340.25, -235.5), (-320.25, -268)]), (4, [(-326.5, -320.5), (-315.5, -318.25), (-315.75, -280.75), (-336.25, -284.75)])]
HOLE = Polygon([(-269, -756.25), (-318, -658), (-338.5, -595.5), (-353.25, -560.25), (-368.25, -466), (-364.5, -411), (-368, -369.25), (-363.5, -369.5), (-344.5, -459), (-295.25, -621), (-254.25, -745.75), (-231.75, -810), (-241.5, -811)])
was = C.get('station') or {'b': 0, 'f': 0}
if was['b']: C['buildings'] = C['buildings'][:-was['b']]; T['fronts'] = T['fronts'][:-was['b']]
if was['f']: C['railFill'] = C['railFill'][:-was['f']]
if T.get('stationBlocks'): T['railBlocks'] = T['railBlocks'][:-T['stationBlocks']]
C['buildings'] += [{'p': [list(q) for q in p], 'h': n * 4, 'holes': [], 'look': {'style': 0, 'wall': 0x85898c}} for n, p in BLD]; T['fronts'] += ['1' * len(p) for _, p in BLD]
# 低い方の線路(中央線の高い高架より下)の高さ
low = [r for r in C['rails'] if max(r['hs']) < 9 and LineString([p[:2] for p in r['pts']]).distance(HOLE) < 14]
dive = [r for r in low if min(r['hs']) < 1 and LineString([p[:2] for p in r['pts']]).intersection(HOLE).length > 100]   # 穴の中へ下りて途切れる線路は、まわりと同じ高さにする
P = np.array([(*p[:2], y) for r in low if r not in dive for p, y in zip(r['pts'], r['hs']) if y > 3]); level = lambda x, z: float(np.average(P[:, 2], weights=1 / (np.hypot(P[:, 0] - x, P[:, 1] - z) + .5) ** 3))
for r in dive: r['hs'] = [round(max(y, level(*p[:2])), 2) if HOLE.buffer(6).contains(Point(p[:2])) else y for p, y in zip(r['pts'], r['hs'])]; r['h'] = max(r['hs']); print('高さを直した線路', len(r['pts']), r['hs'][::4])
deck = unary_union([LineString([p[:2] for p in r['pts']]).buffer(2.3, cap_style='flat') for r in low] + [Polygon([(t[0], t[2]), (t[3], t[5]), (t[6], t[8])]) for t in C['railFill'] if max(t[1::3]) < 7])
house = unary_union([Polygon(r).buffer(0) for l in load('nihonbashi-landmarks.json')['landmarks'] for r in l['fp'] if len(r) > 2] + [Polygon(b['p']).buffer(0) for b in C['buildings'] if Polygon(b['p']).distance(HOLE) < 3])
F = HOLE.union(deck).buffer(1.2, join_style='mitre').buffer(-1.2, join_style='mitre').intersection(HOLE.buffer(2.6)).union(HOLE).difference(deck.buffer(-.12)).difference(house).buffer(-.05).buffer(.05)
F = [g for g in getattr(F, 'geoms', [F]) if g.area > .4]; tri = []
for g in F:
    for z in np.arange(-830, -360, 10):
        for q in getattr(g.intersection(box(-420, z, -200, z + 10)), 'geoms', [g.intersection(box(-420, z, -200, z + 10))]):
            if q.geom_type != 'Polygon' or q.area < .05: continue
            for t in shapely.constrained_delaunay_triangles(q).geoms: tri.append([round(v, 2) for x, z_ in list(t.exterior.coords)[:3] for v in (x, level(x, z_), z_)])
# 中央線の高い高架: 2 本の線路が分かれる所の三角の穴
up = [r for r in C['rails'] if min(r['hs']) > 9 and LineString([p[:2] for p in r['pts']]).distance(HOLE) < 14]; Q = np.array([(*p[:2], y) for r in up for p, y in zip(r['pts'], r['hs'])]); high = lambda x, z: float(np.average(Q[:, 2], weights=1 / (np.hypot(Q[:, 0] - x, Q[:, 1] - z) + .5) ** 3))
U = unary_union([LineString([p[:2] for p in r['pts']]).buffer(2.3, cap_style='flat') for r in up] + [Polygon([(t[0], t[2]), (t[3], t[5]), (t[6], t[8])]) for t in C['railFill'] if min(t[1::3]) > 9] + [Polygon(p['o']).buffer(0) for p in C['platforms'] if (p.get('y') or 0) > 9]); gap = U.buffer(7).buffer(-7).difference(U.buffer(-.12)).intersection(HOLE.buffer(12)); G = [g for g in getattr(gap, 'geoms', [gap]) if g.area > 3 and not g.buffer(-.4).is_empty]
print('高架の穴', [(round(g.area), [round(v) for v in g.bounds]) for g in G])
for g in G:
    for z in np.arange(-830, -360, 10):
        for q in getattr(g.intersection(box(-420, z, -200, z + 10)), 'geoms', [g.intersection(box(-420, z, -200, z + 10))]):
            if q.geom_type == 'Polygon' and q.area > .05: tri += [[round(v, 2) for x, z_ in list(t.exterior.coords)[:3] for v in (x, high(x, z_), z_)] for t in shapely.constrained_delaunay_triangles(q).geoms]
# 線路ぜんたい: 同じ高さで並んだ線路の間のすき間(幅 16m まで)を、低い方の線路の高さでふさぐ
seg = [((y + z) / 2, LineString([a[:2], b[:2]]).buffer(2.3)) for r in C['rails'] if r['kind'] != 'agt' for a, b, y, z in zip(r['pts'], r['pts'][1:], r['hs'], r['hs'][1:]) if max(y, z) >= .5] + [(sum(t[1::3]) / 3, Polygon([(t[0], t[2]), (t[3], t[5]), (t[6], t[8])]).buffer(0)) for t in C['railFill'] + tri]
pin = np.array([(*p[:2], y) for r in C['rails'] if r['kind'] != 'agt' for p, y in zip(r['pts'], r['hs']) if y > 1]); play = Polygon(C['area']).buffer(80); solid = STRtree([Polygon(b['p']).buffer(.3) for b in C['buildings'] if len(b['p']) > 2 and not b.get('own')] + [Polygon(r).buffer(.3) for l in load('nihonbashi-landmarks.json')['landmarks'] for r in l['fp'] if len(r) > 2]); street = unary_union([Polygon(q['o'], q.get('h') or []).buffer(0) for q in T['carriage'] if len(q['o']) > 2]).buffer(1.2).union(unary_union([Polygon(q['o'], q.get('h') or []).buffer(0) for q in T['pwalk'] if len(q['o']) > 2]).buffer(.3)); done = Polygon(); GF = []; wet = unary_union([Polygon(w['o'], w.get('h') or []).buffer(0) for w in C['water'] if len(w['o']) > 2] + [LineString(r['pts']).buffer(r['w'] / 2) for r in C['rivers']])
for lo, hi in ((1, 6.5), (4, 9.8), (8, 12), (11, 16), (15, 25)):
    U = unary_union([g for y, g in seg if lo <= y < hi]).buffer(.05).buffer(-.05)
    if U.is_empty: continue
    for g in polys(U.buffer(8, join_style='mitre').buffer(-8, join_style='mitre').difference(U).difference(done)):
        if g.area < 4 or not play.intersects(g) or g.buffer(-.25).is_empty or g.exterior.intersection(U.buffer(.1)).length / g.exterior.length < .8: continue
        g = g.difference(unary_union([solid.geometries[k] for k in solid.query(g)])).buffer(.1, join_style='mitre')
        if g.is_empty: continue
        g = g.simplify(.12)
        k = shapely.distance(shapely.points(pin[:, :2]), g) < 9; q = pin[k]; q = q[(q[:, 2] >= lo - .6) & (q[:, 2] < hi + .6)]
        if len(q) < 2: continue
        q = q[q[:, 2] < np.percentile(q[:, 2], 12) + 1.1]; lev = lambda x, z, q=q: float(np.average(q[:, 2], weights=1 / (np.hypot(q[:, 0] - x, q[:, 1] - z) + .5) ** 3)) - .02; done = done.union(g); GF.append(g.area)
        b0 = g.bounds
        for z in np.arange(math.floor(b0[1] / 24) * 24, b0[3], 24):
            for t0 in polys(g.intersection(box(b0[0] - 1, z, b0[2] + 1, z + 24))):
                if t0.area > .05: tri += [[round(v, 2) for x, z_ in list(t.exterior.coords)[:3] for v in (x, lev(x, z_), z_)] for t in shapely.constrained_delaunay_triangles(t0).geoms]
        for h in polys(g.difference(street).difference(wet.buffer(.5))):
            if h.area > 2: F.append((h, lev))
print('線路の間のすき間', len(GF), 'か所', round(sum(GF)), '平方m')
C['railFill'] += tri; ring = lambda r, f: [[round(x, 2), round(z, 2), round(f(x, z), 2)] for x, z in list(r.coords)[:-1]]; nF = [g for g in F if not isinstance(g, tuple)]; F = [(g, level) for g in nF] + [g for g in F if isinstance(g, tuple)]
blocks = [{'o': ring(g.exterior, f), 'h': [ring(h, f) for h in g.interiors]} for g, f in F]; T['railBlocks'] += blocks; T['stationBlocks'] = len(blocks); C['station'] = {'b': len(BLD), 'f': len(tri)}
# 足した所にある木・人よけ
gone = unary_union([Polygon(p).buffer(1.5) for _, p in BLD] + [HOLE]); A = np.array(T['trees'], float).reshape(-1, 4); keep = ~shapely.contains_xy(gone, A[:, 0], A[:, 1]); T['trees'] = [v for i in np.flatnonzero(keep) for v in T['trees'][i * 4:i * 4 + 4]]; print('なくした木', int((~keep).sum()), '板', len(F), '枚', round(sum(g.area for g, _ in F)), '平方m 三角', len(tri), '灯り', sum(1 for q in T['lamps'] if gone.contains(Point(q[:2]))))
for name, d in (('city', C), ('tidy', T)): (ROOT / f'map/nihonbashi-{name}.json').write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
