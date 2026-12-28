"""TOKYO: 皇居の二重橋のまわり。広場と石垣の台の上から木をどけ、水面(映り込みを描く所)の形を書き出す → map/nihonbashi-palace.json
build.py のあと、traffic.py・people.py の前に動かす。形そのものは js/tokyo-palace.js。"""
import json
from common import *
WAY = [(-1127, -371), (-1114, -399), (-1286, -468), (-1332, -506), (-1377, -507), (-1386, -466), (-1370, -457), (-1307, -430), (-1342, -350), (-1328, -345), (-1290, -431)]
TERR = [(-1597, -499.5), (-1584.5, -499.5), (-1584.5, -485.5), (-1500, -481.5), (-1494, -506), (-1520, -545), (-1590, -560), (-1622, -530)]   # 伏見櫓の台
GATE = [(-1418, -418), (-1392, -407), (-1383, -428), (-1410, -440)]
POOL = box(-1497, -482, -1292, -272)
if __name__ == '__main__':
    d, t = load('nihonbashi-city.json'), load('nihonbashi-tidy.json')
    if t.get('palaceDone'): raise SystemExit('もう済んでいる(build.py からやり直す)')
    wet = flat(unary_union([shape(w['o'], w.get('h')) for w in d['water']]).intersection(POOL)); tris = []
    for p in polys(wet):
        if p.area < 200: continue
        for q in shapely.get_parts(shapely.constrained_delaunay_triangles(p)) if hasattr(shapely, 'constrained_delaunay_triangles') else shapely.ops.triangulate(p):
            if p.contains(q.representative_point()): tris += [round(v, 2) for c in list(q.exterior.coords)[:3] for v in c]
    area = flat(Polygon(d['palace']).buffer(0).intersection(box(-1760, -780, -1330, -250)).difference(unary_union([shape(w['o'], w.get('h')) for w in d['water']]).buffer(1.2)).difference(Polygon(GATE).buffer(2))); lawn = []
    for p in polys(area.simplify(.6)):
        for q in shapely.get_parts(shapely.constrained_delaunay_triangles(p)): lawn += [round(v, 2) for c in list(q.exterior.coords)[:3] for v in c]
    YAE = Polygon([(2.1 + .456 * -x - .89 * z, -609.4 + .89 * x - .456 * z) for x, z in ((-13.5, -2), (-13.5, 16), (17, 16), (17, -2))])   # 八重洲の門と両わきのビルの前
    keep = unary_union([YAE, Polygon(WAY).buffer(2.5), Polygon(TERR).buffer(3), Polygon(GATE).buffer(3)]); T, n = [], 0
    A = t['trees']; ring = [];
    for k in range(0, len(A), 4):
        if keep.contains(Point(A[k], A[k + 1])): n += 1; continue
        T += A[k:k + 4]
    # 櫓の後ろと、二重橋濠の西の石垣の上は、大きな木で囲む(写真)。手前の岸は松
    rnd = np.random.default_rng(29); near = STRtree([Point(T[k], T[k + 1]) for k in range(0, len(T), 4) if -1720 < T[k] < -1300 and -760 < T[k + 1] < -270]); put = []
    def add(x, z, k, h):
        p = Point(x, z)
        if any((x - a) ** 2 + (z - b) ** 2 < 30 for a, b in put) or len(near.query(p.buffer(4.2), predicate='intersects')) or keep.contains(p) or wet.buffer(1.5).contains(p): return
        put.append((x, z)); T.extend([round(x, 1), round(z, 1), k, h])
    for _ in range(900):
        x, z = rnd.uniform(-1660, -1395), rnd.uniform(-720, -330)
        back = Polygon([(-1650, -505), (-1625, -535), (-1592, -565), (-1518, -550), (-1490, -512), (-1447, -500), (-1402, -606), (-1372, -700), (-1420, -715), (-1470, -600), (-1560, -640), (-1655, -600)])
        south = Polygon([(-1588, -455), (-1497, -452), (-1450, -438), (-1420, -425), (-1430, -380), (-1500, -372), (-1590, -420)])
        if back.contains(Point(x, z)): add(x, z, 7 if rnd.random() < .7 else 0, round(float(rnd.uniform(17, 26)), 1))
        elif south.contains(Point(x, z)) and rnd.random() < .5: add(x, z, 5 if rnd.random() < .6 else 7, round(float(rnd.uniform(9, 14)), 1))
    for x, z in ((-1362, -506), (-1338, -512), (-1300, -478), (-1292, -420), (-1306, -392)): add(x, z, 5, 6.5)
    t['trees'] = T; t['palaceDone'] = 1; (ROOT / 'map/nihonbashi-tidy.json').write_text(json.dumps(t, ensure_ascii=False, separators=(',', ':')))
    (ROOT / 'map/nihonbashi-palace.json').write_text(json.dumps({'pool': tris, 'box': list(POOL.bounds), 'way': WAY, 'terrace': TERR, 'lawn': lawn}, separators=(',', ':')))
    print('どけた木', n, '足した木', len(put), '水面の三角', len(tris) // 6)
