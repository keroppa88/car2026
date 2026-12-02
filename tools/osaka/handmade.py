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
