# TOKYO(nihonbashi): 一般道(roads)の切れ目・破綻を調べる
#  1 切れ目: 道の端が、別の道のすぐそば(0.3〜12m)まで来ているのにつながっていない
#  2 交差点の印もれ: 道の端が別の道の途中にくっついているのに、その道の junctions(白線を切る所)に入っていない
#  3 折り返し: 道の向きが 150° 以上急に折れる所(帯がねじれる)
#  4 重なり: 2本の道がほぼ同じ所を 70% 以上重なって通る
#  5 建物がふさぐ: 浮いていない建物が車道に 20m² 以上かかる
#  6 水の上: 橋でない道が水の上を 5m 以上通る
#  7 点の重なり: 0.05m 未満の短い区間
# 使い方: python3 -I check_roads.py [--json 出力]
import json, os, sys
import numpy as np
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Polygon, Point
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dsm_sample import ROOT
D = json.load(open(os.path.join(ROOT, 'map', 'nihonbashi-city.json')))
R = [r for r in D['roads'] if len(r['pts']) > 1]
LANE = 3.25
W = lambda r: 4.5 if r['lanes'] == 1 and not r['oneway'] else r['lanes'] * LANE
L = [LineString(r['pts']) for r in R]
TL = STRtree(L)
AREA = Polygon(D['area'])
b = D['bounds']; print('bounds', b) if '--v' in sys.argv else None
x0, z0, x1, z1 = (b['minX'], b['minZ'], b['maxX'], b['maxZ']) if isinstance(b, dict) else b
out = {k: [] for k in ['切れ目', '交差点の印もれ', '折り返し', '重なり', '建物がふさぐ', '水の上', '点の重なり']}
PTS = np.array([p for r in R for p in r['pts']]); OWN = np.concatenate([[i] * len(r['pts']) for i, r in enumerate(R)]); IDX = np.concatenate([np.arange(len(r['pts'])) for r in R])
TP = cKDTree(PTS)
for i, r in enumerate(R):
    p = np.array(r['pts'])
    for e in (0, len(p) - 1):
        q = p[e]
        if min(q[0] - x0, x1 - q[0], q[1] - z0, z1 - q[1]) < 5 or AREA.exterior.distance(Point(q)) < 8: continue   # 地図の端(範囲の輪のふち)
        near = [j for j in TL.query(Point(q).buffer(12)) if j != i]
        if not near: continue
        dj = [(L[j].distance(Point(q)), j) for j in near]
        dmin, j = min(dj)
        same = [k for k in TP.query_ball_point(q, 0.3) if OWN[k] != i]
        if dmin < 0.3:
            # くっついている: 相手の点でなければ(途中にくっつく)、相手の junctions に入っているか
            if same:
                for k in same:
                    o = R[OWN[k]]; ii = IDX[k]
                    if 0 < ii < len(o['pts']) - 1 and ii not in o['junctions']: out['交差点の印もれ'].append((OWN[k], int(ii), [round(q[0], 1), round(q[1], 1)]))
            else: out['交差点の印もれ'].append((j, -1, [round(q[0], 1), round(q[1], 1)]))
            continue
        # 0.3〜12m: 道の幅の内側に端があれば見た目はつながっている。幅の外なら切れ目
        if dmin > W(R[j]) / 2 + 0.5 or dmin > 0.3 and not R[j]['oneway'] and dmin > W(R[j]) / 2:
            out['切れ目'].append((i, e, j, round(dmin, 1), [round(q[0], 1), round(q[1], 1)]))
    d = np.diff(p, axis=0); n = np.hypot(*d.T)
    for k in np.nonzero(n < 0.05)[0]: out['点の重なり'].append((i, int(k)))
    u = d[n >= 0.05] / n[n >= 0.05][:, None]
    for k in range(len(u) - 1):
        if u[k] @ u[k + 1] < np.cos(np.radians(150)): out['折り返し'].append((i, k, [round(p[k + 1][0], 1), round(p[k + 1][1], 1)]))
for i, li in enumerate(L):
    for j in TL.query(li.buffer(1.0)):
        if j <= i: continue
        ov = li.intersection(L[j].buffer(1.0)).length
        if ov > 10 and ov > 0.7 * min(li.length, L[j].length): out['重なり'].append((i, int(j), round(ov)))
RB = [LineString(r['pts']).buffer(W(r) / 2, cap_style=2) for r in R]; TR = STRtree(RB)
for bi, bd in enumerate(D['buildings']):
    if bd.get('y0'): continue
    P = Polygon(bd['p']).buffer(0)
    for j in TR.query(P):
        a = RB[j].intersection(P).area
        if a > 20: out['建物がふさぐ'].append((bi, int(j), round(a), [round(c) for c in P.centroid.coords[0]])); break
WP = [Polygon(w['o'] if 'o' in w else w['p']).buffer(0) for w in D['water']]; TW = STRtree(WP)
for i, r in enumerate(R):
    if r['bridge']: continue
    for j in TW.query(L[i]):
        s = L[i].intersection(WP[j]).length
        if s > 5: out['水の上'].append((i, round(s), [round(c) for c in L[i].interpolate(L[i].project(WP[j].centroid)).coords[0]])); break
for k, v in out.items(): print(f'{k}: {len(v)}')
if '--json' in sys.argv: json.dump(out, open(sys.argv[sys.argv.index('--json') + 1], 'w'), ensure_ascii=False, default=int)
