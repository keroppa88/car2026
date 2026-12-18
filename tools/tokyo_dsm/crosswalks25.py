# TOKYO(nihonbashi): 横断歩道を東京都の点群の「反射の強さ」から見つける(白いペンキは強く返る)
# 【0.25m 版】格子は las_grid25.py の 0.25m(int25.py で読む)。道を横切る向きは 0.25m おき。
#  しまが道の向きにまっすぐ続くもの(となりの列の、点のある所どうしの形の相関の中央値 0.2 以上)だけ。導流帯の斜めのしまを外す
#  しまのくり返しの間隔が 0.8〜1.5m(横断歩道の白 45cm・すき間 45〜90cm)の強さが、0.5〜5m の中で 35% 以上あるものだけ(車線の線などを外す)
#  見つけた横断歩道は、その道の車道の端から端まで(roads[].w = 東京都の道路データで測った車道の幅)にする(途中で切れないように)
# 使い方: python3 -I crosswalks25.py <0.25m の格子のフォルダ> <roads_game.json(plateau_roads.py)>
#  反射の強さの格子(int_raster.py。ゲームの座標、0.5m)を、道路ごとに道にそって読む:
#   道にそって 0.5m おきに、道を横切る 1列(車道の幅 + 両側 3m。OSM の道の線は実物から数 m ずれることがあるので広めに)を読む
#   しま模様の列: となりどうしの差の中央値 / 列の中央値 ≥ 0.3(白と地がかわるがわる。白線 1本・一様な面は小さい)
#                かつ 列の明るい所(90%)≥ その道の前後 ±12m の列の中央値(道そのものの明るさ)の 1.5 倍
#                (中央通りのような明るい舗装でも、白線はさらに明るい)
#                または 列の中央値 ≥ 前後 ±12m の列の 25% の値(暗いアスファルト)の 1.6 倍
#   その列が 2.5〜7m 続き、前後(2〜5m 先)の列にしま模様がない(ちらつき 0.25 未満)か暗い所を 1つの横断歩道とする
#   横の範囲: その列の中で明るいマス(道の明るさの 1.3 倍)がある所。3m 以上で、車道の幅の 6 割以上(矢印・文字は狭い)
#  交差点(道どうしがつながる点)から 30m より遠い所は、車道の幅の 85% 以上を横切るものだけ(矢印・ひし形などの路面の印を外す)
#  同じ横断歩道を 2本の道が見つけたら、横に長いほうを残す
#  結果: map/nihonbashi-city.json の crosswalks = [[cx, cz, ang, W, D], ...]
#        ang = 白線の向き(道の向き。atan2(tx, tz))、W = 道を横切る長さ、D = 白線の長さ
# 使い方: python3 -I crosswalks.py <int_raster.py の出力>
# 東京都 区部点群データ(CC BY 4.0)
import json, os, sys
import numpy as np
from shapely.geometry import LineString
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dsm_sample import ROOT
CITY = os.path.join(ROOT, 'map', 'nihonbashi-city.json')
D = json.load(open(CITY))
from int25 import G25
G = G25(sys.argv[1]); sample = G.sample
LANE = 3.25
KINDS = {'trunk', 'primary', 'secondary', 'tertiary', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street'}
found = []
CC_MIN = float(os.environ.get('CC_MIN', '0.2'))
PER_MIN = float(os.environ.get('PER_MIN', '0.35'))
for ri, r in enumerate(D['roads']):
    if r['kind'] not in KINDS or len(r['pts']) < 2: continue
    L = LineString(r['pts'])
    if L.length < 6: continue
    cw_w = r.get('w') or (4.5 if r['lanes'] == 1 and not r['oneway'] else r['lanes'] * LANE)
    half = cw_w / 2 + 1.5
    S = np.arange(0.25, L.length, 0.5); off = np.arange(-half + 0.125, half, 0.25)
    Aa = np.array([L.interpolate(s).coords[0] for s in S]); Bb = np.array([L.interpolate(min(L.length, s + 0.3)).coords[0] for s in S])
    Tg = Bb - Aa; bad = np.linalg.norm(Tg, axis=1) < 1e-6; Tg[bad] = Tg[np.argmax(~bad)] if (~bad).any() else [1, 0]
    Tg /= np.linalg.norm(Tg, axis=1, keepdims=True); Nn = np.c_[Tg[:, 1], -Tg[:, 0]]
    Q = Aa[:, None, :] + Nn[:, None, :] * off[None, :, None]
    V = sample(Q[..., 0].ravel(), Q[..., 1].ravel()).reshape(len(S), len(off)).astype(float)
    med = np.full(len(S), np.nan); tex = np.zeros(len(S)); p90 = np.zeros(len(S))
    for k in range(len(S)):
        v = V[k][V[k] > 0]
        if len(v) < 6: continue
        med[k] = np.median(v); tex[k] = np.median(np.abs(np.diff(v))) / med[k]; p90[k] = np.percentile(v, 90)
    ok = ~np.isnan(med)
    if ok.sum() < 10: continue
    bg = np.array([np.nanpercentile(med[max(0, k - 24):k + 25], 50) if np.any(ok[max(0, k - 24):k + 25]) else np.nan for k in range(len(S))])
    bg25 = np.array([np.nanpercentile(med[max(0, k - 24):k + 25], 25) if np.any(ok[max(0, k - 24):k + 25]) else np.nan for k in range(len(S))])
    hit = ok & (tex >= 0.3) & ((p90 >= 1.5 * bg) | (med >= 1.6 * bg25))   # 明るい舗装でも、暗いアスファルトでも
    h2 = hit.copy(); h2[1:-1] |= hit[:-2] & hit[2:]   # 1列ぬけてもつながり
    k = 0
    while k < len(S):
        if not h2[k]: k += 1; continue
        j = k
        while j + 1 < len(S) and h2[j + 1]: j += 1
        Dlen = (j - k + 1) * 0.5
        if 2.5 <= Dlen <= 7.0 and k >= 4 and j + 10 < len(S):
            mc = np.nanmedian(med[k:j + 1]); fr_t = np.median(tex[max(0, k - 10):k - 3]); bk_t = np.median(tex[j + 4:j + 11])
            fr_d = np.nanmedian(med[max(0, k - 10):k - 3]) <= 0.6 * mc; bk_d = np.nanmedian(med[j + 4:j + 11]) <= 0.6 * mc
            # しまが道の向きにまっすぐ続くこと(となりの列どうしの形がそろう)。斜めのしま(導流帯)は列ごとにずれるので外す
            cc = []
            for q in range(k, j):
                m = (V[q] > 0) & (V[q + 1] > 0)   # 点のある所どうしだけで比べる
                if m.sum() < 8: continue
                u, v = V[q][m] - V[q][m].mean(), V[q + 1][m] - V[q + 1][m].mean(); dn = np.sqrt((u * u).sum() * (v * v).sum())
                if dn > 0: cc.append((u * v).sum() / dn)
            straight = len(cc) == 0 or np.median(cc) >= CC_MIN
            # しまの間隔: 横断歩道は 白 45cm・すき間 45〜90cm(くり返しが 0.8〜1.5m)。車線の線などの間隔の広い線を外す
            prof = np.array([np.mean(V[k:j + 1, q][V[k:j + 1, q] > 0]) if (V[k:j + 1, q] > 0).any() else np.nan for q in range(V.shape[1])])
            if np.isnan(prof).all(): continue
            prof = np.where(np.isnan(prof), np.nanmean(prof), prof); prof = prof - prof.mean()
            F = np.abs(np.fft.rfft(prof * np.hanning(len(prof)))) ** 2; fr = np.fft.rfftfreq(len(prof), 0.25)
            band = (fr >= 1 / 5.0) & (fr <= 1 / 0.5); peak = (fr >= 1 / 1.5) & (fr <= 1 / 0.8)
            periodic = F[band].sum() > 0 and F[peak].sum() / F[band].sum() >= PER_MIN
            straight = straight and periodic
            if straight and (fr_t < 0.25 or fr_d) and (bk_t < 0.25 or bk_d):
                b = np.nanmedian(bg[k:j + 1]); bright = ((V[k:j + 1] > 1.3 * b).mean(axis=0) > 0.3)
                if bright.sum() >= 3:
                    idx = np.nonzero(bright)[0]
                    # いちばん長く続く明るい所(すき間 1.5m まで)
                    runs = []; a0 = idx[0]; pv = idx[0]
                    for q in idx[1:]:
                        if q - pv > 6: runs.append((a0, pv)); a0 = q
                        pv = q
                    runs.append((a0, pv)); a0, a1 = max(runs, key=lambda u: u[1] - u[0])
                    o0, o1 = off[a0] - 0.125, off[a1] + 0.125
                    if o1 - o0 >= max(3.0, 0.6 * cw_w):   # 車道の幅の 6 割以上(矢印・文字などの路面の印は狭い)
                        kc = (k + j) // 2; p = Aa[kc]; t = Tg[kc]; n = Nn[kc]
                        # 車道の端から端まで(道の線 = 車道のまん中。plateau_widths.py で寄せてある)
                        found.append([round(float(p[0]), 2), round(float(p[1]), 2), round(float(np.arctan2(t[0], t[1])), 4), round(float(cw_w), 2), round(float(min(max(Dlen, 3.0), 5.0)), 2), cw_w, round(float(o1 - o0), 2), 1 if r['oneway'] else 0])
        k = j + 1
# 交差点から遠い所(道の途中)は、矢印・ひし形などの路面の印とまぎれやすいので、車道の幅の 85% 以上を横切るものだけ
from scipy.spatial import cKDTree
JP = cKDTree(np.array([r['pts'][i] for r in D['roads'] for i in r['junctions']] or [[1e9, 1e9]]))
found = [f for f in found if JP.query(f[:2])[0] <= 30 or f[6] >= 0.85 * f[5]]
found = [f[:5] + [0, f[7]] for f in found]   # [cx, cz, 向き, 横の長さ, 白線の長さ, まとめた印(0), 一方通行(1)]
found.sort(key=lambda f: -f[3]); keep = []
for f in found:
    dup = False
    for g in keep:
        if abs(np.sin(f[2] - g[2])) > 0.35: continue
        tx, tz = np.sin(g[2]), np.cos(g[2]); dx, dz = f[0] - g[0], f[1] - g[1]
        if abs(dx * tx + dz * tz) < 4 and abs(dx * tz - dz * tx) < (f[3] + g[3]) / 2 + 1: dup = True; break
    if not dup: keep.append(f)
# 歩道から歩道まで: 横断歩道の線を、東京都の道路データの車道(車道部・交差部)の面の中で、歩道に当たるまでのばす
#   分離帯・島で切れたら、その先 8m 以内に車道があれば、そこも横断歩道にする(平らな分離帯(medianH 0)なら 1 本につなぐ)
#   のばしたものは 6 番目に 1(ゲームの車道でない所にも白線を描く)。同じ線の上で重なったものは 1 本にする
from shapely.geometry import Polygon as _Poly, LineString as _LS
from shapely.ops import unary_union as _uu
from shapely.strtree import STRtree as _ST
def _rect(x, z, ang, L, Wd):
    tx, tz = np.sin(ang), np.cos(ang); nx, nz = tz, -tx
    return _Poly([(x + tx * a * L / 2 + nx * b * Wd / 2, z + tz * a * L / 2 + nz * b * Wd / 2) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
MED = [(_rect(x, z, a, l, w), D['medianH'][i][0]) for i, (x, z, a, l, w) in enumerate(D.get('medians', []))]
MT = _ST([m for m, _ in MED]) if MED else None
RJ = json.load(open(sys.argv[2]))
_zs = np.array([np.mean([q[1] for q in o['p']]) for o in RJ])
_pp = [_Poly([(q[0], q[2]) for q in o['p']]).buffer(0) for o in RJ]
_walk = [k for k, o in enumerate(RJ) if o['k'] == 'T2000']; _wt = _ST([_pp[k] for k in _walk])
def _ground(k):
    nb = [_walk[q] for q in _wt.query(_pp[k].buffer(15))]
    return not nb or _zs[k] - np.median(_zs[nb]) <= 3
CU = [_pp[k] for k, o in enumerate(RJ) if o['k'] in ('T1000', 'T1020') and _ground(k) and _pp[k].is_valid]
CT = _ST(CU)
def intervals(cx, cz, ang, reach=40):
    tx, tz = np.sin(ang), np.cos(ang); nx, nz = tz, -tx
    ln = _LS([(cx - nx * reach, cz - nz * reach), (cx + nx * reach, cz + nz * reach)])
    g = _uu([CU[k] for k in CT.query(ln)]).intersection(ln) if len(CT.query(ln)) else None
    out = []
    for q in getattr(g, 'geoms', [g]) if g is not None else []:
        if q.is_empty or q.geom_type != 'LineString': continue
        us = [(c[0] - cx) * nx + (c[1] - cz) * nz for c in q.coords]; out.append((min(us), max(us)))
    out.sort(); mg = []
    for a, b in out:
        if mg and a - mg[-1][1] < 0.3: mg[-1] = (mg[-1][0], max(mg[-1][1], b))
        else: mg.append((a, b))
    return mg
def flat_gap(cx, cz, ang, a, b, Dl):
    nx, nz = np.cos(ang), -np.sin(ang); m = (a + b) / 2
    r = _rect(cx + nx * m, cz + nz * m, ang, Dl, max(0.1, b - a))
    return not (MT is not None and any(MED[k][1] > 0 and MED[k][0].intersects(r) for k in MT.query(r)))
ext = []
for f in keep:
    cx, cz, ang, W, Dl = f[:5]
    iv = intervals(cx, cz, ang)
    cur = [k for k, (a, b) in enumerate(iv) if a - 1 <= 0 <= b + 1]
    if not cur: ext.append(f[:5] + [0, f[6] if len(f) > 6 else 0]); continue
    k = cur[0]; segs = [iv[k]]
    for dirn in (-1, 1):   # 分離帯の向こう 8m 以内の車道
        j = k + dirn
        if 0 <= j < len(iv):
            a, b = (iv[j][1], iv[k][0]) if dirn < 0 else (iv[k][1], iv[j][0])
            if b - a <= 8: segs.append(iv[j])
    segs.sort()
    # 平らな分離帯をはさむものはつなぐ
    groups = [list(segs[0]) + [1]]
    for a, b in segs[1:]:
        if flat_gap(cx, cz, ang, groups[-1][1], a, Dl): groups[-1][1] = b; groups[-1][2] += 1
        else: groups.append([a, b, 1])
    nx, nz = np.cos(ang), -np.sin(ang)
    ok_any = False
    for a, b, nseg in groups:
        # 道にそってのびてしまったもの(のばす届く限り 40m で止まった・元の横の長さの 1.8 倍 + 10m より長い)は使わない
        if b - a < 2 or a <= -39.5 or b >= 39.5 or b - a > W * 1.8 + 10: continue
        ok_any = True
        m = (a + b) / 2
        # 一方通行の印は、その道の車道だけのときに残す(分離帯をはさんで上下線をつないだものは両方向として停止線を引く)
        ow = (f[6] if len(f) > 6 else 0) if nseg == 1 and a - 1 <= 0 <= b + 1 else 0
        ext.append([round(cx + nx * m, 2), round(cz + nz * m, 2), ang, round(b - a, 2), Dl, 1, ow])
    if not ok_any: ext.append(f[:5] + [0, f[6] if len(f) > 6 else 0])
# 同じ線の上で重なったものは、長いほうを残す
ext.sort(key=lambda f: -f[3]); keep2 = []
for f in ext:
    tx, tz = np.sin(f[2]), np.cos(f[2]); nx, nz = tz, -tx; dup = False
    for g in keep2:
        if abs(np.sin(f[2] - g[2])) > 0.17: continue
        dx, dz = f[0] - g[0], f[1] - g[1]
        if abs(dx * tx + dz * tz) < 2.5 and abs(dx * nx + dz * nz) < (g[3] / 2): dup = True; break
    if not dup: keep2.append(f)
print('歩道から歩道までのばした横断歩道', len(keep2), '(のばす前', len(keep), ')  幅の中央値', np.median([f[3] for f in keep2]).round(1))
keep = keep2
D['crosswalks'] = keep
json.dump(D, open(CITY, 'w'), ensure_ascii=False, separators=(',', ':'))
print(f'横断歩道: 見つけた {len(found)}、まとめて {len(keep)}。横の長さ 中央値 {np.median([f[3] for f in keep]):.1f}m')
