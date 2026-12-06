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
