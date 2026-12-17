# 首都高を運転席の目の高さでたどる視点を作る(走れる道としてつじつまが合うかを絵で確かめる)
# 使い方: python3 -I drive_views.py <出発 x> <出発 z> <道のり m> <分かれ道の選び方 例: "SLLS"> <出力 views.json> [名前]
#   分かれ道の選び方: 帯のはし・途中で別の帯へ移れる所ごとに 1文字。S = まっすぐ(曲がりの少ない方), L = 左へ, R = 右へ。文字が尽きたら S
#   出発点にいちばん近い帯の点から、帯の向き(OSM の進む向き)にたどる。20m おきに目(高さ +2.2m)と 35m 先の注目点
import json, math, os, sys
import numpy as np
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
H = json.load(open(os.path.join(ROOT, 'map', 'nihonbashi-city.json')))['highways']
x0, z0, dist, choice, out = float(sys.argv[1]), float(sys.argv[2]), float(sys.argv[3]), sys.argv[4], sys.argv[5]
name = sys.argv[6] if len(sys.argv) > 6 else 'd'
P = [np.array(o['p']) for o in H]
best = min(((np.hypot(p[:, 0] - x0, p[:, 2] - z0).min(), i, int(np.argmin(np.hypot(p[:, 0] - x0, p[:, 2] - z0)))) for i, p in enumerate(P)))
_, si, sj = best
path = []; ci = 0; visited = set()
def heading(p, j):
    a, b = p[max(0, j - 1)], p[min(len(p) - 1, j + 1)]; d = b - a; return math.atan2(d[2], d[0])
while True:
    p = P[si]
    for j in range(sj, len(p)): path.append((si, j))
    # 次の帯: このはしから 1m・高さ 0.5m 以内で始まる帯(はじめの点)か、途中の点(合流)
    e = p[-1]; hd = heading(p, len(p) - 1); cands = []
    for k, q in enumerate(P):
        if k == si: continue
        d = np.hypot(q[:, 0] - e[0], q[:, 2] - e[2]); j = int(np.argmin(d))
        if d[j] < 1.0 and abs(q[j, 1] - e[1]) < 0.5 and j < len(q) - 1:
            turn = (heading(q, j) - hd + math.pi) % (2 * math.pi) - math.pi
            cands.append((turn, k, j))
    if not cands or len(path) * 2 > dist * 2: break
    c = choice[ci] if ci < len(choice) else 'S'; ci += 1 if len(cands) > 1 else 0
    if len(cands) > 1 and c == 'L': t = min(cands)   # 左: 角度が小さい(z が下向きの画面で左回り)
    elif len(cands) > 1 and c == 'R': t = max(cands)
    else: t = min(cands, key=lambda v: abs(v[0]))
    if (t[1], t[2]) in visited: break
    visited.add((t[1], t[2])); si, sj = t[1], t[2] + 1
pts = np.array([P[i][j] for i, j in path])
s = np.concatenate([[0], np.cumsum(np.hypot(np.diff(pts[:, 0]), np.diff(pts[:, 2])))])
V = []; k = 0
for d in np.arange(0, min(dist, s[-1] - 36), 20.0):
    a = np.interp(d, s, np.arange(len(s))); b = np.interp(d + 35, s, np.arange(len(s)))
    ia, ib = int(a), int(b)
    e, t = pts[ia], pts[ib]
    V.append({'name': f'{name}_{k:02d}', 'eye': [round(float(e[0]), 1), round(float(e[1]) + 2.2, 1), round(float(e[2]), 1)],
              'at': [round(float(t[0]), 1), round(float(t[1]) + 1.2, 1), round(float(t[2]), 1)], 'fov': 70}); k += 1
json.dump(V, open(out, 'w'))
print(name, '帯', len({i for i, _ in path}), '本をたどった', round(float(s[-1])), 'm, 視点', len(V))
