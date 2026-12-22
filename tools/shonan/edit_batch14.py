"""湘南: 座標の指示(2026-12-22)。赤 8 か所 = 本線(国道134号)から見えない内陸側を削除して、ただの地面に。
建物・道路・敷地・駐車場・公園・林・ホーム・木を消す。江ノ電の線路、川、海辺は変えない。
赤の縁で切れた道は縁まで残し、どこにもつながらなくなった切れ端は消す。
python3 tools/shonan/edit_batch14.py → make_lamps.py → build_surfaces.py
注意: 地表は ab39b2d 時点の js/osm-city.js で生成した。今の osm-city.js(TOKYO 用の変更後)で作り直すと、平塚(-5900,-620)付近の分離帯の植え込みが一部消える。
"""
import sys, json, math
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from edit_batch2 import Map, FILE
from shapely.geometry import Polygon, LineString, Point
from shapely.ops import unary_union
from shapely.prepared import prep

ZONES = json.loads((Path(__file__).parent / 'review/red_20261222.json').read_text())
RED = unary_union([Polygon(p).buffer(0) for p in ZONES])
inside = prep(RED)
d = json.loads(FILE.read_text()); M = Map(d)
key = lambda q: (round(q[0], 2), round(q[1], 2))
count = {k: len(d[k]) for k in ('buildings', 'roads', 'trees', 'strips', 'medians', 'lots', 'parks', 'woods', 'parking', 'platforms', 'canopies')}

def mostly(points):
    g = Polygon(points).buffer(0)
    return g.area > 0 and inside.intersects(g) and g.intersection(RED).area > 0.5 * g.area

def main_net(roads):
    """国道134号とつながっている道の番号"""
    at = {}
    for i, r in enumerate(roads):
        for q in r['pts']: at.setdefault(key(q), []).append(i)
    seen = {i for i, r in enumerate(roads) if r.get('name') == '国道134号'}; todo = list(seen)
    while todo:
        for q in roads[todo.pop()]['pts']:
            for j in at[key(q)]:
                if j not in seen: seen.add(j); todo.append(j)
    return seen

# ---- 道路 ----
joined = main_net(d['roads']); roads, was = [], []
for i, r in enumerate(d['roads']):
    L = LineString(r['pts'])
    if not inside.intersects(L): roads.append(r); was.append(i in joined); continue
    s = [0.0]
    for a, b in zip(r['pts'][:-1], r['pts'][1:]): s.append(s[-1] + math.dist(a, b))
    rest = L.difference(RED)
    for piece in getattr(rest, 'geoms', [rest]):
        if piece.is_empty or piece.length < 6: continue
        s0, s1 = L.project(Point(piece.coords[0])), L.project(Point(piece.coords[-1]))
        idx = [k for k in range(len(r['pts'])) if s0 + 0.3 < s[k] < s1 - 0.3]
        pts = [[round(c, 2) for c in piece.coords[0]]] + [r['pts'][k] for k in idx] + [[round(c, 2) for c in piece.coords[-1]]]
        if s0 < 0.3: pts[0] = r['pts'][0]
        if s1 > s[-1] - 0.3: pts[-1] = r['pts'][-1]
        q = {**r, 'pts': pts}; q.pop('longBridge', None)
        roads.append(q); was.append(i in joined)
now = main_net(roads)
d['roads'] = [r for i, r in enumerate(roads) if i in now or not was[i]]
print('孤立した切れ端', len(roads) - len(d['roads']))
n = {}
for r in d['roads']:
    for q in r['pts']: n[key(q)] = n.get(key(q), 0) + 1
for r in d['roads']: r['junctions'] = [i for i, q in enumerate(r['pts']) if n[key(q)] > 1]

# ---- 物と面 ----
d['buildings'] = [{**b, 'n': b.get('n', i)} for i, b in enumerate(d['buildings']) if not mostly(b['p'])]   # n: 壁や窓の柄を決める番号
for k in ('platforms', 'canopies'): d[k] = [q for q in d[k] if not mostly(q['o'])]
M.cut(RED, ('lots', 'parking', 'parks', 'woods'))
RW = lambda r: 4.5 if r.get('lanes') == 1 and not r.get('oneway') else r.get('lanes', 2) * 3.25
walks = prep(unary_union([LineString(r['pts']).buffer(RW(r) / 2 + 4.6) for r in d['roads']]))
old = prep(unary_union([LineString(r['pts']).buffer(RW(r) / 2 + 4.6) for r in json.loads(FILE.read_text())['roads']]))
trunk = prep(unary_union([LineString(r['pts']).buffer(30) for r in d['roads'] if r.get('name') == '国道134号']))
def gone(t):   # 赤の中と、消した道の歩道に残る帯・街路樹
    p = Point(t[0], t[1]); return inside.contains(p) or (old.contains(p) and not walks.contains(p) and not trunk.contains(p))
for k in ('strips', 'trees'): d[k] = [t for t in d[k] if not gone(t)]
d['medians'] = [t for t in d['medians'] if not inside.contains(Point(t[0], t[1]))]
for k in ('bushes', 'barriers'): d[k] = [t for t in d[k] if not inside.contains(LineString(t['pts']))]
for k, v in count.items(): print(k, v, '→', len(d[k]))
FILE.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
