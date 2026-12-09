"""大阪: 本コースのカーブを、オーバルコースのように内側へ傾ける(利用者の線、edits.ROUTE_BANK)。
道の中心の高さ(上り下り)は変えず、路面だけを傾ける: map/osaka-course.json の bank(本コースの点ごとの横の傾き。
路面の高さ = 中心の高さ + bank × 中心からの横の位置(N の向き))。カーブの内側が下がる向きに、いちばん強い所で BANK_MAX。
線の前後 60m でなめらかに 0 へ戻す(切れ目が出ないように)。始まり・終わりの位置は利用者が任せてくれた
動かし方: python3 tools/osaka/route_bank.py  (bank を作り直すだけなので、何度かけてもよい)"""
import json, math
from pathlib import Path
import numpy as np
import edits

OUT = Path(__file__).resolve().parents[2] / 'map/osaka-course.json'
BANK_MAX = 0.30   # 横の傾き(30% ≒ 17°。利用者の指示で、ほかの道とぶつからない範囲で強く)
RAMP = 25         # 前後 25 点(約 75m)でなめらかに


def main():
    d = json.loads(OUT.read_text()); R = d['route']; n = len(R)
    idx = lambda x, z: min(range(n), key=lambda i: (R[i][0] - x) ** 2 + (R[i][2] - z) ** 2)
    T = []
    for i in range(n):
        a, b = R[(i - 1) % n], R[(i + 1) % n]; dx, dz = b[0] - a[0], b[2] - a[2]; l = math.hypot(dx, dz) or 1; T.append((dx / l, dz / l))
    # カーブの向き(内側が N の + か -): 前後 10 点の向きの変わり方
    bank = np.zeros(n)
    for L in edits.ROUTE_BANK:
        a, b = idx(*L[0]), idx(*L[-1])
        if (b - a) % n > n // 2: a, b = b, a   # 走る向きにそろえる
        span = [(a + k) % n for k in range((b - a) % n + 1)]
        turn = 0.0
        for i in span:
            t0, t1 = T[(i - 5) % n], T[(i + 5) % n]; turn += t0[0] * t1[1] - t0[1] * t1[0]
        # N = (tz, -tx)。(x, z) で左回り(cross > 0)の時、内側は … N との内積で決める
        mid = span[len(span) // 2]; t0, t1 = T[(mid - 8) % n], T[(mid + 8) % n]; cvx, cvz = t1[0] - t0[0], t1[1] - t0[1]
        Nm = (T[mid][1], -T[mid][0]); inner = 1 if cvx * Nm[0] + cvz * Nm[1] > 0 else -1
        for k in range(-RAMP, len(span) + RAMP):
            i = (a + k) % n
            u = min(1.0, (k + RAMP) / (2 * RAMP), (len(span) - 1 + RAMP - k) / (2 * RAMP)); u = max(0.0, u); f = u * u * (3 - 2 * u)
            v = -inner * BANK_MAX * f   # 内側(N の inner の向き)を下げる
            if abs(v) > abs(bank[i]): bank[i] = v
        print('カーブ', a, '→', b, '内側', '+N' if inner > 0 else '-N', '点', len(span))
    d['bank'] = [round(float(v), 3) for v in bank]
    # わき道: 傾いたカーブで本コースと重なる所(合流・分かれ目)は、本コースと同じ面になるよう同じだけ傾け(bk)、
    # 道の中心を本コースの傾いた路面の高さまで上げ下げする(bdy)。重なりから離れる所は 60m でなめらかに 0 へ
    hw = lambda i: d['lanes'][i] * 1.75 + 1
    for o in d['spurs']:
        o.pop('bk', None); o.pop('bdy', None)
        P = o['p']; bk = [0.0] * len(P); bdy = [0.0] * len(P); att = []
        for k, q in enumerate(P):
            i = idx(q[0], q[2])
            if abs(bank[i]) < 1e-4: continue
            Nx, Nz = T[i][1], -T[i][0]; lat = (q[0] - R[i][0]) * Nx + (q[2] - R[i][2]) * Nz
            sh = o['ln'][k] * 1.75 + 1
            if abs(lat) < hw(i) + sh - 0.3 and abs(q[1] - R[i][1]) < 1.0:
                a_, b_ = P[max(0, k - 1)], P[min(len(P) - 1, k + 1)]; tx, tz = b_[0] - a_[0], b_[2] - a_[2]; tl = math.hypot(tx, tz) or 1
                sgn = (tz / tl) * Nx + (-tx / tl) * Nz   # わき道の横の向き(N)と本コースの N の向きが逆なら、傾きの符号も逆
                bk[k] = float(bank[i]) * sgn; bdy[k] = float(bank[i]) * lat; att.append(k)
        if not att: continue
        cum = [0.0]
        for k in range(1, len(P)): cum.append(cum[-1] + math.hypot(P[k][0] - P[k - 1][0], P[k][2] - P[k - 1][2]))
        for k in range(len(P)):
            if k in att: continue
            j = min(att, key=lambda a: abs(cum[a] - cum[k])); dist = abs(cum[j] - cum[k])
            if dist >= 60: continue
            u = 1 - dist / 60; f = u * u * (3 - 2 * u); bk[k] = bk[j] * f; bdy[k] = bdy[j] * f
        o['bk'] = [round(v, 3) for v in bk]; o['bdy'] = [round(v, 3) for v in bdy]
        print('  わき道も傾けた点', len([v for v in bk if abs(v) > 1e-3]))
    OUT.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))


if __name__ == '__main__':
    main()
