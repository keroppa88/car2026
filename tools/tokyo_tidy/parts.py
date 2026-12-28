"""高さがほぼ同じで重なっている建物(1 つのビルが 2 つに分かれて入っている物)を 1 つにまとめ、低い棟の上に立つ棟の壁は低い棟の屋上から始める。壁や屋上がちらつかないように → map/nihonbashi-city.json
順番: station.py のあと、bake.py の前。何度実行しても同じ。own の付いた建物は描かない(当たり判定だけ残る)"""
from common import *
C, T = load('nihonbashi-city.json'), load('nihonbashi-tidy.json'); B = C['buildings']; P = {i: Polygon(b['p'], b.get('holes') or []).buffer(0) for i, b in enumerate(B) if len(b['p']) > 2 and b.get('h') is not None and not b.get('own') and not (b.get('y0') and not b.get('on'))}
ids = list(P); S = STRtree([P[i] for i in ids]); same = one = up = 0
pairs = sorted({tuple(sorted((ids[a], ids[b]))) for a, b in zip(*S.query([P[i] for i in ids], predicate='intersects')) if a != b})
dead = set()
for i, j in pairs:
    if i in dead or j in dead or B[i].get('on') or B[j].get('on') or abs(B[i]['h'] - B[j]['h']) > .6: continue
    a = P[i].intersection(P[j]).area
    if a < 10: continue
    big, small = (i, j) if P[i].area >= P[j].area else (j, i); g = P[big].union(P[small]).buffer(.05, join_style='mitre').buffer(-.05, join_style='mitre')
    if g.geom_type != 'Polygon': continue
    old = [(LineString([B[k]['p'][m], B[k]['p'][(m + 1) % len(B[k]['p'])]]), (T['fronts'][k] + '1' * 99)[m]) for k in (big, small) for m in range(len(B[k]['p']))]; r = lambda q: [[round(x, 2), round(z, 2)] for x, z in list(q.coords)[:-1]]; P[big] = g; B[big]['p'] = r(g.exterior); B[big]['holes'] = [r(h) for h in g.interiors if Polygon(h).area > 4]; B[big]['h'] = max(B[i]['h'], B[j]['h']); q = B[big]['p']; T['fronts'][big] = ''.join(min(old, key=lambda e: e[0].distance(Point((q[m][0] + q[(m + 1) % len(q)][0]) / 2, (q[m][1] + q[(m + 1) % len(q)][1]) / 2)))[1] for m in range(len(q))); B[small]['own'] = 1; dead.add(small); same += 1
for i, j in pairs:
    if i in dead or j in dead: continue
    lo, hi = (i, j) if B[i]['h'] < B[j]['h'] else (j, i)
    if B[hi]['h'] - B[lo]['h'] < .6 or P[hi].difference(P[lo].buffer(.12)).area > .02 * P[hi].area: continue
    y = round(B[lo]['h'] - .15, 2)
    if y > (B[hi].get('y0') or 0): B[hi]['y0'] = y; B[hi]['on'] = 1; up += 1
# 足元の小さい建物に、となりのビルの高さが入ってしまった物(交番・地下鉄の出口など): まわりに同じくらい高い建物がくっついていなければ低くする
L0 = [Polygon(r).buffer(0) for l in load('nihonbashi-landmarks.json')['landmarks'] for r in l['fp'] if len(r) > 2]; LT = STRtree(L0); low = 0
for i in ids:
    b, g = B[i], P[i]
    if i in dead or b.get('on') or b.get('y0') or g.area > 80 or b['h'] < 8: continue
    if any(ids[k] != i and ids[k] not in dead and (B[ids[k]].get('h') or 0) > .6 * b['h'] for k in S.query(g.buffer(1.6), predicate='intersects')) or len(LT.query(g.buffer(1.6), predicate='intersects')): continue
    w = 4 * g.area / g.length; h = 3.4 if g.area < 20 else round(3.4 * w, 1)   # 20 平方m より小さい物は平屋、ほかは幅の 3.4 倍まで
    if h < b['h'] * .8: b['h'] = h; low += 1
print('低くした小さい建物', low)
print('まとめた', same, '組  低い棟の屋上から始めた', up); [(ROOT / f'map/nihonbashi-{n}.json').write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':'))) for n, d in (('city', C), ('tidy', T))]
