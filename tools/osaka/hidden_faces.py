"""本コース(環状線)から絶対に見えない建物の面と、底面を見つける(利用者の指示)。
- 見る位置: 環状線の上に 18m おき、運転席(路面 +1.2m: 中央・左右の端)と後ろからの視点(+5.5m: 左右の端、端の 6m 外)。
  逆走しても同じ位置から見るので、向きは関係ない(どの向きも見たことにする)
- 面が見える = どれか 1 つの見る位置から、面の上の点のどれか 1 つが、ほかの建物にさえぎられずに見える(表側から)
- さえぎる物は建物の屋上の縁だけ(高架の路面などはさえぎらない扱い = 残す側に倒す)。ぎりぎりは残す: 縁が 1m 以上上を通る時だけ「隠れた」とする
- 隣の建物とくっついた壁は、ひとまず残す(利用者の指示): 壁の外側すぐ(0.6m)が別の建物の中なら残す
結果: buildings[i].x = 消す壁(元の p の順の辺の番号)、buildings[i].xr = 1 なら屋上を消す、landmarks の w / r に xw / xr(消す面の番号)
動かし方: python3 tools/osaka/hidden_faces.py  (map/osaka-course.json を書きかえる)"""
import json, math, sys, time
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[2]; OUT = ROOT / 'map/osaka-course.json'
NB = 7200            # 向きの細かさ(0.05°)
MARGIN = 1.0         # さえぎる縁が、見る線よりこれだけ上を通る時だけ隠れたとする(m)
STEP = 6             # 見る位置の間かく(環状線の点 3m × 6 = 18m)

SW_TOP = 1.1 + 1.65   # 遮音壁の上の端(路面から): 高欄 1.1m + 遮音壁 1.65m

def near_sw(segs, x, z):
    for ax, az, bx, bz in segs:
        dx, dz = bx - ax, bz - az; t = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz or 1)))
        if math.hypot(ax + dx * t - x, az + dz * t - z) < 3.5: return True
    return False

def wall_side(route, lanes, i, segs):
    """route[i] の左右(+1 / -1)に遮音壁があるか"""
    n = len(route); p = route[i]; q = route[(i + 1) % n]; tx, tz = q[0] - p[0], q[2] - p[2]; l = math.hypot(tx, tz) or 1; nx, nz = tz / l, -tx / l
    h = lanes[i] * 3.5 / 2 + 1.0 + 0.3
    return {sd for sd in (1, -1) if near_sw(segs, p[0] + nx * sd * h, p[2] + nz * sd * h)}, (nx, nz), h

def views(route, lanes, segs):
    n = len(route); V = []
    for i in range(0, n, STEP):
        p = route[i]; ws, (nx, nz), _ = wall_side(route, lanes, i, segs)
        half = lanes[i] * 3.5 / 2 + 2.5
        for off, h in [(0, 1.2), (half - 1, 1.2), (-half + 1, 1.2), (half, 5.5), (-half, 5.5), (half + 6, 5.5), (-half - 6, 5.5), (0, 5.5)]:
            if h > 5 and abs(off) >= half and (1 if off > 0 else -1) in ws: continue   # 遮音壁のある側は、壁の外からは見ない(カメラは路面の上)
            V.append((p[0] + nx * off, p[1] + h, p[2] + nz * off))
    return np.array(V, dtype=np.float64)

def inside(poly, x, z):
    c = False; m = len(poly)
    for i in range(m):
        x1, z1 = poly[i]; x2, z2 = poly[(i + 1) % m]
        if (z1 > z) != (z2 > z) and x < (x2 - x1) * (z - z1) / (z2 - z1) + x1: c = not c
    return c

def main():
    d = json.loads(OUT.read_text()); B = d['buildings']; LM = d['landmarks']
    segs = [(L[k][0], L[k][1], L[k + 1][0], L[k + 1][1]) for L in d.get('soundWalls', []) for k in range(len(L) - 1)]
    V = views(d['route'], d['lanes'], segs)
    # ---- さえぎる縁(建物の屋上の縁 + 遮音壁の上の端) ----
    E = []
    R = d['route']; n = len(R); wsl = [wall_side(R, d['lanes'], i, segs) for i in range(n)]
    for i in range(n):
        j = (i + 1) % n; ws, (nx, nz), h = wsl[i]; ws2, (nx2, nz2), h2 = wsl[j]
        for sd in ws & ws2:
            E.append((R[i][0] + nx * sd * h, R[i][2] + nz * sd * h, R[j][0] + nx2 * sd * h2, R[j][2] + nz2 * sd * h2, min(R[i][1], R[j][1]) + SW_TOP))
    print('遮音壁の縁', len(E), flush=True)
    for b in B:
        P = b['p']; top = (b.get('g') or 0) + b['h']
        for k in range(len(P)):
            (x1, z1), (x2, z2) = P[k], P[(k + 1) % len(P)]; E.append((x1, z1, x2, z2, top))
    E = np.array(E, dtype=np.float64)
    # ---- 調べる面と、その上の点 ----
    # 面: (種類, 建物番号, 面番号), 表の向き (nx, ny, nz)(0,0,0 = どちらからでも), 点
    faces = []; pts = []; pface = []
    grid = {}   # くっついた壁を見るための升目
    for bi, b in enumerate(B):
        P = b['p']
        x0 = min(p[0] for p in P); x1 = max(p[0] for p in P); z0 = min(p[1] for p in P); z1 = max(p[1] for p in P)
        for gx in range(int(x0 // 50), int(x1 // 50) + 1):
            for gz in range(int(z0 // 50), int(z1 // 50) + 1): grid.setdefault((gx, gz), []).append(bi)
    def in_other(x, z, me):
        for bj in grid.get((int(x // 50), int(z // 50)), []):
            if bj != me and inside(B[bj]['p'], x, z): return True
        return False
    for bi, b in enumerate(B):
        P = b['p']; m = len(P)
        area = sum(P[k][0] * P[(k + 1) % m][1] - P[(k + 1) % m][0] * P[k][1] for k in range(m)); s = 1 if area > 0 else -1   # 外向き
        g = b.get('g') or 0; y0 = max(g, 0); y1 = g + b['h']
        for k in range(m):
            (xa, za), (xb, zb) = P[k], P[(k + 1) % m]; L = math.hypot(xb - xa, zb - za)
            if L < 0.05: continue
            nx, nz = s * (zb - za) / L, -s * (xb - xa) / L   # 反時計回り(x 右・z 下の図で)なら外向き
            mx, mz = (xa + xb) / 2, (za + zb) / 2
            # 外向きの確認(外側 0.3m が自分の中なら向きを逆に)
            if inside(P, mx + nx * 0.3, mz + nz * 0.3): nx, nz = -nx, -nz
            if in_other(mx + nx * 0.6, mz + nz * 0.6, bi): continue   # くっついた壁は残す(調べない)
            fi = len(faces); faces.append(('w', bi, k, nx, 0.0, nz))
            nw = max(2, min(7, int(L / 4) + 2)); hs = [y1 - 0.2, (y0 + y1) / 2, y0 + 0.5]
            for a in range(nw):
                t = 0.03 + 0.94 * a / (nw - 1); x = xa + (xb - xa) * t + nx * 0.05; z = za + (zb - za) * t + nz * 0.05
                for y in hs: pts.append((x, y, z)); pface.append(fi)
        if y1 <= 26 or b.get('rc') is not None:   # 描いている屋上
            fi = len(faces); faces.append(('r', bi, 0, 0.0, 1.0, 0.0))
            cx = sum(p[0] for p in P) / m; cz = sum(p[1] for p in P) / m
            for p in P[:: max(1, m // 8)]: pts.append((p[0] * 0.9 + cx * 0.1, y1 + 0.05, p[1] * 0.9 + cz * 0.1)); pface.append(fi)
            pts.append((cx, y1 + 0.05, cz)); pface.append(fi)
    # 名のある建物(PLATEAU LOD2): 向きは分からないので両側から調べる。底面(いちばん低い所の水平な面)は消す
    lm_bottom = {}
    for li, lm in enumerate(LM):
        if 'w' not in lm: continue
        ymin = min(p[1] for poly in lm['w'] + lm.get('r', []) for p in poly)
        for kind in ('w', 'r'):
            for k, poly in enumerate(lm.get(kind, [])):
                ys = [p[1] for p in poly]
                if kind == 'r' and max(ys) - min(ys) < 0.05 and max(ys) < ymin + 0.6: lm_bottom.setdefault(li, []).append(k); continue   # 底面
                fi = len(faces); faces.append(('l' + kind, li, k, 0.0, 0.0, 0.0))
                cx = sum(p[0] for p in poly) / len(poly); cy = sum(ys) / len(poly); cz = sum(p[2] for p in poly) / len(poly)
                for p in poly[:: max(1, len(poly) // 8)]: pts.append((p[0] * 0.9 + cx * 0.1, p[1] * 0.9 + cy * 0.1, p[2] * 0.9 + cz * 0.1)); pface.append(fi)
                pts.append((cx, cy, cz)); pface.append(fi)
    pts = np.array(pts, dtype=np.float64); pface = np.array(pface); F = np.array([f[3:] for f in faces], dtype=np.float64)
    print('面', len(faces), '点', len(pts), '見る位置', len(V), 'さえぎる縁', len(E), flush=True)
    seen = np.zeros(len(faces), bool); t0 = time.time()
    twopi = 2 * math.pi
    for vi, (vx, vy, vz) in enumerate(V):
        live = ~seen[pface]; idx = np.nonzero(live)[0]
        if not len(idx): break
        P = pts[idx]; fid = pface[idx]; dx = P[:, 0] - vx; dy = P[:, 1] - vy; dz = P[:, 2] - vz
        fn = F[fid]; front = (fn[:, 0] == 0) & (fn[:, 1] == 0) & (fn[:, 2] == 0) | ((-dx * fn[:, 0] - dy * fn[:, 1] - dz * fn[:, 2]) > 0)   # 表側から
        idx = idx[front]; dx = dx[front]; dy = dy[front]; dz = dz[front]; fid = fid[front]
        if not len(idx): continue
        dp = np.hypot(dx, dz) + 1e-6; ep = dy / dp
        bp = (np.floor((np.arctan2(dz, dx) % twopi) / twopi * NB)).astype(np.int64) % NB
        # 縁を向きの升目に並べる(縁の両端の向きのあいだの升目すべて。距離は遠い方の端、高さの角度は低い方の端 = さえぎりにくい側)
        ax = E[:, 0] - vx; az = E[:, 1] - vz; bx = E[:, 2] - vx; bz = E[:, 3] - vz
        da = np.hypot(ax, az) + 1e-6; db = np.hypot(bx, bz) + 1e-6
        ta = np.arctan2(az, ax) % twopi; tb = np.arctan2(bz, bx) % twopi
        dt = (tb - ta + math.pi) % twopi - math.pi; t_lo = np.where(dt >= 0, ta, tb); span = np.abs(dt)
        ee = (E[:, 4] - vy - MARGIN) / np.maximum(da, db); dd = np.maximum(da, db)
        b0 = np.floor(t_lo / twopi * NB).astype(np.int64); b1 = np.floor((t_lo + span) / twopi * NB).astype(np.int64)
        ok = ee > -2; b0 = b0[ok]; b1 = b1[ok]; ee = ee[ok]; dd = dd[ok]
        # 端の升目は半分しかかからないので入れない(残す側に倒す)
        cnt = np.maximum(0, b1 - b0 - 1); rep = np.repeat(np.arange(len(b0)), cnt)
        off = np.arange(len(rep)) - np.repeat(np.cumsum(cnt) - cnt, cnt)
        eb = (b0[rep] + 1 + off) % NB; ev = ee[rep]; edd = dd[rep]
        # 点は自分の升目と両隣の 3 つ(どれか 1 つで見えれば見える)
        pb = np.concatenate([bp, (bp + 1) % NB, (bp - 1) % NB]); pd = np.tile(dp, 3); pe = np.tile(ep, 3); pi = np.tile(np.arange(len(idx)), 3)
        allb = np.concatenate([eb, pb]); alld = np.concatenate([edd, pd - 0.3]); isp = np.concatenate([np.zeros(len(eb), bool), np.ones(len(pb), bool)])
        val = np.concatenate([np.clip(ev, -50, 50), np.full(len(pb), -60.0)])
        o = np.lexsort((alld, allb)); allb = allb[o]; val = val[o]; isp = isp[o]
        key = allb * 1000.0 + val; cm = np.maximum.accumulate(key) - allb * 1000.0   # 升目ごとの、手前までの縁の高さの角度の最大
        prev = np.empty_like(cm); prev[0] = -60; prev[1:] = cm[:-1]; prev[np.r_[True, allb[1:] != allb[:-1]]] = -60
        vis_rows = np.nonzero(isp)[0]; pidx = pi[o[vis_rows] - len(eb)]
        visible = pe[o[vis_rows] - len(eb)] > prev[vis_rows]
        seen[fid[np.unique(pidx[visible])]] = True
        if vi % 200 == 0: print(vi, '/', len(V), '見えた面', int(seen.sum()), '%.0fs' % (time.time() - t0), flush=True)
    # ---- 書き出し ----
    for b in B: b.pop('x', None); b.pop('xr', None)
    for lm in LM: lm.pop('xw', None); lm.pop('xr', None)
    nw = nr = nl = 0
    for (kind, i, k, *_), s in zip(faces, seen):
        if s: continue
        if kind == 'w': B[i].setdefault('x', []).append(k); nw += 1
        elif kind == 'r': B[i]['xr'] = 1; nr += 1
        else: LM[i].setdefault('xw' if kind == 'lw' else 'xr', []).append(k); nl += 1
    for li, ks in lm_bottom.items(): LM[li].setdefault('xr', []).extend(ks)
    print('消す: 壁', nw, '屋上', nr, '名のある建物の面', nl, '底面', sum(len(v) for v in lm_bottom.values()))
    OUT.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))

if __name__ == '__main__': main()
