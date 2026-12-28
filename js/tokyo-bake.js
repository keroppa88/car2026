// TOKYO: 組み立て終わった街を、48 の地区(と、どこからでも要る物 base)に分けて書き出す。?bake=1 の時だけ使う(tools/tokyo_tidy/bake.py)
import { pack, toFile, GX, GZ, NX, NZ } from './tokyo-group.js?v=1';
import { kind, RULES } from './tokyo-range.js?v=15';
import { seeTokyo } from './tokyo-seen.js?v=8';
const LIVE = new Set(['street', 'palace', 'nihonbashi', 'yaesu', 'boj', 'ginza']), FAR = new Set(['tokyo-tower', 'plateau-landmarks', 'shutoko']);   // LIVE: ゲームの中で作る物。FAR: 遠くからも見える物(base へ)
export function bakeTokyo(city, data, wallMats) {
  city.updateMatrixWorld(true); const mats = [...(window.__bakeMats || [])], keys = new Map(mats.map((d, i) => [JSON.stringify(d), i])), store = new Map(), skipped = [];
  const material = (o) => {
    const m = o.material, key = m.customProgramCacheKey(), special = /^tokyo-/.test(key) ? key : /^rail-deck-(top|brick)$/.test(o.name) ? o.name : wallMats.includes(m) ? 'wall' + wallMats.indexOf(m) : null; if ((m.map || m.emissiveMap) && !special) throw new Error('絵のある材質 ' + o.name);
    const d = { t: m.isMeshBasicMaterial ? 'B' : 'L', c: m.color.getHex(), s: m.side, ...(m.vertexColors && { v: 1 }), ...(m.polygonOffset && { p: [m.polygonOffsetFactor, m.polygonOffsetUnits] }), ...(!m.colorWrite && { w: 0 }), ...(m.transparent && { a: m.opacity }), ...(special && { k: special }) }, j = JSON.stringify(d);
    if (!keys.has(j)) { keys.set(j, mats.length); mats.push(d); } return keys.get(j);
  };
  const push = (file, o, k, sub, tris, at) => { const id = file + '|' + (o.name || '') + '|' + k + '|' + material(o) + '|' + o.renderOrder + '|' + sub; let e = store.get(id); if (!e) store.set(id, e = { file, n: o.name || '', k, m: material(o), r: o.renderOrder, list: [], sizes: at.map(([q, a]) => [q, q === 'normal' || q === 'color' ? 3 : a.itemSize]) }); e.list.push([at, tris]); };
  for (const o of city.children) {
    if (!o.isMesh || o.isInstancedMesh) continue; if (LIVE.has(o.userData.from) || o.name === 'tokyo-honganji' || o.userData.from === 'buildLandmarks' && !o.name) { skipped.push(o.name); continue; }
    const g = o.geometry, ix = g.index?.array, P = g.attributes.position, n = (ix ? ix.length : P?.count || 0) / 3; if (!n) continue; if (!o.matrixWorld.equals({ elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] })) throw new Error('動かした物 ' + o.name);
    const support = o.name === 'pwalk-support', k = support ? 'support' : kind(o), special = material(o), d = mats[special], want = support ? ['position'] : ['position', ...(d.t === 'L' ? ['normal'] : []), ...(d.v ? ['color'] : []), ...(d.k && /facade|rail-deck|wall/.test(d.k) ? ['uv', 'wl', 'sf'] : [])], at = Object.assign(want.filter((q) => g.attributes[q]).map((q) => [q, g.attributes[q]]), { src: g });
    if (!k || FAR.has(k)) { const cut = new Map(); for (let f = 0; f < n; f++) { const a = ix ? ix[f * 3] : f * 3, id = k ? Math.floor(P.getX(a) / 700) + ',' + Math.floor(P.getZ(a) / 735) : ''; let l = cut.get(id); if (!l) cut.set(id, l = []); l.push(f); } for (const [id, l] of cut) push('base', o, k, k ? id : o.id, l, at); continue; }
    const size = support ? 2 : RULES[k][2] && RULES[k][2] <= 180 ? 4 : RULES[k][2] && RULES[k][2] <= 330 ? 3 : 2, cut = new Map();
    for (let f = 0; f < n; f++) { let x = 0, z = 0; for (let q = 0; q < 3; q++) { const a = ix ? ix[f * 3 + q] : f * 3 + q; x += P.getX(a) / 3; z += P.getZ(a) / 3; } let big = 0; for (let q = 1; q < 3; q++) { const a = ix ? ix[f * 3] : f * 3, b = ix ? ix[f * 3 + q] : f * 3 + q; big = Math.max(big, Math.abs(P.getX(a) - P.getX(b)), Math.abs(P.getZ(a) - P.getZ(b))); } if (big > 300) { let l = cut.get('base|big'); if (!l) cut.set('base|big', l = []); l.push(f); continue; } const u = Math.min(NX - .001, Math.max(0, x / GX + NX / 2)), v = Math.min(NZ - .001, Math.max(0, z / GZ + NZ / 2)), id = Math.floor(u) + '_' + Math.floor(v) + '|' + Math.floor(u % 1 * size) + ',' + Math.floor(v % 1 * size); let l = cut.get(id); if (!l) cut.set(id, l = []); l.push(f); }
    for (const [id, l] of cut) { const [file, sub] = id.split('|'); push(file, o, k, sub, l, at); }
  }
  const files = new Map(), get = (a, i, c) => { const v = c === 0 ? a.getX(i) : c === 1 ? a.getY(i) : c === 2 ? a.getZ(i) : a.getW(i); return v; };
  for (const e of [...store.values()].sort((a, b) => a.k === b.k ? a.m - b.m : (a.k || '') < (b.k || '') ? -1 : 1)) {
    const count = e.list.reduce((t, [, l]) => t + l.length * 3, 0), out = Object.fromEntries(e.sizes.map(([q, s]) => [q, { a: new Float32Array(count * s), size: s }])); let i = 0;
    for (const [at, l] of e.list) { for (const f of l) for (let q = 0; q < 3; q++, i++) for (const [name, a] of at) { const s = out[name].size, g = at.src?.index?.array, v = g ? g[f * 3 + q] : f * 3 + q; for (let c = 0; c < s; c++) out[name].a[i * s + c] = get(a, v, c); } }
    if (!files.has(e.file)) files.set(e.file, []); files.get(e.file).push(pack(out, count, { n: e.n, k: e.k, m: e.m, r: e.r }));
  }
  const tall = seeTokyo([], data).tall, res = {}; for (const [f, list] of files) res[f] = toFile(list);
  return { files: res, mats, tall, skipped, tris: Object.fromEntries([...files].map(([f, l]) => [f, l.reduce((t, m) => t + m.head.i / 3, 0)])) };
}
