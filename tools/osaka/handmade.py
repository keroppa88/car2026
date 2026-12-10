"""大阪: PLATEAU に詳しい形(LOD2)がない名所を、利用者からもらった写真を見て手で作る。
どれも map/osaka-course.json の landmarks に入る形: {'name', 'parts': [{'c': 壁の色, 'rc': 屋根の色, 'w': 窓のある壁, 'r': 窓のない面}]}
面は [[x, y, z], …] の平らな多角形。足もとは PLATEAU の建物の形(x, z)を使う。
"""
import math
from shapely.geometry import Polygon, Point, box as sbox
from shapely import affinity


def ring(poly):   # shapely の多角形の外周(終わりの点は除く)
    return list(poly.exterior.coords)[:-1]


def prism(pts, y0, y1, wall=True):
    """足もとの形 pts([(x, z)…])を y0〜y1 に立てた柱。戻り: (壁の面, 上のふた)"""
    P = Polygon(pts)
    if P.exterior.is_ccw: pts = list(reversed(pts))   # 外から見て同じ向き
    w = [[[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]] for a, b in zip(pts, pts[1:] + pts[:1])]
    top = [[p[0], y1, p[1]] for p in pts]
    return w, [top]


def frame(poly):
    """足もとの形を囲む長方形の、角(o)・長い向き(ua, 長さ L)・短い向き(ub, 長さ W)"""
    q = ring(poly.minimum_rotated_rectangle)
    o, a, b = q[0], q[1], q[3]
    if math.dist(o, a) < math.dist(o, b): a, b = b, a
    L, W = math.dist(o, a), math.dist(o, b)
    return o, ((a[0] - o[0]) / L, (a[1] - o[1]) / L), L, ((b[0] - o[0]) / W, (b[1] - o[1]) / W), W


def rect(o, ua, ub, s0, s1, t0, t1):   # 長方形(長い向き s0〜s1、短い向き t0〜t1)
    P = lambda s, t: (o[0] + ua[0] * s + ub[0] * t, o[1] + ua[1] * s + ub[1] * t)
    return [P(s0, t0), P(s1, t0), P(s1, t1), P(s0, t1)]


def part(c, rc=None, w=None, r=None):
    d = {'c': c, 'w': w or [], 'r': r or []}
    if rc is not None: d['rc'] = rc
    return d


def solid(pts, y0, y1, c, rc=None, windows=True):
    w, top = prism(pts, y0, y1)
    return part(c, rc, w if windows else [], top + ([] if windows else w))


def beam(p, q, s):
    """p から q までの角材(太さ s)。4 つの横の面"""
    dx, dy, dz = q[0] - p[0], q[1] - p[1], q[2] - p[2]; L = math.sqrt(dx * dx + dy * dy + dz * dz) or 1
    d = (dx / L, dy / L, dz / L)
    up = (0, 1, 0) if abs(d[1]) < 0.9 else (1, 0, 0)
    u = (d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]); ul = math.sqrt(sum(v * v for v in u)); u = tuple(v / ul * s / 2 for v in u)
    v = (d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0])
    cs = [(1, 1), (-1, 1), (-1, -1), (1, -1)]
    corner = lambda P, a, b: [round(P[k] + u[k] * a + v[k] * b, 2) for k in range(3)]
    return [[corner(p, *cs[i]), corner(p, *cs[(i + 1) % 4]), corner(q, *cs[(i + 1) % 4]), corner(q, *cs[i])] for i in range(4)]


# ---------------- なんば駅(南海ビル・高島屋、スイスホテル南海大阪、なんばスカイオ、駅のホーム) ----------------
def takashimaya(b):
    """南海ビル(高島屋): クリーム色の石の壁(6 階ぶん、31m)。屋上に緑がかったガラスの箱(少し内側、31〜41m)"""
    P = Polygon(b['p']); inner = P.buffer(-4, join_style=2)
    inner = max(getattr(inner, 'geoms', [inner]), key=lambda g: g.area)
    return {'name': '南海ビル(高島屋)', 'parts': [solid(ring(P), b['g'], b['g'] + 31, 0xe6dcc6, 0xbcb6aa),
                                                solid(ring(inner), b['g'] + 31, b['g'] + 41, 0x86c2b2, 0x9fb9b0, windows=False)]}


def swiss_hotel(b):
    """スイスホテル南海大阪(147m): 下は台(32m)、上に白っぽい板のような塔。てっぺんは青いガラス"""
    P = Polygon(b['p']); o, ua, L, ub, W = frame(P)
    tw = rect(o, ua, ub, L / 2 - 30, L / 2 + 30, W / 2 - 17, W / 2 + 17)
    top = rect(o, ua, ub, L / 2 - 24, L / 2 + 24, W / 2 - 12, W / 2 + 12)
    g = b['g']
    return {'name': 'スイスホテル南海大阪', 'parts': [solid(ring(P), g, g + 32, 0xd6d2ca), solid(tw, g + 32, g + 136, 0xeceae4, 0xc9c7c2),
                                                  solid(top, g + 136, g + 147, 0x6f9cc0, 0x5f7f99, windows=False)]}


def namba_skyo(b):
    """なんばスカイオ(148m): 濃い色のガラスの塔(細長い足もとの北の半分)。残りは台(32m)"""
    P = Polygon(b['p']); o, ua, L, ub, W = frame(P)
    # 北(z の小さい)の端に塔
    a0 = (o[1] + ua[1] * L * 0.25) < (o[1] + ua[1] * L * 0.75)
    s0, s1 = (0, L * 0.5) if a0 else (L * 0.5, L)
    t0, t1 = (L * 0.5, L) if a0 else (0, L * 0.5)
    g = b['g']
    return {'name': 'なんばスカイオ', 'parts': [solid(rect(o, ua, ub, s0, s1, 0, W), g, g + 148, 0x3f4a58, 0x343c46),
                                            solid(rect(o, ua, ub, t0, t1, 0, W), g, g + 32, 0xcfcac0)]}


def namba_station(b):
    """南海なんば駅(ホームの大きな屋根): PLATEAU では 41.5m の箱。ホームの屋根の高さ(20m)にする"""
    return {'name': '南海なんば駅', 'parts': [solid(ring(Polygon(b['p'])), b['g'], b['g'] + 20, 0xc4c1ba, 0xd8d8d4)]}


# ---------------- なんばパークス ----------------
def parks_mall(b):
    """なんばパークスの商業棟: 屋上が緑の段々の庭。北(駅の側)が高く(46m)、南へ 9 段で下がる(10m)"""
    P = Polygon(b['p']); o, ua, L, ub, W = frame(P)
    north_first = (o[1] + ua[1] * L * 0.1) < (o[1] + ua[1] * L * 0.9)
    parts = []
    K = 9
    for k in range(K):
        s0, s1 = L * k / K, L * (k + 1) / K
        h = 46 - (46 - 10) * (k / (K - 1) if north_first else 1 - k / (K - 1))
        band = P.intersection(Polygon(rect(o, ua, ub, s0 - 0.01, s1 + 0.01, -50, W + 50)))
        for g in getattr(band, 'geoms', [band]):
            if g.geom_type == 'Polygon' and g.area > 10:
                parts.append(solid(ring(g.simplify(0.3)), b['g'], b['g'] + h, 0xcfbd9e, 0x6f9a55))
    return {'name': 'なんばパークス', 'parts': parts}


def recolor(name, c, rc=None, h=None, windows=True):
    def f(b):
        return {'name': name, 'parts': [solid(ring(Polygon(b['p'])), b['g'], b['g'] + (h or b['h']), c, rc, windows)]}
    return f


# ---------------- 通天閣 ----------------
def tsutenkaku(cx, cz, ang_deg, g=0.0):
    """通天閣(高さ 103m、アンテナまで 108m)。写真を見て作った形:
    4 本の脚のアーチ(0〜14m、一辺 22m) → 脚の上の四角い建物(14〜25m) → 下が広く上がせまい鉄骨の四角い塔(25〜86m)
    → 八角形の展望台(86〜95m) → 上の丸い部分(95〜103m) → アンテナ。塔の南北の面に白い看板、72m あたりに横に張り出した腕"""
    a = math.radians(ang_deg); ca, sa = math.cos(a), math.sin(a)
    P = lambda x, y, z: [round(cx + x * ca - z * sa, 2), round(g + y, 2), round(cz + x * sa + z * ca, 2)]
    sq = lambda h, y: [(-h, -h), (h, -h), (h, h), (-h, h)]
    steel, deck, white = [], [], []
    # 脚: 4 隅の太い柱と、上でつなぐアーチ(角材をつないで曲線に)
    for sx in (-1, 1):
        for sz in (-1, 1):
            steel += beam(P(sx * 11, 0, sz * 11), P(sx * 9, 14, sz * 9), 1.6)
    for side in range(4):
        for k in range(8):
            t0, t1 = k / 8, (k + 1) / 8
            arch = lambda t: (-9 + 18 * t, 4 + 10 * math.sin(math.pi * t) ** 0.6)   # 脚の 4m から、まん中で建物の下(14m)まで上がるアーチ
            (u0, y0), (u1, y1) = arch(t0), arch(t1)
            pt = lambda u, y: P(u, y, -9) if side == 0 else P(u, y, 9) if side == 1 else P(-9, y, u) if side == 2 else P(9, y, u)
            steel += beam(pt(u0, y0), pt(u1, y1), 1.0)
    # 脚の上の建物
    bw = []
    for i in range(4):
        x0, z0 = [(-10, -10), (10, -10), (10, 10), (-10, 10)][i]; x1, z1 = [(-10, -10), (10, -10), (10, 10), (-10, 10)][(i + 1) % 4]
        bw.append([P(x0, 14, z0), P(x1, 14, z1), P(x1, 25, z1), P(x0, 25, z0)])
    deckTop = [[P(x, 25, z) for x, z in [(-10, -10), (10, -10), (10, 10), (-10, 10)]], [P(x, 14, z) for x, z in [(-10, 10), (10, 10), (10, -10), (-10, -10)]]]
    # 鉄骨の塔: 4 隅の柱、6m おきの輪と X の筋かい
    half = lambda y: 7.5 - (7.5 - 4.2) * (y - 25) / (86 - 25)
    ys = [25 + 61 * k / 10 for k in range(11)]
    corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    for sx, sz in corners:
        for y0, y1 in zip(ys, ys[1:]): steel += beam(P(sx * half(y0), y0, sz * half(y0)), P(sx * half(y1), y1, sz * half(y1)), 0.9)
    for y0, y1 in zip(ys, ys[1:]):
        for i in range(4):
            (ax, az), (bx, bz) = corners[i], corners[(i + 1) % 4]
            steel += beam(P(ax * half(y0), y0, az * half(y0)), P(bx * half(y0), y0, bz * half(y0)), 0.45)
            steel += beam(P(ax * half(y0), y0, az * half(y0)), P(bx * half(y1), y1, bz * half(y1)), 0.3)
            steel += beam(P(bx * half(y0), y0, bz * half(y0)), P(ax * half(y1), y1, az * half(y1)), 0.3)
    # 看板(南北の面、塔の中ほど): 濃い色の板に白い「HITACHI」の縦書き(js/osaka-map.js が文字を描く)
    # 角の順: 見る人から見て 左下・右下・右上・左上(文字は上から下へ読み、字の頭が右を向く)
    for sz in (-1, 1):
        y0, y1 = 32, 78; e = 0.6; rx = 1 if sz == 1 else -1
        white.append([P(-rx * 1.6, y0, sz * (half(y0) + e)), P(rx * 1.6, y0, sz * (half(y0) + e)), P(rx * 1.6, y1, sz * (half(y1) + e)), P(-rx * 1.6, y1, sz * (half(y1) + e))])
    # 横に張り出した腕(72m あたり、四方へ)
    for dx, dz in [(1, 1), (1, -1), (-1, 1), (-1, -1)]:
        steel += beam(P(dx * half(74), 74, dz * half(74)), P(dx * 11, 73, dz * 11), 0.35)
        steel += beam(P(dx * half(82), 82, dz * half(82)), P(dx * 11, 73, dz * 11), 0.25)
    # 展望台(八角形、2 段)とその上の丸い部分、アンテナ
    def octa(r, y0, y1, n=8):
        pts = [(r * math.cos(2 * math.pi * (k + 0.5) / n), r * math.sin(2 * math.pi * (k + 0.5) / n)) for k in range(n)]
        w = [[P(x0, y0, z0), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z0)] for (x0, z0), (x1, z1) in zip(pts, pts[1:] + pts[:1])]
        return w, [[P(x, y1, z) for x, z in pts], [P(x, y0, z) for x, z in reversed(pts)]]
    w1, t1 = octa(7.5, 86, 90); w2, t2 = octa(8.2, 90, 95); w3, t3 = octa(5.0, 95, 99, 12); w4, t4 = octa(3.6, 99, 103, 12)
    steel += beam(P(0, 103, 0), P(0, 108, 0), 0.5)
    # 夜の照明(利用者の写真): 脚の上の建物は水色に、塔と展望台は薄い紫に光る(glow: 光る色)
    return {'name': '通天閣', 'parts': [dict(part(0xd4d6d8, 0xb8bcc0, bw, deckTop), glow=TSUTENKAKU_BASE_GLOW), dict(part(0xc3c8ce, None, [], steel), glow=TSUTENKAKU_TOWER_GLOW),
                                       {'sign': {'text': 'HITACHI', 'quads': white}},
                                       dict(part(0xd6dade, 0xaeb4ba, w1 + w2 + w3 + w4, t1 + t2 + t3 + t4), glow=TSUTENKAKU_TOWER_GLOW)]}
TSUTENKAKU_BASE_GLOW, TSUTENKAKU_TOWER_GLOW = 0x5ec8ec, 0xb89cf0


# ---------------- 大阪取引所ビル(大証ビル、北浜) ----------------
def daisho(b):
    """大証ビル(地上 24 階): 旧大阪証券取引所(石の建物、ビルの 1/3 ほどの高さ)の上に、黒いガラスの塔。
    西の端は丸い建物(列柱の円筒、上に少し細い円筒と窓の列)。写真と利用者の絵(白い塔・緑の台・灰色の丸)を見て作った。
    低い丸い建物と長方形の台(同じ高さ)がくっつき、台の上に塔。塔の足もとは利用者が赤い線で囲んだ形の、2 本目の赤い線より東。東の端は明るい灰色の壁(写真で塔の端が白っぽい)"""
    P = Polygon(b['p']).buffer(0); g = b['g']; H = b['h']
    pod = round(H / 3, 1)   # 旧取引所の高さ(塔の 1/3 ほど)
    cx, cz, R = 231.58, -1868.48, 20.67   # 丸い建物: 利用者が赤い線で示した丸い面(211.25,-1864.25 〜 240.5,-1887.25)に合わせた円
    circ = Polygon([(cx + R * math.cos(t), cz + R * math.sin(t)) for t in [k * math.pi / 24 for k in range(48)]])
    red = Polygon([(293.75, -1836.25), (293.5, -1857), (224, -1881.25), (211.75, -1851.5)])   # 利用者の赤い線
    # 塔の西の面は利用者の赤い線(250.75,-1871 → 240.5,-1846.25)。丸い建物はくりぬかない(丸い建物と台の上に塔が乗る)
    (ax, az), (bx, bz) = (250.75, -1871.0), (240.5, -1846.25); dx, dz = bx - ax, bz - az; L_ = math.hypot(dx, dz); nx_, nz_ = dz / L_, -dx / L_
    if nx_ < 0: nx_, nz_ = -nx_, -nz_   # 東の側
    half_e = Polygon([(ax - dx * 20, az - dz * 20), (ax + dx * 20, az + dz * 20), (ax + dx * 20 + nx_ * 500, az + dz * 20 + nz_ * 500), (ax - dx * 20 + nx_ * 500, az - dz * 20 + nz_ * 500)])
    tower = red.intersection(P).intersection(half_e)
    tower = max(getattr(tower, 'geoms', [tower]), key=lambda q: q.area).simplify(0.2)
    base = P.difference(circ.buffer(-0.5)); base = max(getattr(base, 'geoms', [base]), key=lambda q: q.area).simplify(0.2)
    parts = [solid(ring(base), g, g + pod, 0xd9d1c2, 0xa9a49b)]   # 旧取引所(クリーム色の石)
    # 丸い建物: 列柱の円筒(高さ 3/4)の上に、少し細い円筒(窓の列)。屋根は灰色
    up = Polygon([(cx + (R - 3) * math.cos(t), cz + (R - 3) * math.sin(t)) for t in [k * math.pi / 24 for k in range(48)]])
    # 利用者の絵: 円柱の上の部分は台(オレンジ)より上に出る → 列柱の円筒は台と同じ高さ、その上の細い円筒(窓の列)が台より 9m 上に出る
    parts += [solid(ring(circ), g, g + pod, 0xe3dccf, 0xbdb8ae), solid(ring(up), g + pod, g + pod + 9, 0xe3dccf, 0x8f8f8c)]
    # 塔: 黒いガラス。東の 1/5 は明るい灰色
    xs = [q[0] for q in ring(tower)]; xe = max(xs) - (max(xs) - min(xs)) * 0.2
    east = tower.intersection(sbox(xe, -3000, 3000, 3000)); west = tower.difference(sbox(xe, -3000, 3000, 3000))
    for gq, c in ((west, 0x34506e), (east, 0xc8cbcd)):   # 濃い青のガラス(写真)
        for q in getattr(gq, 'geoms', [gq]):
            if q.geom_type == 'Polygon' and q.area > 5: parts.append(solid(ring(q.simplify(0.2)), g + pod, g + H, c, 0x55595e))
    # 夜に光る窓(利用者の絵): 塔は白い横の帯(何階かだけ点いている)、円柱は柱の間のオレンジの縦の窓、上の細い円柱はオレンジの小さな窓の列
    lights = []
    def quad_on(a, b, y0, y1, s0, s1, off=0.15):   # 壁 a→b の s0〜s1(割合)、高さ y0〜y1 の四角(壁から外へ off)
        dx, dz = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dz); nx, nz = dz / L, -dx / L
        if tower.contains(Point((a[0] + b[0]) / 2 + nx * 0.5, (a[1] + b[1]) / 2 + nz * 0.5)): nx, nz = -nx, -nz   # 外向き
        P_ = lambda s, y: [round(a[0] + dx * s + nx * off, 2), round(y, 2), round(a[1] + dz * s + nz * off, 2)]
        return [P_(s0, y0), P_(s1, y0), P_(s1, y1), P_(s0, y1)]
    T = ring(tower); top = g + H
    # 光る階はばらばらに(同じ並びのくり返しにしない。利用者の指示)。階(3.6m ごと)から決まった乱数で 8 階を選び、
    # 階ごとに 全部の面 / 1 つの面 / となり合う 2 つの面 のどれかを乱数で決める。帯は壁の端から端まで
    import random
    rr = random.Random(24)
    faces = [(a, b) for a, b in zip(T, T[1:] + T[:1]) if math.dist(a, b) >= 12]
    floors = sorted(rr.sample(range(1, int((H - pod) / 3.6) - 1), 8))
    for n_fl, fl in enumerate(floors):
        y = g + pod + fl * 3.6 + 1.6; kind = rr.choice(['all', 'one', 'one', 'two'])
        k0 = rr.randrange(len(faces))
        if n_fl < 2: continue   # いちばん下と下から 2 番目はなし(利用者の指示)
        if n_fl >= len(floors) - 2: kind = 'one'   # 上の 2 つの階は 1 つの面だけ(利用者の指示: 最上部は一面)
        if n_fl >= len(floors) - 2: y = g + pod + floors[-3] * 3.6 + 1.6   # 上の帯は、となりの面の帯と同じ高さにそろえる(角で 1 行ずれて見えていた。利用者の指示)
        if n_fl == len(floors) - 1: k0 = min(range(len(faces)), key=lambda q: -(faces[q][0][1] + faces[q][1][1]))   # いちばん上は z の大きい側の面
        sel = faces if kind == 'all' else [faces[k0]] if kind == 'one' else [faces[k0], faces[(k0 + 1) % len(faces)]]
        for a, b in sel: lights.append({'c': 0xffffff, 'q': quad_on(a, b, y - 0.6, y + 0.6, 0.0, 1.0)})
    # 円柱: 縦の光。利用者が赤い線で示した丸い面(円の 168° 〜 295°)に、等しい間(弧で約 2.6m ごと)で並べる(左右対称)
    # 両端はなし、そこから 1 つおき(利用者の指示)。左右対称にするため 19 の場所(弧で約 2.5m ごと)の 1, 3, …, 17 番
    a0, a1 = math.radians(168), math.radians(295); n_ = 19; step = (a1 - a0) / n_
    for k in range(1, n_ - 1, 2):
        t = a0 + step * (k + 0.5); ux, uz = math.cos(t), math.sin(t); vx, vz = -uz, ux; r_ = R + 0.3   # 円柱の面から少し離す(ちらつかないように)
        c0 = (cx + ux * r_, cz + uz * r_)
        lights.append({'c': 0x7f5917,   # 光の強さは半分(利用者の指示)
                        'q': [[round(c0[0] - vx * 0.6, 2), round(g + 1, 2), round(c0[1] - vz * 0.6, 2)], [round(c0[0] + vx * 0.6, 2), round(g + 1, 2), round(c0[1] + vz * 0.6, 2)],
                                           [round(c0[0] + vx * 0.6, 2), round(g + 17, 2), round(c0[1] + vz * 0.6, 2)], [round(c0[0] - vx * 0.6, 2), round(g + 17, 2), round(c0[1] - vz * 0.6, 2)]]})
    for k in range(24):   # 上の細い円柱: 小さな窓の列
        t = 2 * math.pi * (k + 0.5) / 24; ux, uz = math.cos(t), math.sin(t); vx, vz = -uz, ux; r_ = R - 3 + 0.15
        c0 = (cx + ux * r_, cz + uz * r_); y0, y1 = g + pod + 3.5, g + pod + 5.5
        lights.append({'c': 0xffb22e, 'q': [[round(c0[0] - vx * 0.5, 2), round(y0, 2), round(c0[1] - vz * 0.5, 2)], [round(c0[0] + vx * 0.5, 2), round(y0, 2), round(c0[1] + vz * 0.5, 2)],
                                           [round(c0[0] + vx * 0.5, 2), round(y1, 2), round(c0[1] + vz * 0.5, 2)], [round(c0[0] - vx * 0.5, 2), round(y1, 2), round(c0[1] - vz * 0.5, 2)]]})
    parts.append({'c': 0xffffff, 'w': [], 'r': [], 'lights': lights})
    return {'name': '大阪取引所ビル(大証ビル)', 'parts': parts}


# 中央公会堂の出入口のひさし(利用者が白く塗った形。今は黒い箱 = PLATEAU の小さな建物、を置きかえる)
KOUKAIDO_CANOPIES = [
    [(-54.5, -2132.25), (-63.5, -2134), (-63.25, -2128.25), (-55.5, -2127)],
    [(-33, -2127.5), (-33.5, -2132), (-26, -2132.25), (-25.5, -2128)],
    [(-65.75, -2085.5), (-65.75, -2077.25), (-57.5, -2077.75), (-57.5, -2083.5)],
    [(-36.75, -2083.25), (-36, -2077), (-27.5, -2076.75), (-28.75, -2080.5)],
]


def koukaido_canopy(Pb, quad, g, roof, rod, post):
    """ひさし(利用者の絵): 塗った形のまま屋根を張る。建物の壁の側から外へ突き出し、横の断面はゆるい山形(弓なり)、
    まん中に壁から先までの丸い棒、先の 2 つの角に柱。屋根の色は建物の屋根と同じ"""
    q = list(quad)
    # 建物にいちばん近い辺 = 壁の側(後ろ)。その向かいの辺 = 先
    k = min(range(4), key=lambda i: Pb.distance(Point((q[i][0] + q[(i + 1) % 4][0]) / 2, (q[i][1] + q[(i + 1) % 4][1]) / 2)))
    b0, b1, f1, f0 = q[k], q[(k + 1) % 4], q[(k + 2) % 4], q[(k + 3) % 4]
    ye, rise = g + 4.2, 0.7   # のきの高さ、まん中の盛り上がり
    def at(u, t):   # u: 横(0〜1)、t: 壁から先へ(0〜1)
        x = (b0[0] * (1 - u) + b1[0] * u) * (1 - t) + (f0[0] * (1 - u) + f1[0] * u) * t
        z = (b0[1] * (1 - u) + b1[1] * u) * (1 - t) + (f0[1] * (1 - u) + f1[1] * u) * t
        return [round(x, 2), round(ye + rise * math.sin(math.pi * u), 2), round(z, 2)]
    n = 8
    for i in range(n):
        u0, u1 = i / n, (i + 1) / n
        roof.append([at(u0, 0), at(u1, 0), at(u1, 1), at(u0, 1)])
        a, b = at(u0, 1), at(u1, 1)   # 先の縁(厚み)
        roof.append([a, b, [b[0], b[1] - 0.25, b[2]], [a[0], a[1] - 0.25, a[2]]])
    p0, p1 = at(0.5, 0), at(0.5, 1)
    rod.extend(beam([p0[0], p0[1] + 0.15, p0[2]], [p1[0], p1[1] + 0.15, p1[2]], 0.3))   # まん中の丸い棒
    for u in (0.06, 0.94):   # 柱(先の 2 つの角)
        c = at(u, 0.94)
        post.extend(beam([c[0], g, c[2]], [c[0], c[1] - 0.1, c[2]], 0.3))


def koukaido(b):
    """大阪市中央公会堂(利用者が白く塗った所。写真 7 枚を見て作った): 赤れんがの壁に白い石の帯、うすい緑の銅板の屋根。
    正面は東(写真: 南の広場にパラソル、川は北。大アーチは東の端)。東の端に大きなアーチ(赤と白の石が交互の縁、中は大きな窓)、
    その左右に塔(上に白い八角の塔屋と緑のドーム)。西の端の角に小さなドーム。長い屋根の横に小さな屋根窓。窓は暗いガラス(電気は消す。利用者の指示)"""
    P = Polygon(b['p']).buffer(0).simplify(0.3); g = b['g']; E = round(g + 17, 2)   # 壁の上(のき)
    BRICK, WHITE, STONE, ROOF, GLASS = 0x9e4a3b, 0xe6e0d2, 0xcfc8b8, 0x86b3a2, 0x3a434b
    brick, white, stone, roof, glass, red = [], [], [], [], [], []
    w_, t_ = prism(ring(P), g, E); brick += w_; roof += t_   # 本体(上のふたは屋根の色)
    def band(y0, y1, grow, to):
        q = P.buffer(grow, join_style=2); w2, t2 = prism(ring(q), y0, y1); to.extend(w2 + t2)
    band(g, g + 1.0, 0.25, stone)                                # 足もとの石
    for y in (g + 2.2, g + 3.4): band(y, y + 0.35, 0.1, white)    # 1 階の白い横じま
    band(g + 5.0, g + 5.6, 0.2, white); band(g + 10.6, g + 11.1, 0.2, white)
    band(E - 0.9, E, 0.3, white)                                  # のきの白い帯
    # 屋根: 西の棟・まん中(大ホール、高い)・東の棟。どれも下が急で上がゆるい屋根
    def inside(cx, cz, w, d):   # 屋根の下の四角を、元の建物の形の中に収まるまで小さくする(屋根がはみ出さない・ひさしにしない。利用者の指示)
        Pb = P.buffer(0.05, join_style=2)
        while not Pb.contains(sbox(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2)) and w > 4 and d > 4: w -= 0.2; d -= 0.2
        return w, d
    def mansard(cx, cz, w, d, h1, inset, ridge=None):
        w, d = inside(cx, cz, w, d)
        s1, t1 = frustum(cx, cz, w, d, E, w - inset, d - inset, E + h1); roof.extend(s1)
        if ridge:
            s2, t2 = frustum(cx, cz, w - inset, d - inset, E + h1, ridge[0], ridge[1], E + h1 + ridge[2]); roof.extend(s2 + t2)
        else: roof.extend(t1)
    mansard(-66.2, -2106.4, 16.0, 43.4, 5.0, 6.0)
    mansard(-46.75, -2105.4, 22.5, 29.2, 6.0, 7.0, (3.0, 14.0, 3.0))
    mansard(-26.65, -2104.55, 18.5, 44.0, 5.0, 6.0)
    # 東の大アーチ: 東西に通るかまぼこ形の屋根(半径 9.5m)。正面は赤と白の石が交互の縁、中は大きな窓
    acz, Ra, Ri, x0, x1 = -2103.9, 7.6, 6.0, -35.0, -16.0   # 左右の塔(元の形で東へ出ている所)の間の、へこんだ壁(-15.3)にそろえる(はみ出さない)
    N = 18; ang = [math.pi * k / N for k in range(N + 1)]
    C = lambda r, t, x: [round(x, 2), round(E + r * math.sin(t), 2), round(acz + r * math.cos(t), 2)]
    for k in range(N):
        roof.append([C(Ra, ang[k], x0), C(Ra, ang[k + 1], x0), C(Ra, ang[k + 1], x1 + 0.4), C(Ra, ang[k], x1 + 0.4)])   # かまぼこの屋根(縁の石より外へ出さない)
        (red if k % 2 else white).append([C(Ri, ang[k], x1 + 0.45), C(Ra, ang[k], x1 + 0.45), C(Ra, ang[k + 1], x1 + 0.45), C(Ri, ang[k + 1], x1 + 0.45)])   # 縁の石
        glass.append([C(0, 0, x1 + 0.4), C(Ri, ang[k], x1 + 0.4), C(Ri, ang[k + 1], x1 + 0.4), C(0, 0, x1 + 0.4)])
        roof.append([C(0, 0, x0), C(Ra, ang[k], x0), C(Ra, ang[k + 1], x0), C(0, 0, x0)])   # 後ろのふた
    # アーチの下の正面: 白い石の玄関(へこんだ所を埋めて少し前へ出す)
    s_, t_ = frustum(-15.4, acz, 0.6, 15.0, g, 0.6, 15.0, E); white.extend(s_ + t_)   # へこんだ壁の白い石(元の形からはみ出さない)
    # 正面の塔(アーチの左右): れんがの四角い塔、白い帯、白い八角の塔屋、緑のドーム、先のとがり
    def octa(cx, cz, r, y0, y1, r1=None, to=None):
        r1 = r if r1 is None else r1; n = 8
        pts = lambda rr, y: [[round(cx + rr * math.cos(math.pi / 8 + 2 * math.pi * k / n), 2), round(y, 2), round(cz + rr * math.sin(math.pi / 8 + 2 * math.pi * k / n), 2)] for k in range(n)]
        a, c = pts(r, y0), pts(r1, y1)
        to.extend([[a[k], a[(k + 1) % n], c[(k + 1) % n], c[k]] for k in range(n)]); to.append(c)
    def dome(cx, cz, r, y0, h, tip):
        steps = [(1.0, 0.0), (0.92, 0.38), (0.72, 0.68), (0.42, 0.9), (0.12, 1.0)]
        for (ra, ya), (rb, yb) in zip(steps, steps[1:]): octa(cx, cz, r * ra, y0 + h * ya, y0 + h * yb, r * rb, roof)
        octa(cx, cz, 0.22, y0 + h, y0 + h + tip, 0.05, roof)
    for tx, tz in ((-16.3, -2114.65), (-16.9, -2092.65)):   # 塔の足もとは、元の形で東へ出ている所(幅 6m ほど)
        s_, t_ = frustum(tx, tz, 5.6, 5.6, E, 5.6, 5.6, E + 4.5); brick.extend(s_)
        s_, t_ = frustum(tx, tz, 5.9, 5.9, E + 4.5, 5.9, 5.9, E + 5.2); white.extend(s_ + t_)
        octa(tx, tz, 2.5, E + 5.2, E + 8.2, to=white)
        dome(tx, tz, 2.75, E + 8.2, 3.0, 2.0)
    for tx, tz in ((-69.4, -2125.0), (-71.0, -2088.4)):   # 西の角の小さなドーム(元の建物の形の中)
        s_, t_ = frustum(tx, tz, 5.6, 5.6, E, 5.6, 5.6, E + 3.0); brick.extend(s_)
        s_, t_ = frustum(tx, tz, 6.2, 6.2, E + 3.0, 6.2, 6.2, E + 3.6); white.extend(s_ + t_)
        dome(tx, tz, 2.8, E + 3.6, 2.8, 1.4)
    # 屋根窓: まん中の屋根の北と南に 5 つずつ(白い正面、緑の小さな屋根)
    for x in (-55.0, -50.9, -46.75, -42.6, -38.5):
        for sgn in (-1, 1):
            zf = -2105.4 + sgn * 13.6
            s_, t_ = frustum(x, zf - sgn * 0.6, 1.8, 1.6, E + 1.6, 1.8, 1.6, E + 3.6); white.extend(s_)
            s_, t_ = frustum(x, zf - sgn * 0.6, 2.4, 2.2, E + 3.6, 0.3, 0.3, E + 4.7); roof.extend(s_ + t_)
    # 夜の窓の光(暖かい色)。壁ごとに 3.4m おき、3 つの階。正面の玄関の所は別に作る
    lights = []
    def on_wall(a, c, s0, s1, y0, y1, off=0.25):
        dx, dz = c[0] - a[0], c[1] - a[1]; L = math.hypot(dx, dz); nx, nz = dz / L, -dx / L
        if P.contains(Point((a[0] + c[0]) / 2 + nx * 0.5, (a[1] + c[1]) / 2 + nz * 0.5)): nx, nz = -nx, -nz
        Q = lambda s, y: [round(a[0] + dx * s / L + nx * off, 2), round(y, 2), round(a[1] + dz * s / L + nz * off, 2)]
        return [Q(s0, y0), Q(s1, y0), Q(s1, y1), Q(s0, y1)]
    R_ = ring(P)
    for a, c in zip(R_, R_[1:] + R_[:1]):
        L = math.dist(a, c)
        if L < 3.0: continue
        mx, mz = (a[0] + c[0]) / 2, (a[1] + c[1]) / 2
        if mx > -16.5 and -2112.5 < mz < -2095.5: continue   # 玄関(白い石)の後ろ
        n = max(1, int((L - 1.0) / 3.4)); st = L / n
        for k in range(n):
            sc = st * (k + 0.5)
            # 窓は細く(幅を半分)、縦の長さは 2/3(利用者の指示)。高さのまん中は前のまま
            for (y0, y1, hw, col) in ((g + 1.83, g + 3.57, 0.28, 0xa8742f), (g + 6.83, g + 9.37, 0.38, 0xd39446), (g + 12.28, g + 14.62, 0.38, 0xd39446)):
                lights.append({'c': col, 'q': on_wall(a, c, sc - hw, sc + hw, y0, y1)})
    xf = -14.95   # 玄関の前の面(へこんだ壁の白い石の前)
    for zc in (-2107.6, -2103.9, -2100.2):   # 玄関の 3 つの扉と、上の縦長の窓
        lights.append({'c': 0xc9893a, 'q': [[xf, g + 1.0, zc - 1.3], [xf, g + 1.0, zc + 1.3], [xf, g + 7.0, zc + 1.3], [xf, g + 7.0, zc - 1.3]]})
        lights.append({'c': 0xd39446, 'q': [[xf, g + 9.92, zc - 0.45], [xf, g + 9.92, zc + 0.45], [xf, g + 13.58, zc + 0.45], [xf, g + 13.58, zc - 0.45]]})
    xa = round(x1 + 0.5, 2); Rw = Ri - 0.4   # 大アーチの窓: 縦の桟(写真)のすき間が光る。縦の帯 11 本、上は丸い縁にそう
    for k in range(11):
        za, zb = -Rw + (2 * Rw) * k / 11 + 0.2, -Rw + (2 * Rw) * (k + 1) / 11 - 0.2
        ha, hb = math.sqrt(max(0.0, Rw * Rw - za * za)), math.sqrt(max(0.0, Rw * Rw - zb * zb))
        lights.append({'c': 0xffc46a, 'q': [[xa, round(E + 0.3, 2), round(acz + za, 2)], [xa, round(E + 0.3, 2), round(acz + zb, 2)],
                                           [xa, round(E + hb, 2), round(acz + zb, 2)], [xa, round(E + ha, 2), round(acz + za, 2)]]})
    glass += [l['q'] for l in lights]   # 電気は消す(利用者の指示): 窓は光らない暗いガラス
    rod, post = [], []
    for cq in KOUKAIDO_CANOPIES: koukaido_canopy(Polygon(b['p']).buffer(0), cq, g, roof, rod, post)   # 出入口のひさし
    return {'name': '大阪市中央公会堂', 'parts': [part(BRICK, BRICK, [], brick), part(WHITE, WHITE, [], white), part(STONE, STONE, [], stone),
                                            part(ROOF, ROOF, [], roof), part(GLASS, GLASS, [], glass), part(0xb5503f, 0xb5503f, [], red),
                                            part(0xe6e6e0, 0xe6e6e0, [], rod), part(0x9a9ea2, 0x9a9ea2, [], post)]}


BY_POINT = [((252.8, -1857.0), daisho), ((-46.0, -2105.0), koukaido)]   # 足もとがこの点を含む PLATEAU の建物を置きかえる


# PLATEAU の建物の番号(頭 8 文字) → 作り直す関数
BY_ID = {
    '5afa8bc6': takashimaya, 'dd72626d': swiss_hotel, 'fa0a262e': namba_skyo, '783d261d': namba_station,
    '194a3ea3': parks_mall,
    'c51e3bdc': recolor('なんばパークスタワー', 0x37404b, 0x2f363f, h=148),
    'd2ca7f55': recolor('ザ・なんばタワー', 0xb38d70, 0xc46a3c, h=155.7),
    '19e7568b': recolor('なんばパークス(緑の屋根の棟)', 0xd2c4a6, 0x8fd0b8),
}
DROP_IDS = {'bda0798b', '100d3f09'}
DROP_POINTS = [((sum(p[0] for p in q) / 4, sum(p[1] for p in q) / 4)) for q in KOUKAIDO_CANOPIES]   # 足もとがこの点を含む建物は消す(中央公会堂のひさしの所の黒い箱)   # なんばパークスの段々の庭の中に立つ箱(段々の形で置きかえる)
EXTRA = [tsutenkaku(160.0, 2433.0, 16.4)]   # 通天閣(PLATEAU に建物としてない)。位置は北緯 34.6525・東経 135.50625、向きはまわりの町並み


# ---------------- 大阪城(天守閣・櫓・空堀) ----------------
# 位置は、利用者からもらった大阪城公園の案内図を、地図のお堀(OpenStreetMap)に重ねて読んだおおよその値。
# 天守閣は座標(北緯 34.68731・東経 135.52589)。形は写真を見て作った: 石垣の上に 5 重の屋根、白い壁、緑の屋根、いちばん上は黒い壁に金の飾り。
def frustum(cx, cz, w0, d0, y0, w1, d1, y1):
    """下が w0×d0(y0)、上が w1×d1(y1)の四角すい台の横の 4 面と上のふた"""
    b = [(cx - w0 / 2, cz - d0 / 2), (cx + w0 / 2, cz - d0 / 2), (cx + w0 / 2, cz + d0 / 2), (cx - w0 / 2, cz + d0 / 2)]
    t = [(cx - w1 / 2, cz - d1 / 2), (cx + w1 / 2, cz - d1 / 2), (cx + w1 / 2, cz + d1 / 2), (cx - w1 / 2, cz + d1 / 2)]
    sides = [[[b[k][0], y0, b[k][1]], [b[(k + 1) % 4][0], y0, b[(k + 1) % 4][1]], [t[(k + 1) % 4][0], y1, t[(k + 1) % 4][1]], [t[k][0], y1, t[k][1]]] for k in range(4)]
    return sides, [[[p[0], y1, p[1]] for p in t]]


def gable(cx, cz, side, w, y0, h, off):
    """屋根の上の三角の破風(はふ): side 'n'/'s'(北・南の面)か 'e'/'w'。幅 w、高さ h、中心から off の所"""
    if side in 'ns':
        z = cz - off if side == 'n' else cz + off
        return [[cx - w / 2, y0, z], [cx + w / 2, y0, z], [cx, y0 + h, z]]
    x = cx - off if side == 'w' else cx + off
    return [[x, y0, cz - w / 2], [x, y0, cz + w / 2], [x, y0 + h, cz]]


def osaka_castle_keep(cx, cz):
    """大阪城天守閣(写真をもとに作った形): 石垣(12m)の上に 5 重。各重は白い壁に小さな黒い窓の列、
    緑の屋根はのきが少し反る(ゆるい部分と急な部分の 2 段)。屋根の上に三角の破風(白い面に金の飾り、緑の屋根)を各面に 1〜2 つ。
    いちばん上の重は黒い壁に金の飾りと手すり、屋根は入母屋(下が四方へ下がる屋根、上が三角の妻)で、棟の両はしに金のしゃちほこ"""
    stone, white, roof, black, gold, win = [], [], [], [], [], []
    s, top = frustum(cx, cz, 44, 38, 0, 38, 32, 12); stone += s + top                    # 石垣
    # 各重: (壁の幅, 奥行き, 壁の下, 壁の上, のきの張り出し, 屋根の上の高さ, 窓の段数, 破風の数)
    tiers = [(36, 30, 12, 19, 3.6, 22, 2, 2), (31, 26, 22, 27, 3.2, 30, 1, 1), (26, 22, 30, 35, 3.0, 38, 1, 2), (21, 18, 38, 42.5, 2.8, 45.5, 1, 1)]
    def windows(w, d, y0, y1, rows):
        for r in range(rows):
            yl = y0 + (y1 - y0) * ((r + 0.35) / rows); yh = yl + min(1.5, (y1 - y0) / rows * 0.4)
            for side in range(4):
                L = w if side % 2 == 0 else d; n = max(3, int(L / 3.2)); step = L / n
                for k in range(n):
                    u0, u1 = -L / 2 + step * (k + 0.3), -L / 2 + step * (k + 0.7)
                    if side == 0: q = [[cx + u0, yl, cz - d / 2 - 0.05], [cx + u1, yl, cz - d / 2 - 0.05], [cx + u1, yh, cz - d / 2 - 0.05], [cx + u0, yh, cz - d / 2 - 0.05]]
                    elif side == 2: q = [[cx - u0, yl, cz + d / 2 + 0.05], [cx - u1, yl, cz + d / 2 + 0.05], [cx - u1, yh, cz + d / 2 + 0.05], [cx - u0, yh, cz + d / 2 + 0.05]]
                    elif side == 1: q = [[cx + w / 2 + 0.05, yl, cz + u0], [cx + w / 2 + 0.05, yl, cz + u1], [cx + w / 2 + 0.05, yh, cz + u1], [cx + w / 2 + 0.05, yh, cz + u0]]
                    else: q = [[cx - w / 2 - 0.05, yl, cz - u0], [cx - w / 2 - 0.05, yl, cz - u1], [cx - w / 2 - 0.05, yh, cz - u1], [cx - w / 2 - 0.05, yh, cz - u0]]
                    win.append(q)
    def hiproof(w, d, y0, ov, nw, nd, y1):   # のきが少し反る屋根: ゆるい部分(のき)と急な部分
        s1, _ = frustum(cx, cz, w + 2 * ov, d + 2 * ov, y0, w + ov * 0.9, d + ov * 0.9, y0 + 0.7)
        s2, t2 = frustum(cx, cz, w + ov * 0.9, d + ov * 0.9, y0 + 0.7, nw, nd, y1)
        roof.extend(s1 + s2 + t2)
        roof.append([[cx - w / 2 - ov, y0, cz - d / 2 - ov], [cx + w / 2 + ov, y0, cz - d / 2 - ov], [cx + w / 2 + ov, y0, cz + d / 2 + ov], [cx - w / 2 - ov, y0, cz + d / 2 + ov]])   # のきの裏
    def hafu(side, along, w, d, ov, y0, y1):   # 屋根の上の三角の破風(side 0:北 1:東 2:南 3:西、along: 面の中心からの横のずれ)
        L = w if side % 2 == 0 else d; D = d if side % 2 == 0 else w
        bw = min(L * 0.42, 14); gh = min(bw * 0.42, (y1 - y0) + 2.6); out = D / 2 + ov * 0.75; dep = ov + 2.5   # 破風は急な三角(次の重の壁の下の方まで上がる)
        def P(u, y, o):   # 面の向きにそった点(u: 横、o: 中心からの外向きの距離)
            if side == 0: return [cx + u, y, cz - o]
            if side == 2: return [cx - u, y, cz + o]
            if side == 1: return [cx + o, y, cz + u]
            return [cx - o, y, cz - u]
        yb = y0 + 0.5
        white.append([P(along - bw / 2, yb, out), P(along + bw / 2, yb, out), P(along, yb + gh, out)])
        gold.append([P(along - bw * 0.12, yb + gh * 0.45, out + 0.06), P(along + bw * 0.12, yb + gh * 0.45, out + 0.06), P(along, yb + gh * 0.72, out + 0.06)])
        gold.append([P(along - bw * 0.3, yb + 0.25, out + 0.06), P(along + bw * 0.3, yb + 0.25, out + 0.06), P(along + bw * 0.3, yb + 0.55, out + 0.06), P(along - bw * 0.3, yb + 0.55, out + 0.06)])
        e = 0.9   # 破風の屋根(緑)は三角の面より少し前へ張り出す
        roof.append([P(along - bw / 2 - e, yb - 0.3, out + e), P(along, yb + gh + 0.3, out + e), P(along, yb + gh + 0.3, out - dep), P(along - bw / 2 - e, yb - 0.3, out - dep)])
        roof.append([P(along + bw / 2 + e, yb - 0.3, out + e), P(along, yb + gh + 0.3, out + e), P(along, yb + gh + 0.3, out - dep), P(along + bw / 2 + e, yb - 0.3, out - dep)])
    for n, (w, d, y0, y1, ov, yr, rows, nh) in enumerate(tiers):
        s, _ = frustum(cx, cz, w, d, y0, w, d, y1); white.extend(s)
        windows(w, d, y0, y1, rows)
        nw, nd = (tiers[n + 1][0], tiers[n + 1][1]) if n + 1 < len(tiers) else (15, 12)   # 次の重の壁の大きさ(いちばん上の重は 15×12)
        hiproof(w, d, y1, ov, nw, nd, yr)
        for side in range(4):
            L = w if side % 2 == 0 else d
            for along in ([0] if nh == 1 else [-L * 0.24, L * 0.24]): hafu(side, along, w, d, ov, y1, yr)
    # いちばん上の重(黒い壁・金の飾り・手すり)
    w, d, y0, y1 = 15, 12, 45.5, 50.5
    s, _ = frustum(cx, cz, w, d, y0, w, d, y1); black.extend(s)
    s, _ = frustum(cx, cz, w + 2.4, d + 2.4, y0 + 0.2, w + 2.4, d + 2.4, y0 + 1.3); black.extend(s)   # まわりの手すり
    s, _ = frustum(cx, cz, w + 0.12, d + 0.12, y0 + 2.4, w + 0.12, d + 0.12, y0 + 3.4); gold.extend(s)   # 金の帯
    for side in range(4):   # 金の飾り(虎・鶴の絵のかわりの金の板)
        L = w if side % 2 == 0 else d
        for k in (-1, 1):
            u0, u1 = k * L * 0.3 - 1.4, k * L * 0.3 + 1.4; o = (d if side % 2 == 0 else w) / 2 + 0.15; yl, yh = y0 + 3.7, y0 + 4.7
            P = (lambda u, y: [cx + u, y, cz - o]) if side == 0 else (lambda u, y: [cx - u, y, cz + o]) if side == 2 else (lambda u, y: [cx + o, y, cz + u]) if side == 1 else (lambda u, y: [cx - o, y, cz - u])
            gold.append([P(u0, yl), P(u1, yl), P(u1, yh), P(u0, yh)])
    # 入母屋の屋根: 下は四方へ下がる屋根、上は東西に棟の通る切妻(南北が屋根の面、東西が三角の妻)
    hiproof(w, d, y1, 3.2, w * 0.7, d * 0.5, y1 + 2.6)
    yb, yt, hw, hd = y1 + 2.6, y1 + 6.2, w * 0.35 + 0.6, d * 0.25 + 1.6
    roof.append([[cx - hw, yb, cz - hd], [cx + hw, yb, cz - hd], [cx + hw, yt, cz], [cx - hw, yt, cz]])
    roof.append([[cx - hw, yb, cz + hd], [cx + hw, yb, cz + hd], [cx + hw, yt, cz], [cx - hw, yt, cz]])
    for sx in (-1, 1):
        white.append([[cx + sx * (hw - 0.5), yb, cz - hd + 0.8], [cx + sx * (hw - 0.5), yb, cz + hd - 0.8], [cx + sx * (hw - 0.5), yt - 0.4, cz]])
        gold.append([[cx + sx * (hw - 0.45), yb + 1.2, cz - 0.9], [cx + sx * (hw - 0.45), yb + 1.2, cz + 0.9], [cx + sx * (hw - 0.45), yb + 2.4, cz]])
        s, t = frustum(cx + sx * (hw - 0.3), cz, 0.8, 0.8, yt - 0.2, 0.5, 0.5, yt + 2.0); gold += s + t   # しゃちほこ
    return {'name': '大阪城天守閣', 'parts': [part(0xa59e91, 0x968f83, [], stone), part(0xf6f5f0, None, [], white), part(0x5e9c84, 0x51897a, [], roof),
                                          part(0x24272b, None, [], black), part(0xe0b13d, None, [], gold), part(0x1f2226, None, [], win)]}


def yagura(name, cx, cz, w, d, ang=0.0, base=8, two=True, L=None):
    """櫓: 石垣(base m)の上に白い壁と灰色の瓦屋根。two: 2 階建て。L: L 字に折れる時のもう一方の長さ"""
    a = math.radians(ang); ca, sa = math.cos(a), math.sin(a)
    rot = lambda poly: [[round(cx + p[0] * ca - p[2] * sa, 2), round(p[1], 2), round(cz + p[0] * sa + p[2] * ca, 2)] for p in poly]
    stone, white, roof = [], [], []
    def block(ox, oz, w, d):
        s, t = frustum(ox, oz, w + 3, d + 3, 0, w + 1, d + 1, base); stone.extend(map(rot, s + t))
        y = base
        s, _ = frustum(ox, oz, w, d, y, w, d, y + 4.5); white.extend(map(rot, s)); y += 4.5
        s, t = frustum(ox, oz, w + 3, d + 3, y, (w * 0.85 if two else w * 0.4), (d * 0.85 if two else 0.6), y + (2 if two else 4)); roof.extend(map(rot, s + t))
        if two:
            y += 2; s, _ = frustum(ox, oz, w * 0.85, d * 0.85, y, w * 0.85, d * 0.85, y + 3.8); white.extend(map(rot, s)); y += 3.8
            s, t = frustum(ox, oz, w * 0.85 + 3, d * 0.85 + 3, y, w * 0.3, 0.6, y + 4); roof.extend(map(rot, s + t))
    block(0, 0, w, d)
    if L: block(w / 2 - d / 2, d / 2 + L / 2, d, L)   # L 字のもう一方(南へ折れる)
    return {'name': name, 'parts': [part(0x9b958a, 0x8d877c, [], stone), part(0xf3f2ec, None, [], white), part(0x5d6167, 0x52565c, [], roof)]}


OSAKA_CASTLE = [
    osaka_castle_keep(1960.0, -1416.0),
    yagura('乾櫓', 1592, -1534, 16, 10, ang=0, L=16),
    yagura('千貫櫓', 1700, -1240, 18, 12, ang=0, L=14),
    yagura('大手口多聞櫓', 1722, -1178, 30, 9, ang=0, two=False, L=20),
    yagura('六番櫓', 1830, -1058, 16, 12, ang=0),
]
# 空堀(水のないお堀): 6m 凹ませて底は茶色。本丸の西と南の L 字
DRY_MOAT = [[(1850, -1345), (1880, -1345), (1880, -1262), (2084, -1262), (2084, -1236), (1850, -1236)]]
DRY_MOAT_DEPTH = 6
