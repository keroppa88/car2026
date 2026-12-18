# TOKYO(nihonbashi): 日比谷公会堂(市政会館)を、東京都の点群(DSM)の高さから段のある形のランドマークにする
#  - 足元: OSM の建物(nihonbashi-city.json の buildings のうち、日比谷公会堂の位置にあるもの)。その建物は buildings から外す
#  - 段: 点群の高さ(地面から)が しきい値 以上の所を、まとまり(いちばん大きいもの)ごとに向きをそろえた長方形にして、下の段の上に積む
#    (6階の本体 → 中央の少し高い所 → 時計塔の段 3つ)
#  - 色: れんが(茶色)、窓は縦長(classic)
# 使い方: python3 -I hibiya_hall.py <格子のフォルダ(dsm_full)>
# 東京都 区部点群データ(CC BY 4.0) / OpenStreetMap contributors (ODbL)
import json, os, sys
import numpy as np
from scipy import ndimage
from shapely.geometry import Polygon, Point, MultiPoint
from shapely import affinity
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dsm_sample import ROOT, DSM

AT = (-1304, 496)   # 日比谷公会堂のあたり(ゲームの座標)
CITY = os.path.join(ROOT, 'map', 'nihonbashi-city.json'); LMK = os.path.join(ROOT, 'map', 'nihonbashi-landmarks.json')
D = json.load(open(CITY)); LM = json.load(open(LMK))
if any(L['label'] == '日比谷公会堂' for L in LM['landmarks']): sys.exit('もう入っている')
k = min(range(len(D['buildings'])), key=lambda i: Polygon(D['buildings'][i]['p']).distance(Point(*AT)) + (0 if Polygon(D['buildings'][i]['p']).area > 2000 else 1e9))
FP = Polygon(D['buildings'][k]['p']).buffer(0)
d = DSM(sys.argv[1])
C = 0.5; x0, z0, x1, z1 = FP.bounds
X, Z = np.meshgrid(np.arange(x0, x1, C) + C / 2, np.arange(z0, z1, C) + C / 2)
T = d.sample(X.ravel(), Z.ravel())['top'].reshape(X.shape)
M = np.array([FP.contains(Point(a, b)) for a, b in zip(X.ravel(), Z.ravel())]).reshape(X.shape)
T = np.where(M, np.nan_to_num(T), 0)

# 足元の向き(いちばん長い辺)。段の長方形はこの向きにそろえる
mr = FP.minimum_rotated_rectangle; cs = list(mr.exterior.coords)
ang = max(((np.degrees(np.arctan2(b[1] - a[1], b[0] - a[0])), np.hypot(b[0] - a[0], b[1] - a[1])) for a, b in zip(cs, cs[1:])), key=lambda v: v[1])[0]
def rect(mask):   # まとまりの点を、足元の向きにそろえた長方形にする
    pts = MultiPoint([(a, b) for a, b in zip(X[mask], Z[mask])])
    r = affinity.rotate(pts, -ang, origin=(0, 0)); bx0, bz0, bx1, bz1 = r.bounds
    box = Polygon([(bx0 - C / 2, bz0 - C / 2), (bx1 + C / 2, bz0 - C / 2), (bx1 + C / 2, bz1 + C / 2), (bx0 - C / 2, bz1 + C / 2)])
    return affinity.rotate(box, ang, origin=(0, 0))

body = T[M & (T > 15)]; H0 = float(np.median(body))
tiers = [(FP, 0.0, H0)]   # (形, 下, 上)
prev = FP
for thr in (27.3, 31.0, 36.0, 40.0, 45.0):
    m = ndimage.binary_opening(M & (T >= thr), iterations=2)
    lab, n = ndimage.label(m)
    if n == 0: break
    big = lab == (np.argmax(np.bincount(lab.ravel())[1:]) + 1)
    if big.sum() * C * C < 6: break
    poly = rect(big).intersection(prev)
    if poly.area < 6: break
    top = float(np.percentile(T[big], 60))
    tiers.append((poly, tiers[-1][2], max(top, tiers[-1][2] + 1.5)))
    prev = poly
for p, a, b in tiers: print(f'  段 {a:5.1f}〜{b:5.1f}m 面積 {p.area:7.1f}m²')

walls, roofs = [], []
def ring(poly):
    r = list(poly.exterior.coords)[:-1]
    if Polygon(r).exterior.is_ccw: r = r[::-1]   # 外から見て表になる向き
    return r
for poly, a, b in tiers:
    r = ring(poly)
    for (ax, az), (bx, bz) in zip(r, r[1:] + r[:1]):
        walls += [ax, a, az, bx, a, bz, bx, b, bz, ax, a, az, bx, b, bz, ax, b, az]
    # 屋根(扇形に三角形。長方形・凸の足元なら十分)
    from shapely import constrained_delaunay_triangles
    for t in constrained_delaunay_triangles(poly).geoms:
        (p0, q0), (p1, q1), (p2, q2) = list(t.exterior.coords)[:3]
        roofs += [p0, b, q0, p1, b, q1, p2, b, q2]
LM['landmarks'].append({'color': '#8d5b45', 'roofColor': '#6f6a62', 'style': 6, 'label': '日比谷公会堂',
                        'walls': [round(v, 2) for v in walls], 'roofs': [round(v, 2) for v in roofs],
                        'fp': [[[round(x, 2), round(z, 2)] for x, z in list(FP.exterior.coords)[:-1]]]})
del D['buildings'][k]
json.dump(LM, open(LMK, 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump(D, open(CITY, 'w'), ensure_ascii=False, separators=(',', ':'))
print(f'日比谷公会堂: 建物 {k} を外し、ランドマークに {len(tiers)} 段(高さ {tiers[-1][2]:.1f}m まで)')
