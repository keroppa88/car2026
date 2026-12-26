# 利用者からもらったナナカマドの絵を、描き足さずにそのまま切り抜いて 1 枚(4 × 4 ます)にまとめる → picture/wakkanai/rowans.webp
# 使い方: python3 tools/trees/rowans.py 絵のフォルダ   (絵の名前は SRC の通り)
# rowans.webp = もとの形、rowans-b.webp = 縦横・幹の長さを変えたアレンジ版(利用者がやって見せた方法)。葉や枝は描き足さない
# 実は木を大きくしても大きくしない: いったん葉の色で消し、もとの実の絵を、どの木でも同じ大きさ(12cm ほど)で少しだけ戻す。花の色も地味に
import sys, os, json, cv2, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); DIR = sys.argv[1]
SRC = dict(sheet='9e79b8e4-image.png', A='487cf71e-image.png', flower='82037414-image.png', C='7b58c336-image.png', D='99f231e9-image.png', street='01e431a5-image.png', arranged='77d62ea3-image.png')
load = lambda k: cv2.imread(os.path.join(DIR, SRC[k]))[..., :3].astype(np.float32) / 255
def biggest(al, least):   # つながったかたまりのうち、木の本体と、そのそばの葉だけ残す
    k, lab, st, _ = cv2.connectedComponentsWithStats((al > .35).astype(np.uint8), connectivity=8); m = 1 + st[1:, 4].argmax(); near = cv2.dilate((lab == m).astype(np.uint8), np.ones((15, 15)))
    keep = [i for i in range(1, k) if i == m or (st[i, 4] > least and near[lab == i].mean() > .5)]; return al * cv2.dilate(np.isin(lab, keep).astype(np.uint8), np.ones((3, 3)))
def spread(rgb, solid):   # ふちに混ざった背景の色を、内側の葉の色で置きかえる
    lab = cv2.distanceTransformWithLabels((~solid).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)[1]; pal = np.zeros((lab.max() + 1, 3), np.float32); pal[lab[solid]] = rgb[solid]; return np.where(solid[..., None], rgb, pal[lab])
def calm(rgb, al, red, white, upto):   # 赤い実・白い花を地味に
    b, g, r = rgb[..., 0], rgb[..., 1], rgb[..., 2]; up = np.arange(rgb.shape[0])[:, None] < upto; leaf = np.median(rgb[(al > .9) & (g > r) & (g > b * 1.15)], 0); l = rgb.mean(2, keepdims=True)
    f = (np.clip((r - g + .01) / .08, 0, 1) * np.clip((r - .30) / .12, 0, 1) * up * red)[..., None]; f = cv2.GaussianBlur(f, (0, 0), .8)[..., None]; keep = rgb; rgb = rgb * (1 - f) + leaf * (l / leaf.mean()) ** .8 * np.array([1., .96, 1.04]) * .92 * f
    w = (np.clip((np.minimum(np.minimum(r, g), b * 1.12) - .60) / .14, 0, 1) * up * white)[..., None]; return rgb * (1 - w) + np.array([.42, .58, .55]) * w, np.dstack([f[..., 0] * (np.clip((r - g - .10) / .08, 0, 1)), keep])   # 実の場所と、もとの色
def paper(k, box, foot, trunk, white=0., least=25):   # 方眼紙の上の絵。box: x0,y0,x1,y1 / foot: 根元の y / trunk: [x0, x1, y0] y0 から下は幹の幅だけ残す
    im = load(k); x0, y0, x1, y1 = box; bg = np.median(im[:30].reshape(-1, 3), 0) if k not in ('sheet', 'arranged') else np.median(im[y0:y0 + 60, x0:x1].reshape(-1, 3), 0); im = im[y0:foot, x0:x1]; h, w = im.shape[:2]
    lum, sat = im.mean(2), im.max(2) - im.min(2); far = np.abs(im - bg).max(2); al = np.clip((far - .13) / .15, 0, 1) * np.clip((sat + np.clip(.72 - lum, 0, 1) * 1.3 - .06) / .10, 0, 1); al = np.where(far > .5, 1, al)
    if white: al = np.maximum(al, cv2.morphologyEx(al, cv2.MORPH_CLOSE, np.ones((9, 9))) * (np.minimum(im[..., 2], im[..., 1]) > im[..., 0] + .035))   # 白い花は紙と似た色なので、葉に囲まれた黄みのある所として拾う
    a, b, c = trunk[0] - x0, trunk[1] - x0, trunk[2] - y0; al[c:, :max(0, a)] = 0; al[c:, b:] = 0; green = im[..., 1] - np.maximum(im[..., 2], im[..., 0]); low = np.arange(h)[:, None] > h - (h - c) * .8; al[low & (green > .012)] = 0; al[low & (sat > .16)] = 0
    al = biggest(al, least); rgb = spread(im, al > .93); rgb, spots = calm(rgb, al, 1., white, c); return np.dstack([np.clip(rgb, 0, 1), al, spots])
# 町なかの絵の右の 4 本(左端は標識と重なるので使わない): 空・雲・建物・丘を抜く。crown: 樹冠の多角形 / trunk: 幹の折れ線 [[点...], 太さ] / foot: 根元の y
STREET = [
  dict(crown=[(232, 215), (262, 140), (330, 96), (450, 104), (478, 140), (500, 196), (492, 222), (520, 250), (522, 276), (486, 288), (474, 330), (500, 352), (478, 380), (440, 392), (420, 418), (356, 418), (330, 400), (296, 388), (262, 345), (236, 316), (224, 290), (240, 262)],
       trunk=[([(384,452),(384,500)],15),([(384,490),(384,558)],16),([(384,553),(384,574)],19),([(360,372),(372,410),(376,440),(381,462)],9),([(412,385),(404,420),(396,445),(388,465)],9),([(391,380),(390,420),(387,450)],6)], foot=572, low=424, drop=[('light', 466, 560), ('light', 200, 262)]),
  dict(crown=[(470, 345), (486, 290), (520, 276), (522, 250), (494, 222), (502, 170), (560, 150), (592, 140), (612, 108), (690, 98), (762, 150), (766, 196), (752, 226), (790, 236), (800, 292), (768, 306), (786, 344), (800, 386), (770, 410), (700, 414), (604, 456), (546, 460), (548, 420), (500, 400)],
       trunk=[([(613,360),(620,403),(617,443),(612,473)],8),([(612,470),(622,510),(632,550)],10),([(631,546),(637,587)],12),([(590,377),(600,417),(613,433)],5),([(587,447),(610,467)],2),([(647,373),(648,427),(653,470)],10),([(654,466),(649,510),(647,560)],13),([(647,556),(645,587)],15),([(673,367),(670,400),(667,447),(658,473)],8),([(653,410),(670,390)],4),([(713,390),(683,430),(667,463)],5),([(707,427),(677,437)],3),([(697,380),(675,395)],3)], foot=585, tone=(.98, .86, .80), drop=[('dark', 460, 516), ('light', 540, 600, 440)]),
  dict(crown=[(756, 200), (762, 118), (806, 64), (930, 46), (1024, 128), (1014, 172), (990, 196), (996, 226), (984, 262), (962, 300), (946, 322), (950, 348), (936, 368), (900, 372), (850, 360), (800, 336), (770, 300), (802, 290), (792, 236), (754, 226)],
       trunk=[([(873,453),(873,487),(874,520),(875,560),(876,609)],16),([(870,320),(868,370),(867,397),(870,430),(877,453)],8),([(897,320),(897,380),(892,413),(887,437),(878,460)],7),([(940,347),(917,370),(898,392)],3),([(837,347),(850,370),(863,393)],3),([(880,360),(872,382)],2)], foot=606, low=400),
  dict(crown=[(938, 340), (950, 322), (964, 300), (986, 262), (998, 226), (992, 196), (1040, 160), (1070, 126), (1180, 128), (1226, 200), (1256, 250), (1268, 312), (1262, 410), (1220, 432), (1170, 470), (1140, 510), (1108, 500), (1110, 452), (1040, 446), (950, 414)],
       trunk=[([(1043,390),(1050,440),(1055,470),(1060,503),(1063,540),(1072,587),(1080,614)],6),([(1072,427),(1073,493),(1077,547),(1082,609)],5),([(1082,413),(1087,500),(1092,573),(1092,609)],7),([(1110,380),(1107,460),(1100,520),(1097,602)],8),([(1122,447),(1117,487),(1112,560),(1103,612)],8),([(1137,450),(1107,483)],3)], foot=614, low=472),
]
def street(q):
    im = load('street')[:q['foot']]; h, w = im.shape[:2]; b, g, r = im[..., 0], im[..., 1], im[..., 2]; lum = im.mean(2); poly = np.zeros((h, w), np.uint8); cv2.fillPoly(poly, [np.array(q['crown'], np.int32)], 1)
    R = np.random.default_rng(3); n = [cv2.GaussianBlur(R.uniform(-1, 1, (h, w)).astype(np.float32), (0, 0), 3.2) for _ in 'xy']; yy, xx = np.mgrid[:h, :w].astype(np.float32); poly = cv2.remap(poly, xx + n[0] / n[0].std() * 6, yy + n[1] / n[1].std() * 6, cv2.INTER_NEAREST)   # となりの木と分ける線を、葉の大きさでぎざぎざに
    Z = 4; wood = np.zeros((h * Z, w * Z), np.uint8)
    for pts, t in q['trunk']: cv2.polylines(wood, [np.array(pts, np.int32) * Z], False, 255, t * Z, cv2.LINE_AA)
    wood = cv2.resize(wood, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255; thin = np.zeros((h, w), np.uint8)
    for pts, t in q['trunk']:
        if t <= 5: cv2.polylines(thin, [np.array(pts, np.int32)], False, 1, t + 3)
    wood = np.where(thin > 0, wood * np.clip((.56 - lum) / .08, 0, 1), wood)   # 細い枝は、暗い所(枝そのもの)だけ
    wood = wood * np.where(np.arange(h)[:, None] < 455, np.clip((.68 - lum) / .06, 0, 1), 1)
    # 葉と枝: 空(青み)・雲(明るい)・遠くの建物や丘(あわい)より、濃いか、緑・赤みがはっきりしている所
    warm = np.maximum(g, r) - b; key = np.maximum(np.clip((.50 - lum) / .12, 0, 1), np.clip((warm - .17) / .10, 0, 1) * np.clip((.86 - lum) / .10, 0, 1)); y = np.arange(h)[:, None]
    far = np.clip((y - 335) / 30, 0, 1); firm = np.maximum(np.clip((.36 - lum) / .08, 0, 1), np.clip((warm - .24) / .08, 0, 1)); key = key * (1 - far) + np.minimum(key, firm) * far   # 丘と町にかかる低い所は、きびしめに
    al = np.maximum(key * poly * (y < q.get('low', 452)), wood)
    for kind, u, v, *t in q.get('drop', []):   # となりの木の葉(色の明るさが違う)を外す
        m = (cv2.blur(lum, (5, 5)) > .47) if kind == 'light' else (cv2.blur(lum, (5, 5)) < .36); al[:, u:v][m[:, u:v] & (y > (t[0] if t else 0))] = 0
    ys, xs = np.where(al > .4); x0, x1, y0 = xs.min(), xs.max() + 1, ys.min(); im, al = im[y0:, x0:x1], al[y0:, x0:x1]; al = biggest(al, 14); rgb = spread(im, al > .93); bark = wood[y0:, x0:x1][..., None]; soft, spots = calm(rgb, al, 1., 0., q.get('low', 452) - y0 + 20)
    return np.dstack([np.clip((rgb * bark + soft * (1 - bark)) * np.array(q.get('tone', (1, 1, 1))), 0, 1), al, spots])

# もとの形のます: 0 株立ち(A), 1 丸い一本立ち(花), 2 縦長(C), 3 二股(D), 4 小型, 5 標準, 6 多幹, 7 大きめ, 8 横に広い巨木, 9〜12 町なかの絵の 4 本, 13 単幹・細身(A-01), 14 V 字二幹(A-02), 15 三本株立ち(A-03)
CELL = 512
trees = [paper('A', (60, 20, 620, 580), 572, (298, 372, 455)), paper('flower', (0, 40, 534, 640), 588, (274, 318, 528), white=.55), paper('C', (12, 40, 246, 460), 443, (100, 166, 318)), paper('D', (8, 95, 264, 480), 460, (104, 166, 372)),
  paper('sheet', (166, 364, 303, 530), 520, (215, 256, 494)), paper('sheet', (378, 344, 530, 530), 520, (440, 472, 490)), paper('sheet', (594, 322, 784, 530), 520, (664, 716, 492)), paper('sheet', (828, 260, 998, 530), 520, (890, 944, 478)), paper('sheet', (1028, 278, 1232, 530), 520, (1095, 1175, 490))] + [street(q) for q in STREET] + [
  paper('arranged', (18, 72, 206, 400), 385, (98, 130, 306)), paper('arranged', (240, 64, 478, 400), 385, (334, 376, 300)), paper('arranged', (490, 80, 731, 400), 385, (578, 650, 302))]
# アレンジ: [もとのます, 幹の長さ, 樹冠の高さ, 横幅, 上へ行くほど横へずれる量, その木の高さ m]
ARRANGE = [[13, .70, 1.00, 1.10, .04, 4], [14, .80, 1.22, .92, -.05, 4], [15, .75, .98, 1.14, .05, 4], [0, .72, 1.16, .90, .06, 4], [2, .70, .92, 1.22, -.05, 4], [3, .72, 1.05, 1.16, .05, 4], [1, 1.20, .92, .94, -.05, 4], [6, .78, 1.16, .92, .06, 4],
  [9, .72, 1.05, 1.06, -.06, 4], [10, .74, .94, 1.16, .05, 4], [12, .70, 1.14, .96, .07, 4], [11, .55, 1.08, 1.12, .0, 4], [14, .92, 1.12, 1.16, .05, 5.6], [15, .84, 1.24, 1.10, -.05, 5.6], [9, .80, 1.12, 1.18, .05, 5.6], [15, .66, 1.05, 1.42, .0, 7.6]]
METRES = [4, 4, 4, 4, 3.7, 4, 4.3, 5.6, 7.6, 4, 4, 4, 4, 4, 4, 4]
def make(k, t, metres, trunk=1., crown=1., wide=1., lean=0.):
    ys, xs = np.where(t[..., 3] > .4); t = t[ys.min():]; h, w = t.shape[:2]; foot = np.where(t[-6:, :, 3].max(0) > .5)[0].mean()
    # 実: 赤いかたまりの中心を拾う(離れた物だけ、多くて 22)
    n, lab, st, ce = cv2.connectedComponentsWithStats((cv2.GaussianBlur(t[..., 4], (0, 0), 1.2) > .28).astype(np.uint8)); big = sorted((i for i in range(1, n) if st[i, 4] >= 5), key=lambda i: -st[i, 4]); spots = []
    for i in big:
        if len(spots) < 22 and all(np.hypot(*(ce[i] - c)) > h * .055 for c, *_ in spots): x, y, a, b, _ = st[i]; q = t[y:y + b, x:x + a]; spots.append((ce[i], q[..., 5:8].copy(), q[..., 4].copy()))
    # 淡すぎる絵の葉を、写真のナナカマドの緑へ寄せる(絵ごとの色の差は残す)。幹はそのまま
    q = t[..., :3]; green = np.clip((q[..., 1] - q[..., 0] - .05) / .08, 0, 1) * np.clip((q[..., 1] - q[..., 2] + .10) / .08, 0, 1); m = (q * (green * t[..., 3])[..., None]).sum((0, 1)) / (green * t[..., 3]).sum()
    rgb = spread(np.clip(q * (1 + green[..., None] * ((np.array([.17, .43, .33]) / m) ** .72 - 1)), 0, 1).astype(np.float32), t[..., 3] > .5).astype(np.float32); al = t[..., 3].astype(np.float32)
    # 幹の部分と樹冠を別々の割合で伸び縮みさせる(さかい目はなめらかに)
    span = np.array([(t[y, :, 3] > .5).sum() for y in range(h)]); cut = h - 1
    while cut > h * .4 and span[cut] < span.max() * .45: cut -= 1
    part = cv2.GaussianBlur(np.where(np.arange(h) > cut, trunk, crown).astype(np.float32)[:, None], (1, 0), sigmaX=1e-3, sigmaY=h * .05)[:, 0] if trunk != crown else np.full(h, crown); down = np.concatenate([[0], np.cumsum(part)]); H = down[-1]
    side = max(H + 4, 2 * wide * max(foot - xs.min(), xs.max() - foot) + 2 * abs(lean) * H + 6); g = CELL / side
    yy, xx = np.mgrid[:CELL, :CELL].astype(np.float32); Y = H - (CELL - 1 - yy) / g; up = np.clip((H - Y) / H, 0, 1); sy = np.interp(Y, down, np.arange(h + 1)).astype(np.float32); X = (xx - CELL / 2) / g - lean * H * up ** 1.6; sx = (X / wide + foot).astype(np.float32); sy = np.where(Y < 0, -50, sy).astype(np.float32)
    small = max(1., 1 / g); src3, srca = (cv2.GaussianBlur(rgb, (0, 0), small * .45), cv2.GaussianBlur(al, (0, 0), small * .45)) if small > 1.05 else (rgb, al)
    C = np.clip(cv2.remap(src3, sx, sy, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE), 0, 1); L = np.clip(cv2.remap(srca, sx, sy, cv2.INTER_CUBIC, borderValue=0), 0, 1)
    if g > 1: L = np.clip((L - .5) * max(1, g * .8) + .5, 0, 1)
    leaf = np.array([.17, .43, .33]); px = .125 / metres * H * g   # 実のかたまり 12cm が何画素か
    for (cx, cy), P, M in spots:
        s0 = px / max(P.shape[:2]); a, b = max(2, round(P.shape[1] * s0)), max(2, round(P.shape[0] * s0)); P, M = cv2.resize(P.astype(np.float32), (a, b), interpolation=cv2.INTER_AREA), np.clip(cv2.resize(M.astype(np.float32), (a, b), interpolation=cv2.INTER_AREA) * 1.3, 0, 1)
        Y0 = np.interp(cy, np.arange(h + 1), down); u = (H - Y0) / H; x = int(round(CELL / 2 + ((cx - foot) * wide + lean * H * u ** 1.6) * g - a / 2)); y = int(round(CELL - 1 - (H - Y0) * g - b / 2))
        if x < 3 or y < 3 or x + a > CELL - 3 or y + b > CELL - 3: continue
        M = (M * L[y:y + b, x:x + a] * .78)[..., None]; C[y:y + b, x:x + a] = C[y:y + b, x:x + a] * (1 - M) + (P * .72 + leaf * .22) * M
    L[:2] = 0; L[:, :2] = 0; L[:, -2:] = 0; return (np.dstack([C, L]) * 255).round().astype(np.uint8), round(float((L > .5).any(0).sum() / (L > .5).any(1).sum()), 2)
from PIL import Image
for name, jobs in (('rowans', [(trees[k], METRES[k]) for k in range(16)]), ('rowans-b', [(trees[a[0]], a[5], *a[1:5]) for a in ARRANGE])):
    A = np.zeros((CELL * 4, CELL * 4, 4), np.uint8); shape = []
    for k, job in enumerate(jobs): c, ratio = make(k, *job); A[k // 4 * CELL:(k // 4 + 1) * CELL, k % 4 * CELL:(k % 4 + 1) * CELL] = c; shape.append(ratio)
    out = os.path.join(HERE, '../../picture/wakkanai', name + '.webp'); os.makedirs(os.path.dirname(out), exist_ok=True); Image.fromarray(cv2.cvtColor(A, cv2.COLOR_BGRA2RGBA)).save(out, quality=88, alpha_quality=95, exact=True, method=6); print(name, os.path.getsize(out), '幅/高さ', shape)
    a = A[..., 3:] / 255.; cv2.imwrite('/tmp/' + name + '.jpg', (A[..., :3] * a + np.array([225, 185, 140]) * (1 - a)).astype(np.uint8))
