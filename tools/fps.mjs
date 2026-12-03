// 用真 GPU 的无头 Chrome 测帧率（关掉垂直同步，测的是这台机器的上限）
// 用法：GPU=1 node tools/fps.mjs 宽 高 dpr 查询串
import { launch, sleep } from './cdp.mjs';
import path from 'node:path';
const [w = '390', h = '844', dpr = '3', q = 'mobile'] = process.argv.slice(2);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const page = await launch({ width: +w, height: +h, mobile: q.includes('mobile'), dpr: +dpr });
await page.goto('file://' + path.join(root, 'dist/index.html') + '?' + q);
for (let i = 0; i < 40; i++) { await sleep(500); if (await page.eval('!!(window.__diorama && window.__diorama.ready)').catch(() => false)) break; }
await sleep(5000);
const r = await page.eval(`new Promise((res) => {
  const gl = window.__diorama.renderer.getContext(); const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '?';
  let n = 0; const t0 = performance.now();
  (function f(){ n++; if (performance.now() - t0 < 4000) requestAnimationFrame(f); else res({ gpu, fps: Math.round(n / ((performance.now() - t0) / 1000)), dpr: window.__diorama.dpr, px: window.__diorama.renderer.domElement.width + 'x' + window.__diorama.renderer.domElement.height, calls: window.__diorama.renderer.info.render.calls, tris: window.__diorama.renderer.info.render.triangles, buildMs: Math.round(window.__diorama.buildMs) }); })();
})`);
console.log(JSON.stringify(r));
console.log(page.logs.slice(0, 5).join('\n'));
await page.close(); process.exit(0);
