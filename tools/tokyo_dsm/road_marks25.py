# TOKYO(nihonbashi): 停止線(決まりで引く)と、横断歩道の手前のひし形(点群で見つけた所だけ)
# 使い方: python3 -I road_marks25.py <0.25m の格子のフォルダ> <roads_game.json>   (crosswalks25.py の後)
#  交差点の中(道路データの車道交差部)に来る停止線・ひし形は置かない(交差点から出ていく側)。交差部の面は pjunc として map にも入れる(車線の線を引かない所)
#  停止線: 横断歩道ごとに、車が来る側(左側通行: 道の向き +t へ進む車は +側(offset の +)を走り、-t の側から来る)に、
#          しまの端から 2m 手前、太さ 0.45m。両方向の道(と上下線をまとめた横断歩道)は半分ずつ、一方通行は全幅
#  ひし形(横断歩道あり): 停止線の手前 15〜60m を、車線のまん中にそって点群の反射の強さで読み、
#          明るい所が 2.5〜6m 続き、まん中の幅が 1m 以上・両端が 0.6m 以下(ひし形の形。矢印は軸が細い)のものだけ置く
#  map/nihonbashi-city.json: stoplines = [[cx, cz, 向き, 横の長さ]], diamonds = [[cx, cz, 向き]]
# 東京都 区部点群データ(CC BY 4.0)
import json, os, sys, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dsm_sample import ROOT
from int25 import G25
CITY = os.path.join(ROOT, 'map', 'nihonbashi-city.json')
D = json.load(open(CITY)); G = G25(sys.argv[1])
from shapely.geometry import Polygon, Point
from shapely.ops import unary_union
from shapely.strtree import STRtree
RJ = json.load(open(sys.argv[2])); AREA = Polygon(D['area'])
JU = unary_union([Polygon([(q[0], q[2]) for q in o['p']]).buffer(0) for o in RJ if o['k'] == 'T1020']).buffer(0.05).buffer(-0.05).intersection(AREA).simplify(0.1)
JP = [g for g in getattr(JU, 'geoms', [JU]) if g.geom_type == 'Polygon' and g.area > 2]
JT = STRtree(JP)
inj = lambda x, z: any(JP[k].contains(Point(x, z)) for k in JT.query(Point(x, z)))
D['pjunc'] = [[[round(x, 2), round(z, 2)] for x, z in g.exterior.coords[:-1]] for g in JP]
stop, dia = [], []
for c in D['crosswalks']:
    cx, cz, ang, W, Dl = c[:5]; merged = c[5] if len(c) > 5 else 0; oneway = c[6] if len(c) > 6 else 0
    t = np.array([math.sin(ang), math.cos(ang)]); n = np.array([t[1], -t[0]])
    sides = [(-1, 0.0, W / 2, True)] if oneway and not merged else [(-1, 0.0, W / 2, False), (1, -W / 2, 0.0, False)]
    if oneway and not merged: sides = [(-1, -W / 2, W / 2, True)]
    for sgn, lo, hi, _ in sides:
        u0 = Dl / 2 + 2.0 + 0.225
        p = np.array([cx, cz]) + t * sgn * u0 + n * (lo + hi) / 2
        if hi - lo < 1.5 or inj(*p): continue
        stop.append([round(float(p[0]), 2), round(float(p[1]), 2), round(ang, 4), round(hi - lo - 0.3, 2)])
        # ひし形: 車線ごと
        k = max(1, round((hi - lo) / 3.25)); lw = (hi - lo) / k
        for j in range(k):
            o = lo + lw * (j + 0.5)
            us = np.arange(u0 + 15, u0 + 60, 0.25); acr = np.arange(-1.0, 1.01, 0.25)
            P = np.array([cx, cz])[None, None, :] + (t * sgn)[None, None, :] * us[:, None, None] + n[None, None, :] * (o + acr)[None, :, None]
            V = G.sample(P[..., 0], P[..., 1]).reshape(len(us), len(acr))
            v = V[V > 0]
            if len(v) < 100: continue
            B = (V > 1.6 * np.median(v)) & (V > 0)
            wid = B.sum(1) * 0.25; on = wid >= 0.5
            q = 0
            while q < len(us):
                if not on[q]: q += 1; continue
                e = q
                while e + 1 < len(us) and (on[e + 1] or (e + 2 < len(us) and on[e + 2])): e += 1
                L = (e - q + 1) * 0.25
                if 2.5 <= L <= 6.0:
                    seg = wid[q:e + 1]; m3 = len(seg) // 3
                    mid = seg[m3:2 * m3 + 1].max() if m3 else seg.max(); ends = max(seg[:max(1, m3 // 2)].mean(), seg[-max(1, m3 // 2):].mean())
                    if mid >= 1.0 and ends <= 0.6:
                        uc = us[(q + e) // 2]; pc = np.array([cx, cz]) + t * sgn * uc + n * o
                        if not inj(*pc): dia.append([round(float(pc[0]), 2), round(float(pc[1]), 2), round(ang, 4)])
                q = e + 1
D['stoplines'] = stop; D['diamonds'] = dia
json.dump(D, open(CITY, 'w'), ensure_ascii=False, separators=(',', ':'))
print('停止線', len(stop), ' ひし形', len(dia), ' 交差部', len(JP))
