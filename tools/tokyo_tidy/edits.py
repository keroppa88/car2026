# 線でもらった指示を、その形のまま反映する。順番: build → palace → traffic → people のあと、waterlook → bake の前。何度実行しても同じ
import json
from pathlib import Path
from shapely.geometry import Polygon, Point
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
n = len(p['park']); p['park'] = [q for q in p['park'] if not on.contains(Point(q[:2]))]; print('駐車', n, '→', len(p['park']))
w = load('people'); n = len(w); inside = prep(way.buffer(-.3)); w = [q for q in w if not inside.contains(Point(q[:2]))]; print('人', n, '→', len(w)); save('people', w)
save('city', c); save('tidy', t); save('traffic', p)
