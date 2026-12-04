// 用无头 Chrome 打开 dist/index.html 截图。用法：node tools/shot.mjs 输出.png [宽 高] [查询串]
import { launch, sleep } from './cdp.mjs';
import path from 'node:path';
const [out = 'shot.png', w = '1536', h = '1024', q = 'shot'] = process.argv.slice(2);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const page = await launch({ width: +w, height: +h, mobile: q.includes('mobile'), dpr: 1 });
await page.goto(process.env.URL ? process.env.URL + '?' + q : 'file://' + path.join(root, process.env.PAGE || 'dist/index.html') + '?' + q); // URL=http://… 走本地服务器（发布版要按文件下载资源）
let ok = false;
for (let i = 0; i < 40; i++) { await sleep(500); ok = await page.eval('!!(window.__diorama && window.__diorama.ready)').catch(() => false); if (ok) break; }
await sleep(+(process.env.WAIT || 3000));
const info = await page.eval('JSON.stringify({ready: !!window.__diorama, buildMs: window.__diorama && Math.round(window.__diorama.buildMs), gl2: window.__diorama && window.__diorama.renderer.capabilities.isWebGL2, calls: window.__diorama && window.__diorama.renderer.info.render.calls, tris: window.__diorama && window.__diorama.renderer.info.render.triangles})').catch((e) => String(e));
await page.shot(out);
console.log(info);
console.log(page.logs.slice(0, 20).join('\n'));
await page.close();
process.exit(0);
