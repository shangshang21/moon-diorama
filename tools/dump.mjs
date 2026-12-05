// 第十轮：把页面里搭好的静止网格（世界坐标）倒出来，给 Blender 整场烘焙用。
// 用法：node tools/dump.mjs → assets/raw/scene-dump.json + scene-dump.bin
import { launch, sleep } from './cdp.mjs';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const page = await launch({ width: 800, height: 600 });
await page.goto('file://' + path.join(root, 'dist/index.html') + '?shot&nofur');
for (let i = 0; i < 60; i++) { await sleep(500); if (await page.eval('!!(window.__diorama && window.__diorama.ready)').catch(() => false)) break; }
const head = JSON.parse(await page.eval('window.__diorama.world.dumpForBake()'));
const out = Buffer.alloc(head.bytes); const CH = 6 << 20;
for (let o = 0; o < head.bytes; o += CH) {
  const b64 = await page.eval(`(() => { const s = window.__dumpBuf.subarray(${o}, ${Math.min(head.bytes, o + CH)}); let t = ''; for (let i = 0; i < s.length; i += 32768) t += String.fromCharCode.apply(null, s.subarray(i, i + 32768)); return btoa(t); })()`);
  Buffer.from(b64, 'base64').copy(out, o);
}
fs.mkdirSync(path.join(root, 'assets/raw'), { recursive: true });
fs.writeFileSync(path.join(root, 'assets/raw/scene-dump.bin'), out);
fs.writeFileSync(path.join(root, 'assets/raw/scene-dump.json'), JSON.stringify(head.metas));
const k = {}; for (const m of head.metas) k[m.kind] = (k[m.kind] || 0) + 1;
console.log('meshes', head.metas.length, k, 'MB', (head.bytes / 1e6).toFixed(1));
await page.close(); process.exit(0);
