# 線でもらった指示を、その形のまま反映する。順番: build → palace → traffic → people のあと、waterlook → bake の前。何度実行しても同じ
import json
from pathlib import Path
from shapely.geometry import Polygon, Point, box
from shapely.ops import unary_union
from shapely.prepared import prep
ROOT = Path(__file__).resolve().parents[2]; F = lambda n: ROOT / f'map/nihonbashi-{n}.json'; SRC = 'edit_20261228'
ROAD = [[(-938.25, -280), (-942.75, -264.75), (-966.5, -269.75), (-962.5, -285.25)]]   # 道をつなげる(アスファルト)
NO_TREES = [
    [(-1466.25, 380.25), (-1271.25, 485), (-1179, 295.25), (-1087, 165.75), (-1046.5, 89), (-1254.5, -34)],   # 日比谷公園
    [(-623.5, 1521.5), (-267.75, 1807.5), (-611.25, 2035.5), (-885.25, 1854.25)],   # 浜離宮
]
NO_PARK = [(-950, -262)]   # この点を含む駐車場の形は道として使う: 停まっている車と、道の上の木をなくす
load = lambda n: json.loads(F(n).read_text()); save = lambda n, d: F(n).write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
c, t, p = load('city'), load('tidy'), load('traffic')
c['paintPolys'] = [q for q in c['paintPolys'] if q.get('src') != SRC] + [{'k': 'asphalt', 'o': [list(a) for a in o], 'src': SRC} for o in ROAD]
road = [Polygon(o) for o in ROAD]; strip = [s for s in (Polygon(q['o']).buffer(0) for q in c['parking'] if len(q['o']) > 2) if any(s.contains(Point(a)) for a in NO_PARK)]
old = [Polygon(q['o']).buffer(0) for q in c['paintPolys'] if q['k'] == 'asphalt' and q.get('src') != SRC]; old = [q for q in old if any(q.intersects(r) for r in road)]
way = unary_union(road + strip + old); on = prep(way.buffer(.8)); none = prep(unary_union([Polygon(o) for o in NO_TREES]))
T = t['trees']; Q = [T[i:i + 4] for i in range(0, len(T), 4)]; keep = [q for q in Q if not none.contains(Point(q[:2])) and not on.contains(Point(q[:2]))]
print('木', len(Q), '→', len(keep), '(範囲', sum(none.contains(Point(q[:2])) for q in Q), '道の上', sum(on.contains(Point(q[:2])) for q in Q), ')'); t['trees'] = [v for q in keep for v in q]
# 木を半分に: 街路樹は並びのまま 1 本おき、公園・林はこみ合っている所から抜く(1 回だけ。build.py からやり直すと、また行う)
if not t.get('halved'):
    from scipy.spatial import cKDTree
    import heapq, numpy as np
    green = [Polygon(w['o'], [h for h in (w.get('h') or []) if len(h) > 2]).buffer(0) for k in ('woods', 'parks') for w in c[k] if len(w['o']) > 2] + [Polygon(q['o']).buffer(0) for q in c['paintPolys'] if q['k'] == 'grass'] + [box(-1760, -780, -1330, -250), box(-1720, -1700, -950, -780)]   # 皇居と東御苑も林
    park = prep(unary_union(green).buffer(.5)); low = [q for q in keep if q[2] == 8]; big = [q for q in keep if q[2] != 8]; wood = [q for q in big if park.contains(Point(q[:2]))]; street = [q for q in big if not park.contains(Point(q[:2]))]
    def row(L):   # 並びをたどって 1 本おき
        A = np.array([q[:2] for q in L]); K = cKDTree(A); near = K.query(A, 2)[0][:, 1]; near = np.minimum(near, 14); state = np.zeros(len(L), int)
        for s in range(len(L)):
            if state[s]: continue
            heap = [(0, s)]
            while heap:
                _, i = heapq.heappop(heap)
                if state[i]: continue
                R = K.query_ball_point(A[i], 30); state[i] = 2 if any(state[j] == 1 and np.hypot(*(A[i] - A[j])) < 1.45 * max(near[i], 6) for j in R) else 1
                for j in R:
                    if not state[j]: heapq.heappush(heap, (float(np.hypot(*(A[i] - A[j]))), j))
        return [q for q, v in zip(L, state) if v == 1]
    def thin(L):   # こみ合っている木から順に抜いて半分に
        A = np.array([q[:2] for q in L]); K = cKDTree(A); R = 16; N = [[j for j in v if j != i] for i, v in enumerate(K.query_ball_point(A, R))]; W = [sum((1 - np.hypot(*(A[i] - A[j])) / R) ** 3 for j in N[i]) for i in range(len(L))]; live = [True] * len(L); heap = [(-w, i) for i, w in enumerate(W)]; heapq.heapify(heap); left = len(L)
        while left > len(L) / 2:
            w, i = heapq.heappop(heap)
            if not live[i] or -w > W[i] + 1e-9: 
                if live[i]: heapq.heappush(heap, (-W[i], i))
                continue
            live[i] = False; left -= 1
            for j in N[i]: W[j] -= (1 - np.hypot(*(A[i] - A[j])) / R) ** 3
        return [q for q, v in zip(L, live) if v]
    a, b = row(street), thin(wood); print('街路樹', len(street), '→', len(a), '公園・林', len(wood), '→', len(b)); keep = a + b + low; t['trees'] = [v for q in keep for v in q]; t['halved'] = 1
n = len(p['park']); p['park'] = [q for q in p['park'] if not on.contains(Point(q[:2]))]; print('駐車', n, '→', len(p['park']))
w = load('people'); n = len(w); inside = prep(way.buffer(-.3)); w = [q for q in w if not inside.contains(Point(q[:2]))]; print('人', n, '→', len(w)); save('people', w)
save('city', c); save('tidy', t); save('traffic', p)
