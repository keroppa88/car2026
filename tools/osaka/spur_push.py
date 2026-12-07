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

def by_end(spurs, e):
    return next((q for q in spurs if math.dist((q['p'][-1][0], q['p'][-1][2]), e) < 2), None)

def fix_sandwich(spurs, items, BLEND=60.0, CL=0.8):
    """2 本の道路のあいだを走る脇道(mv)を整える(利用者の指示):
    1) 同じ所から分かれる相手(sib)と重なる間は、相手と同じ高さ(1 枚の路面)。離れたら BLEND m で元の高さへ
    2) 相手(sib)と、合流する先の道(dst)の両方から、壁がぶつからない間を取るよう横へずらす(高さが 6m 以上ちがう所は気にしない)
    3) 終わりは合流する先の道(dst)と同じ高さにして、なめらかに入る
    items: [(mv の終わり (x, z), sib の終わり (x, z), dst の終わり (x, z))]"""
    for it in items:
        me, se, de = it[:3]; merge = it[3] if len(it) > 3 else True   # merge: False = 隣の道(dst)はよけるだけで、合流しない
        mv, sib, dst = by_end(spurs, me), by_end(spurs, se), by_end(spurs, de)
        if not (mv and sib and dst): continue
        P = mv['p']; m = len(P); hm = lambda j: mv['ln'][j] * LANE / 2 + SHOULDER
        Sq = np.array(sib['p'], dtype=float); Dq = np.array(dst['p'], dtype=float)
        # 2) 横へずらす(ずらす前の形で、両側の近さを見て、真ん中へ寄せる)
        off = np.zeros(m); dirs = [(0.0, 0.0)] * m
        for j, p in enumerate(P):
            ds, i1, sx, sz, sy = seg_near(Sq, p[0], p[2]); dd, i2, dx_, dz_, dy = seg_near(Dq, p[0], p[2])
            needS = sib['ln'][min(i1, len(sib['ln']) - 1)] * LANE / 2 + SHOULDER + hm(j) + CL
            needD = dst['ln'][min(i2, len(dst['ln']) - 1)] * LANE / 2 + SHOULDER + hm(j) + CL
            push = 0.0; ux = uz = 0.0
            if ds < needS and ds > 1.0:
                l = math.hypot(p[0] - sx, p[2] - sz) or 1; ux, uz = (p[0] - sx) / l, (p[2] - sz) / l; push = needS - ds
                room = dd - needD if abs(dy - p[1]) < 6 or True else 99   # 合流先の側の余り
                push = min(push, max(0.0, (push + room) / 2) if room < push else push)
            off[j] = push; dirs[j] = (ux, uz)
        W = 8; sm = np.zeros(m); sd = list(dirs)
        for j in range(m):
            for k in range(max(0, j - W), min(m, j + W + 1)):
                if off[k] > 0:
                    w = 0.5 - 0.5 * math.cos(math.pi * (1 - abs(j - k) / (W + 1)))
                    if off[k] * w > sm[j]: sm[j] = off[k] * w; sd[j] = dirs[k]
        sm = np.maximum(sm, off); sm[:2] = 0; sm[m - 6:] = 0
        for j in range(m):
            if sm[j] > 0: P[j] = [round(float(P[j][0] + sd[j][0] * sm[j]), 2), P[j][1], round(float(P[j][2] + sd[j][1] * sm[j]), 2)]
        # 1) 始まり: 相手と重なる間は同じ高さ
        jc = None; delta = 0.0
        for j in range(m):
            ds, i1, _, _, sy = seg_near(Sq, P[j][0], P[j][2])
            if ds >= sib['ln'][min(i1, len(sib['ln']) - 1)] * LANE / 2 + SHOULDER + hm(j) + CL: jc = j; break
            delta = sy - P[j][1]; P[j][1] = round(sy, 2)
        if not merge:   # 合流しない: 相手から離れたら BLEND m で元の高さへ
            if jc is not None:
                sacc = 0.0
                for j in range(jc, m):
                    if j > jc: sacc += math.dist((P[j - 1][0], P[j - 1][2]), (P[j][0], P[j][2]))
                    if sacc >= BLEND: break
                    u = sacc / BLEND; P[j][1] = round(P[j][1] + delta * (1 - u * u * (3 - 2 * u)), 2)
            print('あいだの脇道を整えた', me, '最大のずれ', round(float(sm.max()), 2), 'm'); continue
        # 3) 終わり: 合流先と重なる間は同じ高さ。その手前 BLEND m でなめらかに
        jd = None
        for j in range(m - 1, -1, -1):
            dd, i2, _, _, dy = seg_near(Dq, P[j][0], P[j][2])
            if dd >= dst['ln'][min(i2, len(dst['ln']) - 1)] * LANE / 2 + SHOULDER + hm(j) + CL: jd = j; break
            P[j][1] = round(dy, 2)
        # あいだ(相手と離れてから、合流先に重なるまで)は、まっすぐな坂でつなぐ
        if jc is not None and jd is not None and jc < jd:
            L = [0.0]
            for j in range(jc + 1, jd + 2): L.append(L[-1] + math.dist((P[j - 1][0], P[j - 1][2]), (P[j][0], P[j][2])))
            y0, y1 = P[jc - 1][1] if jc else P[jc][1], P[jd + 1][1]
            for k, j in enumerate(range(jc, jd + 1)): P[j][1] = round(y0 + (y1 - y0) * L[k] / L[-1], 2)
        print('あいだの脇道を整えた', me, '最大のずれ', round(float(sm.max()), 2), 'm')

def push_from(spurs, items, W=10, CL=0.8, DY=6.0):
    """脇道(mv)を、もう 1 本(ref)から壁が当たらない間まで離す(高さが DY m 以上ちがう所は気にしない)。始まり・終わりの 3 点は動かさない。
    items: [(mv の終わり (x, z), ref の終わり (x, z))]"""
    for me, re_ in items:
        mv, ref = by_end(spurs, me), by_end(spurs, re_)
        if not (mv and ref): continue
        Q = np.array(ref['p'], dtype=float); P = mv['p']; m = len(P); raw = np.zeros(m); dirs = [(0.0, 0.0)] * m
        for j, p in enumerate(P):
            dd, i, qx, qz, qy = seg_near(Q, p[0], p[2])
            if abs(qy - p[1]) >= DY or dd < 0.5: continue
            need = ref['ln'][min(i, len(ref['ln']) - 1)] * LANE / 2 + SHOULDER + mv['ln'][j] * LANE / 2 + SHOULDER + CL
            if need > dd: l = math.hypot(p[0] - qx, p[2] - qz) or 1; raw[j] = need - dd; dirs[j] = ((p[0] - qx) / l, (p[2] - qz) / l)
        off = np.zeros(m); sd = list(dirs)
        for j in range(m):
            for k in range(max(0, j - W), min(m, j + W + 1)):
                if raw[k] > 0:
                    w = 0.5 - 0.5 * math.cos(math.pi * (1 - abs(j - k) / (W + 1)))
                    if raw[k] * w > off[j]: off[j] = raw[k] * w; sd[j] = dirs[k]
        off = np.maximum(off, raw); off[:3] = 0; off[m - 3:] = 0
        for j in range(m):
            if off[j] > 0: P[j] = [round(float(P[j][0] + sd[j][0] * off[j]), 2), P[j][1], round(float(P[j][2] + sd[j][1] * off[j]), 2)]
        print('離した脇道', me, '最大', round(float(off.max()), 2), 'm')
