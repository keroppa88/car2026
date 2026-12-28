# TOKYO の街を組み立てて、48 の地区ファイルに分けて書き出す → map/tk/*.gz, map/tk/index.json
# 街の形・道路・建物(js/osm-city.js や tokyo-*.js の組み立て、map/nihonbashi-*.json)を変えたら、公開の前に必ず動かす
# python3 -m http.server 8871 を動かしてから: python3 tools/tokyo_tidy/bake.py
import base64, gzip, hashlib, json, os, re, sys
from playwright.sync_api import sync_playwright
OUT = 'map/tk'; os.makedirs(OUT, exist_ok=True)
def save(name, raw):
    z = gzip.compress(raw, 9, mtime=0); h = hashlib.sha1(z).hexdigest()[:8]; p = f'{OUT}/{name}.gz'
    if not (os.path.exists(p) and open(p, 'rb').read() == z): open(p, 'wb').write(z)
    return h, len(z)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=7000'])
    pg = b.new_page(viewport={'width': 320, 'height': 180}); e = []; pg.on('console', lambda m: m.type in ('error', 'warning') and 'osm-city' in m.text and e.append(m.text[:600])); pg.on('pageerror', lambda x: e.append(str(x)[:600]))
    try: seed = json.load(open(f'{OUT}/index.json'))['mats']   # 材質の番号は前と同じにする(変えていない地区のファイルが変わらないように)
    except Exception: seed = []
    pg.add_init_script('window.__bakeMats=' + json.dumps(seed)); pg.add_init_script("sessionStorage.setItem('car2026.inAppNav',String(Date.now()))"); pg.goto('http://127.0.0.1:8871/?car=toyota86&course=nihonbashi&bake=1', wait_until='commit')
    try: pg.wait_for_function('window.__bake', timeout=110000)
    except Exception: print('だめ', e); sys.exit(1)
    mats, tris, names = pg.evaluate("[__bake.mats,__bake.tris,Object.keys(__bake.files)]")
    grab = lambda expr: base64.b64decode(pg.evaluate(f"(()=>{{const a={expr};let s='';for(let i=0;i<a.length;i+=32768)s+=String.fromCharCode.apply(null,a.subarray(i,i+32768));return btoa(s)}})()"))
    files, total = {}, 0
    # 走っている時に要るデータだけ(当たり判定・地図・木・信号)
    J = lambda f: json.load(open(f'map/nihonbashi-{f}.json')); C, D, M = J('city'), J('tidy'), J('landmarks')
    city = {k: C[k] for k in ('bounds', 'area', 'water', 'rivers', 'platforms', 'parks', 'woods', 'beaches', 'sites', 'viaducts', 'yaesu') if k in C}
    city['buildings'] = [{k: v for k, v in q.items() if k in ('p', 'h', 'y0') or k == 'holes' and v} for q in C['buildings']]; city['roads'] = C['roads']; city['rails'] = [{'pts': q['pts'], 'kind': q.get('kind')} for q in C['rails']]; city['highways'] = [{'p': q['p']} for q in C['highways']]
    tidy = {k: D[k] for k in ('roadPts', 'drop', 'piers', 'railPiers', 'railBlocks', 'lamps', 'car', 'ped', 'trees') if k in D}; tidy['beams'] = []
    small = json.dumps({'city': city, 'tidy': tidy, 'landmarks': {'landmarks': [{**{k: v for k, v in L.items() if k in ('label', 'fp', 'front')}, 'walls': [], 'roofs': []} for L in M['landmarks']]}}, ensure_ascii=False, separators=(',', ':')).encode()
    for n in ['tall', 'road', 'data', *names]:
        raw = small if n == 'data' else grab('__bake.' + n if n in ('tall', 'road') else f"__bake.files['{n}']"); files[n], z = save(n, raw); total += z; print(n, '三角形', round(tris.get(n, 0)), '圧縮', round(z / 1024), 'KB')
    b.close()
for f in os.listdir(OUT):
    if f.endswith('.gz') and f[:-3] not in files: os.remove(f'{OUT}/{f}')
s = json.dumps({'mats': mats, 'files': dict(sorted(files.items()))}, separators=(',', ':')); open(f'{OUT}/index.json', 'w').write(s); v = hashlib.sha1(s.encode()).hexdigest()[:8]
c = open('js/osm-city.js').read(); open('js/osm-city.js', 'w').write(re.sub(r"const TOKYO_CHUNKS = '[^']*'", f"const TOKYO_CHUNKS = '{v}'", c)); print('地区', len(files) - 4, '全部で', round(total / 1048576, 1), 'MB', '版', v, e)
