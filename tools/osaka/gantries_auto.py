"""標識の門(自動): 出口・分岐の 300m 手前、合流して少し進んだ所、分岐と分岐の間が長い所の真ん中(利用者の指示)。
make_osaka.py から auto_gantries(route, spurs, osm_files, painted) を呼ぶ。直接動かすと map/osaka-course.json の gantries を作り直す。
名前は OSM の highway=motorway_junction(出口・JCT の名前)。"""
import math, glob, json, sys, xml.etree.ElementTree as ET
from pathlib import Path

lat0, lon0 = 34.6745, 135.5045
KX = math.cos(math.radians(lat0)) * 111320.0; KZ = 110574.0
ADV = 100        # 出口・分岐の何点手前に置くか(3m おき → 300m)
AFTER = 45       # 合流して何点先に置くか(135m)
MID_GAP = 200    # この長さ(点、600m)より長い区間には真ん中にも置く
NEAR = 40        # ほかの門とこの点数(120m)より近ければ置かない

def junctions(osm_files):
    J = []
    for f in osm_files:
        try: r = ET.parse(f).getroot()
        except Exception: continue
        for nd in r.iter('node'):
            t = {x.get('k'): x.get('v') for x in nd.findall('tag')}
            if t.get('highway') == 'motorway_junction' and 'name' in t:
                x = (float(nd.get('lon')) - lon0) * KX; z = -(float(nd.get('lat')) - lat0) * KZ
                if abs(x) < 4000 and abs(z) < 5000: J.append((x, z, t['name']))
    return J

def auto_gantries(route, spurs, osm_files, painted, lanes, gore_at=None):
    global DATA_LANES; DATA_LANES = lanes
    n = len(route); J = junctions(osm_files)
    near_i = lambda x, z: min(range(n), key=lambda i: (route[i][0] - x) ** 2 + (route[i][2] - z) ** 2)
    ev = []   # (環状線の点, 'div' | 'mrg', 名前, 'L' | 'R', 道, 端)
    for s in spurs:
        P = s['p']
        for end in (0, -1):
            p = P[end]; i = near_i(p[0], p[2]); R = route[i]
            if math.hypot(R[0] - p[0], R[2] - p[2]) > 10 or abs(p[1] - R[1]) > 3 or len(P) < 8: continue
            q = P[5] if end == 0 else P[-6]; nx = route[(i + 1) % n]
            tx, tz = nx[0] - R[0], nx[2] - R[2]; vx, vz = q[0] - p[0], q[2] - p[2]
            dot = (tx * vx + tz * vz) / (math.hypot(tx, tz) * math.hypot(vx, vz) + 1e-9)
            side = 'L' if tx * vz - tz * vx < 0 else 'R'
            jn = min(J, key=lambda j: (j[0] - p[0]) ** 2 + (j[1] - p[2]) ** 2) if J else None
            name = jn[2] if jn and math.hypot(jn[0] - p[0], jn[1] - p[2]) < 60 else None
            if dot > 0 and not name and jn and math.hypot(jn[0] - p[0], jn[1] - p[2]) < 300: name = jn[2]   # 同じ JCT の 2 本目の分かれ道
            ev.append((i, 'div' if dot > 0 else 'mrg', name, side, s, end))
    ev.sort()
    taken = [near_i(*o) for o in painted]   # 塗って置いた門
    def free(i): return all(min((i - t) % n, (t - i) % n) >= NEAR for t in taken)
    out = []
    def put(i, k, **kw):
        i %= n
        if not free(i): return False
        taken.append(i); out.append({'k': k, 'x': round(route[i][0], 2), 'z': round(route[i][2], 2), **kw}); return True
    divs = [e for e in ev if e[1] == 'div']
    # 1. 出口・分岐の 300m 手前(同じ名前がすぐ続く所は最初だけ)
    seen = []
    for i, _, name, side, *_ in divs:
        if not name or any(nm == name and min((i - j) % n, (j - i) % n) < 150 for j, nm in seen): continue
        seen.append((i, name))
        put(i - ADV, 'exitAdv', t=[name, side])
    # 2. 合流して 135m 先: 環状線・次は〇〇・電光掲示板
    # 門を置けない(ほかの門に近い)合流は、道ばた(左の高欄の外)の柱の看板にする(利用者: 入口からしばらく走って看板、全部同じ形で)
    side_taken = []
    for i, *_ in [e for e in ev if e[1] == 'mrg']:
        nxt = next((nm for j, _, nm, *_r in sorted(divs, key=lambda e: (e[0] - i) % n) if nm and (j - i) % n > AFTER + 60), None)   # 門から 180m 以上先の出口
        if not nxt: continue
        if not put(i + AFTER, 'afterMerge', t=[nxt, str(len(out) % 3)]):   # 2 つめ: 電光掲示板の文の番号(順に変える)
            k = (i + AFTER) % n
            if any(min((k - j) % n, (j - k) % n) < NEAR for j in side_taken) or any(min((k - j) % n, (j - k) % n) < 14 for j in taken): continue   # 道ばたの看板どうし 120m、門と 40m はあける
            side_taken.append(k); out.append({'k': 'sideNext', 'x': round(route[k][0], 2), 'z': round(route[k][2], 2), 't': [nxt]})
    # 4. 出口・分岐の分岐する地点(本線と分かれ道の路面が重ならなくなる所)に柱の看板(利用者の指示)
    def lane_half(ln): return ln * 3.5 / 2 + 1.0
    for i, _, name, side, sp, end in divs:
        if not name: continue
        P = sp['p']; order = range(len(P)) if end == 0 else range(len(P) - 1, -1, -1); j0 = i
        for k in order:
            q = P[k]
            j = min(((j0 + d) % n for d in range(-40, 41)), key=lambda j: (route[j][0] - q[0]) ** 2 + (route[j][2] - q[2]) ** 2)
            R = route[j]; dist = math.hypot(q[0] - R[0], q[2] - R[2])
            hm = lane_half(DATA_LANES[j]); hs = lane_half(sp['ln'][min(k, len(sp['ln']) - 1)])
            if dist - hm - hs >= 0:   # 本線と分かれ道の路面が重ならなくなる所 = 分岐する地点(利用者の指示: 本町出口で塗った所)
                ux, uz = (q[0] - R[0]) / dist, (q[2] - R[2]) / dist; r = (hm + dist - hs) / 2   # 2 つの路面の端の真ん中
                gx, gz = R[0] + ux * r, R[2] + uz * r
                if name in (gore_at or {}):   # 塗った所があれば、そこ(塗った形の真ん中)に置く
                    o = gore_at[name]; gx, gz = sum(p[0] for p in o) / len(o), sum(p[1] for p in o) / len(o)
                import edits as _ed   # 塗って置いた門に同じ名前の看板がある所(天神橋JCT の縦の標識など)には置かない
                PN = {'moriguchiNext': '天神橋JCT', 'moriguchi200': '天神橋JCT', 'kitahama': '北浜出口'}
                if any(PN.get(k) == name and math.hypot(gx - sum(p[0] for p in o) / len(o), gz - sum(p[1] for p in o) / len(o)) < 30 for k, o in _ed.GANTRIES): break
                out.append({'k': 'gore', 'x': round(gx, 2), 'z': round(gz, 2), 'y': round(R[1], 2), 't': [name, side]})
                break
    # 3. 分岐・合流の間が長い所の真ん中(電光掲示板と白い箱を交互に)
    idx = sorted({e[0] for e in ev}); alt = 0
    for a, b in zip(idx, idx[1:] + [idx[0] + n]):
        if b - a > MID_GAP:
            put((a + b) // 2, 'midBoard' if alt % 2 == 0 else 'boxes', t=[str(alt % 3)]); alt += 1
    return out

if __name__ == '__main__':
    sys.path.insert(0, str(Path(__file__).parent)); import edits
    ROOT = Path(__file__).resolve().parents[2]; OUT = ROOT / 'map/osaka-course.json'
    DIRS = sys.argv[1:] or ['/mnt/user-data/attachments/0561a10a-9173-57c4-885b-5a9b3770069e', '/mnt/user-data/uploads']
    d = json.loads(OUT.read_text())
    painted = [(sum(p[0] for p in o) / len(o), sum(p[1] for p in o) / len(o)) for _, o in edits.GANTRIES]
    auto = auto_gantries(d['route'], d['spurs'], [f for D in DIRS for f in glob.glob(D + '/*.osm')], painted, d['lanes'], edits.GORE_AT)
    d['gantries'] = [{'k': k, 'o': [list(q) for q in o]} for k, o in edits.GANTRIES] + auto
    OUT.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
    for g in auto: print(g)
