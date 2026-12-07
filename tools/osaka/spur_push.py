"""本コースに沿って走る脇道を、本コースから少し離す(利用者の指示)。
分かれ目(脇道の始まり)から GORE m までは、もとのまま(分かれていく所)。その先で、本コースとの中心のあいだが
「本コースの半分の幅 + 脇道の半分の幅 + 高欄 2 枚 + すき間」に足りない所を、本コースから遠い側へ押し出す。
押し出す量は前後になめらかにつなぐ(急に曲がらない)。押し出した道の先につながる道(子)は動かさないよう、終わりの近くは 0。
edits.SPUR_PUSH: [(脇道の始まりの点 x, z), GORE m]"""
import math
import numpy as np

LANE, SHOULDER, CLEAR = 3.5, 1.0, 1.3   # CLEAR: 高欄 2 枚(0.4 × 2)+ すき間 0.5m

def ring_near(R, ln, x, z):
    A = R; B = np.roll(R, -1, axis=0); dx = B[:, 0] - A[:, 0]; dz = B[:, 2] - A[:, 2]
    t = np.clip(((x - A[:, 0]) * dx + (z - A[:, 2]) * dz) / (dx * dx + dz * dz + 1e-9), 0, 1)
    px = A[:, 0] + dx * t; pz = A[:, 2] + dz * t; dd = np.hypot(px - x, pz - z); i = int(np.argmin(dd))
    return float(dd[i]), i, float(px[i]), float(pz[i])

def apply(route, lanes, spurs, items):
    R = np.array(route, dtype=float); n_done = 0
    for (sx, sz), gore in items:
        sp = next((s for s in spurs if math.dist((s['p'][0][0], s['p'][0][2]), (sx, sz)) < 1.5), None)
        if sp is None: continue
        P = sp['p']; m = len(P); s_acc = [0.0]
        for j in range(1, m): s_acc.append(s_acc[-1] + math.dist((P[j - 1][0], P[j - 1][2]), (P[j][0], P[j][2])))
        raw = np.zeros(m); away = []
        for j, p in enumerate(P):
            dd, i, px, pz = ring_near(R, lanes, p[0], p[2])
            l = math.hypot(p[0] - px, p[2] - pz) or 1; away.append(((p[0] - px) / l, (p[2] - pz) / l))
            need = lanes[i] * LANE / 2 + SHOULDER + sp['ln'][j] * LANE / 2 + SHOULDER + CLEAR
            if s_acc[j] >= gore and dd < need + 15: raw[j] = max(0.0, need - dd)
        # 始まりで脇道が本コースより幅広いと、脇道の反対側の高欄が本コースの外へはみ出す(段になる)。
        # 始まりを行く側へ (脇道の半分 - 本コースの半分) ずらし、反対側の端を本コースの端にそろえる。分かれ目の長さで 0 へ
        _, i0, _, _ = ring_near(R, lanes, P[0][0], P[0][2])
        wide = sp['ln'][0] * LANE / 2 - lanes[i0] * LANE / 2
        jf = next((j for j in range(m) if ring_near(R, lanes, P[j][0], P[j][2])[0] > 2), None)
        if wide > 0 and jf is not None:
            for j in range(m):
                if s_acc[j] >= gore: break
                u = s_acc[j] / gore; raw[j] = max(raw[j], wide * (1 - u * u * (3 - 2 * u)))
                if j < jf: away[j] = away[jf]   # 本コースの真上では向きが決まらないので、離れ始めた所の向き
        if raw.max() <= 0: continue
        # なめらかに: 前後 10 点(30m)のなかの最大を、ゆるい山の形でつなぐ
        off = np.zeros(m); W = 10
        for j in range(m):
            for k in range(max(0, j - W), min(m, j + W + 1)):
                if raw[k] > 0: w = 0.5 - 0.5 * math.cos(math.pi * (1 - abs(j - k) / (W + 1))); off[j] = max(off[j], raw[k] * w)
        off = np.maximum(off, raw); off[m - 3:] = 0
        for j in range(m):
            if off[j] > 0: P[j] = [round(float(P[j][0] + away[j][0] * off[j]), 2), P[j][1], round(float(P[j][2] + away[j][1] * off[j]), 2)]
        n_done += 1
        print('押し出した脇道', (sx, sz), '最大', round(float(off.max()), 2), 'm')
    return n_done

def seg_near(Q, x, z, closed=False):
    """折れ線 Q(点の並び [x,y,z])の、(x, z) にいちばん近い点: 距離, 番号, 近い点 x, z, 高さ"""
    A = Q if closed else Q[:-1]; B = np.roll(Q, -1, axis=0) if closed else Q[1:]
    dx = B[:, 0] - A[:, 0]; dz = B[:, 2] - A[:, 2]
    t = np.clip(((x - A[:, 0]) * dx + (z - A[:, 2]) * dz) / (dx * dx + dz * dz + 1e-9), 0, 1)
    px = A[:, 0] + dx * t; pz = A[:, 2] + dz * t; dd = np.hypot(px - x, pz - z); i = int(np.argmin(dd))
    return float(dd[i]), i, float(px[i]), float(pz[i]), float(A[i, 1] + (B[i, 1] - A[i, 1]) * t[i])

def apply_avoid(route, lanes, spurs, items, W=15, DY=6.0):
    """本コースとほかの脇道(avoid)の両方から離す。高さが DY m 以上ちがう所(上下に重なる)は気にしない。
    items: [(脇道の始まり (x, z), 分かれ目の長さ m, [よける脇道の始まり (x, z), ...])]"""
    R = np.array(route, dtype=float)
    for (sx, sz), gore, avoid in items:
        sp = next((q for q in spurs if math.dist((q['p'][0][0], q['p'][0][2]), (sx, sz)) < 1.5), None)
        if sp is None: continue
        obs = [(R, lambda i: lanes[i], True, True)]
        for ax, az in avoid:
            o = next((q for q in spurs if math.dist((q['p'][0][0], q['p'][0][2]), (ax, az)) < 1.5), None)
            if o is not None: obs.append((np.array(o['p'], dtype=float), (lambda L: lambda i: L[min(i, len(L) - 1)])(o['ln']), False, False))
        P = sp['p']; m = len(P); s_acc = [0.0]
        for j in range(1, m): s_acc.append(s_acc[-1] + math.dist((P[j - 1][0], P[j - 1][2]), (P[j][0], P[j][2])))
        raw = np.zeros(m); away = [(0.0, 0.0)] * m
        for j, p in enumerate(P):
            best = 0.0
            for Q, lnf, closed, isRing in obs:
                if isRing and s_acc[j] < gore: continue   # 本コースとの分かれ目(合流する所)はそのまま
                dd, i, px, pz, py = seg_near(Q, p[0], p[2], closed)
                if abs(py - p[1]) >= DY: continue
                need = lnf(i) * LANE / 2 + SHOULDER + sp['ln'][j] * LANE / 2 + SHOULDER + CLEAR
                if need - dd > best:
                    l = math.hypot(p[0] - px, p[2] - pz) or 1; best = need - dd; away[j] = ((p[0] - px) / l, (p[2] - pz) / l)
            raw[j] = best
        if raw.max() <= 0: continue
        off = np.zeros(m); dirs = [list(a) for a in away]
        for j in range(m):
            for k in range(max(0, j - W), min(m, j + W + 1)):
                if raw[k] > 0:
                    w = 0.5 - 0.5 * math.cos(math.pi * (1 - abs(j - k) / (W + 1)))
                    if raw[k] * w > off[j]: off[j] = raw[k] * w; dirs[j] = away[k]
        off = np.maximum(off, raw); off[m - 3:] = 0
        for j in range(m):
            if off[j] > 0: P[j] = [round(float(P[j][0] + dirs[j][0] * off[j]), 2), P[j][1], round(float(P[j][2] + dirs[j][1] * off[j]), 2)]
        print('よけた脇道', (sx, sz), '最大', round(float(off.max()), 2), 'm')

def level(route, spurs, items, BLEND=60.0):
    """脇道の高さを、始まりから赤線の所まで本コースの路面にそろえる(高低差のすき間をなくす。利用者の指示)。
    その先は BLEND m かけて元の高さへもどす(坂は急になってよい)。items: [(脇道の始まり (x, z), 赤線 [(x, z), (x, z)])]"""
    R = np.array(route, dtype=float)
    for (sx, sz), line in items:
        sp = next((q for q in spurs if math.dist((q['p'][0][0], q['p'][0][2]), (sx, sz)) < 1.5), None)
        if sp is None: continue
        P = sp['p']; m = len(P); (ax, az), (bx, bz) = line
        # 赤線を横切る点(赤線の左右の向きが変わる所)
        side = lambda p: (bx - ax) * (p[2] - az) - (bz - az) * (p[0] - ax)
        jc = next((j for j in range(1, m) if side(P[j - 1]) * side(P[j]) <= 0), None)
        if jc is None: continue
        delta = 0.0
        for j in range(jc + 1):
            _, i, px, pz, py = seg_near(R, P[j][0], P[j][2], True); delta = py - P[j][1]; P[j][1] = round(py, 2)
        sacc = 0.0
        for j in range(jc + 1, m):
            sacc += math.dist((P[j - 1][0], P[j - 1][2]), (P[j][0], P[j][2]))
            if sacc >= BLEND: break
            u = sacc / BLEND; P[j][1] = round(P[j][1] + delta * (1 - u * u * (3 - 2 * u)), 2)
        print('高さをそろえた脇道', (sx, sz), '赤線の所の差', round(delta, 2), 'm')

def dip(spurs, items):
    """脇道を、ある所のまわりだけなめらかに下げる(交差する上の道路とのすき間を作る。利用者の指示)。items: [(脇道の始まり (x, z), 中心 (x, z), 下げる m, 半径 m)]"""
    for (sx, sz), (cx, cz), dy, rad in items:
        sp = next((q for q in spurs if math.dist((q['p'][0][0], q['p'][0][2]), (sx, sz)) < 1.5), None)
        if sp is None: continue
        for p in sp['p']:
            d = math.dist((p[0], p[2]), (cx, cz))
            if d < rad: u = d / rad; p[1] = round(p[1] - dy * (1 - u * u * (3 - 2 * u)), 2)
        print('下げた脇道', (sx, sz), dy, 'm')

def level_pair(spurs, items, BLEND=60.0):
    """同じ所から分かれる 2 本の脇道の、重なっている間(中心のあいだが sep m より近い間)を同じ高さにする(上下から合流して路面が重なるのを、1 枚の路面にする。利用者の指示)。
    動かすのは車線の少ない方(ln_move)。重なりが終わったら BLEND m かけて元の高さへ(坂は急になってよい)。items: [(始まり (x, z), ln_move, ln_ref, sep)]"""
    for (sx, sz), lm, lr, sep in items:
        st = [q for q in spurs if math.dist((q['p'][0][0], q['p'][0][2]), (sx, sz)) < 1.5]
        mv = next((q for q in st if q['ln'][0] == lm), None); rf = next((q for q in st if q['ln'][0] == lr), None)
        if mv is None or rf is None: continue
        R = np.array(rf['p'], dtype=float); P = mv['p']; m = len(P); jc = None; delta = 0.0
        for j in range(m):
            dd, _, _, _, py = seg_near(R, P[j][0], P[j][2])
            if dd >= sep: jc = j; break
            delta = py - P[j][1]; P[j][1] = round(py, 2)
        if jc is None: continue
        sacc = 0.0
        for j in range(jc, m):
            if j > jc: sacc += math.dist((P[j - 1][0], P[j - 1][2]), (P[j][0], P[j][2]))
            if sacc >= BLEND: break
            u = sacc / BLEND; P[j][1] = round(P[j][1] + delta * (1 - u * u * (3 - 2 * u)), 2)
        print('重なる間を同じ高さにした脇道', (sx, sz), '点', jc, '差', round(delta, 2), 'm')
