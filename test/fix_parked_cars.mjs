// 駐車した車の高さと傾きを測って、コースのデータ(parkedFixed)に書きこむ。起動のたびに測らなくてよくなる。
// 地面(駐車場のまわり)や駐車の位置を直したら、もう一度実行する:  node test/fix_parked_cars.mjs haruna akagi
import fs from 'node:fs';
import { startServer, openCourse } from './lib/harness.mjs';
const FILES = { haruna: 'map/haruna-course.json', akagi: 'map/akagi-course.json' };
const s = await startServer();
for (const course of process.argv.slice(2)) {
  const file = new URL('../' + FILES[course], import.meta.url);
  const d = JSON.parse(fs.readFileSync(file)); delete d.parkedFixed;
  fs.writeFileSync(file, JSON.stringify(d));   // いったん消して、ゲームに測らせる
  const { browser, page, errors } = await openCourse(s, { course });
  await page.waitForTimeout(2000);
  const cars = await page.evaluate(() => window.__mapDebug.gunmaCourse.parkedCars.map((p) => [p.x, p.z, p.y, p.pitch || 0, p.roll || 0].map((v) => +v.toFixed(4))));
  await browser.close();
  d.parkedFixed = cars;
  fs.writeFileSync(file, JSON.stringify(d));
  console.log(course, '車', cars.length, '台', errors.length ? errors : '');
}
process.exit(0);
