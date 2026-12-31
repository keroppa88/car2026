"""赤城山: (25,344) の直角の曲がり(道の点 468〜486)を、半径 10m のなだらかなカーブに置きかえる(2027-01-01、利用者の水色の指示)。
点の数と高さはそのまま(点の番号を使うほかのデータを変えない)。内側のガードレールの手直し(railCurves)は、新しいカーブと重なるので外す。
fineRoad: 路面と線を細かい曲線で描く区間。何度実行しても同じ結果。"""
import json, math
P = 'map/akagi-course.json'; d = json.load(open(P)); r = d['route']
A, B, R = 468, 486, 10
a0, a1, b0, b1 = [(r[k][0], r[k][2]) for k in (470, 472, 480, 482)]
if not d.get('fineRoad'):
    n = lambda p, q: ((q[0] - p[0]) / math.dist(p, q), (q[1] - p[1]) / math.dist(p, q))
    u, v = n(a0, a1), n(b0, b1)
    c = u[0] * v[1] - u[1] * v[0]; t = ((b0[0] - a1[0]) * v[1] - (b0[1] - a1[1]) * v[0]) / c
    X = (a1[0] + u[0] * t, a1[1] + u[1] * t); turn = math.acos(u[0] * v[0] + u[1] * v[1]); T = R * math.tan(turn / 2)
    s = math.copysign(1, c); C = (X[0] - u[0] * T - u[1] * R * s, X[1] - u[1] * T + u[0] * R * s); S = (X[0] - u[0] * T - C[0], X[1] - u[1] * T - C[1])
    arc = [(C[0] + S[0] * math.cos(q) - S[1] * math.sin(q), C[1] + S[0] * math.sin(q) + S[1] * math.cos(q)) for q in (s * turn * k / 60 for k in range(61))]
    ahead = lambda p, o, w: (p[0] - o[0]) * w[0] + (p[1] - o[1]) * w[1]
    path = [(r[k][0], r[k][2]) for k in range(A, B + 1) if ahead((r[k][0], r[k][2]), arc[0], u) < -1 and k < 477] + arc + [(r[k][0], r[k][2]) for k in range(A, B + 1) if ahead((r[k][0], r[k][2]), arc[-1], v) > 1 and k > 477]
    L = [0]
    for p, q in zip(path, path[1:]): L.append(L[-1] + math.dist(p, q))
    j = 0; new = []
    for k in range(A, B + 1):
        g = L[-1] * (k - A) / (B - A)
        while j + 2 < len(L) and L[j + 1] < g: j += 1
        f = (g - L[j]) / (L[j + 1] - L[j]); new.append([path[j][i] + (path[j + 1][i] - path[j][i]) * f for i in (0, 1)])
    for _ in range(2): new = [new[0]] + [[(new[k - 1][i] + 2 * new[k][i] + new[k + 1][i]) / 4 for i in (0, 1)] for k in range(1, len(new) - 1)] + [new[-1]]   # まっすぐとカーブのつなぎ目をなじませる
    for k, p in zip(range(A, B + 1), new): r[k][0], r[k][2] = round(p[0], 2), round(p[1], 2)
    d['railCurves'] = [q for q in d['railCurves'] if not (q['from'] == 473 and q['to'] == 483)]
    d['fineRoad'] = [[A - 2, B + 2]]
    json.dump(d, open(P, 'w'), ensure_ascii=False, separators=(',', ':'))
def rad(i):
    a, b, c = [(r[k][0], r[k][2]) for k in (i - 1, i, i + 1)]; s = abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2
    return round(math.dist(a, b) * math.dist(b, c) * math.dist(a, c) / 4 / max(s, 1e-9), 1)
for k in range(A - 1, B + 2): print(k, r[k], '半径', rad(k), '間', round(math.dist((r[k][0], r[k][2]), (r[k - 1][0], r[k - 1][2])), 2))
