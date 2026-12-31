"""利用者の指示(2027-01-01)。このあと banks.py(川岸の柵)→ bake.py。何度実行しても同じ
1) 川の角で岸の壁が切れている所: 川の帯(rivers)が水の形(water)より外へ出て、陸の角を削っていた。水の形だけで足りる川は、帯を細くして削らないようにする
2) 東京証券取引所: 高い棟の壁の外に浮いている小さな部品を消す"""
import json, collections
from shapely.geometry import Polygon, LineString, MultiPoint
from shapely.ops import unary_union
C = json.load(open('map/nihonbashi-city.json')); W = unary_union([Polygon(w['o'], w.get('h')).buffer(0) for w in C['water']])
for i in (7, 20, 48):   # 江戸川橋の南・(637,1525)・(1063,396) と (923,177)
    r = C['rivers'][i]; w = min(r['w'], 4); assert LineString(r['pts']).buffer(w / 2, cap_style='flat').difference(W).area < .5, i; r['w'] = w; print('川', i, '帯の幅', w)
json.dump(C, open('map/nihonbashi-city.json', 'w'), ensure_ascii=False, separators=(',', ':'))
D = json.load(open('map/nihonbashi-landmarks.json')); q = next(q for q in D['landmarks'] if q['label'] == '東京証券取引所'); T = []
for k in ('walls', 'roofs'):
    A = q[k]; T += [(k, i, [tuple(round(c, 2) for c in A[i + 3 * j:i + 3 * j + 3]) for j in range(3)]) for i in range(0, len(A), 9)]
up = {}
def top(a):
    up.setdefault(a, a)
    while up[a] != a: up[a] = up[up[a]]; a = up[a]
    return a
for *_, t in T:
    for v in t[1:]: up[top(v)] = top(t[0])
G = collections.defaultdict(list)
for t in T: G[top(t[2][0])].append(t)
drop = {'walls': set(), 'roofs': set()}
for ts in G.values():
    V = [v for t in ts for v in t[2]]; c = MultiPoint([(v[0], v[2]) for v in V]).convex_hull.centroid
    if min(v[1] for v in V) > 70 and max(v[1] for v in V) > 72 and c.x > 795: print('消す', [round(c.x), round(c.y)], len(ts)); [drop[k].add(i) for k, i, _ in ts]
for k in drop: q[k] = [v for i in range(0, len(q[k]), 9) if i not in drop[k] for v in q[k][i:i + 9]]
json.dump(D, open('map/nihonbashi-landmarks.json', 'w'), ensure_ascii=False, separators=(',', ':'))
