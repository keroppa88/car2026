"""大阪: 上り・下りが並んで走る道のまん中の壁(利用者が線を引いた所、edits.MEDIAN_WALLS)。
2 本の道(どちらも 2 車線)の中心線を、線からそれぞれ 道の半分の幅 + 0.4m の所へ横にずらす。
するとそれぞれの内側の高欄が線の両側に背中合わせに立ち、まん中の壁になる(路面は重ならない)。
- 線は角があるので、なめらかにしてから使う(道ががたがたにならないように。利用者の指示)
- ずらす道: 線から 8m 以内を 30 点以上並んで走る道。その道は線から 16m 以内の点を全部ずらす(途中で切れて段にならないように)
- 線の両端 30m でなめらかに元へ戻す
- ずらした道の端につながる別の道(分かれていく道)は、つなぎ目のずれを 30m かけて 0 に戻す
動かし方: python3 tools/osaka/median_split.py  (map/osaka-course.json を書きかえる。もとのデータにかけること)"""
import json, math
from pathlib import Path
from shapely.geometry import LineString, Point
import edits

OUT = Path(__file__).resolve().parents[2] / 'map/osaka-course.json'
H2 = 2 * 1.75 + 1.0   # 2 車線の道の半分の幅
TAPER = 30.0


def smooth_line(line, step=2.0, win=12, passes=4):
    n = max(2, int(line.length / step) + 1)
    pts = [line.interpolate(line.length * k / (n - 1)) for k in range(n)]; xs = [p.x for p in pts]; zs = [p.y for p in pts]
    for _ in range(passes):
        nx_, nz_ = xs[:], zs[:]
        for k in range(1, n - 1):
            m = min(win, k, n - 1 - k)   # 端の近くは窓を小さく(端の点は動かさない)
            nx_[k] = sum(xs[k - m:k + m + 1]) / (2 * m + 1); nz_[k] = sum(zs[k - m:k + m + 1]) / (2 * m + 1)
        xs, zs = nx_, nz_
    return LineString(list(zip(xs, zs)))


def shift(line, x, z, side=None):
    """点 (x, z) をずらす量。線の範囲の外は 0。side: 道が線のどちら側か(道ごとに決めた側。点ごとに決めると、線をまたぐ所で反対へ飛ぶ)"""
    p = Point(x, z); s = line.project(p)
    if s <= 0 or s >= line.length: return 0.0, 0.0
    a, b = line.interpolate(max(0, s - 2)), line.interpolate(min(line.length, s + 2))
    tx, tz = b.x - a.x, b.y - a.y; tl = math.hypot(tx, tz) or 1; nx, nz = tz / tl, -tx / tl
    c = line.interpolate(s); lat = (x - c.x) * nx + (z - c.y) * nz
    if side is None: side = 1 if lat >= 0 else -1
    u = min(1.0, s / TAPER, (line.length - s) / TAPER); w = u * u * (3 - 2 * u)
    dl = (side * (H2 + 0.4) - lat) * w
    return nx * dl, nz * dl


def main():
    d = json.loads(OUT.read_text()); S = d['spurs']
    for li, L in enumerate(edits.MEDIAN_WALLS):
        line = smooth_line(LineString(L)); st_height = li in edits.MEDIAN_SAME_HEIGHT
        mains = [i for i, o in enumerate(S) if sum(o['ln']) / len(o['ln']) >= 1.8 and sum(1 for q in o['p'] if line.distance(Point(q[0], q[2])) < 8) >= 30]   # 2 車線の道だけ(1 車線の分かれ道は除く)
        moved_end = {}   # もとの端の点 → ずらした量
        n = 0
        def lat_sign(x, z):
            s_ = line.project(Point(x, z)); a, b = line.interpolate(max(0, s_ - 2)), line.interpolate(min(line.length, s_ + 2)); c = line.interpolate(s_)
            return 1 if (x - c.x) * (b.y - a.y) - (z - c.y) * (b.x - a.x) >= 0 else -1
        for i in mains:
            P = S[i]['p']
            sides = [lat_sign(q[0], q[2]) for q in P if line.distance(Point(q[0], q[2])) < 16 and 0 < line.project(Point(q[0], q[2])) < line.length]
            sd = 1 if sum(sides) >= 0 else -1   # 道がおもに線のどちら側を走るか
            for k, q in enumerate(P):
                if line.distance(Point(q[0], q[2])) > 16: continue
                dx, dz = shift(line, q[0], q[2], sd)
                if k in (0, len(P) - 1): moved_end[(round(q[0], 1), round(q[2], 1))] = (dx, dz)
                q[0] = round(q[0] + dx, 2); q[2] = round(q[2] + dz, 2); n += 1
        # 高さ: 壁の区間では、2 本の道を同じ高さ(高いほう)にそろえ、壁が 1 つにつながるようにする(利用者の指示)。
        # 壁の区間の外へは、道に沿って 120m かけて元の高さへ戻す
        if st_height:
            zone = {}
            def side_of(x, z):
                s_ = line.project(Point(x, z)); a, b = line.interpolate(max(0, s_ - 2)), line.interpolate(min(line.length, s_ + 2)); c = line.interpolate(s_)
                return 1 if (x - c.x) * (b.y - a.y) - (z - c.y) * (b.x - a.x) >= 0 else -1
            pts = [(i, k, S[i]['p'][k], side_of(S[i]['p'][k][0], S[i]['p'][k][2])) for i in mains for k in range(len(S[i]['p']))]
            for i in mains:
                for k, q in enumerate(S[i]['p']):
                    p_ = Point(q[0], q[2]); s_ = line.project(p_)
                    if s_ <= 0 or s_ >= line.length or line.distance(p_) > 16: continue
                    sq = side_of(q[0], q[2])   # 壁の向こう側の道(線の反対側)だけを見る
                    other = [(r[2][1], (r[2][0] - q[0]) ** 2 + (r[2][2] - q[2]) ** 2) for r in pts if r[3] != sq and 64 < (r[2][0] - q[0]) ** 2 + (r[2][2] - q[2]) ** 2 < 225]
                    if other: zone[(i, k)] = max(q[1], min(other, key=lambda t: t[1])[0]) - q[1]
            for i in mains:
                P = S[i]['p']; ks = [k for k in range(len(P)) if (i, k) in zone]
                if not ks: continue
                # 壁の区間の入口・出口で 150m かけて高さを変える。道の外側(区間の外)に 150m ない時(すぐ手前が分かれ目など)は、
                # 足りない分を区間の中へ回す(道の始まり・終わりの点は動かさない: つながる道とずれないように)
                T = 150.0
                cum = [0.0] * len(P)
                for k in range(1, len(P)): cum[k] = cum[k - 1] + math.hypot(P[k][0] - P[k - 1][0], P[k][2] - P[k - 1][2])
                base = {k: zone.get((i, k)) for k in range(len(P))}
                kin, kout = ks[0], ks[-1]
                a0 = min(T, cum[kin]); a1 = min(T, cum[-1] - cum[kout])
                t0, t1 = cum[kin] - a0, cum[kout] + a1   # 変える区間の始まり・終わり(道に沿った長さ)
                dy = [0.0] * len(P)
                for k in range(len(P)):
                    x = cum[k]
                    if x <= t0 or x >= t1: continue
                    v = base[k] if base[k] is not None else (zone[(i, kin)] if k < kin else zone[(i, kout)])
                    u = min(1.0, (x - t0) / T, (t1 - x) / T); dy[k] = v * u * u * (3 - 2 * u)
                for k in range(len(P)): P[k][1] = round(P[k][1] + dy[k], 2)
        # つながる別の道: つなぎ目のずれを 30m で 0 に
        for i, o in enumerate(S):
            if i in mains: continue
            P = o['p']
            for idxs in (range(len(P)), range(len(P) - 1, -1, -1)):
                idxs = list(idxs); q0 = P[idxs[0]]; key = (round(q0[0], 1), round(q0[2], 1))
                if key not in moved_end: continue
                dx, dz = moved_end[key]; acc = 0.0; prev = q0[:]
                for k in idxs:
                    q = P[k]; acc += math.hypot(q[0] - prev[0], q[2] - prev[2]); prev = q[:]
                    if acc >= TAPER: break
                    u = 1 - acc / TAPER; f = u * u * (3 - 2 * u)
                    q[0] = round(q[0] + dx * f, 2); q[2] = round(q[2] + dz * f, 2)
                print('  つながる道', i, 'のつなぎ目を合わせた')
        print('まん中の壁の線', round(line.length), 'm: ずらした道', mains, '点', n)
    d.pop('medianWalls', None)
    OUT.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))


if __name__ == '__main__':
    main()
