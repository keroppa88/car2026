#!/usr/bin/env python3
"""2026-12-24: 本線から見えない内陸側の物を外す。
1) 塗ってもらった 4 か所の林・建物・街灯(形のまま)
2) 同じ種類の物: 本線(国道134号・西湘バイパス)から屋根や木の先まで見通せず、脇道からも 25 m 以上離れた建物(pick.json の far)と、
   見通せる点が 35% 未満の内陸の林
"""
import json, sys
from pathlib import Path
from shapely.geometry import Polygon, Point
FILE = Path('map/shonan-city.json'); LAMPS = Path('map/shonan-lamps.json')
d = json.loads(FILE.read_text()); pick = json.loads(Path(sys.argv[1]).read_text())
RED = [[1128,-1437.5,1121.5,-1293.25,842.75,-1232,611.5,-1111.5,623.75,-1373.75,1107.75,-1489],
 [1239.25,-1210.5,1232,-1176.25,1200.75,-1125.5,1159.5,-1121.25,1132,-1109.5,1107.25,-1118.25,1104.25,-1232.5,1109,-1263,1196.75,-1269],
 [1757.25,-1351.75,1686,-1269.25,1641.25,-1357.75,1725.25,-1437.5,1781.75,-1434.5,1789.5,-1390.5,1749.25,-1345.5],
 [1771.25,-1312.25,1777,-1296,1751.5,-1280.25,1735,-1315,1759.5,-1341.25]]
RED = [Polygon(list(zip(a[::2], a[1::2]))).buffer(0) for a in RED]
far = set(pick['far']); away = set(pick['woods'])
keep = []; red_b = 0
for i, b in enumerate(d['buildings']):
    p = Polygon(b['p']).buffer(0)
    if any(q.intersection(p).area > p.area * .5 for q in RED): red_b += 1; continue
    if i in far: continue
    keep.append({**b, 'n': b.get('n', i)})
print('建物', len(d['buildings']), '→', len(keep), '(塗り', red_b, ')'); d['buildings'] = keep
woods = []
for i, w in enumerate(d['woods']):
    p = Polygon(w['o'], w.get('h') or []).buffer(0); q = p
    for r in RED: q = q.difference(r)
    if i in away or (q.area < p.area - .5 and q.area < 60): print('林', i, 'なし'); continue
    if q.area < p.area - .5:
        q = max(q.geoms, key=lambda g: g.area) if q.geom_type == 'MultiPolygon' else q
        print('林', i, '面積', round(p.area), '→', round(q.area))
        w = {**w, 'o': [[round(x, 2), round(z, 2)] for x, z in q.exterior.coords[:-1]], 'h': [[[round(x, 2), round(z, 2)] for x, z in h.coords[:-1]] for h in q.interiors]}
    woods.append(w)
d['woods'] = woods; FILE.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
l = json.loads(LAMPS.read_text()); inside = lambda t: any(r.contains(Point(t[0], t[1])) for r in RED)
print('街灯・電柱(塗りの中)', sum(map(inside, l['lamps'])), sum(map(inside, l['poles'])))
gone = {i for i, t in enumerate(l['poles']) if inside(t)}
if gone or any(map(inside, l['lamps'])):
    new = {}; [new.setdefault(i, len(new)) for i in range(len(l['poles'])) if i not in gone]
    l['lamps'] = [t for t in l['lamps'] if not inside(t)]; l['poles'] = [t for i, t in enumerate(l['poles']) if i not in gone]
    l['wires'] = [[new[a], new[b], *r] for a, b, *r in l['wires'] if a in new and b in new]
    LAMPS.write_text(json.dumps(l, ensure_ascii=False, separators=(',', ':')))
