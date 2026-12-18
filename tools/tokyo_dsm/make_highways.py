# TOKYO(nihonbashi): 首都高を DSM(東京都の点群)の実測の高さで作る。deck_profile.py → deck_clean.py の後に走らせる
# 使い方: python3 -I make_highways.py <deck_clean の出力.json> <tokyo-elevated.osm.gz>
# 走れる道としてのつじつまを優先する:
#  - 網: 首都高すべて(トンネル・地上の部分も)を OSM の点でつないだ 1つの網にする。同じ OSM の点は同じ高さ(合流・分岐もぴったり)
#  - 高さ: 網全体でいっぺんに解く(最小二乗)。点群で見えた所の実測に近く(外れ値は弱める)、なめらか(2階差分)、
#    実測は点ごとに「いちばん高い面」と「いちばん低い面」の 2つの候補から、解いた高さに近い方を選び直しながら解く(高架が重なる所で別の段を拾わないように)。
#    上に別の段(layer が上の線)が重なる点では、上の段の高さ ±2m の実測は使わない(上の段の路面なので)。
#    坂は 6.5% まで(こえた所は上限に合わせるよう強く引く)。平面で 4m 以内に近づく別の線(向きが逆・交わる)は上下に 5.8m 以上離す(OSM の layer がちがい、下の点の真上に点群で高い面(4.5m 以上)が見える組だけ。上は layer の大きい方)。
#    橋の線と地上の線が変わる点(橋台)は 1m へ寄せる。
#    地面の道とつながる点は 0m(一般道の橋とつながる点も 0m へ強く)、トンネルは地下(-6.5m へ)。covered(ビルの下など)は高さだけ解き(点群の値は使わない)、描かない。
#    掘割では地面より上(+1m 以上)の値は使わない(上を通る道・高架を拾うため)。KK線(廃止)にだけつながる連絡路は出さない。坂が 7% をこえる所はなめらかさを強めて解き直す
#  - 幅は実測を「車線数×3.5m + 2.5m」(1車線 6.0m、2車線 9.5m)〜それ +2.5m に収め、前後 ±28m でならす。左右の幅 wl / wr を別々に持つ。
#    向きが逆の並んだ帯(高さ ±1m)と路面が重なる所は、幅は削らずに中心線をおたがい反対側へずらす(最大 3m。合流・分岐の点と帯のはしの近くはずらさない)
#  - OSM で続きの線がないまま空中で終わるはしは、点群(図郭全体の格子 dsm_full、las_grid.py --full)で路面の続きをたどって延ばす
#  - トンネル・covered(ビルの下などの覆われた区間)は描かず、そこにつながるはしに口の印 pt = [はじめ, おわり] を付ける
#  - 壁: 同じ向きの別の帯(高さ ±1m)の路面の内側に入るふちは、壁高欄・白線を作らない(合流・分岐で車線をふさがない)。wm: 1 = 左を開ける, 2 = 右を開ける
#  - map/nihonbashi-city.json: highways を入れ、古い首都高の板(elevated)を外す
#  - map/nihonbashi-bridges.json: PLATEAU の首都高(moto)と KK線(other のうち下の KK_AT)を外す
# 地図データ © OpenStreetMap contributors (ODbL) / 東京都 区部点群データ(CC BY 4.0)
import gzip, json, math, os, sys
import xml.etree.ElementTree as ET
import numpy as np
import scipy.sparse as sp
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Point, Polygon
from shapely.prepared import prep
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dsm_sample import ROOT, KX, KZ, LON0, LAT0, DSM

src, osm_path = sys.argv[1:3]
GRID = sys.argv[3] if len(sys.argv) > 3 else '/home/claude/dsm_out'
LANE, STEP = 3.25, 4.0
wmin = lambda lanes: lanes * 3.5 + 2.5   # 帯の幅の下限(車線 3.5m + 路肩と壁高欄。1車線 6.0m、2車線 9.5m)
CITY = os.path.join(ROOT, 'map', 'nihonbashi-city.json'); BRG = os.path.join(ROOT, 'map', 'nihonbashi-bridges.json')
D = json.load(open(CITY))
AREA = Polygon(D['area']); KEEP = prep(AREA.buffer(5)); NEAR = prep(AREA.buffer(400))
CLEAN = {w['id']: w for w in json.load(open(src))['ways']}

R = ET.parse(gzip.open(osm_path) if osm_path.endswith('.gz') else osm_path).getroot()
NODE = {n.get('id'): ((float(n.get('lon')) - LON0) * KX, -(float(n.get('lat')) - LAT0) * KZ) for n in R.iter('node')}
GROUND, BRIDGE_ROAD, KKN, MW = set(), set(), set(), []
for w in R.iter('way'):
    t = {x.get('k'): x.get('v') for x in w.iter('tag')}
    hw = t.get('highway'); refs = [nd.get('ref') for nd in w.iter('nd') if nd.get('ref') in NODE]
    if len(refs) < 2: continue
    if hw in ('motorway', 'motorway_link'):
        if t.get('name') == '東京高速道路KK線': KKN.update(refs); continue
        if not any(NEAR.contains(Point(*NODE[r])) for r in refs): continue
        kind = 'tunnel' if t.get('tunnel') else 'covered' if t.get('covered') else 'bridge' if t.get('bridge') else 'cutting' if t.get('cutting') else 'ground' if t.get('layer', '0') in ('0', '') else 'other'
        lanes = int(t['lanes']) if t.get('lanes', '').isdigit() else (1 if hw == 'motorway_link' else 2)
        try: lay = int(float(t.get('layer', '0')))
        except ValueError: lay = 0
        MW.append(dict(id=w.get('id'), refs=refs, kind=kind, link=hw == 'motorway_link', lanes=lanes, layer=lay))
    elif hw and hw not in ('footway', 'steps', 'path', 'cycleway', 'pedestrian', 'construction', 'proposed', 'corridor', 'elevator'):
        if t.get('tunnel'): continue
        if t.get('bridge') and t.get('layer', '0') in ('0', '1', ''): BRIDGE_ROAD.update(refs); continue   # 一般道の橋(川・掘割をまたぐ橋。ほぼ地面の高さ)
        if t.get('bridge') or t.get('layer', '0') != '0': continue
        GROUND.update(refs)
# KK線(廃止で出さない)にだけつながる連絡路は出さない(つながる先がなくなるので)
while True:
    cnt = {}
    for m in MW:
        for r in (m['refs'][0], m['refs'][-1]): cnt[r] = cnt.get(r, 0) + 1
    for m in MW:
        for r in m['refs'][1:-1]: cnt[r] = cnt.get(r, 0) + 1
    drop = [m for m in MW if m['link'] and any(r in KKN and cnt.get(r, 0) == 1 for r in (m['refs'][0], m['refs'][-1]))]
    if not drop: break
    for m in drop: MW.remove(m)
    KKN.update(r for m in drop for r in m['refs'])
    print('KK線にだけつながる連絡路を外した', len(drop))

# OSM で続きの線がない連絡路のはし: 点群(図郭全体の格子 dsm_full)で 4〜12m 先が地面の高さ(地面から 2m 未満)なら、地面の道につながる(0m)
FULLDIR = os.environ.get('DSM_FULL', '/home/claude/dsm_full')
dfull = DSM(FULLDIR) if os.path.isdir(FULLDIR) else None
node_cnt = {}
for m in MW:
    for r in m['refs']: node_cnt[r] = node_cnt.get(r, 0) + 1
if dfull is not None:
    for m in MW:
        if not m['link'] or m['kind'] in ('tunnel', 'covered'): continue
        for r, r2 in ((m['refs'][0], m['refs'][1]), (m['refs'][-1], m['refs'][-2])):
            if node_cnt.get(r, 0) > 1 or r in GROUND or r in BRIDGE_ROAD: continue
            a_, b_ = np.array(NODE[r]), np.array(NODE[r2]); dv = (a_ - b_) / (np.linalg.norm(a_ - b_) + 1e-9); nv_ = np.array([-dv[1], dv[0]])
            q_ = np.array([a_ + dv * f + nv_ * o for f in (4, 6, 8, 10, 12) for o in (-1, 0, 1)])
            sm_ = dfull.sample(q_[:, 0], q_[:, 1])
            if np.isnan(sm_['top']).all(): continue
            if np.nanmedian(sm_['top']) < 2.0:
                GROUND.add(r); print(f'  続きのない連絡路のはし {r}(線 {m["id"]}): 点群で先が地面の高さ → 地面の道につながる')

# 網の点(OSM の点は共有、間は STEP おき)
key2i, X = {}, []
def var(key, xy):
    if key not in key2i: key2i[key] = len(X); X.append(xy)
    return key2i[key]
for m in MW:
    seq = []
    for a, b in zip(m['refs'], m['refs'][1:]):
        (x0, z0), (x1, z1) = NODE[a], NODE[b]; L = math.hypot(x1 - x0, z1 - z0); k = max(1, math.ceil(L / STEP))
        if not seq: seq.append(var(a, (x0, z0)))
        for s in range(1, k): seq.append(var((m['id'], a, b, s), (x0 + (x1 - x0) * s / k, z0 + (z1 - z0) * s / k)))
        seq.append(var(b, (x1, z1)))
    m['seq'] = seq
X = np.array(X); N = len(X)
print('首都高の線', len(MW), '本(トンネル', sum(m['kind'] == 'tunnel' for m in MW), ')、網の点', N)

# 実測(点群で見えた所だけ)と幅
meas = np.full(N, np.nan); wsum = np.zeros(N); wcnt = np.zeros(N)
for m in MW:
    c = CLEAN.get(m['id'])
    if not c: continue
    P = np.array([[np.nan if v is None else v for v in p] for p in c['pts']], float)
    tr = cKDTree(P[:, :2]); dist, ix = tr.query(X[m['seq']])
    for u, d_, j in zip(m['seq'], dist, ix):
        if d_ > 2.5: continue
        if m['kind'] == 'covered': continue   # 上のビルなどを拾うので使わない
        if m['kind'] == 'cutting' and P[j, 2] > 1.0: continue   # 掘割の上を通る道・高架を拾った値は使わない
        if P[j, 5] == 1 and not np.isnan(P[j, 2]): meas[u] = P[j, 2] if np.isnan(meas[u]) else (meas[u] + P[j, 2]) / 2
        if not np.isnan(P[j, 3]) and not np.isnan(P[j, 4]) and P[j, 5] == 1:
            wsum[u] += np.clip(P[j, 3] + P[j, 4], wmin(m['lanes']), wmin(m['lanes']) + 2.5); wcnt[u] += 1
# 点群の候補(点ごとに、中心 ±1m の「いちばん高い面」と「いちばん低い面」の中央値。基準はまわりの道路 = 横 20〜35m の地面)
dsm = DSM(GRID)
seq_kind = np.array([''] * N, dtype=object)
for m in MW:
    for u in m['seq']: seq_kind[u] = m['kind'] if seq_kind[u] in ('', 'tunnel') else seq_kind[u]
tgv = np.zeros((N, 2))
for m in MW:
    s_ = m['seq']; xz_ = X[s_]; g_ = np.gradient(xz_, axis=0); g_ /= np.linalg.norm(g_, axis=1, keepdims=True) + 1e-9
    tgv[s_] = g_
nvv = np.stack([-tgv[:, 1], tgv[:, 0]], 1)
lat = np.array([-1.0, -0.5, 0.0, 0.5, 1.0]); Q = X[:, None, :] + lat[None, :, None] * nvv[:, None, :]
S_ = dsm.sample(Q[..., 0].ravel(), Q[..., 1].ravel())
so = np.concatenate([np.arange(-35, -19.9, 1.0), np.arange(20, 35.1, 1.0)]); G_ = X[:, None, :] + so[None, :, None] * nvv[:, None, :]
with np.errstate(all='ignore'):
    street = np.nanmedian(dsm.sample(G_[..., 0].ravel(), G_[..., 1].ravel())['ground'].reshape(G_.shape[:2]), 1)
    gq = S_['ground'].reshape(Q.shape[:2])
    cand_top = np.nanmedian((S_['top'].reshape(Q.shape[:2]) + gq), 1) - street
    cand_low = np.nanmedian((S_['low'].reshape(Q.shape[:2]) + gq), 1) - street
CAND = np.stack([cand_top, cand_low], 1)
CAND[np.isin(seq_kind, ['covered', 'tunnel'])] = np.nan
CAND[(seq_kind == 'cutting')[:, None] & (CAND > 1.0)] = np.nan

# 目標
tgt = np.full(N, np.nan); tw = np.zeros(N); hard = np.zeros(N, bool)
for m in MW:
    for u in m['seq']:
        if m['kind'] == 'tunnel' and np.isnan(tgt[u]): tgt[u], tw[u] = -6.5, 1.0
        elif m['kind'] == 'cutting' and np.isnan(meas[u]) and np.isnan(tgt[u]): tgt[u], tw[u] = -5.0, 0.05
        elif m['kind'] == 'ground' and np.isnan(meas[u]) and np.isnan(tgt[u]): tgt[u], tw[u] = 0.0, 0.5
# 橋(高架)の線と地上の線(layer 0)が変わる点 = 橋台: 地面に近い高さ(1m)へ寄せる
kinds_at = {}
for m in MW:
    for r in (m['refs'][0], m['refs'][-1]): kinds_at.setdefault(r, set()).add(m['kind'])
for r, ks in kinds_at.items():
    if 'bridge' in ks and 'ground' in ks and r in key2i: tgt[key2i[r]], tw[key2i[r]] = 1.0, 20.0
for r, i in key2i.items():
    if isinstance(r, str) and r in GROUND: hard[i] = True
    elif isinstance(r, str) and r in BRIDGE_ROAD: tgt[i], tw[i] = 0.0, 1e3
# 2階差分の組(線ごと)
trip = []
for m in MW:
    s = m['seq']
    for a, b, c in zip(s, s[1:], s[2:]): trip.append((a, b, c))
trip = np.array(trip); lam = np.full(len(trip), 1500.0)

def solve(wm):
    rows, cols, vals, rhs = [], [], [], []
    r = 0
    def add(ix, cf, b, w):
        nonlocal r
        sw = math.sqrt(w)
        for i, c in zip(ix, cf): rows.append(r); cols.append(i); vals.append(c * sw)
        rhs.append(b * sw); r += 1
    for i in range(N):
        if hard[i]: add([i], [1.0], 0.0, 1e4)
        if not np.isnan(meas[i]): add([i], [1.0], meas[i], wm[i])
        if not np.isnan(tgt[i]): add([i], [1.0], tgt[i], tw[i])
        add([i], [1.0], 0.0, 1e-6)
    for (a, b, c), l in zip(trip, lam): add([a, b, c], [1.0, -2.0, 1.0], 0.0, l)
    for m in MW:
        for a, b in zip(m['seq'], m['seq'][1:]): add([a, b], [1.0, -1.0], 0.0, 1e-3)
    for (a, b), t_ in SLOPE.items(): add([b, a], [1.0, -1.0], t_, 2000.0)   # 坂の上限(こえた所だけ)
    for (up, lo) in SEP: add([up, lo], [1.0, -1.0], CLEAR + 0.2, 2000.0)   # 上下に重なる所の高さの差
    A = sp.csr_matrix((vals, (rows, cols)), shape=(r, N)); bb = np.array(rhs)
    return spsolve((A.T @ A).tocsc(), A.T @ bb)

# 上下に重なる組: 平面で 4m 以内に近づく別の線の点で、向きが逆か交わるもの(同じ向きは合流・分岐なので除く)。5.8m 以上の高さの差をつける
WAY_OF = np.full(N, -1); LAY = np.zeros(N)
for k_, m in enumerate(MW):
    for u in m['seq']:
        if WAY_OF[u] < 0: WAY_OF[u] = k_; LAY[u] = m['layer']
shared = np.zeros(N, int)
for m in MW:
    for u in set(m['seq']): shared[u] += 1
node_ways = {}
for k_, m in enumerate(MW):
    for r in m['refs']: node_ways.setdefault(r, set()).add(k_)
LINKED = set()
for ws_ in node_ways.values():
    for a_ in ws_:
        for b_ in ws_: LINKED.add((a_, b_))
xtree = cKDTree(X); PAIRS = []
for a_, b_ in xtree.query_pairs(4.0):
    if WAY_OF[a_] == WAY_OF[b_] or shared[a_] > 1 or shared[b_] > 1: continue
    if np.dot(tgv[a_], tgv[b_]) > 0.5: continue
    if seq_kind[a_] == 'tunnel' or seq_kind[b_] == 'tunnel': continue
    if LAY[a_] == LAY[b_]: continue   # layer が同じ組は横に並ぶ(OSM の線が近すぎるだけ)
    if (WAY_OF[a_], WAY_OF[b_]) in LINKED: continue   # 直接つながっている線どうし(橋の部分と地上の部分など)は除く
    lo_ = a_ if LAY[a_] < LAY[b_] else b_
    if not np.isnan(CAND[lo_, 0]) and CAND[lo_, 0] < 4.5: continue   # 下の段の点の真上が開けている(点群で高い面が見えない)= 横に並ぶだけ
    PAIRS.append((a_, b_))
print('上下に重なる組', len(PAIRS))
LINKW = np.ones(N)
for m in MW:
    if m['link']: LINKW[m['seq']] = 0.3
for m in MW:
    if not m['link']: LINKW[m['seq']] = 1.0   # 本線と共有する点は本線の重み
UPPER = {}   # 下の段の点 → 上の段の点(上の段の路面を拾った実測を使わないため)
for a_, b_ in PAIRS:
    up, lo = (a_, b_) if LAY[a_] > LAY[b_] else (b_, a_)
    UPPER.setdefault(lo, []).append(up)
SEP = {}
CLEAR = 5.8
MAXG = 0.065
EDGES = np.array([(a, b) for m in MW for a, b in zip(m['seq'], m['seq'][1:])]); ED = np.maximum(np.hypot(*(X[EDGES[:, 1]] - X[EDGES[:, 0]]).T), 0.3)
SLOPE = {}
wm = np.ones(N)
for it in range(40):
    h = solve(wm)
    # 候補の選び直し: 解いた高さに近い方の面を実測とする(1m 以内は重み 1、2.5m 以内は弱く、それより遠いと使わない)
    dc = np.abs(CAND - h[:, None]); dc = np.where(np.isnan(dc), 1e9, dc)
    for lo, ups in UPPER.items():   # 上に別の段がある点: 上の段の高さ ±2m の候補は上の段の路面なので使わない
        for c_ in range(2):
            if any(abs(CAND[lo, c_] - h[u]) < 2.0 for u in ups): dc[lo, c_] = 1e9
    k_ = np.argmin(dc, 1); dmin = dc[np.arange(N), k_]
    meas = np.where(dmin < 2.5, CAND[np.arange(N), k_], np.nan)
    wm = np.where(dmin < 1.0, 1.0, np.where(dmin < 2.5, 0.2, 0.0))
    wm = wm * LINKW   # 連絡路は上の段に隠れやすいので実測を弱めに
    gr = (h[EDGES[:, 1]] - h[EDGES[:, 0]]) / ED
    for e in np.where(np.abs(gr) > MAXG)[0]: SLOPE[(int(EDGES[e, 0]), int(EDGES[e, 1]))] = float(np.sign(gr[e]) * MAXG * 0.95 * ED[e])
    nst = int((np.abs(gr) > MAXG + 0.005).sum())
    nsep = 0
    for a_, b_ in PAIRS:
        if (a_, b_) in SEP or (b_, a_) in SEP:
            up, lo = ((a_, b_) if (a_, b_) in SEP else (b_, a_))
            if h[up] - h[lo] < CLEAR - 0.3: nsep += 1
            continue
        if abs(h[a_] - h[b_]) < CLEAR - 0.3:
            up, lo = (a_, b_) if LAY[a_] > LAY[b_] else (b_, a_)
            SEP[(up, lo)] = 1; nsep += 1
    print(f'  解き {it + 1}: 実測との差 中央値 {np.nanmedian(np.abs(h - meas)):.2f}m, 実測あり {np.mean(wm > 0) * 100:.0f}%, {MAXG * 100:.1f}% をこえる坂 {nst}, 重なりの高さ不足 {nsep}')
    if it >= 4 and nst == 0 and nsep == 0: break

if os.environ.get('DEBUG_WAYS'):   # 調べる用: 線ごとの高さ・実測・目標・上下の組
    for wid in os.environ['DEBUG_WAYS'].split(','):
        for m in MW:
            if m['id'] != wid: continue
            sq = m['seq']; sepu = {u for pr in SEP for u in pr}
            print('線', wid, m['kind'], 'layer', m['layer'], '点', len(sq))
            print('  高さ', np.round(h[sq], 1).tolist()); print('  実測', [None if np.isnan(v) else round(float(v), 1) for v in meas[sq]])
            print('  候補 上', np.round(CAND[sq, 0], 1).tolist()); print('  候補 下', np.round(CAND[sq, 1], 1).tolist())
            print('  目標', [None if np.isnan(v) else (round(float(v), 1), w_) for v, w_ in zip(tgt[sq], tw[sq])], ' 地面', [int(x) for x in hard[sq]])
            print('  上下の組', [int(u in sepu) for u in sq])
            prt = {}
            for (up, lo) in SEP:
                if up in sq: prt.setdefault(('下に', MW[WAY_OF[lo]]['id'], MW[WAY_OF[lo]]['kind'], int(LAY[lo])), []).append(round(float(h[lo]), 1))
                if lo in sq: prt.setdefault(('上に', MW[WAY_OF[up]]['id'], MW[WAY_OF[up]]['kind'], int(LAY[up])), []).append(round(float(h[up]), 1))
            for k__, v__ in prt.items(): print('   相手', k__, '高さ', v__[:8])
            for r in (m['refs'][0], m['refs'][-1]): print('  はし', r, '→', [(MW[k]['id'], MW[k]['kind'], MW[k]['layer']) for k in node_ways.get(r, ())])
# 幅(前後 ±28m でならす)
ws = np.where(wcnt > 0, wsum / np.maximum(wcnt, 1), np.nan)
WS = np.full(N, np.nan)
for m in MW:
    s = np.array(m['seq']); base = wmin(m['lanes'])
    v = ws[s]; o = np.empty(len(s))
    for j in range(len(s)):
        q = v[max(0, j - 7):j + 8]; q = q[~np.isnan(q)]
        o[j] = q.mean() if len(q) else base
    WS[s] = np.where(np.isnan(WS[s]), o, np.maximum(WS[s], o))   # 共有する点(合流・分岐)では広い方

# 帯ごとの点・向き
strips = []
for m in MW:
    s = np.array(m['seq']); xz = X[s]
    tg = np.gradient(xz, axis=0); tg /= np.linalg.norm(tg, axis=1, keepdims=True) + 1e-9
    strips.append(dict(m=m, s=s, xz=xz, tg=tg))
# 向きが逆の並んだ帯(高さ ±1m)と路面が重なる所: 幅は削らず、中心線をおたがい反対側へずらして離す(最大 3m)。
# 合流・分岐の点(ほかの線と共有する点)から 10m まではずらさず、40m までに少しずつ。それでも重なる所は中央側の路肩を 0.3m まで細くする
SP = np.concatenate([st['xz'] for st in strips]); SO = np.concatenate([np.full(len(st['s']), k) for k, st in enumerate(strips)])
SI = np.concatenate([np.arange(len(st['s'])) for st in strips]); stree = cKDTree(SP)
shared_n = np.zeros(N, int)
for m in MW:
    for u in set(m['seq']): shared_n[u] += 1
for k, st in enumerate(strips):
    s_ = st['s']; nv = np.stack([-st['tg'][:, 1], st['tg'][:, 0]], 1); c = np.zeros(len(s_))
    for j, nb in enumerate(stree.query_ball_point(st['xz'], 20.0)):
        cl, cr = 0.0, 0.0
        for q in nb:
            o, i2 = SO[q], SI[q]
            if o == k: continue
            u2 = strips[o]['s'][i2]
            if abs(h[u2] - h[s_[j]]) > 1.0 or np.dot(strips[o]['tg'][i2], st['tg'][j]) > -0.5: continue
            v = SP[q] - st['xz'][j]
            if abs(np.dot(v, st['tg'][j])) > 2.5: continue
            lat_ = np.dot(v, nv[j]); need = WS[s_[j]] / 2 + WS[u2] / 2
            if abs(lat_) >= need: continue
            push = (need - abs(lat_)) / 2   # 相手も同じだけずれる
            if lat_ > 0: cr = max(cr, push)
            else: cl = max(cl, push)
        c[j] = cl - cr   # 右に相手がいれば左へ(-)
    sl = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(st['xz'], axis=0).T))])
    fix = [j for j in range(len(s_)) if shared_n[s_[j]] > 1] or [-1]   # ほかの線とつながる点だけ(口・地図の端のはしはずらしてよい)
    dfix = np.min(np.abs(sl[:, None] - sl[fix][None, :]), 1) if fix != [-1] else np.full(len(s_), 1e9)
    c = np.array([c[max(0, j - 4):j + 5].mean() for j in range(len(c))])
    c = np.clip(c, -3.0, 3.0) * np.clip((dfix - 10.0) / 30.0, 0.0, 1.0)
    st['shift'] = c
for st in strips:
    nv = np.stack([-st['tg'][:, 1], st['tg'][:, 0]], 1); st['xz'] = st['xz'] + nv * st['shift'][:, None]
    tg = np.gradient(st['xz'], axis=0); tg /= np.linalg.norm(tg, axis=1, keepdims=True) + 1e-9; st['tg'] = tg
print('中心線をずらした点', sum(int((np.abs(st['shift']) > 0.05).sum()) for st in strips), ' 最大', round(max(float(np.abs(st['shift']).max()) for st in strips), 2), 'm')

# 細かい点(1m おき)で、ほかの帯の路面かどうかを調べる
FP, FH, FW, FT, FO = [], [], [], [], []
for k, st in enumerate(strips):
    s, xz = st['s'], st['xz']
    for j in range(len(s) - 1):
        L = np.hypot(*(xz[j + 1] - xz[j])); n = max(1, int(L))
        for q in range(n):
            f = q / n
            FP.append(xz[j] * (1 - f) + xz[j + 1] * f); FH.append(h[s[j]] * (1 - f) + h[s[j + 1]] * f)
            FW.append((WS[s[j]] * (1 - f) + WS[s[j + 1]] * f) / 2); FT.append(st['tg'][j]); FO.append(k)
FP, FH, FW, FT, FO = map(np.array, (FP, FH, FW, FT, FO)); ftree = cKDTree(FP)
# 左右の幅(中心から路面のふちまで)。向きが逆の並んだ帯(高さ ±1m)がある側は、中心線どうしの真ん中まで(そこに中央の壁)
for k, st in enumerate(strips):
    s_ = st['s']; nv = np.stack([-st['tg'][:, 1], st['tg'][:, 0]], 1)
    hl = np.maximum(WS[s_], wmin(st['m']['lanes'])) / 2; hr = hl.copy()   # この帯の車線数の下限より狭くしない
    for j, nb in enumerate(ftree.query_ball_point(st['xz'], 20.0)):
        for q in nb:
            if FO[q] == k or abs(FH[q] - h[s_[j]]) > 1.0 or np.dot(FT[q], st['tg'][j]) > -0.5: continue
            v = FP[q] - st['xz'][j]
            if abs(np.dot(v, st['tg'][j])) > 2.0: continue
            lat_ = np.dot(v, nv[j])
            mh = st['m']['lanes'] * 3.5 / 2 + 0.3   # 中央側の路肩は 0.3m まで細くしてよい(車線は残す)
            if lat_ > 0.5: hr[j] = min(hr[j], max(lat_ / 2, mh))
            elif lat_ < -0.5: hl[j] = min(hl[j], max(-lat_ / 2, mh))
    for a_ in (hl, hr):   # 段にならないように: 前後 ±3 点の最小 → 前後 ±2 点の平均
        mn = np.array([a_[max(0, j - 3):j + 4].min() for j in range(len(a_))])
        a_[:] = np.array([mn[max(0, j - 2):j + 3].mean() for j in range(len(mn))])
    st['hl'], st['hr'] = hl, hr
# つなぎ目で左右の幅をそろえる: 帯のおわりと次の帯のはじめが同じ点で、向きがいちばんそろう組は、同じ幅にして前後 24m でなじませる
at_node = {}
for k, st in enumerate(strips):
    if st['m']['kind'] in ('tunnel', 'covered'): continue
    at_node.setdefault(st['s'][-1], []).append(('e', k)); at_node.setdefault(st['s'][0], []).append(('s', k))
def blend(st, side, e, val, n_=6):
    a_ = st[side]; L_ = len(a_)
    for m_ in range(min(n_, L_)):
        j = m_ if e == 's' else L_ - 1 - m_
        f = 1 - m_ / n_
        a_[j] = a_[j] * (1 - f) + val * f
nfix = 0
for u, lst in at_node.items():
    ends = [k for r, k in lst if r == 'e']; starts = [k for r, k in lst if r == 's']
    best = None
    for ke in ends:
        for ks in starts:
            if ke == ks: continue
            d_ = float(np.dot(strips[ke]['tg'][-1], strips[ks]['tg'][0]))
            if d_ > 0.8 and (best is None or d_ > best[0]): best = (d_, ke, ks)
    if not best: continue
    _, ke, ks = best
    for side in ('hl', 'hr'):
        v = (strips[ke][side][-1] + strips[ks][side][0]) / 2
        blend(strips[ke], side, 'e', v); blend(strips[ks], side, 's', v)
    nfix += 1
print('幅をそろえたつなぎ目', nfix)

# 細かい点に左右の幅を入れ直す
FL, FR = [], []
for k, st in enumerate(strips):
    xz = st['xz']
    for j in range(len(xz) - 1):
        L = np.hypot(*(xz[j + 1] - xz[j])); n = max(1, int(L))
        for q in range(n):
            f = q / n; FL.append(st['hl'][j] * (1 - f) + st['hl'][j + 1] * f); FR.append(st['hr'][j] * (1 - f) + st['hr'][j + 1] * f)
FL, FR = np.array(FL), np.array(FR); FNV = np.stack([-FT[:, 1], FT[:, 0]], 1)
def on_deck(q, pt):   # pt がほかの帯の細かい点 q の路面の上か(左右の幅で)
    v = pt - FP[q]; lat_ = np.dot(v, FNV[q])
    return abs(np.dot(v, FT[q])) < 1.0 and (-FL[q] + 0.3 < lat_ < FR[q] - 0.3)
# 壁を開けるふち: 同じ向きの別の帯(高さ ±1m)の路面の上に来るふち
for k, st in enumerate(strips):
    s_ = st['s']; nv = np.stack([-st['tg'][:, 1], st['tg'][:, 0]], 1); wm_ = np.zeros(len(s_), int)
    for bit, sd, hh in ((1, -1, st['hl']), (2, 1, st['hr'])):
        ex = st['xz'] + nv * (sd * hh)[:, None]
        for j, nb in enumerate(ftree.query_ball_point(ex, 12.0)):
            for q in nb:
                if FO[q] == k or abs(FH[q] - h[s_[j]]) > 1.0 or np.dot(FT[q], st['tg'][j]) < 0.3: continue
                if on_deck(q, ex[j]): wm_[j] |= bit; break
    st['wm'] = wm_

UNDER0 = {r for m in MW if m['kind'] in ('tunnel', 'covered') for r in m['refs']}
# OSM で続きの線がないまま空中で終わるはし: 点群(図郭全体の格子 dsm_full)で路面の続きをたどって延ばす
def street_at(pt, dv):
    nv_ = np.array([-dv[1], dv[0]]); so_ = np.concatenate([np.arange(-35, -19.9, 1.0), np.arange(20, 35.1, 1.0)])
    q_ = pt[None, :] + so_[:, None] * nv_[None, :]
    g_ = dfull.sample(q_[:, 0], q_[:, 1])['ground']
    return float(np.nanmedian(g_)) if np.any(~np.isnan(g_)) else np.nan
def trace(pt, dv, h0):
    # はしの真下の点群の面(地面から 1m 以上で、はしの近く ±2m のうち低い方)から始め、まっすぐ 2m ずつ、続いている面(±0.6m)の高さを読む。
    # 高さ = はしの高さ + そこからの標高の変化(帯とのつながりが必ず合う)
    out_ = []; reason = '点群の面が見つからない'
    offs_ = np.arange(-6.0, 6.01, 0.5); c_ = len(offs_) // 2
    nv0 = np.array([-dv[1], dv[0]]); q0 = pt[None, :] + offs_[:, None] * nv0[None, :]
    s0_ = dfull.sample(q0[:, 0], q0[:, 1]); a0 = (s0_['top'] + s0_['ground'])[c_ - 4:c_ + 5]; g0 = s0_['ground'][c_ - 4:c_ + 5]
    okk = ~np.isnan(a0) & (a0 > g0 + 1.0)
    if not okk.any(): return [], 'はしの真下に点群の面がない'
    start = prev = float(np.min(a0[okk]))
    miss = 0
    for k_ in range(60):   # 120m まで
        nxt = pt + dv * 2.0; nv_ = np.array([-dv[1], dv[0]])
        q_ = nxt[None, :] + offs_[:, None] * nv_[None, :]
        sm_ = dfull.sample(q_[:, 0], q_[:, 1]); ab = sm_['top'] + sm_['ground']
        ok_ = np.abs(ab - prev) < 0.6
        if not ok_[c_ - 6:c_ + 7].any():   # 車・照明などで見えない所: 3歩まではまっすぐ進む
            miss += 1
            if miss > 3: break
            pt = nxt; out_.append((pt.copy(), h0 + (prev - start)))
            if not KEEP.contains(Point(*pt)): reason = '地図の範囲を出た'; break
            continue
        miss = 0
        c0 = c_ + int(np.argmin([abs(i) if ok_[c_ + i] else 99 for i in range(-6, 7)])) - 6
        lo_, hi_ = c0, c0
        while lo_ - 1 >= 0 and ok_[lo_ - 1]: lo_ -= 1
        while hi_ + 1 < len(offs_) and ok_[hi_ + 1]: hi_ += 1
        # 向きは変えずにまっすぐ(横の面に寄せると、同じ高さで並ぶ本線へ乗り移るので)
        prev = float(np.nanmedian(ab[lo_:hi_ + 1])); pt = nxt
        hh = h0 + (prev - start)
        out_.append((pt.copy(), hh))
        if hh < 0.4: reason = '地面まで下りた'; break
        if not KEEP.contains(Point(*pt)): reason = '地図の範囲を出た'; break
    return out_, reason
EXT = {}
if dfull is not None:
    for k, st in enumerate(strips):
        m = st['m']
        if m['kind'] in ('tunnel', 'covered') or not m['link']: continue   # 連絡路だけ(本線のはしは地図の端)
        for e, r in ((0, m['refs'][0]), (1, m['refs'][-1])):
            if node_cnt.get(r, 0) > 1 or r in GROUND or r in BRIDGE_ROAD or r in UNDER0: continue
            j0, j1 = (0, 1) if e == 0 else (len(st['s']) - 1, len(st['s']) - 2)
            if abs(h[st['s'][j0]]) < 0.4 or not KEEP.contains(Point(*st['xz'][j0])): continue
            dv = st['xz'][j0] - st['xz'][j1]; dv /= np.linalg.norm(dv)
            tr_, why = trace(st['xz'][j0].copy(), dv, float(h[st['s'][j0]]))
            if len(tr_) < 2: print(f'  点群でたどれなかった: 線 {m["id"]} {"はじめ" if e == 0 else "おわり"} ({why}) 高さ {h[st["s"][j0]]:.1f}'); continue
            hs_ = np.array([v for _, v in tr_]); hs_ = np.array([hs_[max(0, i - 2):i + 3].mean() for i in range(len(hs_))])
            if why == '地面まで下りた': hs_[-1] = 0.0
            EXT[(k, e)] = ([p_ for p_, _ in tr_], hs_)
            print(f'  点群でたどって延ばした: 線 {m["id"]} {"はじめ" if e == 0 else "おわり"} {len(tr_) * 2}m ({why}), 高さ {h[st["s"][j0]]:.1f} → {hs_[-1]:.1f}m')

# トンネル・covered(上を覆われた区間)につながるはし = 口
UNDER = {r for m in MW if m['kind'] in ('tunnel', 'covered') for r in m['refs']}
out = []
for st in strips:
    m = st['m']
    if m['kind'] in ('tunnel', 'covered'): continue
    s = st['s']; run = []
    for j in range(len(s) + 1):
        if j < len(s) and KEEP.contains(Point(*st['xz'][j])): run.append(j); continue
        if len(run) >= 2:
            k = strips.index(st)
            o_ = {'p': [[round(float(st['xz'][q, 0]), 2), round(float(h[s[q]]), 2), round(float(st['xz'][q, 1]), 2)] for q in run],
                        'wl': [round(float(st['hl'][q]), 2) for q in run], 'wr': [round(float(st['hr'][q]), 2) for q in run], 'wm': [int(st['wm'][q]) for q in run],
                        'ln': m['lanes'], 'link': bool(m['link']),
                        'pt': [int(run[0] == 0 and m['refs'][0] in UNDER), int(run[-1] == len(s) - 1 and m['refs'][-1] in UNDER)]}
            for e in (0, 1):   # 点群でたどった続き
                if (k, e) not in EXT or (e == 0 and run[0] != 0) or (e == 1 and run[-1] != len(s) - 1): continue
                pts_, hs_ = EXT[(k, e)]
                add_ = [[round(float(p_[0]), 2), round(float(v), 2), round(float(p_[1]), 2)] for p_, v in zip(pts_, hs_)]
                nl, nr = [o_['wl'][0 if e == 0 else -1]] * len(add_), [o_['wr'][0 if e == 0 else -1]] * len(add_)
                # 延ばした所の壁: 同じ向きの別の帯(高さ ±1m)の路面の上に来るふちは開ける
                xz_ = np.array([[q[0], q[2]] for q in add_]); tg_ = np.gradient(xz_, axis=0) if len(xz_) > 1 else np.array([[1.0, 0.0]])
                tg_ /= np.linalg.norm(tg_, axis=1, keepdims=True) + 1e-9
                if e == 0: tg_ = -tg_   # はじめ側は進む向きが逆
                nv_ = np.stack([-tg_[:, 1], tg_[:, 0]], 1); nw = []
                for j_, q in enumerate(add_):
                    bits = 0
                    for bit, sd, hh in ((1, -1, nl[j_]), (2, 1, nr[j_])):
                        ex_ = xz_[j_] + nv_[j_] * sd * hh
                        for qq in ftree.query_ball_point(ex_, 12.0):
                            if FO[qq] == k or abs(FH[qq] - q[1]) > 1.0 or np.dot(FT[qq], tg_[j_]) < 0.3: continue
                            if on_deck(qq, ex_): bits |= bit; break
                    nw.append(bits)
                if e == 0: o_['p'] = add_[::-1] + o_['p']; o_['wl'] = nl + o_['wl']; o_['wr'] = nr + o_['wr']; o_['wm'] = nw + o_['wm']
                else: o_['p'] += add_; o_['wl'] += nl; o_['wr'] += nr; o_['wm'] += nw
            out.append(o_)
        run = []
# ユーザーの指定(赤い線): 線の上は高さをそろえて水平に(一般道から見える所が傾かないように)。
#  高さは線のはじめ(1点目)の所の高さ。線のおわりを過ぎてから 6.5% で下り、元の高さに合わせる
USER_FLAT = [((636.25, -605.5), (612.25, -556.5)),   # 永代通りの上の連絡路(西へ下りる)
             ((625.0, -611.75), (601.5, -562.5))]    # 同(西から上る)
if USER_FLAT:
    AP = [(k, j) for k, o_ in enumerate(out) for j in range(len(o_['p']))]
    XZA = np.array([[out[k]['p'][j][0], out[k]['p'][j][2]] for k, j in AP]); YA = np.array([out[k]['p'][j][1] for k, j in AP])
    base = np.cumsum([0] + [len(o_['p']) for o_ in out])
    gi, gj, gw = [], [], []
    for k, o_ in enumerate(out):
        n_ = len(o_['p']); ii = np.arange(base[k], base[k] + n_ - 1)
        gi += list(ii); gj += list(ii + 1); gw += list(np.hypot(*(XZA[ii + 1] - XZA[ii]).T) + 1e-6)
    for i_, j_ in cKDTree(XZA).query_pairs(0.05): gi.append(i_); gj.append(j_); gw.append(1e-6)
    from scipy.sparse import coo_matrix as _coo
    from scipy.sparse.csgraph import dijkstra as _dij
    GA = _coo((np.r_[gw, gw], (np.r_[gi, gj], np.r_[gj, gi])), shape=(len(AP), len(AP))).tocsr()
    for (ax, az), (bx, bz) in USER_FLAT:
        A_, B_ = np.array([ax, az]), np.array([bx, bz]); dv = B_ - A_; L_ = np.linalg.norm(dv); dv /= L_
        rel = XZA - A_; tt = rel @ dv; dd = np.abs(rel[:, 0] * dv[1] - rel[:, 1] * dv[0])
        on = (dd < 3.0) & (tt >= -1) & (tt <= L_ + 1)
        ia = np.argmin(np.where(on, np.abs(tt), np.inf)); ib = np.argmin(np.where(on, np.abs(tt - L_), np.inf))
        H_ = YA[ia]
        da = _dij(GA, indices=ia); db = _dij(GA, indices=ib)
        sec = on & np.isfinite(da)
        after = np.isfinite(db) & (da > db + 1e-3) & ~sec   # B を過ぎた側
        newy = YA.copy(); newy[sec] = H_
        newy[after] = np.maximum(YA[after], H_ - MAXG * db[after])
        for q in np.nonzero(sec | after)[0]:
            k, j = AP[q]; out[k]['p'][j][1] = round(float(newy[q]), 2)
        raised = after & (newy > YA + 0.01); YA = newy
        print(f'  ユーザー指定で水平に: {ax},{az} → {bx},{bz} 高さ {H_:.2f}m ({sec.sum()} 点)、過ぎてから下る {raised.sum()} 点')
# 壁を開けるふちを、でき上がった帯(延ばした所も含む)からまとめてやり直す: 同じ向きの別の帯(高さ ±1m)の路面の上に来るふち
GP, GH, GT, GL, GR, GO = [], [], [], [], [], []
for k, o_ in enumerate(out):
    p_ = np.array(o_['p']); xz_ = p_[:, [0, 2]]; tg_ = np.gradient(xz_, axis=0); tg_ /= np.linalg.norm(tg_, axis=1, keepdims=True) + 1e-9
    o_['_tg'] = tg_
    for j in range(len(p_) - 1):
        L = np.hypot(*(xz_[j + 1] - xz_[j])); n_ = max(1, int(L))
        for q in range(n_):
            f = q / n_
            GP.append(xz_[j] * (1 - f) + xz_[j + 1] * f); GH.append(p_[j, 1] * (1 - f) + p_[j + 1, 1] * f); GT.append(tg_[j])
            GL.append(o_['wl'][j] * (1 - f) + o_['wl'][j + 1] * f); GR.append(o_['wr'][j] * (1 - f) + o_['wr'][j + 1] * f); GO.append(k)
GP, GH, GT, GL, GR, GO = map(np.array, (GP, GH, GT, GL, GR, GO)); GN = np.stack([-GT[:, 1], GT[:, 0]], 1); gtree = cKDTree(GP)
for k, o_ in enumerate(out):
    p_ = np.array(o_['p']); xz_ = p_[:, [0, 2]]; tg_ = o_.pop('_tg'); nv_ = np.stack([-tg_[:, 1], tg_[:, 0]], 1); wm_ = []
    for j in range(len(p_)):
        bits = 0
        for bit, sd, hh in ((1, -1, o_['wl'][j]), (2, 1, o_['wr'][j])):
            ex_ = xz_[j] + nv_[j] * sd * hh
            for q in gtree.query_ball_point(ex_, 12.0):
                if GO[q] == k or abs(GH[q] - p_[j, 1]) > 1.5 or np.dot(GT[q], tg_[j]) < 0.3: continue   # 合流の坂で高さが少しずれていても開ける
                v = ex_ - GP[q]; lat_ = np.dot(v, GN[q])
                if abs(np.dot(v, GT[q])) < 2.0 and -GL[q] + 0.3 < lat_ < GR[q] - 0.3: bits |= bit; break
        wm_.append(bits)
    o_['wm'] = wm_
D['highways'] = out
n_el = len(D.get('elevated', [])); D['elevated'] = []
json.dump(D, open(CITY, 'w'), ensure_ascii=False, separators=(',', ':'))
B = json.load(open(BRG)); n0 = len(B['bridges'])
# KK線: PLATEAU の other のうち、土橋から北(有楽町→京橋)と東(銀座8丁目→汐留)へ一続きにつながる 5つ(と土橋で重なる小さな板)。足元の中心の位置で選ぶ
#   (同じく大きい other でも、新橋の南の JR の高架(東海道新幹線など)と、汐留の南の 1つは KK線と決めきれないので残す)
KK_AT = [(-965, 679), (-678, 1070), (-639, 1383), (-471, 155), (-42, 121)]
def is_kk(b):
    r = b['fp'][0] if not isinstance(b['fp'][0][0][0], list) else b['fp'][0][0]
    c = Polygon(r).buffer(0).centroid
    return b['kind'] == 'other' and any(abs(c.x - x) < 30 and abs(c.y - z) < 30 for x, z in KK_AT)
B['bridges'] = [b for b in B['bridges'] if b['kind'] != 'moto' and not is_kk(b)]
json.dump(B, open(BRG, 'w'), ensure_ascii=False, separators=(',', ':'))
ys = np.concatenate([np.array(o['p'])[:, 1] for o in out])
print(f'首都高の帯 {len(out)} 本, 点 {len(ys)}, 高さ {ys.min():.1f}〜{ys.max():.1f}m, 古い板 {n_el} 本と PLATEAU {n0 - len(B["bridges"])} 個を外した')
