# 首都高(map/nihonbashi-city.json の highways)が「走れる道」としてつじつまが合っているかを調べる
# 使い方: python3 -I check_highways.py [--list] [--json 出力.json]
#  はし: つながる(別の帯の点と 1m・高さ 0.3m 以内)/ 地面(高さ 0 で一般道が 8m 以内)/ トンネル(口の印 pt、または掘割の深さで続きがない)/ 地図の端 / 行き止まり
#  食い違い: 別の帯と平面では 1m 以内なのに高さが 0.3m 以上ちがうはし
#  急な坂: 2m ごとの傾きが 10% をこえる所
#  ふさぐ壁: 壁高欄がある(wm で開けていない)ふちが、同じ高さ(±1m)の別の帯の路面の内側に 0.5m 以上入っている所(車線をふさぐ)
#  重なりの高さ不足: 平面で 3m 以内に近づく別の帯(向きが逆・交わる)なのに高さの差が 5m 未満(上下に重ならない = ぶつかる)
#  空中で切れる: 高さ 0.3m 以上で終わり、続きがない(行き止まりのうち空中のもの)
import json, math, os, sys
import numpy as np
from scipy.spatial import cKDTree
from shapely.geometry import Point, Polygon, LineString
from shapely.prepared import prep
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
D = json.load(open(os.path.join(ROOT, 'map', 'nihonbashi-city.json')))
H = D['highways']; LANE = 3.25
area = Polygon(D['area']); edge = area.exterior
roads = [LineString(r['pts']) for r in D['roads'] if len(r['pts']) >= 2]
rp = np.concatenate([np.array([L.interpolate(s).coords[0] for s in np.arange(0, L.length + 1e-6, 2.0)]) for L in roads])
rtree = cKDTree(rp)
P, own, idx, HW = [], [], [], []
for i, o in enumerate(H):
    p = np.array(o['p']); wl = np.array(o['wl']); wr = np.array(o['wr'])
    for j in range(len(p)): P.append(p[j]); own.append(i); idx.append(j); HW.append((wl[j], wr[j]))
P = np.array(P); own = np.array(own); idx = np.array(idx)
TG = []
for o in H:
    q = np.array(o['p'])[:, [0, 2]]; g = np.gradient(q, axis=0); g /= np.linalg.norm(g, axis=1, keepdims=True) + 1e-9; TG += list(g)
TG = np.array(TG)
tree = cKDTree(P[:, [0, 2]])
res = {'重なりの高さ不足': [], 'つながる': [], '地面': [], 'トンネル': [], '地図の端': [], '地図の端(地面)': [], '行き止まり(空中)': [], '行き止まり(地上)': [], '食い違い': [], '急な坂': [], 'ふさぐ壁': []}
for i, o in enumerate(H):
    p = np.array(o['p']); n = len(p)
    for e, f in ((0, 1), (n - 1, n - 2)):
        if o.get('pt') and o['pt'][0 if e == 0 else 1]: res['トンネル'].append((i, e)); continue   # トンネル・覆われた区間の口
        q = p[e]; near = [k for k in tree.query_ball_point(q[[0, 2]], 1.0) if own[k] != i]
        ok = [k for k in near if abs(P[k, 1] - q[1]) < 0.3]
        if ok: res['つながる'].append((i, e)); continue
        if near: res['食い違い'].append((i, e, round(float(min(abs(P[k, 1] - q[1]) for k in near)), 2), q.round(1).tolist())); continue
        if edge.distance(Point(q[0], q[2])) < 15 or not area.contains(Point(q[0], q[2])): res['地図の端'].append((i, e)); continue
        if q[1] <= -1: res['トンネル'].append((i, e)); continue
        if abs(q[1]) < 0.3 and rtree.query_ball_point(q[[0, 2]], 8.0): res['地面'].append((i, e)); continue
        if abs(q[1]) < 0.3 and edge.distance(Point(q[0], q[2])) < 60: res['地図の端(地面)'].append((i, e)); continue   # 地面に下りたが、つながる一般道が地図の範囲の外
        res['行き止まり(空中)' if abs(q[1]) >= 0.3 else '行き止まり(地上)'].append((i, e, q.round(1).tolist()))
    d = np.hypot(np.diff(p[:, 0]), np.diff(p[:, 2])); g = np.abs(np.diff(p[:, 1])) / np.maximum(d, 0.1)
    for j in np.where(g > 0.10)[0]: res['急な坂'].append((i, int(j), round(float(g[j]) * 100), p[j].round(1).tolist()))
    # ふち
    tg = np.gradient(p[:, [0, 2]], axis=0); tg /= np.linalg.norm(tg, axis=1, keepdims=True) + 1e-9
    nv = np.stack([-tg[:, 1], tg[:, 0]], 1); wl = np.array(o['wl']); wr = np.array(o['wr'])
    wmk = np.array(o.get('wm') or [0] * n)
    for bit, sd in ((1, -1), (2, 1)):
        ex = p[:, [0, 2]] + nv * (sd * (wl if sd < 0 else wr))[:, None]
        for j, nb in enumerate(tree.query_ball_point(ex, 12.0)):
            if abs(p[j, 1]) < 0.3 or (wmk[j] & bit): continue
            for k in nb:
                if own[k] == i or abs(P[k, 1] - p[j, 1]) > 1.0: continue
                v = ex[j] - P[k, [0, 2]]; nk = np.array([-TG[k][1], TG[k][0]]); lat_ = np.dot(v, nk)
                if abs(np.dot(v, TG[k])) < 2.0 and -HW[k][0] + 0.5 < lat_ < HW[k][1] - 0.5: res['ふさぐ壁'].append((i, j, sd, p[j].round(1).tolist(), round(float(np.dot(TG[k], tg[j])), 2))); break
for a, b in tree.query_pairs(3.0):
    if own[a] == own[b] or np.dot(TG[a], TG[b]) > 0.5: continue
    if abs(P[a, 1] - P[b, 1]) < 5.0 and min(abs(P[a, 1]), abs(P[b, 1])) > 0.3: res['重なりの高さ不足'].append((int(own[a]), int(own[b]), P[a].round(1).tolist(), P[b].round(1).tolist()))
print('帯', len(H))
for k, v in res.items(): print(f'{k}: {len(v)}')
if '--list' in sys.argv:
    for k in ('行き止まり(空中)', '行き止まり(地上)', '食い違い', 'ふさぐ壁'):
        for v in res[k][:40]: print(k, v)
if '--json' in sys.argv: json.dump(res, open(sys.argv[sys.argv.index('--json') + 1], 'w'), ensure_ascii=False, default=str)
