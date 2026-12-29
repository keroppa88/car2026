"""囲んで「道路にする」と指示された所を、その形のまま車道の舗装にする(かぶる歩道は切る) → map/nihonbashi-tidy.json
順番: leftover.py・stray.py のあと、bake.py の前。何度実行しても同じ"""
from common import *
T = load('nihonbashi-tidy.json'); poly = lambda q: shape(q['o'], q.get('h')).buffer(0)
AREAS = [[[-69.25, -566.25], [-74.25, -557.5], [-75.5, -557], [-73.25, -553.25], [-67.5, -550.5], [-62, -560.75], [-68.5, -564.5]]]   # 八重洲口の車寄せの先(2026-12-29)
put = lambda g, m: [{'o': [[round(v, 2) for v in a] for a in k.exterior.coords[:-1]], 'h': [[[round(v, 2) for v in a] for a in h.coords[:-1]] for h in k.interiors]} for k in polys(g) if k.area > m]
for a in AREAS:
    A = Polygon(a)
    for k in ('pwalk', 'walkTop'):   # 数と順番は変えない(leftWalk などが後ろからの数で覚えているため)
        for i, w in enumerate(T.get(k) or []):
            p = poly(w)
            if p.intersection(A).area > .02: q = put(p.difference(A), .3); T[k][i] = max(q, key=lambda v: poly(v).area) if q else w; print(k, i, round(p.area, 1), '→', round(poly(T[k][i]).area, 1), '切れ端', len(q) - 1)
    have = unary_union([poly(w) for w in T['carriage'] if box(*A.bounds).buffer(3).intersects(poly(w))]); new = put(A.difference(have).buffer(.04, join_style='mitre'), .6); T['carriage'] += new; print('足した車道', [round(poly(w).area) for w in new])
(ROOT / 'map/nihonbashi-tidy.json').write_text(json.dumps(T, ensure_ascii=False, separators=(',', ':')))
