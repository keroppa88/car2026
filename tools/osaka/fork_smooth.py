"""分かれ目をなめらかにつなぐ(利用者が塗った所 edits.FORK_SMOOTH)。
太い道(親)の終わりで 2 本(子)に分かれる所: 子は親と同じ中心線から出ていて、合わせた幅が親より細く、壁が段になって途切れる。
子それぞれを、行く側へ横にずらして、外側の端を親の端にそろえる。ずらす量は、分かれ目から 45m かけて 0 へなめらかに戻す。"""
import math

LANE, SHOULDER, TAPER = 3.5, 1.0, 45.0   # 路肩は osaka-map.js の SHOULDER と同じ
half = lambda ln: ln * LANE / 2 + SHOULDER

def inside(poly, x, z):
    c = False; m = len(poly)
    for i in range(m):
        x1, z1 = poly[i]; x2, z2 = poly[(i + 1) % m]
        if (z1 > z) != (z2 > z) and x < (x2 - x1) * (z - z1) / (z2 - z1) + x1: c = not c
    return c

def apply(spurs, polys):
    n = 0
    for par in spurs:
        if par['end'] != 'fork': continue
        e = par['p'][-1]
        if not any(inside(o, e[0], e[2]) or any(inside(o, e[0] + dx, e[2] + dz) for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1))) for o in polys): continue   # ふちちょうどでも(1m 以内)
        kids = [k for k in spurs if k is not par and math.dist((k['p'][0][0], k['p'][0][2]), (e[0], e[2])) < 0.5]
        if len(kids) != 2: continue
        a = par['p'][-2]; tx, tz = e[0] - a[0], e[2] - a[2]; l = math.hypot(tx, tz) or 1; nx, nz = tz / l, -tx / l
        Hp = half(par['ln'][-1])
        # 行く側: 2 本を比べて、親の横向きで見て右にある方を +1(60m 先で比べる)
        lat = []
        for k in kids:
            q = k['p'][min(len(k['p']) - 1, 20)]; lat.append((q[0] - e[0]) * nx + (q[2] - e[2]) * nz)
        if abs(lat[0] - lat[1]) < 1: continue
        sides = [1, -1] if lat[0] > lat[1] else [-1, 1]
        for k, sd in zip(kids, sides):
            P = k['p']; off0 = sd * (Hp - half(k['ln'][0])); s = 0.0; out = []
            for i, p in enumerate(P):
                if i: s += math.dist((P[i - 1][0], P[i - 1][2]), (p[0], p[2]))
                if s >= TAPER: out.append(p); continue
                b = P[max(0, i - 1)]; c = P[min(len(P) - 1, i + 1)]; dx, dz = c[0] - b[0], c[2] - b[2]; ll = math.hypot(dx, dz) or 1
                u = s / TAPER; w = 1 - u * u * (3 - 2 * u)
                out.append([round(p[0] + dz / ll * off0 * w, 2), p[1], round(p[2] - dx / ll * off0 * w, 2)])
            k['p'] = out
        n += 1
    return n
