// 大阪: 降り口・登り口・分岐を走れるか。降り口は地面まで降りられるか、分岐は通行止め(コーン)で止まるか、高架の下の地面を走れるか
//   node test/osaka_spurs.mjs
import fs from 'fs';
import { startServer, openCourse } from './lib/harness.mjs';
const D = JSON.parse(fs.readFileSync(new URL('../map/osaka-course.json', import.meta.url)));
const s = await startServer(); const { browser, page, errors } = await openCourse(s, { course: 'osaka' }); await page.waitForTimeout(3000);
const drive = (pts, speed) => page.evaluate(async ([pts, speed]) => {
  const p = window.__mapDebug.player, P0 = pts[0], P1 = pts[Math.min(3, pts.length - 1)];
  p.pos.set(P0[0], P0[1] + 0.3, P0[2]); p.heading = Math.atan2(P1[0] - P0[0], P1[2] - P0[2]); p.vel.set(0, 0, 0);
  await new Promise((r) => setTimeout(r, 400));
  let k = 0, worst = 0, last = null;
  for (let t = 0; t < 500; t++) {
    while (k < pts.length - 1 && Math.hypot(pts[k][0] - p.pos.x, pts[k][2] - p.pos.z) < 6) k++;
    const q = pts[k], dx = q[0] - p.pos.x, dz = q[2] - p.pos.z, l = Math.hypot(dx, dz) || 1;
    p.heading = Math.atan2(dx, dz); p.vel.set(dx / l * speed, p.vel.y, dz / l * speed);
    await new Promise((r) => setTimeout(r, 50));
    // いちばん近い点の路面の高さとの差
    let best = 1e9, by = 0; for (const a of pts) { const d = Math.hypot(a[0] - p.pos.x, a[2] - p.pos.z); if (d < best) { best = d; by = a[1]; } }
    if (best < 3) worst = Math.max(worst, Math.abs(p.pos.y - by));
    const e = pts[pts.length - 1], de = Math.hypot(e[0] - p.pos.x, e[2] - p.pos.z);
    last = { de: +de.toFixed(1), y: +p.pos.y.toFixed(2) };
    if (de < 4) break;
  }
  return { worst: +worst.toFixed(2), ...last };
}, [pts, speed]);
let bad = 0;
for (const [i, sp] of D.spurs.entries()) {
  if (sp.end === 'fork') continue;
  const r = await drive(sp.p, sp.end === "cone" ? 18 : 16);
  const ok = sp.end === 'cone' ? r.de > 1.2 && r.worst < 1 : r.de < 4 && r.worst < 1 && r.y < 0.6;
  if (!ok) bad++;
  console.log(ok ? 'OK ' : 'NG ', i, sp.end, '長さ', sp.p.length * 3, 'm 路面との差(最大)', r.worst, '終わりまで', r.de, 'm 高さ', r.y);
}
// 高架の下の地面(環状線の真下)を走る
const R = D.route, j = 400, under = [];
for (let k = 0; k < 30; k++) under.push([R[j + k * 4][0], 0, R[j + k * 4][2]]);
const r = await drive(under, 10);
console.log(r.worst < 0.5 ? 'OK ' : 'NG ', '高架の下の地面', r);
console.log('エラー', errors.length ? errors.slice(0, 5) : 'なし', 'NG', bad);
await browser.close(); s.stop(); process.exit(0);
