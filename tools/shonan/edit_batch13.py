"""湘南: 座標の指示(2026-11-29 22:26)。江の島の対岸(湘南港)。
赤   = 中のアスファルト(駐車場・道路)をなくして地面に(建物・緑地はそのまま)。
水色 = 海岸線の出っぱり(護岸・緑地の小さな張り出し)をなくして海に。
python3 tools/shonan/edit_batch13.py → make_foam.py → build_surfaces.py
"""
import sys, json, math
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from edit_batch2 import Map, FILE, shape, encode
from shapely.geometry import Polygon, LineString, Point

RED = Polygon([(6027,1049.5),(5963.5,1047.75),(5923,1234.25),(5987.5,1275),(6105.5,1189.5),(6096.25,1072.25),(6142.5,947.25),(6009.5,863.75),(6005.25,1017.25)]).buffer(0)
BLUE = Polygon([(6119,922.75),(5987.25,834.25),(6012.5,842.5),(6108.75,906.5)]).buffer(0)
d = json.loads(FILE.read_text()); M = Map(d)
key = lambda q: (round(q[0], 2), round(q[1], 2))

def cut_roads(region):
    out, n = [], 0
    for r in d['roads']:
        L = LineString(r['pts'])
        if not L.intersects(region): out.append(r); continue
        n += 1
        s = [0.0]
        for a, b in zip(r['pts'][:-1], r['pts'][1:]): s.append(s[-1] + math.dist(a, b))
        rest = L.difference(region)
        for piece in getattr(rest, 'geoms', [rest]):
            if piece.is_empty or piece.length < 6: continue
            s0, s1 = L.project(Point(piece.coords[0])), L.project(Point(piece.coords[-1]))
            idx = [i for i in range(len(r['pts'])) if s0 + 0.3 < s[i] < s1 - 0.3]
            pts = [[round(c, 2) for c in piece.coords[0]]] + [r['pts'][i] for i in idx] + [[round(c, 2) for c in piece.coords[-1]]]
            if s0 < 0.3: pts[0] = r['pts'][0]
            if s1 > s[-1] - 0.3: pts[-1] = r['pts'][-1]
            q = {**r, 'pts': pts}; q.pop('longBridge', None); out.append(q)
    d['roads'] = out
    cnt = {}
    for r in d['roads']:
        for q in r['pts']: cnt[key(q)] = cnt.get(key(q), 0) + 1
    for r in d['roads']: r['junctions'] = [i for i, q in enumerate(r['pts']) if cnt.get(key(q), 0) > 1]
    return n

from shapely.ops import unary_union
RW = lambda r: 4.5 if r.get('lanes') == 1 and not r.get('oneway') else r.get('lanes', 2) * 3.25
SW = d.get('sidewalk', 4.5)
before = unary_union([LineString(r['pts']).buffer(RW(r) / 2 + SW) for r in d['roads'] if LineString(r['pts']).intersects(RED)])
n = cut_roads(RED)
after = unary_union([LineString(r['pts']).buffer(RW(r) / 2 + SW) for r in d['roads'] if LineString(r['pts']).distance(RED) < 30])
M.put(before.difference(after).intersection(RED), 'ground', clear=False)   # 道路の下にあった水路・砂浜も地面にする(道路の跡が地面になるように)
for k in ('strips', 'medians'): d[k] = [t for t in d[k] if not RED.contains(Point(t[0], t[1]))]
M.cut(RED, ('parking',))
print('赤: 道路', n, '本を切って、駐車場をなくした')
M.put(BLUE, 'sea')
print('水色: 海に')
FILE.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
