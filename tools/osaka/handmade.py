"""大阪: PLATEAU に詳しい形(LOD2)がない名所を、利用者からもらった写真を見て手で作る。
どれも map/osaka-course.json の landmarks に入る形: {'name', 'parts': [{'c': 壁の色, 'rc': 屋根の色, 'w': 窓のある壁, 'r': 窓のない面}]}
面は [[x, y, z], …] の平らな多角形。足もとは PLATEAU の建物の形(x, z)を使う。
"""
import math
from shapely.geometry import Polygon, box as sbox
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
    return {'name': '通天閣', 'parts': [part(0xd4d6d8, 0xb8bcc0, bw, deckTop), part(0xc3c8ce, None, [], steel), {'sign': {'text': 'HITACHI', 'quads': white}},
                                       part(0xd6dade, 0xaeb4ba, w1 + w2 + w3 + w4, t1 + t2 + t3 + t4)]}


# PLATEAU の建物の番号(頭 8 文字) → 作り直す関数
BY_ID = {
    '5afa8bc6': takashimaya, 'dd72626d': swiss_hotel, 'fa0a262e': namba_skyo, '783d261d': namba_station,
    '194a3ea3': parks_mall,
    'c51e3bdc': recolor('なんばパークスタワー', 0x37404b, 0x2f363f, h=148),
    'd2ca7f55': recolor('ザ・なんばタワー', 0xb38d70, 0xc46a3c, h=155.7),
    '19e7568b': recolor('なんばパークス(緑の屋根の棟)', 0xd2c4a6, 0x8fd0b8),
}
DROP_IDS = {'bda0798b', '100d3f09'}   # なんばパークスの段々の庭の中に立つ箱(段々の形で置きかえる)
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
    stone, white, roof, black, gold, win = [], [], [], [], [], []
    s, top = frustum(cx, cz, 46, 40, 0, 38, 32, 13); stone += s + top          # 石垣(13m、少し斜め)
    # 各重: (壁の幅, 奥行き, 壁の下, 壁の上, 屋根の張り出し, 屋根の上の高さ)
    tiers = [(34, 28, 13, 20, 3.5, 23.5), (29, 24, 23.5, 29.5, 3.0, 32.5), (24, 20, 32.5, 37.5, 2.8, 40.5), (19, 16, 40.5, 45, 2.5, 47.5), (14, 12, 47.5, 52, 2.4, 55)]
    for n, (w, d, y0, y1, ov, yr) in enumerate(tiers):
        s, _ = frustum(cx, cz, w, d, y0, w, d, y1)
        (black if n == 4 else white).extend(s)
        if n < 4:   # 窓の列(黒い横長の帯)
            for k in range(4):
                a, b2, c, d2 = s[k]
                f = lambda p, q, t: [p[i] + (q[i] - p[i]) * t for i in range(3)]
                lo, hi = (y1 - y0) * 0.35, (y1 - y0) * 0.6
                nx, nz = (0, -1) if k == 0 else (1, 0) if k == 1 else (0, 1) if k == 2 else (-1, 0)
                pa, pb = f(a, b2, 0.15), f(a, b2, 0.85)
                win.append([[pa[0] + nx * 0.05, y0 + lo, pa[2] + nz * 0.05], [pb[0] + nx * 0.05, y0 + lo, pb[2] + nz * 0.05], [pb[0] + nx * 0.05, y0 + hi, pb[2] + nz * 0.05], [pa[0] + nx * 0.05, y0 + hi, pa[2] + nz * 0.05]])
        else:   # いちばん上: 黒い壁に金の帯
            g1, _ = frustum(cx, cz, w + 0.1, d + 0.1, y0 + 2.2, w + 0.1, d + 0.1, y0 + 2.9); gold += g1
        nw, nd = (tiers[n + 1][0], tiers[n + 1][1]) if n < 4 else (2, 1)
        s, t = frustum(cx, cz, w + 2 * ov, d + 2 * ov, y1, nw if n < 4 else w * 0.3, nd if n < 4 else d * 0.15, yr)   # 屋根(緑)
        roof += s + t
        if n < 4:   # 屋根の下のふち(のき)の裏
            roof.append([[cx - w / 2 - ov, y1, cz - d / 2 - ov], [cx + w / 2 + ov, y1, cz - d / 2 - ov], [cx + w / 2 + ov, y1, cz + d / 2 + ov], [cx - w / 2 - ov, y1, cz + d / 2 + ov]])
    # 破風(白い三角に金のふち): 1・3 重は南北、2・4 重は東西
    for n, sides in [(0, 'ns'), (1, 'ew'), (2, 'ns'), (3, 'ew')]:
        w, d, y0, y1, ov, yr = tiers[n]
        for sd in sides:
            span = (w if sd in 'ns' else d) * 0.45
            off = (d if sd in 'ns' else w) / 2 + ov * 0.55
            white.append(gable(cx, cz, sd, span, y1 + 0.2, (yr - y1) * 0.95, off))
            gold.append(gable(cx, cz, sd, span * 0.25, y1 + (yr - y1) * 0.55, (yr - y1) * 0.35, off + 0.08))
    # 屋根の上の金のしゃちほこ(棟の両はし)
    for sx in (-1, 1):
        s, t = frustum(cx + sx * 6.0, cz, 0.9, 0.9, 55, 0.6, 0.6, 57.2); gold += s + t
    return {'name': '大阪城天守閣', 'parts': [part(0x9b958a, 0x8d877c, [], stone), part(0xf3f2ec, None, [], white), part(0x6e9c88, 0x5f8a77, [], roof),
                                          part(0x24272b, None, [], black), part(0xd6a83a, None, [], gold), part(0x2c2f33, None, [], win)]}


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
