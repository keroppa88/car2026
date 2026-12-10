"""大阪: まん中の壁の始まりで、2 本の道が近すぎて(相手の路面の上に壁の場所が来て)壁が途切れる所を直す(利用者の赤い線)。
2 本の道を横に少しずつ離して、中心の間を SEP(9.8m = まん中の壁の区間と同じ)以上にする。離す量はなめらかに(前後 25m で 0 に戻る)。
map/osaka-course.json に直接かける(何度かけても同じ)。"""
import json, math, sys
sys.path.insert(0, 'tools/osaka')
import edits

SEP, FADE = 9.8, 25.0

def fix(d, a, b, z0, z1):
    A, B = d['spurs'][a]['p'], d['spurs'][b]['p']
    def nearest(P, x, z):   # P の上で (x, z) にいちばん近い点の番号
        return min(range(len(P)), key=lambda k: (P[k][0] - x) ** 2 + (P[k][2] - z) ** 2)
    def normal(P, i):
        p, q = P[max(0, i - 1)], P[min(len(P) - 1, i + 1)]; dx, dz = q[0] - p[0], q[2] - p[2]; L = math.hypot(dx, dz) or 1
        return dz / L, -dx / L
    # 足りない間(A の点ごと)
    lack = []
    for i, p in enumerate(A):
        if not (min(z0, z1) - FADE <= p[2] <= max(z0, z1) + FADE): continue
        j = nearest(B, p[0], p[2]); q = B[j]
        lack.append((i, j, p[2], max(0.0, SEP - math.hypot(q[0] - p[0], q[2] - p[2]))))
    def need(z):   # なめらかにふくらませた、足りない間
        return max([L * 0.5 * (1 + math.cos(math.pi * min(1.0, abs(z - zz) / FADE))) if abs(z - zz) < FADE else 0.0 for _, _, zz, L in lack if L > 0] + [0.0])
    for P, other in ((A, B), (B, A)):
        moves = []
        for i, p in enumerate(P):
            n = need(p[2])
            if n <= 0: continue
            nx, nz = normal(P, i); o = other[nearest(other, p[0], p[2])]
            if (o[0] - p[0]) * nx + (o[2] - p[2]) * nz > 0: nx, nz = -nx, -nz   # 相手と反対へ
            moves.append((i, nx * n / 2, nz * n / 2))
        for i, mx, mz in moves: P[i][0] = round(P[i][0] + mx, 3); P[i][2] = round(P[i][2] + mz, 3)

if __name__ == '__main__':
    p = 'map/osaka-course.json'; d = json.load(open(p))
    for g in edits.MEDIAN_GAPS: fix(d, g['a'], g['b'], *g['z'])
    json.dump(d, open(p, 'w'), separators=(',', ':'), ensure_ascii=False)
