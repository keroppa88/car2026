// TOKYO: 地区ファイルを裏で取ってきて、ほどいて、すぐ使える配列にして返す(走っている画面を止めない)
import { fromFile } from './tokyo-group.js?v=1';
onmessage = async ({ data: { id, url, grid } }) => {
  try {
    const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
    const s = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), { head, meshes } = fromFile(s, ...grid), send = new Set(); delete head.meshes;
    for (const m of meshes) { for (const a of Object.values(m.attrs)) send.add(a.buffer); if (m.index) send.add(m.index.buffer); if (m.down) for (const a of Object.values(m.down)) send.add(a.buffer); if (m.group) for (const a of Object.values(m.group)) if (a) send.add(a.buffer); }
    postMessage({ id, head, meshes }, [...send]);
  } catch (e) { postMessage({ id, error: String(e) }); }
};
