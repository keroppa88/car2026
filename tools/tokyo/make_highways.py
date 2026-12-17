# 東京マップ: 首都高の高架を OpenStreetMap(tools/tokyo/tokyo.osm)から作り直す(見た目だけ。阪神高速のつくりを手本に)
#   - 高さ: 段(layer)→ 高さ。分岐・つながりを 1 つの網にして、なめらかに解く
#   - 出入り口(地面の道につながる連絡路): 地面(0m)まで坂で下ろす
#   - 掘割(cutting=yes): 路面を地面より 7m 下げる。トンネル(tunnel=yes / covered=yes)は 9m 下(描かない。掘割との境はトンネルの口)
# 先に tools/tokyo/make_tokyo.py を走らせておく。map/tokyo-city.json に highways を足し、古い首都高(elevated の高架・PLATEAU の首都高)を外す
# 地図データ © OpenStreetMap contributors (ODbL)
import json, math, sys
import numpy as np
import xml.etree.ElementTree as ET
from pathlib import Path
from shapely.geometry import Polygon, LineString, Point
from shapely.prepared import prep
ROOT = Path(__file__).resolve().parents[2]
area = json.load(open(ROOT / 'tools/tokyo-center-area.json'))['lonlat']
lat0 = (min(p[1] for p in area) + max(p[1] for p in area)) / 2; lon0 = (min(p[0] for p in area) + max(p[0] for p in area)) / 2
KX, KZ = math.cos(math.radians(lat0)) * 111320.0, 110574.0
D = json.load(open(ROOT / 'map/tokyo-city.json'))
AREA = Polygon(D['area']); KEEP = prep(AREA.buffer(5))
R = ET.parse(ROOT / 'tools/tokyo/tokyo.osm').getroot()
NODE = {n.get('id'): ((float(n.get('lon')) - lon0) * KX, -(float(n.get('lat')) - lat0) * KZ) for n in R.iter('node')}
def layer(t):
    try: return int(t.get('layer', '0'))
    except ValueError: return 0
MW, GROUND = [], set()
for w in R.iter('way'):
    t = {x.get('k'): x.get('v') for x in w.iter('tag')}; refs = [nd.get('ref') for nd in w.iter('nd') if nd.get('ref') in NODE]
    if len(refs) < 2: continue
    hw = t.get('highway')
    if hw in ('motorway', 'motorway_link'):
        if 'KK線' in t.get('name', ''): continue   # KK線は廃止(消す)
        tun = t.get('tunnel') in ('yes', 'building_passage') or t.get('covered') == 'yes'
        MW.append({'tunnel': tun, 'cut': t.get('cutting') == 'yes', 'refs': refs, 'layer': layer(t), 'bridge': t.get('bridge') in ('yes', 'viaduct'), 'link': hw == 'motorway_link',
                   'lanes': int(t['lanes']) if t.get('lanes', '').isdigit() else (1 if hw == 'motorway_link' else 2), 'oneway': t.get('oneway', 'yes') != 'no', 'name': t.get('name', '')})
    elif hw and hw not in ('footway', 'steps', 'path', 'cycleway', 'pedestrian', 'construction', 'proposed') and t.get('tunnel') != 'yes' and layer(t) == 0:
        GROUND.update(refs)
# 範囲にかかる道だけ
MW = [m for m in MW if any(KEEP.contains(Point(*NODE[r])) for r in m['refs'])]
print('首都高の道', len(MW), '(高架', sum(m['bridge'] for m in MW), ')')
# 5m おきの点に分けて網にする(元の点は id、間の点は新しい番号)
LAYER_Y = lambda l: float(np.interp(l, [1, 2, 3, 4, 5], [8, 13, 18, 23, 28]))
pid, P, adj = {}, [], []
def node(key, xy):
    if key not in pid: pid[key] = len(P); P.append(xy); adj.append([])
    return pid[key]
for m in MW:
    seq = []
    for a, b in zip(m['refs'], m['refs'][1:]):
        (x0, z0), (x1, z1) = NODE[a], NODE[b]; L = math.hypot(x1 - x0, z1 - z0); k = max(1, math.ceil(L / 5))
        if not seq: seq.append(node(a, (x0, z0)))
        for s in range(1, k): seq.append(node((a, b, s, id(m)), (x0 + (x1 - x0) * s / k, z0 + (z1 - z0) * s / k)))
        seq.append(node(b, (x1, z1)))
    m['seq'] = seq
    for u, v in zip(seq, seq[1:]): adj[u].append(v); adj[v].append(u)
N = len(P); P = np.array(P)
# 決まった高さ: 地面の道とつながる点・高架でない道の点 = 0。目標: 高架の本線(と、地面に着かない連絡路)= 段の高さ
fixed = np.full(N, np.nan); target = np.full(N, np.nan)
key_of = {v: k for k, v in pid.items()}
touch = lambda m: any(r in GROUND for r in (m['refs'][0], m['refs'][-1]))
TRENCH, TUNNEL = -7.0, -9.0
for m in MW:   # 掘割・トンネルは決まった深さ。それ以外の地面の部分は前後の間をまっすぐに(地面の道とつながる所は 0)
    if m['tunnel']:
        for u in m['seq']: fixed[u] = TUNNEL
for m in MW:
    if m['cut'] and not m['tunnel']:
        for u in m['seq']: fixed[u] = TRENCH   # トンネルとの境(口)も掘割の深さ
for m in MW:
    for r in (m['refs'][0], m['refs'][-1]):
        if r in GROUND: fixed[pid[r]] = 0.0
for m in MW:
    if m['bridge'] and not (m['link'] and touch(m)):
        y = LAYER_Y(max(1, m['layer']))
        for u in m['seq']: target[u] = y if np.isnan(target[u]) else max(target[u], y)
# なめらかに解く(目標へは弱く寄せる。出入り口の坂は両はしの間をまっすぐに)
h = np.where(np.isnan(fixed), np.nan_to_num(target, nan=6.0), fixed)
A = 0.004
nb = [np.array(a) for a in adj]; free = np.isnan(fixed)
for it in range(6000):
    s = np.array([h[a].sum() if len(a) else h[i] for i, a in enumerate(nb)]); d = np.array([max(1, len(a)) for a in nb])
    w = np.where(np.isnan(target), 0, A)
    hn = (w * np.nan_to_num(target) + s) / (w + d)
    h = np.where(free, hn, h)
print('高さ', round(h.min(), 1), '〜', round(h.max(), 1))
# トンネルの口: 掘割の道のはしがトンネルの道とつながる所
TUN_END = {r for m in MW if m['tunnel'] for r in (m['refs'][0], m['refs'][-1])}
def rec(m, run):
    o = {'p': run, 'ln': m['lanes'], 'link': m['link']}
    if m['tunnel']: o['tunnel'] = True; return o
    for k, r, q in (('portal0', m['refs'][0], run[0]), ('portal1', m['refs'][-1], run[-1])):
        if r in TUN_END and q[1] < -3 and abs(q[0] - P[pid[r]][0]) < 0.1 and abs(q[2] - P[pid[r]][1]) < 0.1: o[k] = True
    return o
# 出力: 道ごとに [x, y, z] の点(地図の範囲の中だけ)
out = []
for m in MW:
    pts = [[round(P[u][0], 2), round(float(h[u]), 2), round(P[u][1], 2)] for u in m['seq']]
    ins = [KEEP.contains(Point(p[0], p[2])) for p in pts]
    run = []
    for p, k in zip(pts, ins + [False]):
        if k: run.append(p)
        elif run:
            if len(run) >= 2: out.append(rec(m, run))
            run = []
    if run and len(run) >= 2: out.append(rec(m, run))
out = [o for o in out if not o.get('tunnel')]   # トンネルは描かない
D['highways'] = out
D['elevated'] = [e for e in D['elevated'] if not e.get('up')]   # 古い首都高の高架の板は外す(地面の部分は残す)
json.dump(D, open(ROOT / 'map/tokyo-city.json', 'w'), ensure_ascii=False, separators=(',', ':'))
B = json.load(open(ROOT / 'map/tokyo-bridges.json')); n0 = len(B['bridges'])
B['bridges'] = [b for b in B['bridges'] if b['kind'] != 'moto']   # PLATEAU の首都高(粗い箱の形)は外す
json.dump(B, open(ROOT / 'map/tokyo-bridges.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('首都高の高架の帯', len(out), '本', round(sum(LineString([(p[0], p[2]) for p in o['p']]).length for o in out)), 'm  PLATEAU の首都高を外した', n0 - len(B['bridges']))
